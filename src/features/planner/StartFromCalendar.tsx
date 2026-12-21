/**
 * Start-from-calendar flow (Requirements 9.1, 9.2, 9.3, 9.4).
 *
 * When the user starts a {@link PlannedSession} from the calendar, this view
 * opens the activity logger pre-populated from the plan. It seeds its state
 * with the pure domain transform {@link plannedToActive}, which preserves the
 * planned sport, date, and participants and expands each planned exercise into
 * a logger exercise with the planned number of empty sets at the planned rep
 * count (Requirements 9.1, 9.2).
 *
 * When the plan has more than one participant, a per-participant logging view
 * is shown so each participant's results can be recorded alongside the others
 * (Requirement 9.3). On save the session is persisted as a completed
 * {@link ActivityRecord} owned by the recording user, carrying `sourcePlannedId`
 * so it is traceable back to the plan (Requirement 9.4). All writes flow through
 * the {@link useActivities} data-access hook — the UI never touches Dexie
 * directly (Requirement 3.3).
 */

import { useMemo, useState } from "react";
import type {
  ExerciseLog,
  PlannedSession,
  SetEntry,
  UserRef,
} from "../../domain/types";
import { plannedToActive } from "../../domain/plannedToActive";
import { LOCAL_USER } from "../../data/identity";
import { useActivities } from "../../hooks";
import { useTranslation } from "../../i18n";
import { sportLabel } from "../../i18n/sport";

/** A set being edited: numeric inputs are held as strings until parsed. */
interface DraftSet {
  id: string;
  weightKg: string;
  reps: string;
}

/** An exercise being edited with its draft sets. */
interface DraftExercise {
  id: string;
  name: string;
  sets: DraftSet[];
}

/** Monotonic id source for draft rows (stable React keys, not persisted). */
let draftCounter = 0;
function nextDraftId(prefix: string): string {
  draftCounter += 1;
  return `${prefix}-${draftCounter}`;
}

/** A fresh empty exercise draft with one empty set. */
function makeEmptyDraftExercise(): DraftExercise {
  return {
    id: nextDraftId("ex"),
    name: "",
    sets: [{ id: nextDraftId("set"), weightKg: "", reps: "" }],
  };
}

/**
 * Seed draft exercises from the seeded {@link ExerciseLog}s of a draft. A plan
 * with no planned exercises still offers one empty exercise row so the user can
 * record what they did.
 */
function seedDraftExercises(exercises: ExerciseLog[]): DraftExercise[] {
  if (exercises.length === 0) {
    return [makeEmptyDraftExercise()];
  }
  return exercises.map((exercise) => ({
    id: nextDraftId("ex"),
    name: exercise.exercise,
    sets:
      exercise.sets.length > 0
        ? exercise.sets.map((set) => ({
            id: nextDraftId("set"),
            weightKg: set.weightKg > 0 ? String(set.weightKg) : "",
            reps: set.reps > 0 ? String(set.reps) : "",
          }))
        : [{ id: nextDraftId("set"), weightKg: "", reps: "" }],
  }));
}

