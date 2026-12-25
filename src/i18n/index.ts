import tr, { type Strings } from './tr';
import en from './en';

export type Lang = 'tr' | 'en';

export const DICTS: Record<Lang, Strings> = { tr, en };

export function detectLang(): Lang {
  try {
    const stored = window.localStorage.getItem('daktilo:v1:flags');
    if (stored) {
      const parsed = JSON.parse(stored) as Record<string, unknown>;
      if (parsed.lang === 'tr' || parsed.lang === 'en') return parsed.lang;
    }
  } catch {
    // ignore and fall through to the browser language
  }
  const nav = (navigator.languages && navigator.languages[0]) || navigator.language || 'tr';
  return nav.toLowerCase().startsWith('tr') ? 'tr' : nav.toLowerCase().startsWith('en') ? 'en' : 'tr';
}

export type { Strings };
