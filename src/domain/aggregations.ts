/**
 * Aggregations and selections for the dashboard summary and statistics charts.
 *
 * Framework-free pure logic: no React or IndexedDB dependencies. Shared by the
 * UI, statistics, and the domain property tests.
 *
 * @see Requirements 5.4, 10.3, 14.3
 */

import type { ActivityRecord, IsoWeek, SetEntry } from "./types";
import { isoWeekOf } from "./weeklyProgress";
import { sessionRpeLoad } from "./rpe";
import { computePace } from "./pace";

/**
 * Whether an activity falls within a given ISO week.
 *
 * Reuses the shared ISO-week membership helper rather than duplicating the
 * week-boundary logic (see `isoWeekOf`).
 */
function inWeek(activity: ActivityRecord, week: IsoWeek): boolean {
  const w = isoWeekOf(activity.date);
  return w.year === week.year && w.week === week.week;
}

/**
 * Compute the dashboard weekly summary for a given ISO week.
 *
 * Totals are taken over the activities that fall within `week`:
 * - `sportHours`: sum of `durationMin / 60`.
 * - `distanceKm`: sum of running-payload `distanceKm`.
 * - `sessionCount`: number of activities in the week.
 * - `rpeLoad`: sum of Session RPE Load (reuses {@link sessionRpeLoad}).
 *
 * Each total is additive over disjoint sublists within the same week (design
 * Property 10): the summary over the whole list equals the element-wise sum of
 * the summaries over any partition into two disjoint sublists.
 *
 * @param activities - The activity records to summarise.
 * @param week - The ISO week to total within.
 * @returns The weekly totals.
 */
export function weeklySummary(
  activities: ActivityRecord[],
  week: IsoWeek,
): { sportHours: number; distanceKm: number; sessionCount: number; rpeLoad: number } {
  let sportHours = 0;
  let distanceKm = 0;
  let sessionCount = 0;
  let rpeLoad = 0;

  for (const activity of activities) {
    if (!inWeek(activity, week)) {
      continue;
    }
    sportHours += activity.durationMin / 60;
    if (activity.payload.kind === "running") {
      distanceKm += activity.payload.distanceKm;
    }
    sessionCount += 1;
    rpeLoad += sessionRpeLoad(activity.durationMin, activity.rpe);
  }

  return { sportHours, distanceKm, sessionCount, rpeLoad };
}

/**
 * Compute the Session RPE Load within a given ISO week, grouped by sport.
 *
 * @param activities - The activity records to aggregate.
 * @param week - The ISO week to total within.
 * @returns A map from sport to the summed Session RPE Load for that sport
 *   within the week. Sports with no in-week activities are absent from the map.
 */
export function weeklyLoadBySport(
  activities: ActivityRecord[],
  week: IsoWeek,
): Record<string, number> {
  const bySport: Record<string, number> = {};
  for (const activity of activities) {
    if (!inWeek(activity, week)) {
      continue;
    }
    const load = sessionRpeLoad(activity.durationMin, activity.rpe);
    bySport[activity.sport] = (bySport[activity.sport] ?? 0) + load;
  }
  return bySport;
}

/** A per-date running total: volume in km plus average pace for the date. */
export interface RunningSeriesPoint {
  /** ISO date key. */
  date: string;
  /** Total distance run on this date, in kilometres. */
  distanceKm: number;
  /**
   * Average pace in minutes per kilometre for the date, computed from the
   * date's total distance and total duration via {@link computePace}; `null`
   * when the date's total distance is not positive (pace unavailable).
   */
  paceMinPerKm: number | null;
}

/**
 * Build a running volume and average-pace time series.
 *
 * Aggregates running activities by date: for each date it sums the distance
 * (km) and duration (seconds) across that date's runs, then derives the day's
 * Average Pace from those totals using {@link computePace} (minutes per km,
 * `null` when total distance is not positive). Dates are returned in ascending
 * order so the series can be charted left-to-right over time (Requirement 14.2).
 *
 * @param activities - The activity records to scan; non-running activities are
 *   ignored.
 * @returns An array of `{ date, distanceKm, paceMinPerKm }` ordered by
 *   ascending date; dates with no running activity are omitted.
 */
export function runningSeriesOverTime(
  activities: ActivityRecord[],
): RunningSeriesPoint[] {
  const totals = new Map<string, { distanceKm: number; durationSec: number }>();

  for (const activity of activities) {
    if (activity.payload.kind !== "running") {
      continue;
    }
    const entry = totals.get(activity.date) ?? { distanceKm: 0, durationSec: 0 };
    entry.distanceKm += activity.payload.distanceKm;
    entry.durationSec += activity.payload.durationSec;
    totals.set(activity.date, entry);
  }

  return [...totals.entries()]
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([date, { distanceKm, durationSec }]) => ({
      date,
      distanceKm,
      paceMinPerKm: computePace(distanceKm, durationSec),
    }));
}

/**
 * Compute, per date, the maximum logged weight for a selected exercise.
 *
 * Scans strength activities, finds every set of the given exercise, and for
 * each date that contains the exercise returns the maximum set weight recorded
 * on that date. Dates are returned in ascending order (design Property 20).
 *
 * @param activities - The activity records to scan.
 * @param exercise - The exercise name to track.
 * @returns An array of `{ date, maxKg }` ordered by ascending date; dates with
 *   no logged set of the exercise are omitted.
 */
