/**
 * Upcoming-goals ordering for the dashboard (pure domain logic, no framework
 * dependencies).
 *
 * @see Requirements 5.1
 */

import type { CalendarGoal } from "./types";

/**
 * Return the given calendar goals ordered by non-decreasing target date.
 *
 * The input array is not mutated; a sorted copy is returned. The comparison is
 * a stable total order over the ISO `targetDate` strings, so goals sharing a
 * target date keep their original relative order.
 *
 * @param goals - The calendar goals to order.
 * @returns A new array of the goals sorted by ascending `targetDate`.
 */
export function upcomingGoals(goals: CalendarGoal[]): CalendarGoal[] {
  return [...goals].sort((a, b) => {
    if (a.targetDate < b.targetDate) {
      return -1;
    }
    if (a.targetDate > b.targetDate) {
      return 1;
    }
    return 0;
  });
}
