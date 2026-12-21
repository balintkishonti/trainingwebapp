/**
 * Session RPE Load — a single training-load metric.
 *
 * Framework-free pure logic: no React or IndexedDB dependencies. Shared by the
 * UI, statistics, and the domain property tests.
 */

/**
 * Compute the Session RPE Load for an activity: duration in minutes multiplied
 * by RPE (Rate of Perceived Exertion, 1..10).
 *
 * When no RPE was recorded (`null` or `undefined`), the load is treated as 0.
 *
 * @param durationMin Duration of the session in minutes.
 * @param rpe RPE in 1..10, or `null`/`undefined` when not recorded.
 * @returns `durationMin * rpe`, or 0 when `rpe` is `null`/`undefined`.
 */
export function sessionRpeLoad(
  durationMin: number,
  rpe: number | null | undefined,
): number {
  if (rpe == null) return 0;
  return durationMin * rpe;
}
