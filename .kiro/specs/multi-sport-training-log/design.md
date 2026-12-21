# Design Document

## Overview

A local-first, dark-mode Progressive Web App for logging multi-sport training. The first release runs entirely in the browser: React + TypeScript + Tailwind CSS for the UI, Dexie.js over IndexedDB for persistence, Recharts for charts, and Vite with `vite-plugin-pwa` for the service worker and manifest.

The central design idea is a clean seam between the UI and storage. Every persisted record carries ownership fields (`userId`, `userName`, defaulting to `local-user`), and all reads/writes go through repository interfaces (`IActivityRepository`, `IPlannedSessionRepository`, `IGoalRepository`). The single-user release injects Dexie-backed implementations; a future backend (Supabase/Firebase) ships an alternative implementation of the same interfaces with no UI changes. Collaboration concepts (participants, shared visibility, shared workout sessions) are modeled now as data so the schema does not change when the backend arrives — only the repository implementation and an auth/identity provider are added.

### Key decisions

| Decision | Choice | Rationale |
| --- | --- | --- |
| Persistence | Dexie.js over IndexedDB | Offline-first, indexed queries, typed tables |
| Data access | Repository interfaces + DI | Decouples UI from storage; backend swap without UI change |
| Ownership | `userId`/`userName` on every record, default `local-user` | Multi-user upgrade with no migration |
| Identity | `IdentityProvider` returning the current user | Single source of "who owns new records"; backend swaps the provider |
| Pure logic | Framework-free functions in `src/domain` | Deterministic, unit- and property-testable without React/IndexedDB |
| Build/PWA | Vite + `vite-plugin-pwa` (Workbox) | Manifest + service worker precache for offline shell |
| Dates | ISO weeks starting Monday, one date utility module | Consistent weekly aggregation across dashboard/calendar/stats |

## Architecture

```mermaid
flowchart TD
  subgraph UI[React UI - dark mode]
    DASH[Dashboard + Weekly Planner]
    CAL[Calendar]
    STR[Strength Logger]
    RUN[Running Logger]
    SIMPLE[Simple Sports Logger]
    STATS[Statistics - Recharts]
    SET[Settings - Export/Import]
  end

  subgraph Hooks[React Query / hooks]
    QH[useActivities / usePlanned / useGoals]
  end

  subgraph Domain[src/domain - pure logic]
    PACE[pace]
    RPE[sessionRpeLoad]
    WK[weeklyGoalProgress]
    CD[goalCountdown]
    GEN[plannedToActive]
    AGG[aggregations]
    CALGRID[calendarGrid]
  end

  subgraph Data[Data access layer]
    IR[IActivityRepository / IPlannedSessionRepository / IGoalRepository]
    IDP[IdentityProvider]
    DEX[Dexie implementations]
    PORT[Export / Import service]
  end

  DB[(IndexedDB)]

  UI --> Hooks --> IR
  UI --> Domain
  Hooks --> Domain
  IR --> DEX --> DB
  IDP --> DEX
  PORT --> IR
  SET --> PORT
```

The UI never touches Dexie directly. Hooks call repository interfaces; pure domain functions compute derived values (pace, load, progress, countdowns, calendar grids, chart aggregations) and are shared by the UI and tests.

## Components and Interfaces

### Identity

```typescript
interface UserRef { userId: string; userName: string; }

interface IdentityProvider {
  current(): UserRef; // local release returns { userId: "local-user", userName: "Local User" }
}
```

### Ownership base

```typescript
interface Owned extends UserRef {
  id: string;        // unique, assigned at creation
  createdAt: string; // ISO timestamp
}
```

### Repository interfaces