export function maxWeightOverTime(
  activities: ActivityRecord[],
  exercise: string,
): Array<{ date: string; maxKg: number }> {
  const maxByDate = new Map<string, number>();

  for (const activity of activities) {
    if (activity.payload.kind !== "strength") {
      continue;
    }
    for (const log of activity.payload.exercises) {
      if (log.exercise !== exercise) {
        continue;
      }
      for (const set of log.sets) {
        const current = maxByDate.get(activity.date);
        if (current === undefined || set.weightKg > current) {
          maxByDate.set(activity.date, set.weightKg);
        }
      }
    }
  }

  return [...maxByDate.entries()]
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([date, maxKg]) => ({ date, maxKg }));
}

/**
 * List the distinct strength-exercise names present in the activities.
 *
 * Scans strength activities and collects every logged exercise name, returning
 * them de-duplicated and sorted alphabetically. Used to populate the exercise
 * selector for the max-weight chart (Requirement 14.3).
 *
 * @param activities - The activity records to scan.
 * @returns The distinct exercise names, sorted ascending.
 */
export function strengthExerciseNames(activities: ActivityRecord[]): string[] {
  const names = new Set<string>();
  for (const activity of activities) {
    if (activity.payload.kind !== "strength") {
      continue;
    }
    for (const log of activity.payload.exercises) {
      names.add(log.exercise);
    }
  }
  return [...names].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
}

/**
 * Select the best set of an exercise from the most recent prior session.
 *
 * Considers only strength activities dated strictly before `before` that
 * contain `exercise`. Among those, the most recent date is chosen; across all
 * sets of the exercise logged on that date, the best set is the one with the
 * greatest weight, with ties broken by the greater rep count (design
 * Property 19).
 *
 * @param history - The activity records to search.
 * @param exercise - The exercise name to look for.
 * @param before - ISO date; only sessions strictly before this date qualify.
 * @returns The best `{ weightKg, reps }`, or `null` when no prior session
 *   contains the exercise.
 */
export function previousBestSet(
  history: ActivityRecord[],
  exercise: string,
  before: string,
): { weightKg: number; reps: number } | null {
  let bestDate: string | null = null;
  let best: { weightKg: number; reps: number } | null = null;

  for (const activity of history) {
    if (activity.payload.kind !== "strength") {
      continue;
    }
    if (!(activity.date < before)) {
      continue;
    }
    const logs = activity.payload.exercises.filter(
      (log) => log.exercise === exercise,
    );
    if (logs.length === 0) {
      continue;
    }

    // Only consider sessions on the most recent qualifying date. Reset the
    // running best whenever we encounter a strictly more recent date.
    if (bestDate === null || activity.date > bestDate) {
      bestDate = activity.date;
      best = null;
    } else if (activity.date < bestDate) {
      continue;
    }

    for (const log of logs) {
      for (const set of log.sets) {
        if (
          best === null ||
          set.weightKg > best.weightKg ||
          (set.weightKg === best.weightKg && set.reps > best.reps)
        ) {
          best = { weightKg: set.weightKg, reps: set.reps };
        }
      }
    }
  }

  return best;
}

/**
 * Find the most recent prior strength session logged from a given template.
 *
 * Considers only strength activities with a matching `templateId` dated
 * strictly before `before`; returns the one on the most recent such date (ties
 * on the same date are broken by the later `createdAt`). Returns `null` when no
 * earlier session used that template. Used by the "Copy last workout" action to
 * pre-fill a freshly loaded split with the weights and reps performed last time.
 *
 * @param history - The activity records to search.
 * @param templateId - The template (split) id to match.
 * @param before - ISO date; only sessions strictly before this date qualify.
 * @returns The most recent matching {@link ActivityRecord}, or `null`.
 */
export function lastSessionForTemplate(
  history: ActivityRecord[],
  templateId: string,
  before: string,
): ActivityRecord | null {
  let best: ActivityRecord | null = null;
  for (const activity of history) {
    if (activity.payload.kind !== "strength") continue;
    if (activity.templateId !== templateId) continue;
    if (!(activity.date < before)) continue;
    if (
      best === null ||
      activity.date > best.date ||
      (activity.date === best.date && activity.createdAt > best.createdAt)
    ) {
      best = activity;
    }
  }
  return best;
}

/**
 * Find the sets logged for an exercise in the most recent prior session.
 *
 * Considers only strength activities dated strictly before `before` that
 * contain `exercise`; from the most recent such date it returns that session's
 * full set list for the exercise (weights and reps, in logged order). Ties on
 * the same date are broken by the later `createdAt`. Returns `null` when no
 * earlier session logged the exercise. Used by "Copy last workout" to restore
 * every set of a single exercise, not just its best set.
 *
 * @param history - The activity records to search.
 * @param exercise - The exercise name to look for.
 * @param before - ISO date; only sessions strictly before this date qualify.
 * @returns The exercise's logged sets from the most recent session, or `null`.
 */
export function lastExerciseSets(
  history: ActivityRecord[],
  exercise: string,
  before: string,
): SetEntry[] | null {
  let bestDate: string | null = null;
  let bestCreatedAt: string | null = null;
  let bestSets: SetEntry[] | null = null;

  for (const activity of history) {
    if (activity.payload.kind !== "strength") continue;
    if (!(activity.date < before)) continue;
    const logs = activity.payload.exercises.filter(
      (log) => log.exercise === exercise,
    );
    if (logs.length === 0) continue;

    const isMoreRecent =
      bestDate === null ||
      activity.date > bestDate ||
      (activity.date === bestDate &&
        (bestCreatedAt === null || activity.createdAt > bestCreatedAt));
    if (!isMoreRecent) continue;

    bestDate = activity.date;
    bestCreatedAt = activity.createdAt;
    bestSets = logs.flatMap((log) => log.sets.map((s) => ({ ...s })));
  }

  return bestSets;
}
