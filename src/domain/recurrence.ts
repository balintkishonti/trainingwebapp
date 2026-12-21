/**
 * Recurring planned-session expansion (pure domain logic, no framework deps).
 *
 * A planned session created in the calendar can repeat weekly on the same
 * weekday. Given a base session's fields and a repeat count, this module
 * produces one {@link RecurringSessionInput} per occurrence: the first on the
 * base date, then one every 7 days. Every occurrence copies the sport, time,
 * participants, planned exercises, and (for strength) the chosen template so
 * each generated session is an independent record that can later be edited,
 * completed, or deleted on its own.
 *
 * All date math is done in UTC so occurrences never drift across a timezone
 * boundary, matching the rest of the date utilities in {@link file://./dates.ts}.
 */

import type { PlannedExercise, Sport, UserRef } from "./types";
import { normalizeDateKey, toIsoDateKey } from "./dates";

/** Smallest allowed weekly repeat count (one occurrence = no repeat). */
export const MIN_REPEAT_WEEKS = 1;

/** Largest allowed weekly repeat count. */
export const MAX_REPEAT_WEEKS = 8;

/**
 * The shared fields every generated occurrence carries over from the base
 * planned session. These mirror {@link NewPlannedSession} minus the date, which
 * the expansion assigns per occurrence.
 */
export interface RecurrenceBase {
  time: string;
  sport: Sport;
  participants: UserRef[];
  plannedExercises?: PlannedExercise[];
  templateId?: string;
  templateName?: string;
}

/** One generated occurrence: the base fields plus its own ISO date. */
export interface RecurringSessionInput extends RecurrenceBase {
  /** ISO date (YYYY-MM-DD) of this occurrence. */
  date: string;
}

/** Clamp a repeat count into the allowed `[MIN, MAX]` range. */
function clampRepeatWeeks(weeks: number): number {
  if (!Number.isFinite(weeks)) return MIN_REPEAT_WEEKS;
  const n = Math.trunc(weeks);
  if (n < MIN_REPEAT_WEEKS) return MIN_REPEAT_WEEKS;
  if (n > MAX_REPEAT_WEEKS) return MAX_REPEAT_WEEKS;
  return n;
}

/**
 * Add `weeks` whole weeks (7-day steps) to an ISO date key, in UTC.
 *
 * @param isoDate - A `YYYY-MM-DD` date key.
 * @param weeks - Number of weeks to add (may be 0).
 * @returns The resulting `YYYY-MM-DD` date key, or the input unchanged when it
 *   is not a parseable calendar date.
 */
export function addWeeks(isoDate: string, weeks: number): string {
  const key = normalizeDateKey(isoDate);
  const parsed = new Date(`${key}T00:00:00.000Z`);
  if (Number.isNaN(parsed.getTime())) {
    return isoDate;
  }
  parsed.setUTCDate(parsed.getUTCDate() + weeks * 7);
  return toIsoDateKey(parsed);
}

/**
 * Expand a base planned session into one occurrence per repeat week.
 *
 * The first occurrence falls on `baseDate`; each subsequent occurrence is 7
 * days later (same weekday) until `repeatWeeks` occurrences exist. The repeat
 * count is clamped to `[MIN_REPEAT_WEEKS, MAX_REPEAT_WEEKS]`, so a count of 1
 * (or anything below the minimum) yields exactly the single base occurrence and
 * values above the maximum are capped. Each occurrence copies the base fields
 * (deep-copying participants and planned exercises) so no two generated inputs
 * share mutable state.
 *
 * @param baseDate - ISO date of the first occurrence.
 * @param base - The shared session fields carried onto every occurrence.
 * @param repeatWeeks - Total number of weekly occurrences to produce.
 * @returns One {@link RecurringSessionInput} per occurrence, date-ascending.
 */
export function expandRecurringSessions(
  baseDate: string,
  base: RecurrenceBase,
  repeatWeeks: number,
): RecurringSessionInput[] {
  const count = clampRepeatWeeks(repeatWeeks);
  const occurrences: RecurringSessionInput[] = [];
  for (let week = 0; week < count; week += 1) {
    occurrences.push({
      date: addWeeks(baseDate, week),
      time: base.time,
      sport: base.sport,
      participants: base.participants.map((p) => ({ ...p })),
      ...(base.plannedExercises
        ? { plannedExercises: base.plannedExercises.map((ex) => ({ ...ex })) }
        : {}),
      ...(base.templateId ? { templateId: base.templateId } : {}),
      ...(base.templateName ? { templateName: base.templateName } : {}),
    });
  }
  return occurrences;
}