```typescript
interface IActivityRepository {
  list(filter?: { from?: string; to?: string; sport?: string }): Promise<ActivityRecord[]>;
  get(id: string): Promise<ActivityRecord | undefined>;
  create(input: NewActivity): Promise<ActivityRecord>; // stamps id/owner/createdAt
  update(id: string, patch: Partial<ActivityRecord>): Promise<ActivityRecord>;
  delete(id: string): Promise<void>;
}

interface IPlannedSessionRepository {
  list(filter?: { from?: string; to?: string }): Promise<PlannedSession[]>;
  get(id: string): Promise<PlannedSession | undefined>;
  create(input: NewPlannedSession): Promise<PlannedSession>;
  update(id: string, patch: Partial<PlannedSession>): Promise<PlannedSession>;
  delete(id: string): Promise<void>;
}

interface IGoalRepository {
  list(filter?: { upcoming?: boolean }): Promise<CalendarGoal[]>;
  get(id: string): Promise<CalendarGoal | undefined>;
  create(input: NewCalendarGoal): Promise<CalendarGoal>;
  update(id: string, patch: Partial<CalendarGoal>): Promise<CalendarGoal>;
  delete(id: string): Promise<void>;
}
```

A shared base factory stamps `id` (via `crypto.randomUUID()`), `createdAt`, and the owner from `IdentityProvider.current()` when the input omits them. This is where Requirements 2.1–2.3 are enforced for every repository.

### Pure domain functions (framework-free)

```typescript
// Running pace, minutes per km. distance in km, duration in seconds.
function computePace(distanceKm: number, durationSec: number): number | null; // null when distanceKm <= 0

// Session RPE Load. duration in minutes, rpe 1..10 or null/undefined.
function sessionRpeLoad(durationMin: number, rpe: number | null | undefined): number; // 0 when no rpe

// Weekly goal progress for one sport.
function weeklyProgress(completed: number, target: number):
  { met: boolean; remaining: number }; // remaining = max(0, target - completed)

// Whole-day countdown from `now` to `targetDate`; negative when overdue.
function goalCountdownDays(targetDate: string, now: Date): number;
function isOverdue(goal: CalendarGoal, now: Date): boolean; // past target && status !== Completed

// Planned -> active logger draft (participants and planned sets/reps preserved).
function plannedToActive(p: PlannedSession, recorder: UserRef): ActiveSessionDraft;

// Calendar grid for a month/week, Monday-first.
function monthGrid(year: number, month: number): Date[][]; // rows of 7, first cell is a Monday
function weekGrid(anchor: Date): Date[];                    // 7 dates, Monday-first

// Bucket calendar items by ISO date key.
function bucketByDate(items: CalendarItem[]): Map<string, CalendarItem[]>;

// Aggregations for summary and charts.
function weeklySummary(activities: ActivityRecord[], week: IsoWeek):
  { sportHours: number; distanceKm: number; sessionCount: number; rpeLoad: number };
function weeklyLoadBySport(activities: ActivityRecord[], week: IsoWeek): Record<string, number>;
function maxWeightOverTime(activities: ActivityRecord[], exercise: string):
  Array<{ date: string; maxKg: number }>;

// Best previous set for an exercise (latest prior strength session containing it).
function previousBestSet(history: ActivityRecord[], exercise: string, before: string):
  { weightKg: number; reps: number } | null;
```

### Export / Import service

```typescript
interface PortService {
  exportJson(): Promise<string>;          // all tables, versioned envelope
  importJson(text: string): Promise<void>; // validates envelope, else throws without mutating
  exportActivitiesCsv(): Promise<string>;
}
```

Import parses into a versioned envelope `{ version, exportedAt, data: {...} }`, validates shape before any write, and performs the restore inside a single Dexie transaction so a rejected/malformed import leaves existing data untouched (Requirement 15.4).

## Data Models

