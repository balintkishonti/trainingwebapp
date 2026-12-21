# Implementation Plan

## Overview

Implementation-only checklist for the multi-sport training log. Work proceeds bottom-up: scaffold and tooling, then shared types and contracts, then the pure domain logic with its property tests, then the Dexie data layer, then the feature modules (strength, running, simple sports, calendar/planner/goals, dashboard, statistics), and finally export/import, component and smoke tests, and a full-integration checkpoint. Property tests map one-to-one to the design's correctness properties. Optional tasks are marked `- [ ]*` (task 14.2, the sample-data generator, is a testing convenience).

## Tasks

- [x] 1. Scaffold the project and tooling
  - Initialize a Vite + React + TypeScript project, add Tailwind CSS configured for dark mode (`darkMode: "class"` with dark applied by default), and add Vitest, fast-check, React Testing Library, and fake-indexeddb as dev dependencies.
  - Add `vite-plugin-pwa` with a web app manifest and service worker registration, and create the app shell with dark theme and base layout/navigation.
  - _Requirements: 1.1, 1.2, 1.3, 1.4_

- [ ] 2. Define domain types and shared contracts
  - [ ] 2.1 Create TypeScript types in `src/domain/types.ts`
    - Define `UserRef`, `Owned`, `Sport`, `SessionNature`, `RunType`, `Visibility`, `GoalStatus`, `SetEntry`, `ExerciseLog`, `PlannedExercise`, `ActivityPayload`, `ActivityRecord`, `PlannedSession`, `CalendarGoal`, `WeeklyGoal`, `WorkoutTemplate`, `SharedWorkoutSession`, and the `ActiveSessionDraft` and `IsoWeek` shapes.
    - _Requirements: 2.1, 7.1, 8.1, 8.2, 10.1, 11.1, 12.2_
  - [ ] 2.2 Define repository and service interfaces
    - Declare `IActivityRepository`, `IPlannedSessionRepository`, `IGoalRepository`, `IdentityProvider`, and `PortService` in `src/data/contracts.ts`.
    - _Requirements: 3.1, 3.4_

- [ ] 3. Implement pure domain logic (no framework dependencies)
  - [ ] 3.1 Implement running pace
    - Write `computePace(distanceKm, durationSec)` returning minutes/km, or `null` when distance ≤ 0.
    - _Requirements: 11.2, 11.3_
  - [ ] 3.2 Implement Session RPE Load
    - Write `sessionRpeLoad(durationMin, rpe)` as `durationMin * rpe`, returning 0 when rpe is null/undefined.
    - _Requirements: 13.1, 13.2_
  - [ ] 3.3 Implement weekly goal progress
    - Write `weeklyProgress(completed, target)` returning `{ met, remaining }` with remaining clamped to ≥ 0, and `countCompletedBySport(activities, isoWeek, sport)`.
    - _Requirements: 4.2, 4.3, 4.4, 4.5_
  - [ ] 3.4 Implement goal countdown and overdue logic
    - Write `goalCountdownDays(targetDate, now)` (whole-day difference) and `isOverdue(goal, now)`.
    - _Requirements: 5.2, 5.3_
  - [ ] 3.5 Implement upcoming-goals ordering
    - Write the selector that sorts goals by non-decreasing target date for the dashboard.
    - _Requirements: 5.1_
  - [ ] 3.6 Implement date utilities and calendar grids
    - Write ISO-week helpers, `monthGrid(year, month)` and `weekGrid(anchor)` (Monday-first, rows of 7), and `bucketByDate(items)`.
    - _Requirements: 6.1, 6.2, 8.4_
  - [ ] 3.7 Implement planned-to-active transform
    - Write `plannedToActive(planned, recorder)` preserving sport/date/participants and expanding planned exercises into empty sized sets.
    - _Requirements: 9.1, 9.2, 9.3_
  - [ ] 3.8 Implement aggregations and selections
    - Write `weeklySummary`, `weeklyLoadBySport`, `maxWeightOverTime`, and `previousBestSet`.
    - _Requirements: 5.4, 10.3, 14.3_

