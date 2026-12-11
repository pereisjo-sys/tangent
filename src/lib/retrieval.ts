import type { Material, SourceRef } from './types';
import { chunks, contentTokens, stem } from './text';
import { truncate } from './util';

/** Small BM25 index over a course's materials. Used to ground both the offline coach and AI requests. */
export interface Passage { materialId: string; title: string; text: string; terms: string[] }

export function indexMaterials(materials: Material[]): Passage[] {
  const out: Passage[] = [];
  materials.forEach((m) =>
    chunks(m.text, 650).forEach((c) => out.push({ materialId: m.id, title: m.title, text: c, terms: contentTokens(c).map(stem) })),
  );
  return out;
}

export function search(passages: Passage[], query: string, k = 3): { p: Passage; score: number }[] {
  const q = [...new Set(contentTokens(query).map(stem))];
  if (!q.length || !passages.length) return [];
  const N = passages.length;
  const avg = passages.reduce((a, p) => a + p.terms.length, 0) / N || 1;
  const df: Record<string, number> = {};
  q.forEach((t) => (df[t] = passages.filter((p) => p.terms.includes(t)).length));
  const k1 = 1.4, b = 0.75;
  return passages
    .map((p) => {
      let s = 0;
      q.forEach((t) => {
        const f = p.terms.filter((x) => x === t).length;
        if (!f) return;
        const idf = Math.log(1 + (N - df[t] + 0.5) / (df[t] + 0.5));
        s += (idf * f * (k1 + 1)) / (f + k1 * (1 - b + (b * p.terms.length) / avg));
      });
      return { p, score: s };
    })
    .filter((x) => x.score > 0)
    .sort((a, b2) => b2.score - a.score)
    .slice(0, k);
}

export const toRef = (p: Passage, n = 420): SourceRef => ({ materialId: p.materialId, title: p.title, excerpt: truncate(p.text, n) });

/** Sentences that contain an example marker, used by the "Give me an example" mode. */
export function findExamples(passages: Passage[], query: string): string[] {
  const hits = search(passages, query, 6);
  const out: string[] = [];
  const re = /(for example|for instance|e\.g\.|such as|consider|imagine|suppose|till exempel|t\.ex\.|exempelvis|anta att|tänk dig)/i;
  hits.forEach(({ p }) =>
    p.text.split(/(?<=[.!?])\s+/).forEach((s) => { if (re.test(s) && out.length < 3 && !out.includes(s)) out.push(s.trim()); }),
  );
  return out;
}