```typescript
type Sport = "strength" | "running" | "football" | "tennis" | string; // custom allowed
type SessionNature = "training" | "match";
type RunType = "base" | "tempo" | "interval";
type Visibility = "private" | "shared";
type GoalStatus = "in_progress" | "completed";

interface SetEntry { weightKg: number; reps: number; }
interface ExerciseLog { exercise: string; sets: SetEntry[]; }

interface PlannedExercise { exercise: string; plannedSets: number; plannedReps: number; }

// Discriminated union payload per sport
type ActivityPayload =
  | { kind: "strength"; exercises: ExerciseLog[] }
  | { kind: "running"; distanceKm: number; durationSec: number; runType: RunType }
  | { kind: "simple"; nature: SessionNature; note?: string };

interface ActivityRecord extends Owned {
  date: string;              // ISO date
  sport: Sport;
  durationMin: number;
  rpe: number | null;        // 1..10 or null
  payload: ActivityPayload;
  sourcePlannedId?: string;  // set when started from a PlannedSession
}

interface PlannedSession extends Owned {
  date: string; time: string; sport: Sport;
  participants: UserRef[];           // >1 => shared logging view
  plannedExercises?: PlannedExercise[]; // strength only
}

interface CalendarGoal extends Owned {
  title: string; description: string; targetDate: string;
  sport: Sport; visibility: Visibility;
  participants: UserRef[]; status: GoalStatus;
}

interface WeeklyGoal extends Owned {
  isoWeek: string;                    // e.g. "2026-W51"
  targetsBySport: Record<Sport, number>;
}

interface WorkoutTemplate extends Owned {
  name: string; exercises: string[];
}

// Shared workout: a planned session plus per-participant logs
interface SharedWorkoutSession extends Owned {
  plannedId: string;
  exerciseList: PlannedExercise[];
  participantLogs: Array<{ user: UserRef; exercises: ExerciseLog[] }>;
}
```

Dexie schema (v1) indexes the fields used for filtering: `activities` on `id, date, sport, userId`; `planned` on `id, date, userId`; `goals` on `id, targetDate, status, userId`; `weeklyGoals` on `id, isoWeek, userId`; `templates` on `id, userId`; `shared` on `id, plannedId, userId`.

## Error Handling

- **Division by zero (pace):** `computePace` returns `null` for distance ≤ 0; UI shows "pace unavailable" (Requirement 11.3). No exception thrown.
- **Missing RPE:** `sessionRpeLoad` treats null/undefined RPE as load 0 (Requirement 13.2).
- **Malformed import:** `importJson` validates the envelope and throws a typed `ImportFormatError` before any write; the restore transaction never begins, so stored data is unchanged (Requirement 15.4). UI surfaces the error message.
- **Repository failures:** Dexie errors propagate as rejected promises; hooks expose them as error states; writes are transactional so partial writes do not persist.
- **Clamping:** `weeklyProgress.remaining` is clamped to ≥ 0 so over-achievement reports zero remaining (Requirements 4.4, 4.5).

## Testing Strategy

- **Unit / property tests (Vitest + fast-check)** for all pure domain functions in `src/domain`. fast-check runs each property with at least 100 generated cases (`{ numRuns: 100 }`). These cover the logic the request calls out explicitly: pace, Session RPE Load, weekly-goal completion, goal countdown, and planned→active generation, plus aggregations and the calendar grid.
- **Example / integration tests (Vitest + fake-indexeddb)** for repository round trips, Dexie schema, the export/import round trip, CSV export shape, and the two-implementation interface conformance check (Requirement 3.4). Timer behavior (rest timer) is tested with fake timers.
- **Component tests (React Testing Library)** for logger flows, calendar rendering of item types, and the shared multi-participant logging view.
- **PWA smoke check** that the build emits a manifest and service worker (Requirements 1.2–1.3).
- **Excluded from property testing:** dark-mode styling (1.1), tech-stack constraints (1.4, 14.4), interface existence (3.1), and purely visual distinctions (6.3, 6.4, 7.4) are verified by build config and component/smoke tests rather than properties.

## Correctness Properties

Each property is a universal statement verified with fast-check at ≥100 iterations. Properties are derived only from PROPERTY-classified criteria; EXAMPLE/EDGE/INTEGRATION/SMOKE criteria are routed to the tests above.

### Property 1: Pace definition
For all distance > 0 and duration ≥ 0, `computePace(distanceKm, durationSec)` equals `(durationSec / 60) / distanceKm`, and is `> 0` when duration > 0.
**Validates: Requirements 11.2**

### Property 2: Pace metamorphic (distance scaling)
For all distance > 0, duration > 0, and factor k > 0, `computePace(k·distance, duration)` equals `computePace(distance, duration) / k` within floating tolerance.
**Validates: Requirements 11.2**

### Property 3: Pace undefined at zero distance
For all duration, when distance ≤ 0 `computePace` returns `null` (pace unavailable).
**Validates: Requirements 11.3**

### Property 4: Session RPE Load definition
For all durationMin ≥ 0 and rpe in 1..10, `sessionRpeLoad(durationMin, rpe)` equals `durationMin · rpe` and is ≥ 0.
**Validates: Requirements 13.1**

