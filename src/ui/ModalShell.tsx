/**
 * A plain modal shell used by the calendar's dialogs (quick-add chooser and the
 * form/logger overlays). Renders a centred, scrollable panel over a dimming
 * backdrop, closes on Escape or a backdrop click, and focuses the panel on
 * open. Visual-only: all content and actions are passed as children.
 */

import { useEffect, useRef, type ReactNode } from "react";

export interface ModalShellProps {
  title: string;
  onClose(): void;
  children: ReactNode;
  /** Wider panel for form-heavy dialogs. */
  wide?: boolean;
}

export function ModalShell({ title, onClose, children, wide }: ModalShellProps) {
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    panelRef.current?.focus();
  }, []);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        data-testid="calendar-modal"
        className={[
          "max-h-[90vh] w-full overflow-y-auto rounded-lg border border-slate-700 bg-slate-900 p-5 shadow-xl outline-none",
          wide ? "max-w-xl" : "max-w-md",
        ].join(" ")}
      >
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className="text-lg font-semibold text-slate-100">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="shrink-0 rounded-md px-2 py-1 text-slate-400 transition-colors hover:bg-slate-800 hover:text-slate-100"
          >
            ✕
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
