import en from './locales/en.json';
import kn from './locales/kn.json';
import hi from './locales/hi.json';

export type Lang = 'en' | 'kn' | 'hi';

export const LANGS: { code: Lang; label: string; native: string }[] = [
  { code: 'en', label: 'English', native: 'English' },
  { code: 'kn', label: 'Kannada', native: 'ಕನ್ನಡ' },
  { code: 'hi', label: 'Hindi', native: 'हिंदी' },
];

const STORAGE_KEY = 'ao_lang';

type Dict = Record<string, string>;

const TABLES: Record<Lang, Dict> = { en, kn, hi };

export function getStoredLang(): Lang {
  try {
    const v = localStorage.getItem(STORAGE_KEY);
    if (v === 'en' || v === 'kn' || v === 'hi') return v;
  } catch {
    /* ignore */
  }
  const nav =
    typeof navigator !== 'undefined' ? navigator.language.toLowerCase() : 'en';
  if (nav.startsWith('kn')) return 'kn';
  if (nav.startsWith('hi')) return 'hi';
  return 'en';
}

export function setStoredLang(lang: Lang) {
  try {
    localStorage.setItem(STORAGE_KEY, lang);
  } catch {
    /* ignore */
  }
  if (typeof document !== 'undefined') {
    document.documentElement.lang =
      lang === 'kn' ? 'kn' : lang === 'hi' ? 'hi' : 'en';
    document.documentElement.dataset.lang = lang;
  }
}

export function t(lang: Lang, key: string): string {
  return TABLES[lang][key] ?? TABLES.en[key] ?? key;
}
