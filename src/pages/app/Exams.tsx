import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { clsx } from 'clsx';
import { FileCheck2, Play, Trash2, Clock, RotateCcw } from 'lucide-react';
import { useData } from '@/store/data';
import { useT, useFormat } from '@/i18n';
import { Button, Card, CardHeader, Empty, PageHeader, Segmented, Badge, confirmDialog, toast } from '@/components/ui';
import { CourseSelect, useActiveCourse } from '@/components/common';
import { shuffle, pct } from '@/lib/util';
import type { ExamItem, Question } from '@/lib/types';

/**
 * Picks questions for a practice exam: interleaves topics, prefers questions answered wrong
 * before and questions not seen recently, and fills up with the rest at random.
 */
export function pickQuestions(pool: Question[], n: number, history: { questionId: string; correct?: boolean; score?: number }[]) {
  const wrong = new Set(history.filter((h) => (h.score ?? (h.correct ? 1 : 0)) < 0.6).map((h) => h.questionId));
  const seen = new Set(history.map((h) => h.questionId));
  const weight = (q: Question) => (wrong.has(q.id) ? 2 : 0) + (seen.has(q.id) ? 0 : 1) + Math.random() * 1.5;
  const byTopic = new Map<string, Question[]>();
  pool.forEach((q) => { const k = q.topicId || '_'; byTopic.set(k, [...(byTopic.get(k) || []), q]); });
  byTopic.forEach((qs, k) => byTopic.set(k, qs.sort((a, b) => weight(b) - weight(a))));
  const out: Question[] = [];
  const keys = shuffle([...byTopic.keys()]);
  while (out.length < n && keys.some((k) => byTopic.get(k)!.length)) {
    for (const k of keys) {
      const q = byTopic.get(k)!.shift();
      if (q) out.push(q);
      if (out.length >= n) break;
    }
  }
  return out;
}

export function toItems(qs: Question[]): ExamItem[] {
  return qs.map((q) => ({ questionId: q.id, topicId: q.topicId, type: q.type, order: q.type === 'mcq' ? shuffle(q.options!.map((_, i) => i)) : undefined }));
}

