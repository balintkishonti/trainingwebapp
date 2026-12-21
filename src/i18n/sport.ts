/**
 * Localized sport labels.
 *
 * Known sports (`strength`, `running`, `football`, `tennis`) have translated
 * names; any custom sport is shown capitalized as typed, in either language.
 */

import type { Sport } from "../domain/types";
import type { TranslateFn } from "./LanguageContext";
import type { TranslationKey } from "./translations";

const KNOWN_SPORT_KEYS: Record<string, TranslationKey> = {
  strength: "sport.strength",
  running: "sport.running",
  football: "sport.football",
  tennis: "sport.tennis",
};

/** Capitalize the first letter of a custom sport value. */
function capitalize(sport: string): string {
  return sport.length > 0 ? sport.charAt(0).toUpperCase() + sport.slice(1) : sport;
}

/**
 * Translate a sport name. Known sports use their dictionary entry; custom
 * sports are capitalized verbatim.
 */
export function sportLabel(t: TranslateFn, sport: Sport): string {
  const key = KNOWN_SPORT_KEYS[sport];
  return key ? t(key) : capitalize(sport);
}
