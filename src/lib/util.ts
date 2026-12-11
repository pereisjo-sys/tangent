import type { ISODate } from './types';

export const uid = (): string =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID().slice(0, 12)
    : Math.random().toString(36).slice(2, 14);

export const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));
export const pad = (n: number) => String(n).padStart(2, '0');

/** Local calendar date as YYYY-MM-DD. */
export const toISO = (d: Date): ISODate => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const today = (): ISODate => toISO(new Date());

const utc = (s: ISODate) => {
  const [y, m, d] = s.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
};
export const addDays = (s: ISODate, n: number): ISODate => {
  const t = new Date(utc(s) + n * 864e5);
  return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`;
};
export const daysBetween = (a: ISODate, b: ISODate) => Math.round((utc(b) - utc(a)) / 864e5);
/** 0 = Monday … 6 = Sunday */
export const weekday = (s: ISODate) => (new Date(utc(s)).getUTCDay() + 6) % 7;
export const dateOf = (ts: number): ISODate => toISO(new Date(ts));
export const isValidISO = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(utc(s));

export const startOfWeek = (s: ISODate) => addDays(s, -weekday(s));

export function shuffle<T>(arr: T[], rand = Math.random): T[] {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Deterministic PRNG for demo data. */
export function seeded(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const pct = (x: number) => Math.round(x * 100);
export const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
export const groupBy = <T, K extends string>(xs: T[], key: (x: T) => K) =>
  xs.reduce((m, x) => {
    (m[key(x)] ||= []).push(x);
    return m;
  }, {} as Record<K, T[]>);

export const formatMinutes = (min: number) => {
  const m = Math.round(min);
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  const r = m % 60;
  return r ? `${h} h ${r} min` : `${h} h`;
};

export const truncate = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s);
