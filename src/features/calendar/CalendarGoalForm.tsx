/**
 * Form for creating and editing a {@link CalendarGoal} (Requirements 7.1, 7.5).
 *
 * Captures a title, a description or target value, a target date, a sport, a
 * visibility (private or shared), a participant list, and a status. When
 * visibility is Shared the participant editor is revealed so participants can
 * be named (Requirement 7.4). The form is presentation-only: it collects
 * values and hands them to its parent via {@link onSubmit}; persistence (and
 * the In-Progress status default, Requirement 7.2) lives in the data layer.
 */

import { useMemo, useState } from "react";
import type {
  CalendarGoal,
  GoalStatus,
  Sport,
  UserRef,
  Visibility,
} from "../../domain/types";
import { toIsoDateKey } from "../../domain/dates";

/** Sports offered as presets, plus a "custom" sentinel. */
const PRESET_SPORTS: ReadonlyArray<{ value: string; label: string }> = [
  { value: "strength", label: "Strength" },
  { value: "running", label: "Running" },
  { value: "football", label: "Football" },
  { value: "tennis", label: "Tennis" },
];

/** Sentinel option value that reveals the custom-sport text input. */
const CUSTOM_SPORT = "__custom__";

const VISIBILITIES: ReadonlyArray<{ value: Visibility; label: string }> = [
  { value: "private", label: "Private" },
  { value: "shared", label: "Shared" },
];

const STATUSES: ReadonlyArray<{ value: GoalStatus; label: string }> = [
  { value: "in_progress", label: "In Progress" },
  { value: "completed", label: "Completed" },
];

const fieldClass =
  "w-full rounded-md border border-slate-700 bg-slate-900 px-3 py-2 text-sm " +
  "text-slate-100 placeholder:text-slate-500 focus:border-emerald-500 " +
  "focus:outline-none focus:ring-1 focus:ring-emerald-500";

/** The values a {@link CalendarGoalForm} emits on submit. */
export interface CalendarGoalFormValues {
  title: string;
  description: string;
  targetDate: string;
  sport: Sport;
  visibility: Visibility;
  participants: UserRef[];
  status: GoalStatus;
}

export interface CalendarGoalFormProps {
  /** Existing goal when editing; omitted when creating. */
  initial?: CalendarGoal;
  /** Whether a submit is in flight (disables the controls). */
  submitting?: boolean;
  /** Default target date for a new goal; defaults to today (UTC). */
  initialDate?: string;
  onSubmit(values: CalendarGoalFormValues): void;
  onCancel(): void;
}

/** Decide the sport-select value and custom text for an initial sport. */
function splitSport(sport: Sport | undefined): {
  choice: string;
  custom: string;
} {
  if (sport === undefined || sport === "") {
    return { choice: "strength", custom: "" };
  }
  const isPreset = PRESET_SPORTS.some((option) => option.value === sport);
  return isPreset
    ? { choice: sport, custom: "" }
    : { choice: CUSTOM_SPORT, custom: sport };
}

/** A participant row in the local editor, with a stable key for React. */
interface ParticipantDraft extends UserRef {
  key: string;
}

let participantKeySeq = 0;
function nextParticipantKey(): string {
  participantKeySeq += 1;
  return `p-${participantKeySeq}`;
}

