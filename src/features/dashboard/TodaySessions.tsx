/**
 * Dashboard "Today & Upcoming Sessions" panel.
 *
 * Lists the {@link PlannedSession}s scheduled from today through the next seven
 * days, ordered by date then time, each with its date, time, and sport and
 * direct "Start" and "Mark as Completed" actions. Marking complete seeds a
 * {@link ActivityRecord} from the plan with {@link plannedToCompleted} and
 * removes the plan; Start opens the pre-populated logger in a modal, which on
 * save removes the plan the same way. All reads and writes go through the
 * {@link usePlannedSessions} and {@link useActivities} hooks (Requirement 3.3).
 */

import { useMemo, useState } from "react";
import type { PlannedSession } from "../../domain/types";
import { normalizeDateKey, toIsoDateKey } from "../../domain/dates";
import { plannedToCompleted } from "../../domain/plannedToCompleted";
import { useActivities, usePlannedSessions } from "../../hooks";
import { StartFromCalendar } from "../planner";
import { ModalShell } from "../../ui/ModalShell";
import { useTranslation } from "../../i18n";
import { sportLabel } from "../../i18n/sport";

/** Human-readable date, e.g. "Thu, 12 Mar". */
function formatDate(isoKey: string): string {
  const date = new Date(`${isoKey}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return isoKey;
  return date.toLocaleDateString(undefined, {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
}

/** Add whole days to an ISO date key, returning a new ISO date key. */
function addDays(isoKey: string, days: number): string {
  const date = new Date(`${isoKey}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return toIsoDateKey(date);
}

export interface TodaySessionsProps {
  /** Reference "now"; defaults to the current date. */
  now?: Date;
}

/** Panel listing today's and the coming week's planned sessions. */
export function TodaySessions({ now = new Date() }: TodaySessionsProps) {
  const { t } = useTranslation();
  const { data, loading, error, remove } = usePlannedSessions();
  const { create } = useActivities();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [starting, setStarting] = useState<PlannedSession | null>(null);

  const todayKey = toIsoDateKey(now);
  const horizonKey = addDays(todayKey, 7);

  // Sessions from today through the next seven days, date-then-time ordered.
  const sessions = useMemo(() => {
    return (data ?? [])
      .filter((s) => {
        const key = normalizeDateKey(s.date);
        return key >= todayKey && key <= horizonKey;
      })
      .sort((a, b) => {
        const ak = normalizeDateKey(a.date);
        const bk = normalizeDateKey(b.date);
        if (ak !== bk) return ak < bk ? -1 : 1;
        return a.time < b.time ? -1 : a.time > b.time ? 1 : 0;
      });
  }, [data, todayKey, horizonKey]);

  async function handleComplete(session: PlannedSession) {
    setBusyId(session.id);
    try {
      await create(plannedToCompleted(session));
      await remove(session.id);
    } finally {
      setBusyId(null);
    }
  }

  return (
    <section aria-labelledby="today-sessions-heading" className="space-y-3">
      <div>
        <h3
          id="today-sessions-heading"
          className="text-lg font-semibold text-slate-100"
        >
          {t("dash.today.title")}
        </h3>
        <p className="text-sm text-slate-400">{t("dash.today.subtitle")}</p>
      </div>

      {error && (
        <p
          role="alert"
          className="rounded-md bg-rose-500/10 px-3 py-2 text-sm text-rose-300"
        >
          {t("dash.today.loadError")}
          {error.message}
        </p>
      )}

      {loading && !data ? (
        <p className="text-sm text-slate-400">{t("dash.today.loading")}</p>
      ) : sessions.length === 0 ? (
        <p className="rounded-md border border-dashed border-slate-700 px-3 py-6 text-center text-sm text-slate-400">
          {t("dash.today.empty")}
        </p>
      ) : (
        <ul className="space-y-2">
          {sessions.map((session) => {
            const busy = busyId === session.id;
            return (
              <li
                key={session.id}
                data-testid="today-session"
                className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-800 bg-slate-900/60 p-3"
              >
                <div className="min-w-0">
                  <p className="font-medium text-slate-100">
                    {sportLabel(t, session.sport)}
                    {session.templateName ? ` · ${session.templateName}` : ""}
                  </p>
                  <p className="mt-0.5 text-sm text-slate-400">
                    {formatDate(normalizeDateKey(session.date))}
                    {session.time ? ` · ${session.time}` : ""}
                  </p>
                </div>
                <div className="flex shrink-0 gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setStarting(session)}
                    className="rounded-md bg-emerald-500/90 px-2.5 py-1 text-sm font-semibold text-emerald-950 transition-colors hover:bg-emerald-400 disabled:opacity-50"
                  >
                    {t("action.start")}
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleComplete(session)}
                    className="rounded-md bg-emerald-500/15 px-2.5 py-1 text-sm font-medium text-emerald-300 transition-colors hover:bg-emerald-500/25 disabled:opacity-50"
                  >
                    {t("action.markCompleted")}
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {starting && (
        <ModalShell
          title={t("calendar.startTitle")}
          onClose={() => setStarting(null)}
          wide
        >
          <StartFromCalendar
            planned={starting}
            onSaved={async () => {
              await remove(starting.id);
              setStarting(null);
            }}
            onCancel={() => setStarting(null)}
          />
        </ModalShell>
      )}
    </section>
  );
}
