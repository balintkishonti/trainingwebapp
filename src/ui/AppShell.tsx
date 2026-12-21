import type { ReactNode } from "react";
import { NAV_ITEMS, type NavKey } from "./navigation";

interface AppShellProps {
  active: NavKey;
  onNavigate: (key: NavKey) => void;
  children: ReactNode;
}

/**
 * Base dark-theme layout: a header, a primary navigation bar, and a main
 * content region. Rendered entirely from locally bundled assets so it loads
 * offline (Requirements 1.1, 1.3).
 */
export function AppShell({ active, onNavigate, children }: AppShellProps) {
  return (
    <div className="flex min-h-full flex-col bg-slate-950 text-slate-100">
      <header className="border-b border-slate-800 bg-slate-900/60">
        <div className="mx-auto flex max-w-5xl items-center gap-3 px-4 py-4">
          <span
            aria-hidden="true"
            className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-500/20 text-emerald-400"
          >
            ●
          </span>
          <h1 className="text-lg font-bold tracking-tight">
            Multi-Sport Training Log
          </h1>
        </div>
        <nav
          aria-label="Primary"
          className="mx-auto max-w-5xl overflow-x-auto px-2 pb-2"
        >
          <ul className="flex gap-1">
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
                        ? "bg-emerald-500/15 text-emerald-300"
                        : "text-slate-400 hover:bg-slate-800 hover:text-slate-100",
                    ].join(" ")}
                  >
                    {item.label}
                  </button>
                </li>
              );
            })}
          </ul>
        </nav>
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6">{children}</main>

      <footer className="border-t border-slate-800 px-4 py-3 text-center text-xs text-slate-500">
        Offline-ready · Local-first
      </footer>
    </div>
  );
}