export default function Exams() {
  const t = useT();
  const f = useFormat();
  const nav = useNavigate();
  const s = useData();
  const active = useActiveCourse();
  const [courseId, setCourseId] = useState(active?.id || '');
  const topics = s.topics.filter((x) => x.courseId === courseId);
  const [sel, setSel] = useState<string[]>([]);
  const [n, setN] = useState(10);
  const [types, setTypes] = useState<'mixed' | 'mcq' | 'open'>('mixed');
  const [diff, setDiff] = useState<'mixed' | 1 | 2 | 3>('mixed');
  const [timed, setTimed] = useState(false);
  const [minutes, setMinutes] = useState(20);

  const chosen = sel.filter((id) => topics.some((x) => x.id === id));
  const pool = useMemo(() => s.questions.filter((q) => q.courseId === courseId
    && (chosen.length === 0 || (q.topicId && chosen.includes(q.topicId)))
    && (types === 'mixed' || q.type === types)
    && (diff === 'mixed' || q.difficulty === diff)), [s.questions, courseId, chosen, types, diff]);
  const suggested = Math.round(Math.min(n, pool.length) * (types === 'open' ? 6 : types === 'mcq' ? 1.5 : 2.5));
  const attempts = s.attempts.filter((a) => a.courseId === courseId).sort((a, b) => b.createdAt - a.createdAt);

  if (!s.courses.filter((c) => !c.archived).length) return <div><PageHeader title={t('Practice exams')} /><Empty icon={<FileCheck2 className="h-8 w-8" strokeWidth={1.5} />} title={t('No courses yet')} action={<Link to="/app/courses?new=1"><Button variant="primary">{t('Create a course')}</Button></Link>}>{t('Practice exams draw on a course’s question bank.')}</Empty></div>;

  const start = () => {
    const history = s.attempts.filter((a) => a.courseId === courseId && a.status === 'finished').flatMap((a) => a.items);
    const qs = pickQuestions(pool, n, history);
    if (!qs.length) return;
    const id = s.createAttempt({ courseId, timed, minutes: timed ? minutes : undefined, difficulty: diff, items: toItems(qs), startedAt: Date.now() });
    nav(`/app/exams/${id}`);
  };

  return (
    <div>
      <PageHeader title={t('Practice exams')} sub={t('Retrieval practice under exam-like conditions. Results update your knowledge map and study plan.')} />
      <div className="grid gap-5 lg:grid-cols-[1.2fr_1fr]">
        <Card className="p-5">
          <CardHeader title={t('New practice exam')} />
          <div className="space-y-5">
            <div><label className="label" htmlFor="ex-course">{t('Course')}</label><CourseSelect id="ex-course" value={courseId} onChange={(v) => { setCourseId(v); setSel([]); }} /></div>
            <div>
              <span className="label">{t('Topics')} <span className="text-mute">({chosen.length ? t('{n} selected', { n: chosen.length }) : t('all')})</span></span>
              <div className="flex flex-wrap gap-1.5">
                {topics.map((x) => {
                  const on = chosen.includes(x.id);
                  const count = s.questions.filter((q) => q.topicId === x.id).length;
                  return (
                    <button key={x.id} aria-pressed={on} onClick={() => setSel(on ? chosen.filter((i) => i !== x.id) : [...chosen, x.id])}
                      className={clsx('rounded-md border px-2.5 py-1.5 text-[13px] transition-colors', on ? 'border-accent bg-accent-soft' : 'border-line hover:border-mute/50', !count && 'opacity-50')}>
                      {x.name} <span className="num text-mute">{count}</span>
                    </button>
                  );
                })}
              </div>
            </div>
            <div className="flex flex-wrap gap-5">
              <div><span className="label">{t('Questions')}</span><Segmented value={n} onChange={setN} options={[5, 10, 15, 20].map((v) => ({ value: v, label: String(v) }))} label={t('Questions')} /></div>
              <div><span className="label">{t('Type')}</span><Segmented value={types} onChange={setTypes} options={[{ value: 'mixed', label: t('Mixed') }, { value: 'mcq', label: t('Multiple choice') }, { value: 'open', label: t('Open') }]} label={t('Type')} /></div>
              <div><span className="label">{t('Difficulty')}</span><Segmented value={diff} onChange={setDiff} options={[{ value: 'mixed', label: t('Mixed') }, { value: 1, label: t('Easy') }, { value: 2, label: t('Medium') }, { value: 3, label: t('Hard') }]} label={t('Difficulty')} /></div>
            </div>
            <div className="flex flex-wrap items-center gap-4">
              <label className="flex items-center gap-2 text-[14px]"><input type="checkbox" checked={timed} onChange={(e) => { setTimed(e.target.checked); if (e.target.checked) setMinutes(Math.max(5, suggested)); }} />{t('Timed')}</label>
              {timed && <label className="flex items-center gap-2 text-[14px]"><input type="number" className="field h-8 w-20" min={1} max={240} value={minutes} onChange={(e) => setMinutes(Math.max(1, Math.min(240, Number(e.target.value) || 1)))} />{t('minutes')}<span className="text-[12.5px] text-mute">({t('suggested {n}', { n: Math.max(5, suggested) })})</span></label>}
            </div>
            <div className="flex flex-wrap items-center gap-3 border-t border-line pt-4">
              <Button variant="primary" onClick={start} disabled={!pool.length}><Play className="h-4 w-4" />{t('Start exam')}</Button>
              <span className="text-[13px] text-mute">
                {pool.length === 0 ? t('No questions match. Add or generate questions for this course.') : pool.length < n ? t('Only {n} questions match, so the exam will be shorter.', { n: pool.length }) : t('{n} questions available', { n: pool.length })}
              </span>
            </div>
            {pool.length === 0 && courseId && <Link to={`/app/courses/${courseId}?tab=questions`} className="text-[13px] text-accent hover:underline">{t('Go to the question bank')}</Link>}
          </div>
        </Card>
        <Card className="p-5">
          <CardHeader title={t('History')} />
          {attempts.length ? (
            <ul className="divide-y divide-line">
              {attempts.map((a) => {
                const scored = a.items.filter((i) => i.score != null);
                const score = scored.length ? scored.reduce((x, i) => x + (i.score || 0), 0) / scored.length : 0;
                return (
                  <li key={a.id} className="flex items-center gap-3 py-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 text-[14px]">{a.status === 'finished' ? <span className="num font-medium">{pct(score)}%</span> : <Badge tone="warn">{t('In progress')}</Badge>}<span className="text-mute">· {t('{n} questions', { n: a.items.length })}</span>{a.timed && <Clock className="h-3.5 w-3.5 text-mute" aria-label={t('Timed')} />}</div>
                      <div className="text-[12.5px] text-mute">{f.dateTime(a.finishedAt || a.createdAt)}</div>
                    </div>
                    {a.status === 'finished'
                      ? <Link to={`/app/exams/${a.id}/results`}><Button size="sm">{t('Results')}</Button></Link>
                      : <Link to={`/app/exams/${a.id}`}><Button size="sm" variant="primary"><RotateCcw className="h-3.5 w-3.5" />{t('Resume')}</Button></Link>}
                    <Button size="icon-sm" variant="ghost" aria-label={t('Delete attempt')} onClick={async () => { if (await confirmDialog({ title: t('Delete this attempt?'), body: t('Its answers will no longer count towards your mastery.'), confirm: t('Delete'), danger: true })) { s.deleteAttempt(a.id); s.replan(); toast(t('Attempt deleted')); } }}><Trash2 className="h-3.5 w-3.5" /></Button>
                  </li>
                );
              })}
            </ul>
          ) : <p className="text-[14px] text-mute">{t('No practice exams yet for this course.')}</p>}
        </Card>
      </div>
    </div>
  );
}
