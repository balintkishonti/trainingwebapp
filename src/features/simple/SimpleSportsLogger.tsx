/**
 * Simplified sports session logger.
 *
 * Quick logger for sports that need minimal input. It offers Football and
 * Tennis as pre-defined sports and lets the user add a custom sport by typing
 * its name (Requirement 12.1). A session captures the sport, its nature
 * (training or match), duration in minutes, RPE, and an optional note
 * (Requirement 12.2). Saving persists the session as an {@link ActivityRecord}
 * with a `simple` payload through the {@link useActivities} data-access hook;
 * the UI never touches Dexie directly (Requirement 12.3).
 */

import { useState } from "react";
import type { SessionNature, Sport } from "../../domain/types";
import { toIsoDateKey } from "../../domain/dates";
import { useActivities } from "../../hooks";
import { useTranslation } from "../../i18n";
import type { TranslationKey } from "../../i18n";

/** Pre-defined sports offered as presets, plus a "custom" sentinel. */
const PRESET_SPORTS: ReadonlyArray<{ value: string; labelKey: TranslationKey }> = [
  { value: "football", labelKey: "sport.football" },
  { value: "tennis", labelKey: "sport.tennis" },
];

/** Sentinel option value that reveals the custom-sport text input. */
const CUSTOM_SPORT = "__custom__";

/** Session-nature options offered in the selector. */
const NATURES: ReadonlyArray<{ value: SessionNature; labelKey: TranslationKey }> = [
  { value: "training", labelKey: "nature.training" },
  { value: "match", labelKey: "nature.match" },
];

/** Parse a non-negative finite number from an input string, else null. */
function parseNumber(value: string): number | null {
  const trimmed = value.trim();
  if (trimmed === "") {
    return null;
  }
  const n = Number(trimmed);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

const fieldClass =
  "min-h-11 w-full rounded-md border border-slate-700 bg-slate-900 px-3 py-2 text-sm " +
  "text-slate-100 placeholder:text-slate-500 focus:border-emerald-500 " +
  "focus:outline-none focus:ring-1 focus:ring-emerald-500";

export interface SimpleSportsLoggerProps {
  /** Default ISO date for the session; defaults to today (UTC). */
  initialDate?: string;
}

/**
 * Form to log a simple-sport session and save it as an {@link ActivityRecord}.
 */
export function SimpleSportsLogger({ initialDate }: SimpleSportsLoggerProps) {
  const { t } = useTranslation();
  const defaultDate = initialDate ?? toIsoDateKey(new Date());

  const { create } = useActivities();

  const [date, setDate] = useState(defaultDate);
  const [sportChoice, setSportChoice] = useState<string>("football");
  const [customSport, setCustomSport] = useState("");
  const [nature, setNature] = useState<SessionNature>("training");
  const [durationMin, setDurationMin] = useState("");
  const [rpe, setRpe] = useState("");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [savedCount, setSavedCount] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const isCustom = sportChoice === CUSTOM_SPORT;
  const resolvedSport: Sport = isCustom ? customSport.trim() : sportChoice;

  const canSave = !saving && date !== "" && resolvedSport !== "";

  function resetForm() {
    setNature("training");
    setDurationMin("");
    setRpe("");
    setNote("");
  }

  async function handleSave(event: React.FormEvent) {
    event.preventDefault();
    setError(null);

    if (date === "") {
      setError(t("simple.errDate"));
      return;
    }
    if (resolvedSport === "") {
      setError(t("simple.errSport"));
      return;
    }

    const duration = parseNumber(durationMin);
    const rpeValue = parseNumber(rpe);
    const trimmedNote = note.trim();

    setSaving(true);
    try {
      await create({
        date,
        sport: resolvedSport,
        durationMin: duration ?? 0,
        rpe: rpeValue === null ? null : rpeValue,
        payload: {
          kind: "simple",
          nature,
          ...(trimmedNote === "" ? {} : { note: trimmedNote }),
        },
      });
      setSavedCount((n) => n + 1);
      resetForm();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t("simple.errSave"));
    } finally {
      setSaving(false);
    }
  }

  return (
    <form
      className="space-y-6"
      onSubmit={handleSave}
      aria-label={t("simple.label")}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="space-y-1 text-sm">
          <span className="font-medium text-slate-300">{t("simple.date")}</span>
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className={fieldClass}
            required
          />
        </label>
        <label className="space-y-1 text-sm">
          <span className="font-medium text-slate-300">{t("simple.sport")}</span>
          <select
            value={sportChoice}
            onChange={(e) => setSportChoice(e.target.value)}
            className={fieldClass}
            aria-label={t("simple.sport")}
          >
            {PRESET_SPORTS.map((option) => (
              <option key={option.value} value={option.value}>
                {t(option.labelKey)}
              </option>
            ))}
            <option value={CUSTOM_SPORT}>{t("simple.customSport")}</option>
          </select>
        </label>
      </div>

      {isCustom && (
        <label className="space-y-1 text-sm">
          <span className="font-medium text-slate-300">
            {t("simple.customSportName")}
          </span>
          <input
            type="text"
            value={customSport}
            onChange={(e) => setCustomSport(e.target.value)}
            placeholder={t("simple.customSportPlaceholder")}
            className={fieldClass}
            aria-label={t("simple.customSportName")}
          />
        </label>
      )}

      <div className="grid gap-4 sm:grid-cols-3">
        <label className="space-y-1 text-sm">
          <span className="font-medium text-slate-300">{t("simple.nature")}</span>
          <select
            value={nature}
            onChange={(e) => setNature(e.target.value as SessionNature)}
            className={fieldClass}
            aria-label={t("simple.nature")}
          >
            {NATURES.map((option) => (
              <option key={option.value} value={option.value}>
                {t(option.labelKey)}
              </option>
            ))}
          </select>
        </label>
        <label className="space-y-1 text-sm">
          <span className="font-medium text-slate-300">
            {t("simple.duration")}
          </span>
          <input
            type="number"
            inputMode="numeric"
            min={0}
            value={durationMin}
            onChange={(e) => setDurationMin(e.target.value)}
            placeholder={t("simple.durationPlaceholder")}
            className={fieldClass}
            aria-label={t("simple.durationAria")}
          />
        </label>
        <label className="space-y-1 text-sm">
          <span className="font-medium text-slate-300">{t("simple.rpe")}</span>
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

      <label className="space-y-1 text-sm">
        <span className="font-medium text-slate-300">{t("simple.note")}</span>
        <textarea
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder={t("common.optional")}
          rows={3}
          className={fieldClass}
          aria-label={t("simple.note")}
        />
      </label>

      {error && (
        <p role="alert" className="text-sm text-rose-400">
          {error}
        </p>
      )}

      {savedCount > 0 && !error && (
        <p role="status" className="text-sm text-emerald-400">
          {t("simple.saved")}
        </p>
      )}

      <div className="flex items-center gap-3">
        <button
          type="submit"
          disabled={!canSave}
          className="rounded-md bg-emerald-500 px-4 py-2 text-sm font-semibold text-slate-950 transition-colors hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {saving ? t("action.saving") : t("simple.save")}
        </button>
      </div>
    </form>
  );
}
