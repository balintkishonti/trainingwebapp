/**
 * Shared date utilities: ISO-week helpers and Monday-first calendar grids
 * (pure domain logic, no framework dependencies).
 *
 * All computation is done in UTC so results never drift with the host's local
 * timezone. This module is the single source of truth for ISO-week membership;
 * other domain modules (e.g. `weeklyProgress.ts`) import {@link isoWeekOf} from
 * here rather than carrying their own copy.
 *
 * @see Requirements 6.1, 6.2, 8.4
 */

import type { IsoWeek } from "./types";

/** Milliseconds in one day. */
const MS_PER_DAY = 86_400_000;

/**
 * A calendar-placeable item. The only field the date utilities need is `date`,
 * an ISO date string (e.g. "2026-03-14"). `ActivityRecord`, `PlannedSession`
 * (both have `date`) and `CalendarGoal` (via its `targetDate`, mapped onto
 * `date`) all satisfy this shape, which keeps {@link bucketByDate} usable for
 * every calendar item type without coupling to a concrete record.
 */
export interface CalendarItem {
  /** ISO date string; only the calendar-date part is significant. */
  date: string;
}

/**
 * Normalize a `Date` to UTC midnight of its calendar day.
 *
 * @param date - Any date.
 * @returns A new `Date` at 00:00:00.000 UTC on the same calendar day.
 */
function toUtcMidnight(date: Date): Date {
  return new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()),
  );
}

/**
 * The ISO weekday for a date: Monday = 1 ... Sunday = 7 (UTC).
 *
 * @param date - Any date.
 * @returns The ISO weekday number in the range 1..7.
 */
function isoWeekday(date: Date): number {
  const day = date.getUTCDay();
  return day === 0 ? 7 : day;
}

/**
 * Format a `Date` as an ISO date key, e.g. "2026-03-14" (UTC calendar day).
 *
 * @param date - Any date.
 * @returns The `YYYY-MM-DD` representation of the date's UTC calendar day.
 */