- [ ] 4. Implement domain property tests for Properties 1-15, 19, 20
  - Write one fast-check property test (≥100 iterations) for each of the design's domain properties: pace definition, metamorphic scaling, and zero-distance undefined (Properties 1-3); Session RPE Load definition, scaling, and missing-RPE (Properties 4-6); weekly progress remaining clamp, met threshold, and completed-count filtering (Properties 7-9); weekly summary additivity (Property 10); countdown monotonicity and overdue sign (Property 11); upcoming goals sorted ascending (Property 12); calendar grid Monday-first completeness (Property 13); date bucketing partition (Property 14); planned-to-active preservation (Property 15); previous best set selection (Property 19); and max weight over time (Property 20). Each test maps one-to-one to its design property.
  - _Requirements: 4.2, 4.3, 4.4, 4.5, 5.1, 5.2, 5.3, 5.4, 6.1, 6.2, 8.4, 9.1, 9.2, 9.3, 10.3, 11.2, 11.3, 13.1, 13.2, 14.3_

- [ ] 5. Implement the data access layer
  - [ ] 5.1 Implement the Dexie database and local identity provider
    - Define the Dexie schema and indexes from the design, and a `LocalIdentityProvider` returning `{ userId: "local-user", userName: "Local User" }`.
    - _Requirements: 3.2_
  - [ ] 5.2 Implement the ownership-stamping base factory
    - Write the shared creation helper that assigns `id` via `crypto.randomUUID()`, `createdAt`, and owner fields (input owner or identity default).
    - _Requirements: 2.1, 2.2, 2.3_
  - [ ] 5.3 Implement Dexie repositories
    - Implement `DexieActivityRepository`, `DexiePlannedSessionRepository`, and `DexieGoalRepository` with their CRUD and filtered-list methods, routing all writes through the base factory.
    - _Requirements: 3.2, 3.3, 7.5, 8.3, 10.6, 11.4, 12.3_
  - [ ] 5.4 Property test — ownership invariant on creation (Property 16)
    - _Requirements: 2.1, 2.2_
  - [ ] 5.5 Property test — id uniqueness (Property 17)
    - _Requirements: 2.3_
  - [ ] 5.6 Repository integration tests with fake-indexeddb
    - Verify CRUD round trips and date/sport filters for each repository, and an interface-conformance suite that runs against an in-memory implementation to confirm UI-agnostic substitutability.
    - _Requirements: 3.3, 3.4_

- [ ] 6. Checkpoint: domain + data layers verified
  - Run all domain property tests and repository integration tests; ensure the local app shell builds and loads offline.
  - _Requirements: 1.3, 2.1, 3.2, 3.3_

- [ ] 7. Implement data-access hooks
  - Create React Query (or equivalent) hooks (`useActivities`, `usePlannedSessions`, `useGoals`, `useWeeklyGoals`, `useTemplates`) that call only the repository interfaces.
  - _Requirements: 3.3_

- [ ] 8. Build the strength-training module
  - [ ] 8.1 Implement workout template management UI
    - Create, edit, and delete `WorkoutTemplate` records.
    - _Requirements: 10.1_
  - [ ] 8.2 Implement the strength logger
    - Add per-exercise sets (kg, reps), display the previous best set via `previousBestSet`, and save as an `ActivityRecord`.
    - _Requirements: 10.2, 10.3, 10.6_
  - [ ] 8.3 Implement the rest timer
    - Build a configurable countdown that signals when it reaches zero.
    - _Requirements: 10.4, 10.5_
  - [ ] 8.4 Test rest timer with fake timers
    - _Requirements: 10.4, 10.5_

- [ ] 9. Build the running module
  - Implement the running logger (distance, hh:mm:ss duration, date, RPE, run type), show live average pace via `computePace` with an "unavailable" state at zero distance, and save as an `ActivityRecord`.
  - _Requirements: 11.1, 11.2, 11.3, 11.4_

- [ ] 10. Build the simplified sports module
  - Provide Football and Tennis presets plus custom-sport entry, and a quick logger capturing sport, nature (training/match), duration, RPE, and optional note, saved as an `ActivityRecord`.
  - _Requirements: 12.1, 12.2, 12.3_

- [ ] 11. Build the calendar, planner, and goals
  - [ ] 11.1 Implement the monthly and weekly calendar views
    - Render Monday-first grids from `monthGrid`/`weekGrid`, bucket items with `bucketByDate`, and visually distinguish completed activities, planned sessions, private goals, and shared goals.
    - _Requirements: 6.1, 6.2, 6.3, 6.4_
  - [ ] 11.2 Implement calendar goals
    - Create/edit/delete `CalendarGoal` with title, description/target, target date, sport, visibility, participants, and status defaulting to In Progress; mark Completed; show participants for shared goals.
    - _Requirements: 7.1, 7.2, 7.3, 7.4, 7.5_
  - [ ] 11.3 Property test — goal default status (Property 18)
    - _Requirements: 7.2_
  - [ ] 11.4 Implement planned sessions
    - Create/edit/delete `PlannedSession` with date, time, sport, participants, and an optional strength exercise list (planned sets/reps); display on the calendar by date.
    - _Requirements: 8.1, 8.2, 8.3, 8.4_
  - [ ] 11.5 Implement start-from-calendar flow
    - Launch the logger via `plannedToActive`, load planned exercises/sets, show a per-participant logging view when there is more than one participant, and save as a completed activity owned by the recorder.
    - _Requirements: 9.1, 9.2, 9.3, 9.4_

