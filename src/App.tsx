import { useState } from "react";
import { AppShell } from "./ui/AppShell";
import { type NavKey } from "./ui/navigation";
import { useTranslation } from "./i18n";
import { StrengthLogger, WorkoutTemplateManager } from "./features/strength";
import { RunningLogger } from "./features/running";
import { SimpleSportsLogger } from "./features/simple";
import { PlannedSessionManager } from "./features/planner";
import { CalendarView, CalendarGoalsManager } from "./features/calendar";
import { DashboardView } from "./features/dashboard";
import { StatisticsView } from "./features/stats";
import { SettingsView } from "./features/settings";

const HEADING_KEYS = {
  dashboard: "nav.dashboard",
  calendar: "nav.calendar",
  strength: "nav.strength",
  running: "nav.running",
  simple: "nav.simple",
  stats: "nav.stats",
  settings: "nav.settings",
} as const;

export default function App() {
  const [active, setActive] = useState<NavKey>("dashboard");
  const { t } = useTranslation();

  return (
    <AppShell active={active} onNavigate={setActive}>
      <section aria-labelledby="view-heading" className="space-y-4">
        <h2 id="view-heading" className="text-2xl font-semibold text-slate-100">
          {t(HEADING_KEYS[active])}
        </h2>
        {active === "dashboard" ? (
          <DashboardView onNavigate={setActive} />
        ) : active === "calendar" ? (
          <div className="space-y-8">
            <CalendarView />
            <PlannedSessionManager />
            <CalendarGoalsManager />
          </div>
        ) : active === "strength" ? (
          <div className="space-y-10">
            <StrengthLogger />
            <WorkoutTemplateManager />
          </div>
        ) : active === "running" ? (
          <RunningLogger />
        ) : active === "simple" ? (
          <SimpleSportsLogger />
        ) : active === "stats" ? (
          <StatisticsView />
        ) : active === "settings" ? (
          <SettingsView />
        ) : (
          <p className="text-slate-400">
            This area is scaffolded. Features arrive in later tasks.
          </p>
        )}
      </section>
    </AppShell>
  );
}
