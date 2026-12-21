/**
 * Weekly Session RPE Load per sport (Requirement 14.1).
 *
 * Renders a stacked bar chart of Session RPE Load over the most recent ISO
 * weeks, broken down per sport. Each week's per-sport totals come from the pure
 * {@link weeklyLoadBySport} aggregation; this component only shapes those
 * totals for Recharts and never recomputes load itself.
 */

import { useMemo } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { ActivityRecord } from "../../domain/types";
import { weeklyLoadBySport } from "../../domain/aggregations";
import { formatIsoWeek, isoWeekOf } from "../../domain/dates";
import { useTranslation } from "../../i18n";
import { sportLabel } from "../../i18n/sport";
import { AXIS_COLOR, TICK_COLOR, TOOLTIP_STYLE, colorForSport } from "./chartTheme";

/** Number of trailing ISO weeks to chart. */
const WEEKS_TO_SHOW = 8;

/** One day in milliseconds. */
const MS_PER_DAY = 86_400_000;

export interface WeeklyLoadChartProps {
  activities: ActivityRecord[];
  /** Reference "now"; defaults to the current date. */
  now?: Date;
}

/**
 * Stacked bar chart of weekly Session RPE Load, one stack segment per sport.
 */
export function WeeklyLoadChart({ activities, now = new Date() }: WeeklyLoadChartProps) {
  const { t } = useTranslation();
  const { rows, sports } = useMemo(() => {
    // The last WEEKS_TO_SHOW ISO weeks, oldest first.
    const weeks = Array.from({ length: WEEKS_TO_SHOW }, (_, i) => {
      const offset = WEEKS_TO_SHOW - 1 - i;
      const anchor = new Date(now.getTime() - offset * 7 * MS_PER_DAY);
      return isoWeekOf(anchor);
    });

    const sportSet = new Set<string>();
    const rows = weeks.map((week) => {
      const bySport = weeklyLoadBySport(activities, week);
      for (const sport of Object.keys(bySport)) {
        sportSet.add(sport);
      }
      return { week: formatIsoWeek(week), ...bySport };
    });

    return { rows, sports: [...sportSet].sort() };
  }, [activities, now]);

  if (sports.length === 0) {
    return (
      <p className="rounded-md border border-dashed border-slate-700 px-3 py-8 text-center text-sm text-slate-400">
        {t("stats.weeklyLoadEmpty", { n: WEEKS_TO_SHOW })}
      </p>
    );
  }

  return (
    <div className="h-72 w-full" data-testid="weekly-load-chart">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={rows} margin={{ top: 8, right: 8, bottom: 8, left: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke={AXIS_COLOR} />
          <XAxis dataKey="week" stroke={AXIS_COLOR} tick={{ fill: TICK_COLOR, fontSize: 12 }} />
          <YAxis stroke={AXIS_COLOR} tick={{ fill: TICK_COLOR, fontSize: 12 }} />
          <Tooltip contentStyle={TOOLTIP_STYLE} cursor={{ fill: "#1e293b55" }} />
          <Legend wrapperStyle={{ color: TICK_COLOR, fontSize: 12 }} />
          {sports.map((sport, index) => (
            <Bar
              key={sport}
              dataKey={sport}
              stackId="load"
              name={sportLabel(t, sport)}
              fill={colorForSport(sport, index)}
            />
          ))}
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
