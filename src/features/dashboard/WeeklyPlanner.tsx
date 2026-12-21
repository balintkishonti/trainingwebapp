/**
 * Dashboard weekly planner.
 *
 * Lets the user set a per-sport session target for the current ISO week and
 * shows, for each sport, how many sessions are completed versus the target,
 * whether the target is met, and how many sessions remain
 * (Requirements 4.1–4.5).
 *
 * Targets for one ISO week are persisted as a single {@link WeeklyGoal} record
 * whose `targetsBySport` maps each sport to its target count. All reads and
 * writes go through the {@link useWeeklyGoals} and {@link useActivities}
 * data-access hooks, so the component never touches Dexie directly
 * (Requirement 3.3). Completed counts come from the pure domain function
 * {@link countCompletedBySport} and progress from {@link weeklyProgress}.
 */

import { useMemo, useState } from "react";
import type { Sport, WeeklyGoal } from "../../domain/types";
import { formatIsoWeek, isoWeekOf } from "../../domain/dates";
import {
  countCompletedBySport,
  weeklyProgress,
} from "../../domain/weeklyProgress";
import { useActivities, useWeeklyGoals } from "../../hooks";
import { useTranslation } from "../../i18n";
import type { TranslationKey } from "../../i18n";
import { sportLabel } from "../../i18n/sport";

/** Sports offered as presets when adding a new weekly target. */
const PRESET_SPORTS: ReadonlyArray<{ value: string; labelKey: TranslationKey }> = [
  { value: "strength", labelKey: "sport.strength" },
  { value: "running", labelKey: "sport.running" },
  { value: "football", labelKey: "sport.football" },
  { value: "tennis", labelKey: "sport.tennis" },
];

const fieldClass =
  "rounded-md border border-slate-700 bg-slate-900 px-3 py-2 text-sm " +
  "text-slate-100 placeholder:text-slate-500 focus:border-emerald-500 " +
  "focus:outline-none focus:ring-1 focus:ring-emerald-500";

/** Parse a non-negative integer target from an input string, else null. */
function parseTarget(value: string): number | null {
  const trimmed = value.trim();
  if (trimmed === "") {
    return null;
  }
  const n = Number(trimmed);
  if (!Number.isFinite(n) || n < 0 || !Number.isInteger(n)) {
    return null;
  }
  return n;
}

export interface WeeklyPlannerProps {
  /** Reference date whose ISO week the planner shows; defaults to now. */
  now?: Date;
}

/**
 * The weekly-planner panel: set per-sport targets and track progress against
 * them for the current ISO week.
 */
