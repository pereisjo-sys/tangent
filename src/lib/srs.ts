import type { Rating, SrsState, ISODate } from './types';
import { addDays, clamp, today } from './util';

/**
 * Simplified SM-2 scheduler (documented in README).
 *
 * Ratings: 1 Again, 2 Hard, 3 Good, 4 Easy.
 *  - Again:  the card lapses. Interval resets to 0 (due again today), ease −0.20.
 *  - Hard:   interval × 1.2 (at least 1 day), ease −0.15.
 *  - Good:   1 day → 3 days → previous interval × ease.
 *  - Easy:   4 days for a new card, otherwise interval × ease × 1.3, ease +0.15.
 * Ease never drops below 1.3. Intervals are capped at 365 days.
 * Good is always at least one day longer than Hard, and Easy longer than Good.
 */
export const MIN_EASE = 1.3;
export const MAX_INTERVAL = 365;

export const newSrs = (due: ISODate = today()): SrsState => ({ ease: 2.5, interval: 0, reps: 0, lapses: 0, due });

export function nextIntervals(s: SrsState): Record<Rating, number> {
  const prev = s.interval;
  const hard = s.reps === 0 ? 1 : Math.max(1, Math.round(prev * 1.2));
  let good = s.reps === 0 ? 1 : s.reps === 1 ? 3 : Math.round(prev * s.ease);
  good = Math.max(good, hard + 1);
  let easy = s.reps === 0 ? 4 : Math.round(prev * s.ease * 1.3);
  easy = Math.max(easy, good + 1);
  return { 1: 0, 2: Math.min(hard, MAX_INTERVAL), 3: Math.min(good, MAX_INTERVAL), 4: Math.min(easy, MAX_INTERVAL) };
}

export function schedule(s: SrsState, rating: Rating, now: Date = new Date()): SrsState {
  const iv = nextIntervals(s)[rating];
  const day = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  if (rating === 1) {
    return { ease: clamp(s.ease - 0.2, MIN_EASE, 3.5), interval: 0, reps: 0, lapses: s.lapses + 1, due: day, lastReviewed: now.getTime() };
  }
  const ease = clamp(s.ease + (rating === 2 ? -0.15 : rating === 4 ? 0.15 : 0), MIN_EASE, 3.5);
  return { ease, interval: iv, reps: s.reps + 1, lapses: s.lapses, due: addDays(day, iv), lastReviewed: now.getTime() };
}

export const isDue = (s: SrsState, on: ISODate = today()) => s.due <= on;
/** A card counts as "mature" once its interval reaches 21 days. */
export const isMature = (s: SrsState) => s.interval >= 21;
