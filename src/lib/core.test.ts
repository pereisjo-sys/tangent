import { describe, it, expect } from 'vitest';
import { schedule, newSrs, nextIntervals } from './srs';
import { generateContent, cardsFrom, questionsFrom, estimateOpenAnswer } from './generate';
import { buildDemo } from '@/data/demo';
import { computeMastery } from './mastery';
import { replan } from './planner';
import { coachReply } from './coach';
import { translate } from '@/i18n';
import { today } from './util';

describe('srs', () => {
  it('orders intervals Again < Hard < Good < Easy', () => {
    let s = newSrs();
    for (let i = 0; i < 5; i++) {
      const iv = nextIntervals(s);
      expect(iv[1]).toBe(0);
      expect(iv[2]).toBeLessThan(iv[3]);
      expect(iv[3]).toBeLessThan(iv[4]);
      s = schedule(s, 3);
    }
    expect(s.interval).toBeGreaterThan(10);
  });
  it('lapses on Again and keeps ease above 1.3', () => {
    let s = newSrs();
    for (let i = 0; i < 12; i++) s = schedule(s, 1);
    expect(s.ease).toBeGreaterThanOrEqual(1.3);
    expect(s.interval).toBe(0);
    expect(s.lapses).toBe(12);
  });
});

describe('demo + generation', () => {
  const d = buildDemo();
  it('extracts definitions, concepts and a sectioned summary from the notes', () => {
    const g = d.materials[0].generated!;
    expect(g.definitions.length).toBeGreaterThan(10);
    expect(g.concepts.length).toBeGreaterThan(8);
    expect(g.summary.length).toBeGreaterThan(1);
    console.log(g.definitions.slice(0, 8).map((x) => x.term + ' :: ' + x.definition.slice(0, 60)));
    console.log(g.concepts.map((c) => c.term).join(', '));
    console.log(g.summary.map((s) => s.heading + ' -> ' + s.points.length));
  });
  it('builds cards and questions', () => {
    const g = generateContent(d.materials[1].text);
    const cs = cardsFrom(g, d.materials[1].text, { courseId: 'x' }, 'en');
    const qs = questionsFrom(g, d.materials[1].text, { courseId: 'x' }, 'en');
    expect(cs.length).toBeGreaterThan(8);
    expect(qs.filter((q) => q.type === 'mcq').every((q) => q.options!.length === 4 && q.answerIndex! >= 0)).toBe(true);
    expect(qs.some((q) => q.type === 'open')).toBe(true);
    console.log(cs.slice(-3).map((c) => c.front + ' => ' + c.back));
    console.log(qs.slice(-2).map((q) => q.prompt));
  });
  it('estimates open answers', () => {
    const good = estimateOpenAnswer('A tax equal to marginal external cost raises private cost to social cost so the efficient quantity is produced', ['private', 'social', 'marginal', 'cost', 'tax', 'efficient', 'quantity']);
    const bad = estimateOpenAnswer('I do not know', ['private', 'social', 'marginal', 'cost', 'tax', 'efficient', 'quantity']);
    expect(good).toBeGreaterThan(0.7);
    expect(bad).toBeLessThan(0.2);
  });
  it('computes mastery from evidence and plans the future', () => {
    const m = computeMastery(d.topics, d.attempts, d.reviews);
    const micro = d.topics.filter((t) => t.courseId === 'demo-micro');
    expect(micro.every((t) => m[t.id].value != null)).toBe(true);
    expect(m['demo-ht'].level).toBe('none');
    console.log(micro.map((t) => t.name + ' ' + Math.round((m[t.id].value || 0) * 100) + '% n=' + m[t.id].evidence).join(' | '));
    const { tasks } = replan({ courses: d.courses, topics: d.topics, availability: d.availability, tasks: d.tasks, mastery: m, logs: d.logs });
    const future = tasks.filter((k) => k.date >= today());
    expect(future.length).toBeGreaterThan(30);
    expect(future.some((k) => k.courseId === 'demo-stats')).toBe(true);
    expect(future.filter((k) => k.date === d.availability.blocked[0]).length).toBe(0);
    const byTopic: Record<string, number> = {};
    future.forEach((k) => (byTopic[k.topicId] = (byTopic[k.topicId] || 0) + k.minutes));
    console.log(byTopic);
  });
  it('offline coach answers in each mode', () => {
    const t = translate('en');
    const base = { thread: [], materials: d.materials, cards: d.cards, questions: d.questions, topics: d.topics.filter((x) => x.courseId === 'demo-micro'), t };
    for (const mode of ['simple', 'depth', 'example', 'test', 'socratic', 'exam'] as const) {
      const r = coachReply({ ...base, mode, input: 'deadweight loss of a tax' });
      expect(r.content.length).toBeGreaterThan(20);
    }
    const q = coachReply({ ...base, mode: 'test', input: 'monopoly' });
    const a = coachReply({ ...base, mode: 'test', input: 'marginal revenue equals marginal cost', thread: [q] });
    expect(a.content).toMatch(/Estimated match/);
  });
});
