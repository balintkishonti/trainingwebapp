/**
 * Calendar-goal countdown and overdue logic (pure domain logic, no framework
 * dependencies).
 *
 * @see Requirements 5.2, 5.3
 */

import type { CalendarGoal } from "./types";

/** Milliseconds in one whole day. */
const MS_PER_DAY = 24 * 60 * 60 * 1000;

/**
 * Convert a value to the UTC midnight timestamp of its calendar day.
 *
 * Reducing both operands to day boundaries makes the countdown a whole-day
 * difference that depends only on the calendar date, so advancing the target
 * by one day changes the result by exactly 1 regardless of the time-of-day in
 * `now` (and independent of local timezone / DST).
 *
 * @param value - An ISO date string (e.g. `"2026-12-21"`) or a `Date`.
 * @returns The timestamp of 00:00:00 UTC on that calendar day.
 */
function toUtcDayStart(value: string | Date): number {
  const d = value instanceof Date ? value : new Date(value);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
}

/**
 * Whole-day countdown from `now` to a target date.
 *
 * Returns the number of whole calendar days from `now` to `targetDate`
 * (`targetDate - now`). The value is positive when the target is in the
 * future, `0` on the target day, and negative when the target has passed
 * (overdue). Advancing `targetDate` by exactly one day increases the result
 * by exactly 1.
 *
 * @param targetDate - The goal's target date as an ISO date string.
 * @param now - The reference "current" moment.
 * @returns The whole-day difference between the target date and now.
 */
export function goalCountdownDays(targetDate: string, now: Date): number {
  return Math.round((toUtcDayStart(targetDate) - toUtcDayStart(now)) / MS_PER_DAY);
}

/**
 * Whether a calendar goal is overdue.
 *
 * A goal is overdue exactly when its target date is before `now` (strictly in
 * the past, by whole-day comparison) and its status is not `"completed"`.
 *
 * @param goal - The calendar goal to evaluate.
 * @param now - The reference "current" moment.
 * @returns `true` when the target date has passed and the goal is not completed.
 */
export function isOverdue(goal: CalendarGoal, now: Date): boolean {
  return goal.status !== "completed" && goalCountdownDays(goal.targetDate, now) < 0;
}
