/**
 * Running volume and average pace over time (Requirement 14.2).
 *
 * Plots per-date running volume (km, bars) alongside average pace (min/km,
 * line) on a dual-axis composed chart. Both series come from the pure
 * {@link runningSeriesOverTime} aggregation; dates without a positive distance
 * have no pace point (Requirement 11.3) and are left as a gap in the pace line.
 */

import { useMemo } from "react";
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { ActivityRecord } from "../../domain/types";
import { runningSeriesOverTime } from "../../domain/aggregations";
import { useTranslation } from "../../i18n";
import { AXIS_COLOR, TICK_COLOR, TOOLTIP_STYLE } from "./chartTheme";

/** Sky-400: running volume bars (running's sport colour). */
const VOLUME_COLOR = "#38bdf8";
/** Amber-300: average pace line (a distinct secondary series, not emerald). */
const PACE_COLOR = "#fcd34d";

export interface RunningTrendChartProps {
  activities: ActivityRecord[];
}

/** Format a pace in minutes/km as `m:ss` for tooltips and ticks. */
function formatPace(paceMinPerKm: number): string {
  const totalSeconds = Math.round(paceMinPerKm * 60);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${seconds.toString().padStart(2, "0")}`;
}

/** Dual-axis chart: running volume (km) and average pace (min/km) over time. */
export function RunningTrendChart({ activities }: RunningTrendChartProps) {
  const { t } = useTranslation();
  const data = useMemo(() => runningSeriesOverTime(activities), [activities]);

  const volumeName = t("stats.runVolumeName");
  const paceName = t("stats.runPaceName");

  if (data.length === 0) {
    return (
      <p className="rounded-md border border-dashed border-slate-700 px-3 py-8 text-center text-sm text-slate-400">
        {t("stats.runningEmpty")}
      </p>
    );
  }

  return (
    <div className="h-72 w-full" data-testid="running-trend-chart">
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={data} margin={{ top: 8, right: 8, bottom: 8, left: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke={AXIS_COLOR} />
          <XAxis dataKey="date" stroke={AXIS_COLOR} tick={{ fill: TICK_COLOR, fontSize: 12 }} />
          <YAxis
            yAxisId="volume"
            stroke={VOLUME_COLOR}
            tick={{ fill: TICK_COLOR, fontSize: 12 }}
            label={{ value: "km", angle: -90, position: "insideLeft", fill: TICK_COLOR, fontSize: 12 }}
          />
          <YAxis
            yAxisId="pace"
            orientation="right"
            stroke={PACE_COLOR}
            reversed
            tick={{ fill: TICK_COLOR, fontSize: 12 }}
            tickFormatter={(value: number) => formatPace(value)}
          />
          <Tooltip
            contentStyle={TOOLTIP_STYLE}
            cursor={{ fill: "#1e293b55" }}
            formatter={(value, name) => {
              const num = typeof value === "number" ? value : Number(value);
              return name === paceName
                ? [formatPace(num), String(name)]
                : [`${num.toFixed(1)} km`, String(name)];
            }}
          />
          <Legend wrapperStyle={{ color: TICK_COLOR, fontSize: 12 }} />
          <Bar
            yAxisId="volume"
            dataKey="distanceKm"
            name={volumeName}
            fill={VOLUME_COLOR}
            barSize={24}
          />
          <Line
            yAxisId="pace"
            type="monotone"
            dataKey="paceMinPerKm"
            name={paceName}
            stroke={PACE_COLOR}
            strokeWidth={2}
            connectNulls={false}
            dot={{ r: 3 }}
          />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}
