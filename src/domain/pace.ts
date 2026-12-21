/**
 * Running pace computation (pure domain logic, no framework dependencies).
 *
 * @see Requirements 11.2, 11.3
 */

/**
 * Compute running pace in minutes per kilometre.
 *
 * Pace = (durationSec / 60) / distanceKm.
 *
 * @param distanceKm - Distance covered, in kilometres.
 * @param durationSec - Duration, in seconds.
 * @returns Average pace in minutes per km, or `null` when `distanceKm <= 0`
 *   (pace is unavailable; no division by zero).
 */
export function computePace(distanceKm: number, durationSec: number): number | null {
  if (distanceKm <= 0) {
    return null;
  }
  return durationSec / 60 / distanceKm;
}
