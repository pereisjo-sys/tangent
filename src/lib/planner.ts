import type { Availability, Course, ID, ISODate, PlanTask, Topic, TaskKind, PlanReason, StudyLog } from './types';
import type { Mastery } from './mastery';
import { addDays, clamp, daysBetween, uid, weekday, today as todayFn, dateOf } from './util';

/**
 * Study planner. Simulates each day from today to the last exam and fills the student's
 * available minutes with the highest-priority topic at that moment:
 *
 *   priority = 0.45 · gap · difficulty · (0.4 + 0.6 · urgency)  +  0.35 · urgency  +  0.20 · review due
 *              − 0.25 per session of the same topic already that day  − 0.05 per session of the same course
 *
 *  gap        1 − estimated knowledge. Knowledge = measured mastery when the topic has evidence,
 *             otherwise the student's confidence rating mapped to 0–0.8.
 *  urgency    1 − days to exam / 60, between 0 and 1 (an exam 60+ days away has no urgency yet)
 *  review due 1 when the time since the topic was last studied has reached its spacing interval
 *             (1, 3, 7, 14 days); otherwise 0.
 *
 * After each simulated session, knowledge rises by 15 % of the remaining gap and the review step advances.
 * Done and pinned tasks are kept; everything else in the future is recalculated.
 */
export const LADDER = [1, 3, 7, 14];
export const KIND_MINUTES: Record<TaskKind, number> = { learn: 45, recall: 30, review: 20, practice: 40 };

interface Sim { know: number; last: ISODate | null; step: number; studied: boolean }

export interface PlanInput {
  courses: Course[];
  topics: Topic[];
  availability: Availability;
  tasks: PlanTask[];
  mastery: Record<ID, Mastery>;
  logs: StudyLog[];
  today?: ISODate;
}

const knowledgeOf = (t: Topic, m?: Mastery) => (m && m.value != null ? m.value : ((t.confidence - 1) / 4) * 0.8);

export function initialSim(inp: PlanInput, t0: ISODate): Record<ID, Sim> {
  const sim: Record<ID, Sim> = {};
  inp.topics.forEach((t) => {
    let last: ISODate | null = null;
    inp.tasks.forEach((k) => { if (k.topicId === t.id && k.done && k.date <= t0 && (!last || k.date > last)) last = k.date; });
    inp.logs.forEach((l) => { if (l.topicId === t.id) { const d = dateOf(l.ts); if (d <= t0 && (!last || d > last)) last = d; } });
    const m = inp.mastery[t.id];
    sim[t.id] = { know: knowledgeOf(t, m), last, step: 0, studied: !!last || (m?.evidence || 0) > 0 };
  });
  return sim;
}

function apply(s: Sim, day: ISODate) {
  if (s.last && s.step < LADDER.length - 1 && daysBetween(s.last, day) >= LADDER[s.step]) s.step++;
  s.know = s.know + 0.15 * (1 - s.know);
  s.last = day;
  s.studied = true;
}

