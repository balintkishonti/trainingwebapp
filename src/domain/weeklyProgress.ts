/**
 * Weekly goal progress (pure domain logic, no framework dependencies).
 *
 * @see Requirements 4.2, 4.3, 4.4, 4.5
 */

import type { ActivityRecord, IsoWeek, Sport } from "./types";
import { isoWeekOf } from "./dates";

// Re-export the canonical ISO-week helper so existing importers of
// `weeklyProgress` keep working. Task 3.6 moved the implementation into the
// shared `dates` module; this keeps a single source of truth.
export { isoWeekOf };

/**
 * Compute weekly-goal progress for a single sport.
 *
 * @param completed - Number of completed sessions for the sport this week.
 * @param target - The weekly target count for the sport.
 * @returns `met` (true when `completed >= target`) and `remaining`, the number
 *   of sessions still needed, clamped to be at least `0` so over-achievement
 *   reports `0` remaining (Requirements 4.4, 4.5).
 */
export function weeklyProgress(
  completed: number,
  target: number,
): { met: boolean; remaining: number } {
  return {
    met: completed >= target,
    remaining: Math.max(0, target - completed),
  };
}

/**
 * Count completed activities that fall within a given ISO week and match a
 * given sport.
 *
 * @param activities - The activity records to scan.
 * @param isoWeek - The ISO week to count within.
 * @param sport - The sport to match.
 * @returns The number of activities whose date lies in `isoWeek` and whose
 *   `sport` equals `sport`. Activities outside the week or of other sports are
 *   never counted (Requirement 4.2).
 */
export function countCompletedBySport(
  activities: ActivityRecord[],
  isoWeek: IsoWeek,
  sport: Sport,
): number {
  let count = 0;
  for (const activity of activities) {
    if (activity.sport !== sport) {
      continue;
    }
    const week = isoWeekOf(activity.date);
    if (week.year === isoWeek.year && week.week === isoWeek.week) {
      count += 1;
    }
  }
  return count;
}