/** Form to create or edit a calendar goal. */
export function CalendarGoalForm({
  initial,
  submitting = false,
  initialDate,
  onSubmit,
  onCancel,
}: CalendarGoalFormProps) {
  const initialSport = useMemo(() => splitSport(initial?.sport), [initial]);

  const [title, setTitle] = useState(initial?.title ?? "");
  const [description, setDescription] = useState(initial?.description ?? "");
  const [targetDate, setTargetDate] = useState(
    initial?.targetDate ?? initialDate ?? toIsoDateKey(new Date()),
  );
  const [sportChoice, setSportChoice] = useState(initialSport.choice);
  const [customSport, setCustomSport] = useState(initialSport.custom);
  const [visibility, setVisibility] = useState<Visibility>(
    initial?.visibility ?? "private",
  );
  const [status, setStatus] = useState<GoalStatus>(
    initial?.status ?? "in_progress",
  );
  const [participants, setParticipants] = useState<ParticipantDraft[]>(() =>
    (initial?.participants ?? []).map((p) => ({ ...p, key: nextParticipantKey() })),
  );
  const [error, setError] = useState<string | null>(null);

  const isCustom = sportChoice === CUSTOM_SPORT;
  const resolvedSport: Sport = isCustom ? customSport.trim() : sportChoice;

  function addParticipant() {
    setParticipants((current) => [
      ...current,
      { userId: "", userName: "", key: nextParticipantKey() },
    ]);
  }

  function updateParticipant(key: string, patch: Partial<UserRef>) {
    setParticipants((current) =>
      current.map((p) => (p.key === key ? { ...p, ...patch } : p)),
    );
  }

  function removeParticipant(key: string) {
    setParticipants((current) => current.filter((p) => p.key !== key));
  }

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);

    const trimmedTitle = title.trim();
    if (trimmedTitle === "") {
      setError("Enter a title before saving.");
      return;
    }
    if (targetDate === "") {
      setError("Choose a target date before saving.");
      return;
    }
    if (resolvedSport === "") {
      setError("Choose or enter a sport before saving.");
      return;
    }

    // Keep only participants with a display name; derive a userId when missing.
    const cleanedParticipants: UserRef[] =
      visibility === "shared"
        ? participants
            .map((p) => ({
              userName: p.userName.trim(),
              userId: p.userId.trim(),
            }))
            .filter((p) => p.userName !== "")
            .map((p) => ({
              userName: p.userName,
              userId: p.userId === "" ? p.userName : p.userId,
            }))
        : [];

    onSubmit({
      title: trimmedTitle,
      description: description.trim(),
      targetDate,
      sport: resolvedSport,
      visibility,
      participants: cleanedParticipants,
      status,
    });
  }

  return (
    <form
      className="space-y-5 rounded-lg border border-slate-800 bg-slate-900/60 p-4"
      onSubmit={handleSubmit}
      aria-label={initial ? "Edit calendar goal" : "New calendar goal"}
    >
      <label className="block space-y-1 text-sm">
        <span className="font-medium text-slate-300">Title</span>
        <input
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="e.g. Run a sub-45 10K"
          className={fieldClass}
          aria-label="Title"
          required
        />
      </label>

      <label className="block space-y-1 text-sm">
        <span className="font-medium text-slate-300">Description / target</span>
        <textarea
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="optional"
          rows={2}
          className={fieldClass}
          aria-label="Description or target"
        />
      </label>

      <div className="grid gap-4 sm:grid-cols-2">
        <label className="space-y-1 text-sm">
          <span className="font-medium text-slate-300">Target date</span>
          <input
            type="date"
            value={targetDate}
            onChange={(e) => setTargetDate(e.target.value)}
            className={fieldClass}
            aria-label="Target date"
            required
          />
        </label>
        <label className="space-y-1 text-sm">
          <span className="font-medium text-slate-300">Sport</span>
          <select
            value={sportChoice}
            onChange={(e) => setSportChoice(e.target.value)}
            className={fieldClass}
            aria-label="Sport"
          >
            {PRESET_SPORTS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
            <option value={CUSTOM_SPORT}>Custom sport…</option>
          </select>
        </label>
      </div>

      {isCustom && (
        <label className="block space-y-1 text-sm">
          <span className="font-medium text-slate-300">Custom sport name</span>
          <input
            type="text"
            value={customSport}
            onChange={(e) => setCustomSport(e.target.value)}
            placeholder="e.g. Cycling"
            className={fieldClass}
            aria-label="Custom sport name"
          />
        </label>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <label className="space-y-1 text-sm">
          <span className="font-medium text-slate-300">Visibility</span>
          <select
            value={visibility}
            onChange={(e) => setVisibility(e.target.value as Visibility)}
            className={fieldClass}
            aria-label="Visibility"
          >
            {VISIBILITIES.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        <label className="space-y-1 text-sm">
          <span className="font-medium text-slate-300">Status</span>
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value as GoalStatus)}
            className={fieldClass}
            aria-label="Status"
          >
            {STATUSES.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      {visibility === "shared" && (
        <fieldset className="space-y-2 rounded-md border border-slate-800 p-3">
          <legend className="px-1 text-sm font-medium text-slate-300">
            Participants
          </legend>
          {participants.length === 0 ? (
            <p className="text-sm italic text-slate-500">
              No participants yet. Add people who can view or take part in this goal.
            </p>
          ) : (
            <ul className="space-y-2">
              {participants.map((participant, index) => (
                <li key={participant.key} className="flex items-center gap-2">
                  <input
                    type="text"
                    value={participant.userName}
                    onChange={(e) =>
                      updateParticipant(participant.key, {
                        userName: e.target.value,
                      })
                    }
                    placeholder="Name"
                    className={fieldClass}
                    aria-label={`Participant ${index + 1} name`}
                  />
                  <button
                    type="button"
                    onClick={() => removeParticipant(participant.key)}
                    className="shrink-0 rounded-md px-2 py-1 text-sm font-medium text-rose-300 transition-colors hover:bg-rose-500/10"
                    aria-label={`Remove participant ${index + 1}`}
                  >
                    Remove
                  </button>
                </li>
              ))}
            </ul>
          )}
          <button
            type="button"
            onClick={addParticipant}
            className="rounded-md px-2 py-1 text-sm font-medium text-emerald-300 transition-colors hover:bg-emerald-500/10"
          >
            Add participant
          </button>
        </fieldset>
      )}

      {error && (
        <p role="alert" className="text-sm text-rose-400">
          {error}
        </p>
      )}

      <div className="flex items-center gap-3">
        <button
          type="submit"
          disabled={submitting}
          className="rounded-md bg-emerald-500 px-4 py-2 text-sm font-semibold text-slate-950 transition-colors hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {submitting ? "Saving…" : initial ? "Save changes" : "Create goal"}
        </button>
        <button
          type="button"
          onClick={onCancel}
          disabled={submitting}
          className="rounded-md px-4 py-2 text-sm font-medium text-slate-300 transition-colors hover:bg-slate-800 disabled:opacity-50"
        >
          Cancel
        </button>
      </div>
    </form>
  );
}
