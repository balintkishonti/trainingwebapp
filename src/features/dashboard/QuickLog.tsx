/**
 * Quick-log action bar for the dashboard.
 *
 * Four prominent buttons jump straight to the most common entry points: the
 * strength logger, the running logger, the other-sports logger, and the
 * calendar planner for scheduling a session. Navigation is delegated to the
 * parent through {@link onNavigate}, which switches the active app view.
 */

import type { NavKey } from "../../ui/navigation";
import { useTranslation } from "../../i18n";
import type { TranslationKey } from "../../i18n";

export interface QuickLogProps {
  onNavigate(key: NavKey): void;
}

interface QuickAction {
  labelKey: TranslationKey;
  target: NavKey;
  className: string;
}

const ACTIONS: readonly QuickAction[] = [
  // Bright fills (orange, sky, amber) pair with dark slate-950 text, which
  // clears WCAG AA comfortably; the purple plan button keeps white text on its
  // darker fill. Orange is the Strength sport colour (not a danger/delete red).
  {
    labelKey: "dash.quick.strength",
    target: "strength",
    className: "bg-orange-500 text-slate-950 hover:bg-orange-600",
  },
  {
    labelKey: "dash.quick.running",
    target: "running",
    className: "bg-sky-500 text-sky-950 hover:bg-sky-400",
  },
  {
    labelKey: "dash.quick.simple",
    target: "simple",
    className: "bg-amber-500 text-amber-950 hover:bg-amber-400",
  },
  {
    labelKey: "dash.quick.plan",
    target: "calendar",
    className: "bg-purple-600 text-white hover:bg-purple-700",
  },
];

/** The four quick-log buttons across the top of the dashboard. */
export function QuickLog({ onNavigate }: QuickLogProps) {
  const { t } = useTranslation();
  return (
    <section aria-label={t("dash.quickLog")}>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {ACTIONS.map((action) => (
          <button
            key={action.target}
            type="button"
            onClick={() => onNavigate(action.target)}
            className={[
              "rounded-lg px-3 py-3 text-sm font-semibold transition-colors",
              action.className,
            ].join(" ")}
          >
            {t(action.labelKey)}
          </button>
        ))}
      </div>
    </section>
  );
}
