/**
 * Shared dark-mode chart styling for the statistics view.
 *
 * Keeps Recharts colours and axis styling consistent with the app shell's
 * slate dark theme and the per-sport palette (strength = orange, running = sky,
 * other = amber/yellow), avoiding repeated literals across the chart components.
 */

/** Slate-700: grid lines and axis strokes. */
export const AXIS_COLOR = "#334155";
/** Slate-400: axis tick and legend text. */
export const TICK_COLOR = "#94a3b8";

/**
 * Per-sport bar colours for the weekly Session RPE Load chart.
 *
 * Strength is Vivid Orange (its sport colour across the app), running is sky
 * blue, and the other-sports group uses amber/yellow — kept a step toward
 * yellow so it stays visibly distinct from the redder strength orange. Emerald
 * is deliberately not a sport colour here; it is reserved for completion status
 * elsewhere.
 */
export const SPORT_COLORS: Record<string, string> = {
  strength: "#f97316", // orange-500
  running: "#38bdf8", // sky-400
  football: "#fbbf24", // amber-400
  tennis: "#facc15", // yellow-400
};

/**
 * Fallback palette for custom sports not in {@link SPORT_COLORS}.
 *
 * Deliberately avoids orange so a custom sport is never mistaken for the
 * Strength series, and skips emerald which is reserved for completion status.
 */
const FALLBACK_COLORS = [
  "#a78bfa", // violet-400
  "#2dd4bf", // teal-400
  "#22d3ee", // cyan-400
  "#e879f9", // fuchsia-400
  "#f472b6", // pink-400
];

/**
 * Pick a stable colour for a sport.
 *
 * Known sports use {@link SPORT_COLORS}; custom sports are assigned a colour
 * from {@link FALLBACK_COLORS} by their position in the provided ordering so a
 * given chart keeps consistent colours across renders.
 */
export function colorForSport(sport: string, index: number): string {
  return SPORT_COLORS[sport] ?? FALLBACK_COLORS[index % FALLBACK_COLORS.length];
}

/** Tooltip container styling matching the dark theme. */
export const TOOLTIP_STYLE = {
  backgroundColor: "#0f172a", // slate-900
  border: "1px solid #334155", // slate-700
  borderRadius: "0.5rem",
  color: "#e2e8f0", // slate-200
} as const;
