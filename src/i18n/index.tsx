import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  DEFAULT_LANGUAGE,
  LANGUAGES_BY_CODE,
  RTL_CODES,
  SORTED_LANGUAGES,
  type LanguageMeta,
} from './languages.ts';
import type { TranslationKey } from './keys.ts';
import { CORE_LOCALES, UZ_BASE } from './locales/core.ts';
import { CYRILLIC_EUROPE_LOCALES } from './locales/cyrillic_europe.ts';
import { WEST_EUROPE_LOCALES } from './locales/west_europe.ts';
import { ASIA_AFRICA_LOCALES } from './locales/asia_africa.ts';

const STORAGE_KEY = 'aipark_lang';

const ALL_LOCALES: Record<string, Record<TranslationKey, string>> = {
  ...CORE_LOCALES,
  ...CYRILLIC_EUROPE_LOCALES,
  ...WEST_EUROPE_LOCALES,
  ...ASIA_AFRICA_LOCALES,
};

interface I18nContextValue {
  lang: string;
  languageMeta: LanguageMeta;
  languages: LanguageMeta[];
  dir: 'ltr' | 'rtl';
  setLang: (code: string) => void;
  t: (key: TranslationKey) => string;
}

const I18nContext = createContext<I18nContextValue | null>(null);

function readInitialLang(): string {
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (saved && LANGUAGES_BY_CODE[saved]) return saved;
  } catch {
    // Ignore storage access errors in restricted sandboxes
  }
  return DEFAULT_LANGUAGE;
}

export function I18nProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<string>(readInitialLang);

  const languageMeta = LANGUAGES_BY_CODE[lang] || LANGUAGES_BY_CODE[DEFAULT_LANGUAGE];
  const dir: 'ltr' | 'rtl' = RTL_CODES.has(lang) ? 'rtl' : 'ltr';

  const setLang = useCallback((code: string) => {
    if (!LANGUAGES_BY_CODE[code]) return;
    setLangState(code);
    try {
      window.localStorage.setItem(STORAGE_KEY, code);
    } catch {
      // Ignore storage write errors
    }
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = dir;
  }, [lang, dir]);

  const dict = useMemo(() => ALL_LOCALES[lang] || UZ_BASE, [lang]);

  const t = useCallback(
    (key: TranslationKey): string => dict[key] || UZ_BASE[key] || key,
    [dict],
  );

  const value = useMemo<I18nContextValue>(
    () => ({
      lang,
      languageMeta,
      languages: SORTED_LANGUAGES,
      dir,
      setLang,
      t,
    }),
    [lang, languageMeta, dir, setLang, t],
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nContextValue {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error('useI18n must be used inside I18nProvider');
  return ctx;
}
