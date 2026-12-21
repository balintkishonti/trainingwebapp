/**
 * Settings area: data export and import (Requirement 15).
 *
 * Wires the {@link PortService} into the UI with three actions:
 * - Export JSON downloads a versioned envelope of every table (Requirement 15.1).
 * - Import JSON reads a file, restores it inside a single transaction, and
 *   surfaces the {@link ImportFormatError} message when the document is
 *   malformed or in the wrong format — without altering stored data
 *   (Requirements 15.2, 15.4).
 * - Export CSV downloads the activity records as a CSV document (Requirement 15.3).
 *
 * The view talks only to the {@link PortService} interface; the concrete
 * Dexie-backed service is injected (defaulting to the shared singleton), so the
 * data access stays behind the data layer.
 */

import { useRef, useState } from "react";
import type { PortService } from "../../data/contracts";
import { portService as defaultPortService } from "../../data/portService";
import { useTranslation } from "../../i18n";

/** Trigger a browser download of `content` as a file named `filename`. */
function downloadFile(content: string, filename: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

/** Build a timestamped filename stem, e.g. `training-log-2026-12-21`. */
function fileStem(): string {
  return `training-log-${new Date().toISOString().slice(0, 10)}`;
}

const buttonClass =
  "rounded-md bg-emerald-500 px-4 py-2 text-sm font-semibold text-slate-950 " +
  "transition-colors hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-50";

const secondaryButtonClass =
  "rounded-md border border-slate-600 px-4 py-2 text-sm font-semibold text-slate-100 " +
  "transition-colors hover:border-emerald-500 hover:text-emerald-300 " +
  "disabled:cursor-not-allowed disabled:opacity-50";

export interface SettingsViewProps {
  /** Injectable port service; defaults to the shared Dexie-backed instance. */
  portService?: PortService;
}

/** Settings view exposing JSON/CSV export and validated JSON import. */
export function SettingsView({ portService = defaultPortService }: SettingsViewProps) {
  const { t } = useTranslation();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);

  async function handleExportJson() {
    setError(null);
    setStatus(null);
    setBusy(true);
    try {
      const json = await portService.exportJson();
      downloadFile(json, `${fileStem()}.json`, "application/json");
      setStatus(t("settings.exportedJson"));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t("settings.errExport"));
    } finally {
      setBusy(false);
    }
  }

  async function handleExportCsv() {
    setError(null);
    setStatus(null);
    setBusy(true);
    try {
      const csv = await portService.exportActivitiesCsv();
      downloadFile(csv, `${fileStem()}-activities.csv`, "text/csv");
      setStatus(t("settings.exportedCsv"));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t("settings.errExportCsv"));
    } finally {
      setBusy(false);
    }
  }

  function handleChooseImport() {
    setError(null);
    setStatus(null);
    fileInputRef.current?.click();
  }

  async function handleImportFile(event: React.ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const file = input.files?.[0];
    // Reset the input so selecting the same file again re-triggers change.
    input.value = "";
    if (!file) {
      return;
    }

    setError(null);
    setStatus(null);
    setBusy(true);
    try {
      const text = await file.text();
      await portService.importJson(text);
      setStatus(t("settings.imported"));
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : t("settings.errImport"),
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="space-y-6" aria-label={t("settings.label")}>
      <div className="space-y-2">
        <h3 className="text-lg font-semibold text-slate-100">
          {t("settings.heading")}
        </h3>
        <p className="text-sm text-slate-400">{t("settings.subtitle")}</p>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          className={buttonClass}
          onClick={handleExportJson}
          disabled={busy}
        >
          {t("settings.exportJson")}
        </button>
        <button
          type="button"
          className={secondaryButtonClass}
          onClick={handleExportCsv}
          disabled={busy}
        >
          {t("settings.exportCsv")}
        </button>
        <button
          type="button"
          className={secondaryButtonClass}
          onClick={handleChooseImport}
          disabled={busy}
        >
          {t("settings.importJson")}
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept="application/json,.json"
          className="sr-only"
          aria-label={t("settings.importFile")}
          onChange={handleImportFile}
        />
      </div>

      {error && (
        <p role="alert" className="text-sm text-rose-400">
          {error}
        </p>
      )}
      {status && !error && (
        <p role="status" className="text-sm text-emerald-400">
          {status}
        </p>
      )}
    </section>
  );
}
