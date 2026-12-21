/**
 * Maximum logged weight over time for a selected exercise (Requirement 14.3).
 *
 * Renders a line of the per-date maximum weight for one strength exercise,
 * with a selector to choose the exercise. Both the exercise list and the
 * time series come from pure domain aggregations
 * ({@link strengthExerciseNames} and {@link maxWeightOverTime}); this component
 * only owns the selection state and the Recharts markup.
 */

import { useEffect, useMemo, useState } from "react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { ActivityRecord } from "../../domain/types";
import { maxWeightOverTime, strengthExerciseNames } from "../../domain/aggregations";
import { useTranslation } from "../../i18n";
import { AXIS_COLOR, TICK_COLOR, TOOLTIP_STYLE } from "./chartTheme";

/** Rose-400: the max-weight line (strength is the sport's Coral Rose colour). */
const WEIGHT_COLOR = "#fb7185";

const fieldClass =
  "rounded-md border border-slate-700 bg-slate-900 px-3 py-2 text-sm " +
  "text-slate-100 focus:border-indigo-500 focus:outline-none focus:ring-1 " +
  "focus:ring-indigo-500";

export interface MaxWeightChartProps {
  activities: ActivityRecord[];
}

/** Line chart of max weight over time with an exercise selector. */
export function MaxWeightChart({ activities }: MaxWeightChartProps) {
  const { t } = useTranslation();
  const exercises = useMemo(() => strengthExerciseNames(activities), [activities]);
  const [selected, setSelected] = useState<string>("");

  // Keep a valid selection: default to the first exercise and recover if the
  // current selection disappears (e.g. after data changes).
  useEffect(() => {
    if (exercises.length === 0) {
      if (selected !== "") setSelected("");
      return;
    }
    if (!exercises.includes(selected)) {
      setSelected(exercises[0]);
    }
  }, [exercises, selected]);

  const data = useMemo(
    () => (selected ? maxWeightOverTime(activities, selected) : []),
    [activities, selected],
  );

  if (exercises.length === 0) {
    return (
      <p className="rounded-md border border-dashed border-slate-700 px-3 py-8 text-center text-sm text-slate-400">
        {t("stats.strengthEmpty")}
      </p>
    );
  }

  return (
    <div className="space-y-3">
      <label className="flex flex-wrap items-center gap-2 text-sm">
        <span className="font-medium text-slate-300">{t("stats.exercise")}</span>
        <select
          value={selected}
          onChange={(event) => setSelected(event.target.value)}
          className={fieldClass}
          aria-label={t("stats.exerciseSelectAria")}
        >
          {exercises.map((name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </select>
      </label>

      {data.length === 0 ? (
        <p className="rounded-md border border-dashed border-slate-700 px-3 py-8 text-center text-sm text-slate-400">
          {t("stats.noSetsForExercise")}
        </p>
      ) : (
        <div className="h-72 w-full" data-testid="max-weight-chart">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={data} margin={{ top: 8, right: 8, bottom: 8, left: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke={AXIS_COLOR} />
              <XAxis dataKey="date" stroke={AXIS_COLOR} tick={{ fill: TICK_COLOR, fontSize: 12 }} />
              <YAxis
                stroke={AXIS_COLOR}
                tick={{ fill: TICK_COLOR, fontSize: 12 }}
                label={{ value: "kg", angle: -90, position: "insideLeft", fill: TICK_COLOR, fontSize: 12 }}
              />
              <Tooltip
                contentStyle={TOOLTIP_STYLE}
                cursor={{ stroke: AXIS_COLOR }}
                formatter={(value) => [`${value} kg`, t("stats.maxWeightName")]}
              />
              <Line
                type="monotone"
                dataKey="maxKg"
                name={t("stats.maxWeightName")}
                stroke={WEIGHT_COLOR}
                strokeWidth={2}
                dot={{ r: 3 }}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}