export function buildPlan(inp: PlanInput): PlanTask[] {
  const t0 = inp.today || todayFn();
  const active = inp.courses.filter((c) => !c.archived && c.examDate > t0);
  const activeIds = new Set(active.map((c) => c.id));
  const topics = inp.topics.filter((t) => activeIds.has(t.courseId));
  const kept = inp.tasks.filter((k) => activeIds.has(k.courseId) && (k.done || k.pinned || k.missed || k.date < t0));
  if (!active.length || !topics.length) return kept;
  const sim = initialSim(inp, t0);
  const last = active.reduce((m, c) => (c.examDate > m ? c.examDate : m), t0);
  const courseById = Object.fromEntries(active.map((c) => [c.id, c]));
  const fresh: PlanTask[] = [];

  for (let d = t0; d < last; d = addDays(d, 1)) {
    // Pinned or skipped sessions on this day use up time; only pinned ones count as studying.
    const fixed = kept.filter((k) => k.date === d && !k.done && k.date >= t0);
    fixed.forEach((k) => !k.missed && sim[k.topicId] && apply(sim[k.topicId], d));
    if (inp.availability.blocked.includes(d)) continue;
    const doneToday = kept.filter((k) => k.date === d && k.done).reduce((a, k) => a + k.minutes, 0);
    let budget = Math.round(inp.availability.hours[weekday(d)] * 60) - fixed.reduce((a, k) => a + k.minutes, 0) - (d === t0 ? doneToday : 0);
    const perTopic: Record<ID, number> = {};
    const perCourse: Record<ID, number> = {};
    fixed.filter((k) => !k.missed).forEach((k) => { perTopic[k.topicId] = (perTopic[k.topicId] || 0) + 1; perCourse[k.courseId] = (perCourse[k.courseId] || 0) + 1; });
    let guard = 0;
    while (budget >= 20 && guard++ < 20) {
      let best: { t: Topic; score: number; kind: TaskKind; reason: PlanReason } | null = null;
      for (const t of topics) {
        const c = courseById[t.courseId];
        const left = daysBetween(d, c.examDate);
        if (left <= 0) continue;
        const s = sim[t.id];
        const gap = clamp(1 - s.know, 0, 1);
        const diff = 0.8 + 0.1 * t.difficulty;
        const urgency = clamp(1 - left / 60, 0, 1);
        const due = s.last ? (daysBetween(s.last, d) >= LADDER[s.step] ? 1 : 0) : 1;
        if (s.know > 0.92 && !due) continue;
        const score = 0.45 * gap * diff * (0.4 + 0.6 * urgency) + 0.35 * urgency + 0.2 * due - 0.25 * (perTopic[t.id] || 0) - 0.05 * (perCourse[t.courseId] || 0);
        let kind: TaskKind;
        let reason: PlanReason;
        if (!s.studied) { kind = 'learn'; reason = { code: 'new' }; }
        else if (left <= 5) { kind = 'practice'; reason = { code: 'exam', value: left }; }
        else if (due && s.know >= 0.6) { kind = 'review'; reason = { code: 'review', value: s.last ? daysBetween(s.last, d) : 0 }; }
        else { kind = 'recall'; reason = { code: 'gap', value: Math.round(s.know * 100) / 100 }; }
        if (!best || score > best.score) best = { t, score, kind, reason };
      }
      if (!best) break;
      const minutes = Math.min(KIND_MINUTES[best.kind], budget);
      if (minutes < 20) break;
      fresh.push({ id: uid(), courseId: best.t.courseId, topicId: best.t.id, date: d, minutes, kind: best.kind, reason: best.reason, done: false, pinned: false, missed: false });
      apply(sim[best.t.id], d);
      perTopic[best.t.id] = (perTopic[best.t.id] || 0) + 1;
      perCourse[best.t.courseId] = (perCourse[best.t.courseId] || 0) + 1;
      budget -= minutes;
    }
  }
  return [...kept, ...fresh].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}

/** Marks overdue undone tasks as missed, then rebuilds the future plan. Returns tasks + number of changed future sessions. */
export function replan(inp: PlanInput): { tasks: PlanTask[]; changed: number } {
  const t0 = inp.today || todayFn();
  const marked = inp.tasks.map((k) => (k.date < t0 && !k.done ? { ...k, missed: true } : k));
  const before = marked.filter((k) => k.date >= t0 && !k.done && !k.pinned && !k.missed).map((k) => k.date + k.topicId + k.kind);
  const tasks = buildPlan({ ...inp, tasks: marked, today: t0 });
  const bag = before.slice();
  let changed = 0;
  tasks.filter((k) => k.date >= t0 && !k.done && !k.pinned && !k.missed).forEach((k) => {
    const i = bag.indexOf(k.date + k.topicId + k.kind);
    if (i >= 0) bag.splice(i, 1);
    else changed++;
  });
  return { tasks, changed: changed + bag.length };
}

/** Rough minimum workload for a course in minutes vs the capacity left before its exam. */
export function workload(course: Course, topics: Topic[], mastery: Record<ID, Mastery>, av: Availability, t0 = todayFn()) {
  const ts = topics.filter((t) => t.courseId === course.id);
  const need = ts.reduce((a, t) => a + (45 + 150 * (1 - knowledgeOf(t, mastery[t.id]))) * (0.8 + 0.1 * t.difficulty), 0);
  let cap = 0;
  for (let d = t0; d < course.examDate; d = addDays(d, 1)) if (!av.blocked.includes(d)) cap += av.hours[weekday(d)] * 60;
  return { need, cap, days: Math.max(0, daysBetween(t0, course.examDate)) };
}
