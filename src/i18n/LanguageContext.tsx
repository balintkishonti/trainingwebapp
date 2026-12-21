/**
 * Language context: holds the active UI language, persists it to
 * `localStorage`, and exposes a `t(key, vars)` translator.
 *
 * {@link useTranslation} is safe to call without a {@link LanguageProvider}: it
 * falls back to the default English translator. This keeps presentational
 * components (and their tests, which render them bare) working in clean English
 * with no provider wiring, while the app wraps everything in a provider so the
 * header toggle can switch languages live.
 */

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  DEFAULT_LANGUAGE,
  translate,
  type Language,
  type TranslationKey,
} from "./translations";

/** The translator function handed to components. */
export type TranslateFn = (
  key: TranslationKey,
  vars?: Record<string, string | number>,
) => string;

interface LanguageContextValue {
  language: Language;
  setLanguage(language: Language): void;
  toggleLanguage(): void;
  t: TranslateFn;
}

const STORAGE_KEY = "trainingwebapp.language";

const LanguageContext = createContext<LanguageContextValue | null>(null);

/** Read the persisted language, falling back to the default. */
function readStoredLanguage(): Language {
  if (typeof localStorage === "undefined") return DEFAULT_LANGUAGE;
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    return stored === "en" || stored === "hu" ? stored : DEFAULT_LANGUAGE;
  } catch {
    return DEFAULT_LANGUAGE;
  }
}

export interface LanguageProviderProps {
  /** Override the initial language (tests); otherwise read from storage. */
  initialLanguage?: Language;
  children: ReactNode;
}

/** Provides the active language and translator to the tree. */
export function LanguageProvider({
  initialLanguage,
  children,
}: LanguageProviderProps) {
  const [language, setLanguageState] = useState<Language>(
    () => initialLanguage ?? readStoredLanguage(),
  );

  useEffect(() => {
    if (typeof localStorage === "undefined") return;
    try {
      localStorage.setItem(STORAGE_KEY, language);
    } catch {
      // Storage may be unavailable (private mode); ignore persistence failure.
    }
  }, [language]);

  const setLanguage = useCallback((next: Language) => {
    setLanguageState(next);
  }, []);

  const toggleLanguage = useCallback(() => {
    setLanguageState((current) => (current === "en" ? "hu" : "en"));
  }, []);

  const value = useMemo<LanguageContextValue>(() => {
    const t: TranslateFn = (key, vars) => translate(language, key, vars);
    return { language, setLanguage, toggleLanguage, t };
  }, [language, setLanguage, toggleLanguage]);

  return (
    <LanguageContext.Provider value={value}>
      {children}
    </LanguageContext.Provider>
  );
}

/** The fallback value used when no provider is present (default English). */
const FALLBACK: LanguageContextValue = {
  language: DEFAULT_LANGUAGE,
  setLanguage: () => {},
  toggleLanguage: () => {},
  t: (key, vars) => translate(DEFAULT_LANGUAGE, key, vars),
};

/**
 * Access the active language and translator. Returns a default English
 * translator when used outside a {@link LanguageProvider}.
 */
export function useTranslation(): LanguageContextValue {
  return useContext(LanguageContext) ?? FALLBACK;
}
