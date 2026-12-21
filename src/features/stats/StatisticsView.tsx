/**
 * Statistics view (Requirement 14).
 *
 * Composes the three required charts — weekly Session RPE Load per sport
 * (14.1), running volume and average pace over time (14.2), and max weight over
 * time for a selected exercise (14.3) — each rendered with Recharts (14.4) from
 * the pure domain aggregations.
 *
 * Activities are read once through the {@link useActivities} data-access hook,
 * which talks only to the {@link IActivityRepository} interface; this view and
 * its charts never touch Dexie (Requirement 3.3). The loaded list is passed
 * down to the stateless chart components so the repository is queried once.
 */

import { useActivities } from "../../hooks";
import { useTranslation } from "../../i18n";
import { WeeklyLoadChart } from "./WeeklyLoadChart";
import { RunningTrendChart } from "./RunningTrendChart";
import { MaxWeightChart } from "./MaxWeightChart";

/** A titled card wrapping one chart. */
function ChartCard({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: React.ReactNode;
}) {
  return (
    <section className="space-y-3 rounded-lg border border-slate-800 bg-slate-900/40 p-4">
      <div>
        <h3 className="text-lg font-semibold text-slate-100">{title}</h3>
        <p className="text-sm text-slate-400">{description}</p>
      </div>
      {children}
    </section>
  );
}

/** Panel showing training-trend charts built from logged activities. */
export function StatisticsView({ now = new Date() }: { now?: Date } = {}) {
  const { t } = useTranslation();
  const { data, loading, error } = useActivities();
  const activities = data ?? [];

  return (
    <div className="space-y-6">
      {error && (
        <p
          role="alert"
          className="rounded-md bg-rose-500/10 px-3 py-2 text-sm text-rose-300"
        >
          {t("stats.loadError")}{error.message}
        </p>
      )}

      {loading && !data ? (
        <p className="text-sm text-slate-400">{t("stats.loading")}</p>
      ) : (
        <>
          <ChartCard
            title={t("stats.weeklyLoadTitle")}
            description={t("stats.weeklyLoadDesc")}
          >
            <WeeklyLoadChart activities={activities} now={now} />
          </ChartCard>

          <ChartCard
            title={t("stats.runningTrendTitle")}
            description={t("stats.runningTrendDesc")}
          >
            <RunningTrendChart activities={activities} />
          </ChartCard>

          <ChartCard
            title={t("stats.strengthTitle")}
            description={t("stats.strengthDesc")}
          >
            <MaxWeightChart activities={activities} />
          </ChartCard>
        </>
      )}
    </div>
  );
}