### Property 5: Session RPE Load scaling (metamorphic)
For all durationMin ≥ 0, rpe in 1..10, and integer k ≥ 1, `sessionRpeLoad(k·durationMin, rpe)` equals `k · sessionRpeLoad(durationMin, rpe)`.
**Validates: Requirements 13.1**

### Property 6: Session RPE Load without RPE
For all durationMin, when rpe is null or undefined, `sessionRpeLoad` returns 0.
**Validates: Requirements 13.2**

### Property 7: Weekly progress remaining is clamped
For all completed ≥ 0 and target ≥ 0, `weeklyProgress(completed, target).remaining` equals `max(0, target - completed)` and is always ≥ 0.
**Validates: Requirements 4.4, 4.5**

### Property 8: Weekly target met threshold
For all completed ≥ 0 and target ≥ 0, `weeklyProgress(completed, target).met` is true if and only if `completed ≥ target`.
**Validates: Requirements 4.3**

### Property 9: Weekly completed count is filtered correctly
For all sets of activities and any ISO week, the completed count for a sport equals the number of activities whose date falls within that week and whose sport matches; activities outside the week or of other sports are never counted.
**Validates: Requirements 4.2**

### Property 10: Weekly summary additivity
For all activity lists partitioned into two disjoint sublists within the same week, each summary total (sportHours, distanceKm, sessionCount, rpeLoad) over the whole list equals the sum of the totals over the two sublists.
**Validates: Requirements 5.4**

### Property 11: Countdown monotonicity and sign
For all target dates and a fixed `now`, `goalCountdownDays` increases by exactly 1 when the target date advances by one day, and `isOverdue` is true exactly when the target date is before `now` and status is not Completed.
**Validates: Requirements 5.2, 5.3**

### Property 12: Upcoming goals sorted ascending
For all goal lists, the upcoming-goals output is ordered by non-decreasing target date (a stable total order over dates).
**Validates: Requirements 5.1**

### Property 13: Calendar grid is Monday-first and complete
For all years and months, `monthGrid` produces rows of exactly 7 dates, the first cell of every row is a Monday, dates are contiguous, and every day of the requested month appears exactly once.
**Validates: Requirements 6.1**

### Property 14: Date bucketing partitions items
For all calendar item lists, `bucketByDate` places each item under the ISO date key equal to its own date, and the multiset union of all buckets equals the input (no item lost or duplicated).
**Validates: Requirements 6.2, 8.4**

### Property 15: Planned-to-active preserves plan
For all planned sessions, `plannedToActive` produces a draft whose sport, date, and participant list equal the planned session's, and — when a planned exercise list exists — one logger exercise per planned exercise, each initialized with the planned set count of empty sets and the planned rep count.
**Validates: Requirements 9.1, 9.2, 9.3**

### Property 16: Ownership invariant on creation
For all creation inputs, a record produced by any repository factory has a non-empty `id`, and `userId`/`userName` set to the input owner when provided or to the identity provider's current user otherwise.
**Validates: Requirements 2.1, 2.2**

### Property 17: Id uniqueness
For all batches of created records, every generated `id` is distinct.
**Validates: Requirements 2.3**

### Property 18: Goal default status
For all goal creation inputs lacking a status, the created goal has status In Progress.
**Validates: Requirements 7.2**

### Property 19: Previous best set selection
For all strength histories, `previousBestSet(history, exercise, before)` returns the set with the greatest weight (ties broken by greater reps) taken from the most recent prior session (date < before) that contains the exercise, or null when no such session exists.
**Validates: Requirements 10.3**

### Property 20: Max weight over time
For all strength histories and a selected exercise, `maxWeightOverTime` returns, per date containing that exercise, the maximum logged weight for that exercise on that date, with dates in ascending order.
**Validates: Requirements 14.3**

### Property 21: Export/import round trip
For all in-memory stores, importing the JSON produced by exporting that store yields a store equal to the original (record-for-record).
**Validates: Requirements 15.1, 15.2**

### Property 22: Malformed import is rejected and non-destructive
For all inputs that are not a valid export envelope, `importJson` rejects with a format error and leaves the existing stored records unchanged.
**Validates: Requirements 15.4**
