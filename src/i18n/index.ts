import { usePrefs } from '@/store/prefs';
import { sv } from './sv';
import type { Lang } from '@/lib/types';

/**
 * Translation: English source strings are the keys. `sv` maps them to Swedish.
 * Missing Swedish strings fall back to English (a unit test checks coverage).
 * Placeholders use {name}.
 */
export type TFn = (s: string, vars?: Record<string, string | number>) => string;

export const translate = (lang: Lang): TFn => (s, vars) => {
  let out = lang === 'sv' ? sv[s] ?? s : s;
  if (vars) for (const k in vars) out = out.split(`{${k}}`).join(String(vars[k]));
  return out;
};

export function useT() {
  const lang = usePrefs((p) => p.lang);
  return translate(lang);
}

export const locale = (lang: Lang) => (lang === 'sv' ? 'sv-SE' : 'en-GB');

export function useFormat() {
  const lang = usePrefs((p) => p.lang);
  const loc = locale(lang);
  const parse = (iso: string) => {
    const [y, m, d] = iso.split('-').map(Number);
    return new Date(y, m - 1, d);
  };
  return {
    lang,
    date: (iso: string, o: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short' }) => parse(iso).toLocaleDateString(loc, o),
    weekday: (iso: string, style: 'short' | 'long' = 'short') => parse(iso).toLocaleDateString(loc, { weekday: style }),
    long: (iso: string) => parse(iso).toLocaleDateString(loc, { weekday: 'long', day: 'numeric', month: 'long' }),
    time: (ts: number) => new Date(ts).toLocaleTimeString(loc, { hour: '2-digit', minute: '2-digit' }),
    dateTime: (ts: number) => new Date(ts).toLocaleString(loc, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }),
    num: (n: number, d = 0) => n.toLocaleString(loc, { maximumFractionDigits: d, minimumFractionDigits: d }),
  };
}
