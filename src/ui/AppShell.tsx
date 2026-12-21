import type { ReactNode } from "react";
import { BOTTOM_NAV_ITEMS, NAV_ITEMS, type NavKey } from "./navigation";
import { useTranslation } from "../i18n";

interface AppShellProps {
  active: NavKey;
  onNavigate: (key: NavKey) => void;
  children: ReactNode;
}

/** Dictionary key for each nav item's label. */
const NAV_LABEL_KEYS = {
  dashboard: "nav.dashboard",
  calendar: "nav.calendar",
  strength: "nav.strength",
  running: "nav.running",
  simple: "nav.simple",
  stats: "nav.stats",
  settings: "nav.settings",
} as const;

/** A compact one-click EN | HU language switcher. */
function LanguageToggle() {
  const { language, toggleLanguage, t } = useTranslation();
  return (
    <button
      type="button"
      onClick={toggleLanguage}
      aria-label={t("shell.language")}
      title={t("shell.language")}
      className="shrink-0 rounded-md border border-slate-700 px-2 py-1 text-xs font-semibold text-slate-300 transition-colors hover:bg-slate-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
    >
      <span className={language === "en" ? "text-indigo-400" : "text-slate-500"}>
        EN
      </span>
      <span className="mx-1 text-slate-600">|</span>
      <span className={language === "hu" ? "text-indigo-400" : "text-slate-500"}>
        HU
      </span>
    </button>
  );
}

/**
 * Base dark-theme layout: a header, a primary navigation bar, and a main
 * content region. Rendered entirely from locally bundled assets so it loads
 * offline (Requirements 1.1, 1.3).
 */
export function AppShell({ active, onNavigate, children }: AppShellProps) {
  const { t } = useTranslation();
  return (
    <div className="flex min-h-full flex-col bg-slate-950 text-slate-100">
      <header className="border-b border-slate-800 bg-slate-900/60">
        <div className="mx-auto flex max-w-5xl items-center gap-3 px-4 py-4">
          <span
            aria-hidden="true"
            className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-500/20 text-indigo-400"
          >
            ●
          </span>
          <h1 className="text-lg font-bold tracking-tight">
            {t("shell.appTitle")}
          </h1>
        </div>
        <nav
          aria-label={t("nav.primary")}
          className="mx-auto flex max-w-5xl items-center gap-2 overflow-x-auto px-2 pb-2"
        >
          <ul className="flex flex-1 gap-1">
            {NAV_ITEMS.map((item) => {
              const isActive = item.key === active;
              return (
                <li key={item.key}>
                  <button
                    type="button"
                    aria-current={isActive ? "page" : undefined}
                    onClick={() => onNavigate(item.key)}
                    className={[
                      "whitespace-nowrap rounded-md px-3 py-2 text-sm font-medium transition-colors",
                      isActive
                        ? "bg-indigo-500/15 text-indigo-300"
                        : "text-slate-400 hover:bg-slate-800 hover:text-slate-100",
                    ].join(" ")}
                  >
                    {t(NAV_LABEL_KEYS[item.key])}
                  </button>
                </li>
              );
            })}
          </ul>
          <LanguageToggle />
        </nav>
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6 pb-20 md:pb-6">
        {children}
      </main>

      <footer className="border-t border-slate-800 px-4 py-3 text-center text-xs text-slate-500">
        {t("shell.footer")}
      </footer>

      <nav
        aria-label={t("nav.bottom")}
        className="fixed inset-x-0 bottom-0 z-20 border-t border-slate-800 bg-slate-900/95 backdrop-blur md:hidden"
      >
        <ul className="mx-auto flex max-w-5xl">
          {BOTTOM_NAV_ITEMS.map((item) => {
            const isActive = item.key === active;
            return (
              <li key={item.key} className="flex-1">
                <button
                  type="button"
                  aria-current={isActive ? "page" : undefined}
                  onClick={() => onNavigate(item.key)}
                  className={[
                    "flex min-h-14 w-full flex-col items-center justify-center gap-0.5 px-1 py-2 text-[11px] font-medium transition-colors",
                    isActive
                      ? "text-indigo-300"
                      : "text-slate-400 hover:text-slate-100",
                  ].join(" ")}
                >
                  <span aria-hidden="true" className="text-lg leading-none">
                    {item.icon}
                  </span>
                  <span className="truncate">{t(NAV_LABEL_KEYS[item.key])}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </nav>
    </div>
  );
}
