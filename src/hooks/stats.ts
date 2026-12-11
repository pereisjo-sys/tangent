import { useMemo } from 'react';
import { useData, useMastery } from '@/store/data';
import type { Course, ID, StudyLog, PlanTask, Topic, Review, ExamAttempt } from '@/lib/types';
import type { Mastery } from '@/lib/mastery';
import { addDays, dateOf, daysBetween, startOfWeek, today } from '@/lib/util';
import { isMature } from '@/lib/srs';

export function minutesByDay(logs: StudyLog[], days: number, courseId?: ID) {
  const t0 = today();
  const out: { date: string; minutes: number }[] = [];
  for (let i = days - 1; i >= 0; i--) out.push({ date: addDays(t0, -i), minutes: 0 });
  const idx = Object.fromEntries(out.map((d, i) => [d.date, i]));
  logs.forEach((l) => {
    if (courseId && l.courseId !== courseId) return;
    const i = idx[dateOf(l.ts)];
    if (i != null) out[i].minutes += l.minutes;
  });
  return out;
}

export function minutesByWeek(logs: StudyLog[], weeks: number, courseId?: ID) {
  const w0 = startOfWeek(today());
  const out: { week: string; minutes: number }[] = [];
  for (let i = weeks - 1; i >= 0; i--) out.push({ week: addDays(w0, -7 * i), minutes: 0 });
  logs.forEach((l) => {
    if (courseId && l.courseId !== courseId) return;
    const w = startOfWeek(dateOf(l.ts));
    const row = out.find((x) => x.week === w);
    if (row) row.minutes += l.minutes;
  });
  return out;
}

/** Share of reviews of mature cards (interval ≥ 21 days before the review) answered Hard, Good or Easy. Falls back to all reviews if there are no mature ones. */
export function retention(reviews: Review[], days = 30, courseId?: ID) {
  const since = Date.now() - days * 864e5;
  const rs = reviews.filter((r) => r.ts >= since && (!courseId || r.courseId === courseId));
  const mature = rs.filter((r) => r.prevInterval >= 21);
  const base = mature.length >= 10 ? mature : rs.filter((r) => r.prevInterval > 0);
  if (!base.length) return { value: null as number | null, n: 0, mature: mature.length >= 10 };
  return { value: base.filter((r) => r.rating > 1).length / base.length, n: base.length, mature: mature.length >= 10 };
}

export function examAccuracy(attempts: ExamAttempt[], courseId?: ID) {
  const fin = attempts.filter((a) => a.status === 'finished' && (!courseId || a.courseId === courseId)).sort((a, b) => (a.finishedAt || 0) - (b.finishedAt || 0));
  return fin.map((a) => {
    const scored = a.items.filter((i) => i.score != null);
    return { id: a.id, ts: a.finishedAt || a.createdAt, score: scored.length ? scored.reduce((s, i) => s + (i.score || 0), 0) / scored.length : 0, n: scored.length };
  });
}

/**
 * Readiness indicator (0–1) for a course. NOT a validated prediction.
 *  50 % average mastery of assessed topics (unassessed topics count as 0.3)
 *  25 % coverage: share of topics with any practice evidence
 *  25 % plan adherence over the last 14 days: done / (done + missed)
 */
export function readiness(course: Course, topics: Topic[], mastery: Record<ID, Mastery>, tasks: PlanTask[]) {
  const ts = topics.filter((t) => t.courseId === course.id);
  if (!ts.length) return null;
  const vals = ts.map((t) => mastery[t.id]?.value ?? 0.3);
  const avg = vals.reduce((a, b) => a + b, 0) / ts.length;
  const coverage = ts.filter((t) => mastery[t.id]?.value != null).length / ts.length;
  const t0 = today();
  const recent = tasks.filter((k) => k.courseId === course.id && k.date < t0 && daysBetween(k.date, t0) <= 14);
  const done = recent.filter((k) => k.done).length;
  const adherence = recent.length ? done / recent.length : 0.5;
  return { value: 0.5 * avg + 0.25 * coverage + 0.25 * adherence, avg, coverage, adherence };
}

export function useCourseStats(courseId?: ID) {
  const { courses, topics, cards, tasks, attempts, reviews, logs } = useData();
  const mastery = useMastery();
  return useMemo(() => {
    const t0 = today();
    const byCourse = (c: Course) => {
      const ts = topics.filter((t) => t.courseId === c.id);
      const cs = cards.filter((x) => x.courseId === c.id && !x.suspended);
      const ks = tasks.filter((k) => k.courseId === c.id);
      const assessed = ts.filter((t) => mastery[t.id]?.value != null);
      const avg = assessed.length ? assessed.reduce((a, t) => a + (mastery[t.id].value as number), 0) / assessed.length : null;
      return {
        course: c,
        topics: ts,
        due: cs.filter((x) => x.srs.due <= t0).length,
        newCards: cs.filter((x) => x.srs.reps === 0 && x.srs.lastReviewed == null).length,
        mature: cs.filter((x) => isMature(x.srs)).length,
        cards: cs.length,
        tasksDone: ks.filter((k) => k.done).length,
        tasksTotal: ks.filter((k) => !k.missed || k.done).length,
        assessed: assessed.length,
        mastery: avg,
        days: daysBetween(t0, c.examDate),
        readiness: readiness(c, topics, mastery, tasks),
        minutes: logs.filter((l) => l.courseId === c.id).reduce((a, l) => a + l.minutes, 0),
      };
    };
    const list = courses.filter((c) => !c.archived && (!courseId || c.id === courseId)).map(byCourse);
    return { list, mastery, reviews, attempts };
  }, [courses, topics, cards, tasks, attempts, reviews, logs, mastery, courseId]);
}

export const streak = (logs: StudyLog[], reviews: Review[]) => {
  const days = new Set([...logs.map((l) => dateOf(l.ts)), ...reviews.map((r) => dateOf(r.ts))]);
  let d = today();
  if (!days.has(d)) d = addDays(d, -1);
  let n = 0;
  while (days.has(d)) { n++; d = addDays(d, -1); }
  return n;
};
