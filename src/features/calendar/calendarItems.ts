/**
 * Calendar item normalization.
 *
 * The calendar draws three kinds of records on a date grid: completed
 * {@link ActivityRecord}s, scheduled {@link PlannedSession}s, and
 * {@link CalendarGoal}s. The pure {@link bucketByDate} helper groups any value
 * carrying a `date` field, so this module maps each record onto a tagged
 * {@link CalendarEntry} that exposes a uniform `date` plus enough display data
 * to render it and tell the four visual categories apart (Requirement 6.3,
 * 6.4): completed activity, planned session, private goal, and shared goal.
 */

import type {
  ActivityRecord,
  CalendarGoal,
  PlannedSession,
} from "../../domain/types";
import { toIsoDateKey } from "../../domain/dates";

/** The four visually distinct categories drawn on the calendar. */
export type CalendarEntryKind =
  | "activity"
  | "planned"
  | "goal-private"
  | "goal-shared";

/**
 * A record projected onto the calendar grid. Carries `date` for bucketing and
 * the full `source` record so a clicked entry can open a detail view showing
 * every field and delete the record through the right repository.
 */
export type CalendarEntry =
  | CalendarEntryBase & { kind: "activity"; source: ActivityRecord }
  | CalendarEntryBase & { kind: "planned"; source: PlannedSession }
  | CalendarEntryBase & {
      kind: "goal-private" | "goal-shared";
      source: CalendarGoal;
    };

/** Fields shared by every projected entry. */
interface CalendarEntryBase {
  /** Stable key for list rendering. */
  id: string;
  /** ISO date the entry falls on; what {@link bucketByDate} groups by. */
  date: string;
  /** Visual category (Requirements 6.3, 6.4). */
  kind: CalendarEntryKind;
  /** Short primary label shown in the cell. */
  label: string;
  /** Sport, when the record has one. */
  sport?: string;
}

/** Project a completed activity onto the calendar grid. */
export function activityToEntry(activity: ActivityRecord): CalendarEntry {
  return {
    id: activity.id,
    date: activity.date,
    kind: "activity",
    label: activity.templateName
      ? `${activity.sport} · ${activity.templateName}`
      : activity.sport,
    sport: activity.sport,
    source: activity,
  };
}

/** Project a planned session onto the calendar grid. */
export function plannedToEntry(planned: PlannedSession): CalendarEntry {
  const time = planned.time ? `${planned.time} ` : "";
  const split = planned.templateName ? ` · ${planned.templateName}` : "";
  return {
    id: planned.id,
    date: planned.date,
    kind: "planned",
    label: `${time}${planned.sport}${split}`.trim(),
    sport: planned.sport,
    source: planned,
  };
}

/** Project a calendar goal onto the grid, keyed to its target date. */
export function goalToEntry(goal: CalendarGoal): CalendarEntry {
  return {
    id: goal.id,
    // Goals carry `targetDate`; map it onto `date` for bucketing.
    date: goal.targetDate,
    kind: goal.visibility === "shared" ? "goal-shared" : "goal-private",
    label: goal.title,
    sport: goal.sport,
    source: goal,
  };
}

/**
 * Build the full, order-stable list of calendar entries from the three source
 * record lists. Entries are grouped by {@link bucketByDate} and read back per
 * cell by their ISO date key, so the ordering here (activities, then planned,
 * then goals) is the order they appear within a day.
 */
export function buildCalendarEntries(
  activities: readonly ActivityRecord[],
  planned: readonly PlannedSession[],
  goals: readonly CalendarGoal[],
): CalendarEntry[] {
  return [
    ...activities.map(activityToEntry),
    ...planned.map(plannedToEntry),
    ...goals.map(goalToEntry),
  ];
}

/** ISO date key for a grid cell, matching the keys produced by bucketing. */
export function cellKey(date: Date): string {
  return toIsoDateKey(date);
}
