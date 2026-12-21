/**
 * Visual styling for the four calendar entry categories.
 *
 * Each category gets a distinct colour so completed activities, planned
 * sessions, private goals, and shared goals are told apart at a glance
 * (Requirements 6.3, 6.4). Kept as a pure lookup so both the grid cells and the
 * legend share one source of truth.
 */

import type { CalendarEntryKind } from "./calendarItems";
import type { TranslationKey } from "../../i18n";

export interface EntryStyle {
  /** Human-readable category name for the legend. */
  legendLabel: string;
  /** Tailwind classes for the badge drawn in a day cell. */
  badgeClass: string;
  /** Tailwind classes for the legend swatch. */
  swatchClass: string;
}

export const ENTRY_STYLES: Record<CalendarEntryKind, EntryStyle> = {
  activity: {
    legendLabel: "Completed activity",
    badgeClass: "bg-emerald-500/20 text-emerald-200 border border-emerald-500/40",
    swatchClass: "bg-emerald-500",
  },
  planned: {
    legendLabel: "Planned session",
    badgeClass: "bg-sky-500/20 text-sky-200 border border-sky-500/40",
    swatchClass: "bg-sky-500",
  },
  "goal-private": {
    legendLabel: "Private goal",
    badgeClass: "bg-amber-500/20 text-amber-200 border border-amber-500/40",
    swatchClass: "bg-amber-500",
  },
  "goal-shared": {
    legendLabel: "Shared goal",
    badgeClass:
      "bg-fuchsia-500/20 text-fuchsia-200 border border-fuchsia-500/40 border-dashed",
    swatchClass: "bg-fuchsia-500",
  },
};

/** The categories in legend display order. */
export const ENTRY_KIND_ORDER: CalendarEntryKind[] = [
  "activity",
  "planned",
  "goal-private",
  "goal-shared",
];

/** Translation key for each entry kind's legend label. */
export const entryKindLabelKey: Record<CalendarEntryKind, TranslationKey> = {
  activity: "entry.activity",
  planned: "entry.planned",
  "goal-private": "entry.goalPrivate",
  "goal-shared": "entry.goalShared",
};