export function WeeklyPlanner({ now }: WeeklyPlannerProps) {
  const { t } = useTranslation();
  const referenceDate = now ?? new Date();
  const isoWeek = useMemo(() => isoWeekOf(referenceDate), [referenceDate]);
  const isoWeekKey = useMemo(() => formatIsoWeek(isoWeek), [isoWeek]);

  const goals = useWeeklyGoals({ isoWeek: isoWeekKey });
  const activities = useActivities();

  const [newSportChoice, setNewSportChoice] = useState("strength");
  const [customSport, setCustomSport] = useState("");
  const [newTarget, setNewTarget] = useState("3");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // A week holds a single WeeklyGoal record; use the first one if present.
  const weeklyGoal: WeeklyGoal | undefined = goals.data?.[0];
  const targetsBySport = weeklyGoal?.targetsBySport ?? {};

  const activityRecords = activities.data ?? [];

  const rows = useMemo(() => {
    const sports = Object.keys(targetsBySport).sort((a, b) =>
      sportLabel(t, a).localeCompare(sportLabel(t, b)),
    );
    return sports.map((sport) => {
      const target = targetsBySport[sport] ?? 0;
      const completed = countCompletedBySport(activityRecords, isoWeek, sport);
      const { met, remaining } = weeklyProgress(completed, target);
      return { sport, target, completed, met, remaining };
    });
  }, [targetsBySport, activityRecords, isoWeek, t]);

  const isCustom = newSportChoice === "__custom__";
  const resolvedNewSport: Sport = isCustom
    ? customSport.trim()
    : newSportChoice;

  /**
   * Persist an updated target map for this week, creating the week's record on
   * first use and updating it thereafter.
   */
  async function saveTargets(nextTargets: Record<Sport, number>) {
    setError(null);
    setBusy(true);
    try {
      if (weeklyGoal) {
        await goals.update(weeklyGoal.id, { targetsBySport: nextTargets });
      } else {
        await goals.create({ isoWeek: isoWeekKey, targetsBySport: nextTargets });
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t("planner.errSave"));
    } finally {
      setBusy(false);
    }
  }

  async function handleAddTarget(event: React.FormEvent) {
    event.preventDefault();
    setError(null);

    if (resolvedNewSport === "") {
      setError(t("planner.errSport"));
      return;
    }
    const target = parseTarget(newTarget);
    if (target === null) {
      setError(t("planner.errWhole"));
      return;
    }

    await saveTargets({ ...targetsBySport, [resolvedNewSport]: target });
    setCustomSport("");
    setNewTarget("3");
  }

  async function handleRemove(sport: Sport) {
    const next = { ...targetsBySport };
    delete next[sport];
    await saveTargets(next);
  }

  async function handleTargetChange(sport: Sport, value: string) {
    const target = parseTarget(value);
    if (target === null) {
      return;
    }
    await saveTargets({ ...targetsBySport, [sport]: target });
  }

  const loading = goals.loading || activities.loading;

  return (
    <section
      aria-label={t("planner.title")}
      className="space-y-5 rounded-lg border border-slate-800 bg-slate-900/40 p-5"
    >
      <header className="flex items-baseline justify-between gap-3">
        <h3 className="text-lg font-semibold text-slate-100">
          {t("planner.title")}
        </h3>
        <span className="text-sm text-slate-400">{isoWeekKey}</span>
      </header>

      {loading && rows.length === 0 ? (
        <p className="text-sm text-slate-400">{t("planner.loading")}</p>
      ) : rows.length === 0 ? (
        <p className="text-sm text-slate-400">{t("planner.empty")}</p>
      ) : (
        <ul className="space-y-3">
          {rows.map((row) => (
            <li
              key={row.sport}
              className="flex flex-wrap items-center gap-3 rounded-md border border-slate-800 bg-slate-900/60 px-4 py-3"
            >
              <span className="min-w-24 font-medium text-slate-100">
                {sportLabel(t, row.sport)}
              </span>

              <label className="flex items-center gap-2 text-sm text-slate-300">
                <span>{t("planner.target")}</span>
                <input
                  type="number"
                  inputMode="numeric"
                  min={0}
                  value={row.target}
                  disabled={busy}
                  onChange={(e) => handleTargetChange(row.sport, e.target.value)}
                  className={`w-16 ${fieldClass}`}
                  aria-label={t("planner.weeklyTargetAria", {
                    sport: sportLabel(t, row.sport),
                  })}
                />
              </label>

              <span
                className="text-sm text-slate-300"
                aria-label={t("planner.completedVsTargetAria", {
                  sport: sportLabel(t, row.sport),
                })}
              >
                {row.completed} / {row.target}
                {t("planner.doneSuffix")}
              </span>

              {row.met ? (
                <span
                  className="rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-xs font-semibold text-emerald-300"
                  data-testid={`met-${row.sport}`}
                >
                  {t("planner.met")}
                </span>
              ) : (
                <span
                  className="rounded-full bg-slate-700/60 px-2.5 py-0.5 text-xs font-medium text-slate-300"
                  data-testid={`remaining-${row.sport}`}
                >
                  {row.remaining}
                  {t("planner.toGoSuffix")}
                </span>
              )}

              <button
                type="button"
                onClick={() => handleRemove(row.sport)}
                disabled={busy}
                className="ml-auto rounded-md border border-slate-700 px-2.5 py-1 text-xs text-slate-300 transition-colors hover:border-rose-500 hover:text-rose-300 disabled:cursor-not-allowed disabled:opacity-50"
                aria-label={t("planner.removeTargetAria", {
                  sport: sportLabel(t, row.sport),
                })}
              >
                {t("planner.remove")}
              </button>
            </li>
          ))}
        </ul>
      )}

      <form
        onSubmit={handleAddTarget}
        aria-label={t("planner.addWeeklyTarget")}
        className="flex flex-wrap items-end gap-3 border-t border-slate-800 pt-4"
      >
        <label className="space-y-1 text-sm">
          <span className="font-medium text-slate-300">{t("planner.sport")}</span>
          <select
            value={newSportChoice}
            onChange={(e) => setNewSportChoice(e.target.value)}
            className={`block ${fieldClass}`}
            aria-label={t("planner.newTargetSport")}
          >
            {PRESET_SPORTS.map((option) => (
              <option key={option.value} value={option.value}>
                {t(option.labelKey)}
              </option>
            ))}
            <option value="__custom__">{t("planner.customSport")}</option>
          </select>
        </label>

        {isCustom && (
          <label className="space-y-1 text-sm">
            <span className="font-medium text-slate-300">
              {t("planner.customSport2")}
            </span>
            <input
              type="text"
              value={customSport}
              onChange={(e) => setCustomSport(e.target.value)}
              placeholder={t("planner.customSportPlaceholder")}
              className={`block ${fieldClass}`}
              aria-label={t("planner.customSportName")}
            />
          </label>
        )}

        <label className="space-y-1 text-sm">
          <span className="font-medium text-slate-300">
            {t("planner.targetSessions")}
          </span>
          <input
            type="number"
            inputMode="numeric"
            min={0}
            value={newTarget}
            onChange={(e) => setNewTarget(e.target.value)}
            className={`block w-28 ${fieldClass}`}
            aria-label={t("planner.newTargetSessions")}
          />
        </label>

        <button
          type="submit"
          disabled={busy}
          className="rounded-md bg-emerald-500 px-4 py-2 text-sm font-semibold text-slate-950 transition-colors hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {busy ? t("action.saving") : t("planner.setTarget")}
        </button>
      </form>

      {error && (
        <p role="alert" className="text-sm text-rose-400">
          {error}
        </p>
      )}
    </section>
  );
}