/** Parse a non-negative finite number from an input string, else null. */
function parseNumber(value: string): number | null {
  const trimmed = value.trim();
  if (trimmed === "") {
    return null;
  }
  const n = Number(trimmed);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

/**
 * Convert draft exercises into persisted {@link ExerciseLog}s, keeping only
 * named exercises and sets whose weight and reps both parse to valid numbers.
 */
function toExerciseLogs(exercises: DraftExercise[]): ExerciseLog[] {
  const logs: ExerciseLog[] = [];
  for (const exercise of exercises) {
    const name = exercise.name.trim();
    if (name === "") {
      continue;
    }
    const sets: SetEntry[] = [];
    for (const set of exercise.sets) {
      const weightKg = parseNumber(set.weightKg);
      const reps = parseNumber(set.reps);
      if (weightKg === null || reps === null) {
        continue;
      }
      sets.push({ weightKg, reps });
    }
    if (sets.length > 0) {
      logs.push({ exercise: name, sets });
    }
  }
  return logs;
}

/** Human-readable date label for an ISO date key. */
function formatDate(isoKey: string): string {
  const date = new Date(`${isoKey}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return isoKey;
  return date.toLocaleDateString(undefined, {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

/** Stable identity key for a participant (recorder or named participant). */
function participantKey(user: UserRef): string {
  return user.userId;
}

const fieldClass =
  "min-h-11 w-full rounded-md border border-slate-700 bg-slate-900 px-3 py-2 text-sm " +
  "text-slate-100 placeholder:text-slate-500 focus:border-emerald-500 " +
  "focus:outline-none focus:ring-1 focus:ring-emerald-500";

/**
 * Editable set/exercise list for one participant. Pure presentational state is
 * lifted to the parent so each participant keeps an independent log that can be
 * recorded alongside the others (Requirement 9.3).
 */
function ParticipantLog({
  exercises,
  onChange,
}: {
  exercises: DraftExercise[];
  onChange: (next: DraftExercise[]) => void;
}) {
  const { t } = useTranslation();

  function updateExercise(id: string, patch: Partial<DraftExercise>) {
    onChange(
      exercises.map((ex) => (ex.id === id ? { ...ex, ...patch } : ex)),
    );
  }

  function updateSet(exerciseId: string, setId: string, patch: Partial<DraftSet>) {
    onChange(
      exercises.map((ex) =>
        ex.id === exerciseId
          ? {
              ...ex,
              sets: ex.sets.map((s) =>
                s.id === setId ? { ...s, ...patch } : s,
              ),
            }
          : ex,
      ),
    );
  }

  function addSet(exerciseId: string) {
    onChange(
      exercises.map((ex) =>
        ex.id === exerciseId
          ? {
              ...ex,
              sets: [
                ...ex.sets,
                { id: nextDraftId("set"), weightKg: "", reps: "" },
              ],
            }
          : ex,
      ),
    );
  }

  function removeSet(exerciseId: string, setId: string) {
    onChange(
      exercises.map((ex) =>
        ex.id === exerciseId
          ? { ...ex, sets: ex.sets.filter((s) => s.id !== setId) }
          : ex,
      ),
    );
  }

  function addExercise() {
    onChange([...exercises, makeEmptyDraftExercise()]);
  }

  function removeExercise(id: string) {
    onChange(exercises.filter((ex) => ex.id !== id));
  }

  return (
    <div className="space-y-4">
      <ul className="space-y-4">
        {exercises.map((exercise, index) => (
          <li
            key={exercise.id}
            className="rounded-lg border border-slate-800 bg-slate-900/40 p-4"
          >
            <div className="flex items-end gap-3">
              <label className="flex-1 space-y-1 text-sm">
                <span className="font-medium text-slate-300">
                  {t("start.exercise", { n: index + 1 })}
                </span>
                <input
                  type="text"
                  value={exercise.name}
                  onChange={(e) =>
                    updateExercise(exercise.id, { name: e.target.value })
                  }
                  placeholder={t("start.exercisePlaceholder")}
                  className={fieldClass}
                  aria-label={t("start.exerciseName", { n: index + 1 })}
                />
              </label>
              {exercises.length > 1 && (
                <button
                  type="button"
                  onClick={() => removeExercise(exercise.id)}
                  className="rounded-md px-2 py-2 text-sm text-slate-400 hover:bg-slate-800 hover:text-rose-300"
                  aria-label={t("start.removeExercise", { n: index + 1 })}
                >
                  {t("template.remove")}
                </button>
              )}
            </div>

            <ul className="mt-3 space-y-2">
              {exercise.sets.map((set, setIndex) => (
                <li key={set.id} className="flex items-center gap-2">
                  <span className="w-12 shrink-0 text-xs text-slate-500">
                    {t("start.set", { n: setIndex + 1 })}
                  </span>
                  <input
                    type="number"
                    inputMode="decimal"
                    min={0}
                    step="any"
                    value={set.weightKg}
                    onChange={(e) =>
                      updateSet(exercise.id, set.id, {
                        weightKg: e.target.value,
                      })
                    }
                    placeholder={t("strength.weightPlaceholder")}
                    className={fieldClass}
                    aria-label={t("strength.setWeightAria", {
                      n: index + 1,
                      s: setIndex + 1,
                    })}
                  />
                  <input
                    type="number"
                    inputMode="numeric"
                    min={0}
                    value={set.reps}
                    onChange={(e) =>
                      updateSet(exercise.id, set.id, { reps: e.target.value })
                    }
                    placeholder={t("strength.repsPlaceholder")}
                    className={fieldClass}
                    aria-label={t("strength.setRepsAria", {
                      n: index + 1,
                      s: setIndex + 1,
                    })}
                  />
                  {exercise.sets.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removeSet(exercise.id, set.id)}
                      className="shrink-0 rounded-md px-2 py-2 text-xs text-slate-400 hover:bg-slate-800 hover:text-rose-300"
                      aria-label={t("strength.removeSet", {
                        n: index + 1,
                        s: setIndex + 1,
                      })}
                    >
                      ✕
                    </button>
                  )}
                </li>
              ))}
            </ul>

            <button
              type="button"
              onClick={() => addSet(exercise.id)}
              className="mt-3 rounded-md border border-slate-700 px-3 py-1.5 text-sm text-slate-300 hover:bg-slate-800"
            >
              {t("start.addSet")}
            </button>
          </li>
        ))}
      </ul>

      <button
        type="button"
        onClick={addExercise}
        className="rounded-md border border-slate-700 px-3 py-2 text-sm font-medium text-slate-200 hover:bg-slate-800"
      >
        {t("start.addExercise")}
      </button>
    </div>
  );
}

export interface StartFromCalendarProps {
  /** The planned session the user chose to start. */
  planned: PlannedSession;
  /**
   * The recording user that owns the saved activity. Defaults to the local
   * user, matching the ownership default stamped by the repository.
   */
  recorder?: UserRef;
  /** Called after the activity is saved successfully. */
  onSaved?: () => void;
  /** Called when the user dismisses the logger without saving. */
  onCancel?: () => void;
}

/**
 * Logger pre-populated from a {@link PlannedSession}. Renders a single log for a
 * solo plan, or a per-participant view when the plan has more than one
 * participant; saving persists the recorder's log as a completed
 * {@link ActivityRecord} owned by the recorder.
 */
export function StartFromCalendar({
  planned,
  recorder = LOCAL_USER,
  onSaved,
  onCancel,
}: StartFromCalendarProps) {
  const { t } = useTranslation();
  const { create } = useActivities();

  // Seed state once from the pure transform (Requirements 9.1, 9.2).
  const draft = useMemo(
    () => plannedToActive(planned, recorder),
    [planned, recorder],
  );

  // The participants whose logs can be recorded. The recorder is always first;
  // other named participants follow (Requirement 9.3). De-duplicate by userId
  // so the recorder is not listed twice when they are also a participant.
  const loggers = useMemo<UserRef[]>(() => {
    const seen = new Set<string>([participantKey(draft.recorder)]);
    const rest = draft.participants.filter((p) => {
      const key = participantKey(p);
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
    return [draft.recorder, ...rest];
  }, [draft]);

  const isShared = loggers.length > 1;

  // One independent draft-exercise list per logging participant, all seeded
  // from the same planned exercise list.
  const [logsByUser, setLogsByUser] = useState<Record<string, DraftExercise[]>>(
    () => {
      const initial: Record<string, DraftExercise[]> = {};
      for (const user of loggers) {
        initial[participantKey(user)] = seedDraftExercises(draft.exercises);
      }
      return initial;
    },
  );

  const [durationMin, setDurationMin] = useState("");
  const [rpe, setRpe] = useState("");
  const [activeTab, setActiveTab] = useState<string>(
    participantKey(loggers[0]),
  );
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const recorderKey = participantKey(draft.recorder);
  const recorderLogs = logsByUser[recorderKey] ?? [];
  const recorderParsed = toExerciseLogs(recorderLogs);
  const canSave = !saving && recorderParsed.length > 0;

  function setUserLogs(userId: string, next: DraftExercise[]) {
    setLogsByUser((prev) => ({ ...prev, [userId]: next }));
  }

  async function handleSave(event: React.FormEvent) {
    event.preventDefault();
    setError(null);

    const logs = toExerciseLogs(logsByUser[recorderKey] ?? []);
    if (logs.length === 0) {
      setError(t("start.errExercise"));
      return;
    }

    const duration = parseNumber(durationMin);
    const rpeValue = parseNumber(rpe);

    setSaving(true);
    try {
      await create({
        date: draft.date,
        sport: draft.sport,
        durationMin: duration ?? 0,
        rpe: rpeValue === null ? null : rpeValue,
        payload: { kind: "strength", exercises: logs },
        sourcePlannedId: draft.sourcePlannedId,
        ...(draft.templateId ? { templateId: draft.templateId } : {}),
        ...(draft.templateName ? { templateName: draft.templateName } : {}),
        userId: draft.recorder.userId,
        userName: draft.recorder.userName,
      });
      setSaved(true);
      onSaved?.();
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : t("start.errSave"),
      );
    } finally {
      setSaving(false);
    }
  }

  const activeUser =
    loggers.find((u) => participantKey(u) === activeTab) ?? loggers[0];

  return (
    <form
      className="space-y-6"
      onSubmit={handleSave}
      aria-label={t("start.label")}
    >
      <div className="rounded-lg border border-slate-800 bg-slate-900/40 p-4">
        <p className="text-sm font-medium text-slate-100">
          {sportLabel(t, draft.sport)} · {formatDate(draft.date)}
        </p>
        {isShared && (
          <p className="mt-1 text-sm text-slate-400">
            {t("start.shared")}{loggers.map((u) => u.userName).join(", ")}
          </p>
        )}
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <label className="space-y-1 text-sm">
          <span className="font-medium text-slate-300">{t("start.duration")}</span>
          <input
            type="number"
            inputMode="numeric"
            min={0}
            value={durationMin}
            onChange={(e) => setDurationMin(e.target.value)}
            placeholder={t("start.durationPlaceholder")}
            className={fieldClass}
          />
        </label>
        <label className="space-y-1 text-sm">
          <span className="font-medium text-slate-300">{t("start.rpe")}</span>
          <input
            type="number"
            inputMode="numeric"
            min={1}
            max={10}
            value={rpe}
            onChange={(e) => setRpe(e.target.value)}
            placeholder={t("common.optional")}
            className={fieldClass}
          />
        </label>
      </div>

      {isShared ? (
        <div className="space-y-4">
          <div
            className="flex flex-wrap gap-1 rounded-md border border-slate-700 p-0.5"
            role="tablist"
            aria-label={t("start.participantLogs")}
          >
            {loggers.map((user) => {
              const key = participantKey(user);
              const selected = key === activeTab;
              return (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => setActiveTab(key)}
                  className={[
                    "rounded px-3 py-1 text-sm font-medium transition-colors",
                    selected
                      ? "bg-emerald-500/15 text-emerald-300"
                      : "text-slate-400 hover:text-slate-100",
                  ].join(" ")}
                >
                  {user.userName}
                  {key === recorderKey ? t("start.you") : ""}
                </button>
              );
            })}
          </div>

          <div
            role="tabpanel"
            aria-label={`${activeUser.userName}${t("start.logSuffix")}`}
            className="space-y-4"
          >
            <ParticipantLog
              exercises={logsByUser[participantKey(activeUser)] ?? []}
              onChange={(next) =>
                setUserLogs(participantKey(activeUser), next)
              }
            />
          </div>
        </div>
      ) : (
        <ParticipantLog
          exercises={logsByUser[recorderKey] ?? []}
          onChange={(next) => setUserLogs(recorderKey, next)}
        />
      )}

      {error && (
        <p role="alert" className="text-sm text-rose-400">
          {error}
        </p>
      )}

      {saved && !error && (
        <p role="status" className="text-sm text-emerald-400">
          {t("start.saved")}
        </p>
      )}

      <div className="flex items-center gap-3">
        <button
          type="submit"
          disabled={!canSave}
          className="rounded-md bg-emerald-500 px-4 py-2 text-sm font-semibold text-slate-950 transition-colors hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {saving ? t("action.saving") : t("start.save")}
        </button>
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="rounded-md border border-slate-700 px-4 py-2 text-sm font-medium text-slate-300 hover:bg-slate-800"
          >
            {t("action.cancel")}
          </button>
        )}
      </div>
    </form>
  );
}
