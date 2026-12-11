import type { ExamAttempt, Review, Topic, ID } from './types';

/**
 * Topic mastery is estimated only from performance evidence:
 *  - exam answers: score 0–1, weight 1.0
 *  - flashcard reviews: Again 0, Hard 0.6, Good 1, Easy 1; weight 0.5 (recognition is easier than exams)
 * Evidence decays with a 21-day half-life. A Beta(1,1) prior keeps estimates from small samples
 * close to 50%. With no evidence at all the topic is "not assessed" and has no percentage.
 */
export const HALF_LIFE_DAYS = 21;
export type Level = 'strong' | 'developing' | 'weak' | 'none';

export interface Mastery {
  value: number | null;
  level: Level;
  evidence: number; // raw number of answers and reviews
  weight: number; // recency-weighted evidence
  examAnswers: number;
  cardReviews: number;
  accuracy: number | null;
}

const ratingScore = { 1: 0, 2: 0.6, 3: 1, 4: 1 } as const;

export function computeMastery(topics: Topic[], attempts: ExamAttempt[], reviews: Review[], now = Date.now()): Record<ID, Mastery> {
  const acc: Record<ID, { w: number; s: number; n: number; ex: number; cr: number; raw: number; ok: number }> = {};
  topics.forEach((t) => (acc[t.id] = { w: 0, s: 0, n: 0, ex: 0, cr: 0, raw: 0, ok: 0 }));
  const decay = (ts: number) => Math.pow(0.5, Math.max(0, now - ts) / 864e5 / HALF_LIFE_DAYS);
  attempts.forEach((a) => {
    if (a.status !== 'finished') return;
    const ts = a.finishedAt || a.createdAt;
    a.items.forEach((it) => {
      if (!it.topicId || !acc[it.topicId] || it.score == null) return;
      const w = decay(ts);
      const e = acc[it.topicId];
      e.w += w; e.s += w * it.score; e.n++; e.ex++; e.raw += it.score; if (it.score >= 0.6) e.ok++;
    });
  });
  reviews.forEach((r) => {
    if (!r.topicId || !acc[r.topicId]) return;
    const w = 0.5 * decay(r.ts);
    const e = acc[r.topicId];
    const sc = ratingScore[r.rating];
    e.w += w; e.s += w * sc; e.n++; e.cr++; e.raw += sc; if (sc >= 0.6) e.ok++;
  });
  const out: Record<ID, Mastery> = {};
  Object.entries(acc).forEach(([id, e]) => {
    if (e.n === 0) {
      out[id] = { value: null, level: 'none', evidence: 0, weight: 0, examAnswers: 0, cardReviews: 0, accuracy: null };
      return;
    }
    const v = (e.s + 1) / (e.w + 2);
    out[id] = {
      value: v,
      level: v >= 0.75 ? 'strong' : v >= 0.5 ? 'developing' : 'weak',
      evidence: e.n, weight: e.w, examAnswers: e.ex, cardReviews: e.cr, accuracy: e.ok / e.n,
    };
  });
  return out;
}

/** Average mastery over assessed topics, plus how many topics have evidence. */
export function courseMastery(topics: Topic[], m: Record<ID, Mastery>) {
  const assessed = topics.filter((t) => m[t.id]?.value != null);
  const avg = assessed.length ? assessed.reduce((a, t) => a + (m[t.id].value as number), 0) / assessed.length : null;
  return { avg, assessed: assessed.length, total: topics.length };
}
