/**
 * Action-focused dashboard home.
 *
 * Lays out, top to bottom: a quick-log action bar (jump to the loggers or the
 * planner), today's and the coming week's planned sessions with direct Start /
 * Mark-as-Completed actions, this week's KPI summary with compact weekly-goal
 * progress bars, and a two-column footer of recent activities and upcoming
 * goals. Editing weekly-goal targets lives behind a button that opens the
 * {@link WeeklyPlanner} in a modal, keeping input fields off the main page.
 */

import { useState } from "react";
import type { NavKey } from "../../ui/navigation";
import { ModalShell } from "../../ui/ModalShell";
import { useTranslation } from "../../i18n";
import { QuickLog } from "./QuickLog";
import { TodaySessions } from "./TodaySessions";
import { WeeklySummary } from "./WeeklySummary";
import { WeeklyGoalProgress } from "./WeeklyGoalProgress";
import { RecentActivities } from "./RecentActivities";
import { UpcomingGoals } from "./UpcomingGoals";
import { WeeklyPlanner } from "./WeeklyPlanner";

export interface DashboardViewProps {
  onNavigate(key: NavKey): void;
}

/** The dashboard home page. */
export function DashboardView({ onNavigate }: DashboardViewProps) {
  const [editingGoals, setEditingGoals] = useState(false);
  const { t } = useTranslation();

  return (
    <div className="space-y-8">
      <QuickLog onNavigate={onNavigate} />

      <TodaySessions />

      <section className="space-y-4">
        <WeeklySummary />
        <div className="rounded-lg border border-slate-800 bg-slate-900/40 p-4">
          <WeeklyGoalProgress onEdit={() => setEditingGoals(true)} />
        </div>
      </section>

      <div className="grid gap-8 lg:grid-cols-2">
        <RecentActivities />
        <UpcomingGoals />
      </div>

      {editingGoals && (
        <ModalShell
          title={t("planner.editTitle")}
          onClose={() => setEditingGoals(false)}
          wide
        >
          <WeeklyPlanner />
        </ModalShell>
      )}
    </div>
  );
}