export function toIsoDateKey(date: Date): string {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  const day = String(date.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/** Matches a leading `YYYY-MM-DD` calendar-date part. */
const ISO_DATE_PREFIX = /^(\d{4})-(\d{2})-(\d{2})/;

/**
 * Normalize any calendar-item date value to a plain `YYYY-MM-DD` key.
 *
 * Calendar items store their date either as a plain date (`"2026-03-14"`, from
 * a `<input type="date">`) or, in some sources, as a fuller timestamp with a
 * `T` time part and possibly a timezone offset (`"2026-03-14T00:00:00.000Z"`).
 * Both must land in the same grid cell. Parsing such a string through
 * `new Date(...)` and reading it back with UTC getters can shift the day across
 * a timezone boundary, dropping planned sessions and goals out of their cell.
 * This helper takes the leading calendar-date characters verbatim, so the
 * stored day is preserved with no timezone arithmetic. A value without a
 * leading `YYYY-MM-DD` falls back to the `Date`-based key.
 *
 * @param date - An ISO date or timestamp string.
 * @returns The `YYYY-MM-DD` key the value belongs to.
 */
export function normalizeDateKey(date: string): string {
  const match = ISO_DATE_PREFIX.exec(date);
  if (match) {
    return `${match[1]}-${match[2]}-${match[3]}`;
  }
  const parsed = new Date(date);
  return Number.isNaN(parsed.getTime()) ? date : toIsoDateKey(parsed);
}

/**
 * Return the Monday that starts the ISO week containing the given date.
 *
 * @param date - Any date.
 * @returns A new UTC-midnight `Date` for the Monday of that date's week.
 */
export function startOfIsoWeek(date: Date): Date {
  const d = toUtcMidnight(date);
  d.setUTCDate(d.getUTCDate() - (isoWeekday(d) - 1));
  return d;
}

/**
 * Compute the ISO-8601 week (Monday-first) that a given date belongs to.
 *
 * Accepts either an ISO date string or a `Date`. The returned `year` is the ISO
 * week-numbering year, which can differ from the calendar year near year
 * boundaries (e.g. 2026-01-01 may belong to week 53 of 2025).
 *
 * @param date - An ISO date string or a `Date`.
 * @returns The `{ year, week }` ISO week the date falls in.
 */
export function isoWeekOf(date: string | Date): IsoWeek {
  const parsed = typeof date === "string" ? new Date(date) : date;
  const d = toUtcMidnight(parsed);
  // Shift to the Thursday of the current ISO week; the ISO week-numbering year
  // is the calendar year of that Thursday.
  d.setUTCDate(d.getUTCDate() + 4 - isoWeekday(d));
  const year = d.getUTCFullYear();
  const yearStart = new Date(Date.UTC(year, 0, 1));
  const week = Math.ceil(((d.getTime() - yearStart.getTime()) / MS_PER_DAY + 1) / 7);
  return { year, week };
}

/**
 * Format a structured {@link IsoWeek} as the persisted "YYYY-Www" key.
 *
 * The week number is zero-padded to two digits so keys sort lexicographically
 * in chronological order within a year (e.g. "2026-W05", "2026-W51"). This is
 * the string form stored on {@link WeeklyGoal.isoWeek}.
 *
 * @param isoWeek - A structured ISO week `{ year, week }`.
 * @returns The "YYYY-Www" key, e.g. `"2026-W51"`.
 */
export function formatIsoWeek(isoWeek: IsoWeek): string {
  return `${isoWeek.year}-W${String(isoWeek.week).padStart(2, "0")}`;
}

/**
 * Build a Monday-first calendar grid covering an entire month.
 *
 * The grid is a list of week rows, each row exactly 7 contiguous dates whose
 * first cell is a Monday. The first row starts on the Monday on or before the
 * first of the month, and the last row ends on the Sunday on or after the last
 * of the month, so leading/trailing cells spill into the adjacent months.
 * Every day of the requested month appears exactly once.
 *
 * @param year - The calendar year.
 * @param month - The 0-based month index (0 = January ... 11 = December).
 * @returns Rows of 7 UTC-midnight `Date`s, Monday-first, covering the month.
 */
export function monthGrid(year: number, month: number): Date[][] {
  const firstOfMonth = new Date(Date.UTC(year, month, 1));
  const lastOfMonth = new Date(Date.UTC(year, month + 1, 0));

  const gridStart = startOfIsoWeek(firstOfMonth);
  // Last cell: the Sunday on or after the last day of the month.
  const gridEnd = startOfIsoWeek(lastOfMonth);
  gridEnd.setUTCDate(gridEnd.getUTCDate() + 6);

  const rows: Date[][] = [];
  const cursor = new Date(gridStart.getTime());
  while (cursor.getTime() <= gridEnd.getTime()) {
    const row: Date[] = [];
    for (let i = 0; i < 7; i += 1) {
      row.push(new Date(cursor.getTime()));
      cursor.setUTCDate(cursor.getUTCDate() + 1);
    }
    rows.push(row);
  }
  return rows;
}

/**
 * Build a single Monday-first week of 7 dates containing the anchor date.
 *
 * @param anchor - Any date within the desired week.
 * @returns 7 UTC-midnight `Date`s from Monday to Sunday of the anchor's week.
 */
export function weekGrid(anchor: Date): Date[] {
  const start = startOfIsoWeek(anchor);
  const week: Date[] = [];
  for (let i = 0; i < 7; i += 1) {
    const d = new Date(start.getTime());
    d.setUTCDate(d.getUTCDate() + i);
    week.push(d);
  }
  return week;
}

/**
 * Group calendar items by their ISO date key.
 *
 * Each item is placed under a key equal to the ISO date of its own `date`
 * field (normalized to a `YYYY-MM-DD` UTC key, so differing time components on
 * the same day collapse to one bucket). The multiset union of all buckets
 * equals the input: no item is dropped or duplicated, and items are kept in
 * their original relative order within each bucket.
 *
 * @param items - The calendar items to group.
 * @returns A map from ISO date key to the items falling on that date.
 */
export function bucketByDate<T extends CalendarItem>(items: T[]): Map<string, T[]> {
  const buckets = new Map<string, T[]>();
  for (const item of items) {
    const key = normalizeDateKey(item.date);
    const bucket = buckets.get(key);
    if (bucket) {
      bucket.push(item);
    } else {
      buckets.set(key, [item]);
    }
  }
  return buckets;
}
