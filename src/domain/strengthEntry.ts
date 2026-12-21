/**
 * Compact strength entry expansion (pure domain logic, no framework deps).
 *
 * The strength logger defaults to a compact per-exercise row — one set count,
 * one rep count, one weight — instead of listing every set. On save, a compact
 * entry must become the same `{ weightKg, reps }[]` array the rest of the app
 * already relies on (the Dexie schema, the calendar, the weekly summaries, and
 * the statistics all read `payload.exercises[].sets`). This module performs
 * that expansion so the compact UI stays fully backward-compatible: a compact
 * exercise of `3 × 10 @ 60 kg` expands to three identical sets, giving exactly
 * the same total volume and set count the per-set form would have produced.
 */

import type { ExerciseLog, SetEntry } from "./types";

/** A compact exercise entry: one set count, one rep count, one weight. */
export interface CompactExerciseEntry {
  exercise: string;
  setsCount: number;
  reps: number;
  weightKg: number;
}

/**
 * Expand a compact entry into an array of identical sets.
 *
 * Produces `setsCount` copies of `{ weightKg, reps }`. A non-positive or
 * non-finite `setsCount` yields an empty array. Negative weights or reps are
 * clamped to zero so a stray value can't produce nonsensical totals; the count
 * is truncated to a whole number.
 *
 * @param entry - The compact exercise entry.
 * @returns The expanded sets, length `max(0, trunc(setsCount))`.
 */
export function expandCompactEntry(entry: CompactExerciseEntry): SetEntry[] {
  const count = Number.isFinite(entry.setsCount)
    ? Math.max(0, Math.trunc(entry.setsCount))
    : 0;
  const weightKg = Number.isFinite(entry.weightKg) ? Math.max(0, entry.weightKg) : 0;
  const reps = Number.isFinite(entry.reps) ? Math.max(0, entry.reps) : 0;
  return Array.from({ length: count }, () => ({ weightKg, reps }));
}

/**
 * Build a logged exercise from a compact entry, or `null` when it is empty.
 *
 * Returns `null` when the exercise name is blank or the expansion yields no
 * sets, so callers can drop incomplete rows the same way the per-set path does.
 *
 * @param entry - The compact exercise entry.
 * @returns An {@link ExerciseLog}, or `null` when there is nothing to log.
 */
export function compactEntryToLog(entry: CompactExerciseEntry): ExerciseLog | null {
  const name = entry.exercise.trim();
  if (name === "") return null;
  const sets = expandCompactEntry(entry);
  if (sets.length === 0) return null;
  return { exercise: name, sets };
}

/**
 * Summarize an exercise's sets as a compact `setsCount × reps @ weight` view.
 *
 * Used to show the previous session as a single line (e.g. `3 × 10 @ 60 kg`)
 * and to seed the compact fields from the last workout. When the sets are not
 * uniform, the representative rep/weight is taken from the heaviest set (the
 * best set), which matches the single value a compact row can hold while still
 * reflecting the top of the session.
 *
 * @param sets - The logged sets to summarize.
 * @returns `{ setsCount, reps, weightKg }`, or `null` when there are no sets.
 */
export function summarizeSets(
  sets: SetEntry[],
): { setsCount: number; reps: number; weightKg: number } | null {
  if (sets.length === 0) return null;
  let best = sets[0];
  for (const set of sets) {
    if (
      set.weightKg > best.weightKg ||
      (set.weightKg === best.weightKg && set.reps > best.reps)
    ) {
      best = set;
    }
  }
  return { setsCount: sets.length, reps: best.reps, weightKg: best.weightKg };
}

/**
 * Whether every set in the list is identical (same weight and reps).
 *
 * A uniform set list round-trips losslessly through the compact view, so the
 * logger can safely open such an exercise in compact mode; a non-uniform list
 * (e.g. a pyramid) should open in per-set mode to preserve each set.
 *
 * @param sets - The logged sets to check.
 * @returns `true` when the list has at most one set or all sets are equal.
 */
export function setsAreUniform(sets: SetEntry[]): boolean {
  if (sets.length <= 1) return true;
  const [first] = sets;
  return sets.every((s) => s.weightKg === first.weightKg && s.reps === first.reps);
}