- [ ] 12. Build the dashboard
  - [ ] 12.1 Implement the weekly planner
    - Set per-sport weekly targets, show completed-vs-target with automatic met marking, and remaining sessions per sport using `weeklyProgress`/`countCompletedBySport`.
    - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5_
  - [ ] 12.2 Implement upcoming goals and weekly summary
    - Show upcoming goals ordered by target date with countdowns and overdue indicators, and the weekly summary (sport hours, km, sessions, Session RPE Load).
    - _Requirements: 5.1, 5.2, 5.3, 5.4_

- [ ] 13. Build statistics with Recharts
  - Render weekly Session RPE Load per sport, running volume and average pace over time, and max weight over time for a selected exercise, using the domain aggregations.
  - _Requirements: 14.1, 14.2, 14.3, 14.4_

- [ ] 14. Implement export and import
  - [ ] 14.1 Implement the PortService
    - JSON export of all tables in a versioned envelope, validated JSON import inside a single transaction that rejects malformed input without mutating data, and CSV export of activities; wire into Settings.
    - _Requirements: 15.1, 15.2, 15.3, 15.4_
  - [ ]* 14.2 Add a "Load sample data (Seed data)" button in Settings
    - Add a Settings button that generates 2-3 weeks of mixed sample data for testing: strength, running, football, and tennis activity records spread across recent dates, a few planned sessions, and several calendar goals (mix of private and shared, in-progress and completed). Create all records through the repositories so they carry `local-user` ownership, and confirm before writing when existing data is present.
    - _Requirements: 2.1, 2.2, 3.3_
  - [ ] 14.3 Property test — export/import round trip (Property 21)
    - _Requirements: 15.1, 15.2_
  - [ ] 14.4 Property test — malformed import rejected and non-destructive (Property 22)
    - _Requirements: 15.4_

- [ ] 15. Component tests for key UI flows
  - Test the strength/running/simple loggers saving records, calendar rendering of the four item types, and the shared multi-participant logging view.
  - _Requirements: 6.3, 6.4, 7.4, 9.3, 10.2, 11.1, 12.2_

- [ ] 16. PWA offline smoke test
  - Verify the build emits a manifest and service worker and that the shell loads from cache without a network connection.
  - _Requirements: 1.2, 1.3_

- [ ] 17. Final checkpoint: full integration
  - Run the complete test suite (properties, integration, component, smoke), confirm all modules work end-to-end against the local Dexie repositories, and verify export/import round-trips real data.
  - _Requirements: 1.3, 3.3, 15.1, 15.2_

## Notes

- Property tests (tasks 4, 5.4, 5.5, 11.3, 14.3, 14.4) use fast-check at a minimum of 100 iterations each and correspond one-to-one with the design's correctness properties.
- All UI and hooks access storage only through the repository interfaces, keeping a future backend swap non-breaking.
- Checkpoints (tasks 6 and 17) are integration boundaries to run accumulated tests before building further.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1"] },
    { "id": 1, "tasks": ["2.1", "2.2"] },
    { "id": 2, "tasks": ["3.1", "3.2", "3.3", "3.4", "3.5", "3.6", "3.7", "3.8"] },
    { "id": 3, "tasks": ["4"] },
    { "id": 4, "tasks": ["5.1", "5.2"] },
    { "id": 5, "tasks": ["5.3"] },
    { "id": 6, "tasks": ["5.4", "5.5", "5.6"] },
    { "id": 7, "tasks": ["6"] },
    { "id": 8, "tasks": ["7"] },
    { "id": 9, "tasks": ["8.1", "8.2", "8.3", "9", "10"] },
    { "id": 10, "tasks": ["8.4", "11.1", "11.2", "11.4"] },
    { "id": 11, "tasks": ["11.3", "11.5", "12.1", "12.2", "13"] },
    { "id": 12, "tasks": ["14.1"] },
    { "id": 13, "tasks": ["14.2", "14.3", "14.4"] },
    { "id": 14, "tasks": ["15", "16"] },
    { "id": 15, "tasks": ["17"] }
  ]
}
```
