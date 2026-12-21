import { useState } from "react";
import { AppShell } from "./ui/AppShell";
import { NAV_ITEMS, type NavKey } from "./ui/navigation";
import { StrengthLogger } from "./features/strength";
import { RunningLogger } from "./features/running";
import { SimpleSportsLogger } from "./features/simple";
import { PlannedSessionManager } from "./features/planner";
import { CalendarView, CalendarGoalsManager } from "./features/calendar";
import { WeeklyPlanner, UpcomingGoals, WeeklySummary } from "./features/dashboard";
import { StatisticsView } from "./features/stats";
import { SettingsView } from "./features/settings";

export default function App() {
  const [active, setActive] = useState<NavKey>("dashboard");
  const activeItem = NAV_ITEMS.find((item) => item.key === active) ?? NAV_ITEMS[0];

  return (
    <AppShell active={active} onNavigate={setActive}>
      <section aria-labelledby="view-heading" className="space-y-4">
        <h2 id="view-heading" className="text-2xl font-semibold text-slate-100">
          {activeItem.label}
        </h2>
        {active === "dashboard" ? (
          <div className="space-y-8">
            <WeeklyPlanner />
            <WeeklySummary />
            <UpcomingGoals />
          </div>
        ) : active === "calendar" ? (
          <div className="space-y-8">
            <CalendarView />
            <PlannedSessionManager />
            <CalendarGoalsManager />
          </div>
        ) : active === "strength" ? (
          <StrengthLogger />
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
