import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { clsx } from 'clsx';
import { Check, X, RotateCcw, Sparkles, Info } from 'lucide-react';
import { useData } from '@/store/data';
import { usePrefs } from '@/store/prefs';
import { useT, useFormat } from '@/i18n';
import { Button, Card, CardHeader, Empty, Badge, Segmented, Progress, Stat, toast } from '@/components/ui';
import { aiGrade, aiReady, AiError } from '@/lib/ai';
import { pct, formatMinutes } from '@/lib/util';
import { toItems } from './Exams';

export default function ExamResult() {
  const { id = '' } = useParams();
  const t = useT();
  const f = useFormat();
  const nav = useNavigate();
  const s = useData();
  const prefs = usePrefs();
  const a = s.attempts.find((x) => x.id === id);
  const [filter, setFilter] = useState<'all' | 'wrong'>('all');
  const [grading, setGrading] = useState<number | null>(null);

  const stats = useMemo(() => {
    if (!a) return null;
    const mcq = a.items.filter((i) => i.type === 'mcq');
    const open = a.items.filter((i) => i.type === 'open');
    const byTopic = new Map<string, { n: number; s: number }>();
    a.items.forEach((i) => { const k = i.topicId || '_'; const v = byTopic.get(k) || { n: 0, s: 0 }; v.n++; v.s += i.score || 0; byTopic.set(k, v); });
    return {
      total: a.items.length ? a.items.reduce((x, i) => x + (i.score || 0), 0) / a.items.length : 0,
      mcq: mcq.length ? mcq.filter((i) => i.correct).length / mcq.length : null,
      mcqN: mcq.length, openN: open.length,
      open: open.length ? open.reduce((x, i) => x + (i.score || 0), 0) / open.length : null,
      topics: [...byTopic.entries()].map(([k, v]) => ({ id: k, name: s.topics.find((x) => x.id === k)?.name || t('No topic'), acc: v.s / v.n, n: v.n })).sort((x, y) => x.acc - y.acc),
    };
  }, [a, s.topics, t]);

  if (!a || !stats) return <Empty title={t('Results not found')} action={<Link to="/app/exams"><Button>{t('Back to practice exams')}</Button></Link>} />;
  if (a.status !== 'finished') return <Empty title={t('This exam is still in progress')} action={<Link to={`/app/exams/${id}`}><Button variant="primary">{t('Resume')}</Button></Link>} />;

  const setSelf = (k: number, v: number) => {
    s.updateAttempt(id, { items: a.items.map((x, j) => (j === k ? { ...x, selfScore: v, score: v, correct: v >= 0.6 } : x)) });
    s.replan();
  };
  const grade = async (k: number) => {
    const it = a.items[k];
    const q = s.questions.find((x) => x.id === it.questionId);
    if (!q) return;
    setGrading(k);
    try {
      const r = await aiGrade(prefs.ai, { lang: prefs.lang, question: q.prompt, model: q.modelAnswer || '', answer: it.text || '' });
      const sc = Math.max(0, Math.min(1, Number(r.score) || 0));
      s.updateAttempt(id, { items: a.items.map((x, j) => (j === k ? { ...x, estimate: sc, score: x.selfScore ?? sc, correct: (x.selfScore ?? sc) >= 0.6, aiFeedback: r.feedback } : x)) });
      toast(t('AI estimate added'));
    } catch (e) { toast(e instanceof AiError ? e.message : t('AI grading failed.'), 'error'); }
    finally { setGrading(null); }
  };
  const retry = () => {
    const wrong = a.items.filter((i) => (i.score ?? 0) < 0.6).map((i) => s.questions.find((q) => q.id === i.questionId)).filter(Boolean);
    if (!wrong.length) return;
    const nid = s.createAttempt({ courseId: a.courseId, timed: false, difficulty: a.difficulty, items: toItems(wrong as NonNullable<typeof wrong[0]>[]), startedAt: Date.now() });
    nav(`/app/exams/${nid}`);
  };
  const duration = a.finishedAt && a.startedAt ? (a.finishedAt - a.startedAt) / 60000 : null;
  const items = a.items.map((it, k) => ({ it, k })).filter(({ it }) => filter === 'all' || (it.score ?? 0) < 0.6);
  const ai = aiReady(prefs.ai);

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[13px] text-mute">{s.courses.find((c) => c.id === a.courseId)?.name} · {f.dateTime(a.finishedAt || a.createdAt)}{duration ? ` · ${formatMinutes(duration)}` : ''}</p>
          <h1 className="display mt-1 text-[34px]">{t('Results')}</h1>
        </div>
        <div className="flex gap-2">
          <Button onClick={retry} disabled={!a.items.some((i) => (i.score ?? 0) < 0.6)}><RotateCcw className="h-4 w-4" />{t('Retry incorrect')}</Button>
          <Link to="/app/exams"><Button variant="primary">{t('New exam')}</Button></Link>
        </div>
      </div>

      <div className="mb-5 grid gap-4 sm:grid-cols-3">
        <Stat label={t('Overall')} value={`${pct(stats.total)}%`} sub={t('{n} questions', { n: a.items.length })} />
        <Stat label={t('Multiple choice')} value={stats.mcq != null ? `${pct(stats.mcq)}%` : '–'} sub={stats.mcqN ? t('{a} of {b} correct', { a: a.items.filter((i) => i.type === 'mcq' && i.correct).length, b: stats.mcqN }) : t('None in this exam')} />
        <Stat label={t('Open questions')} value={stats.open != null ? `${pct(stats.open)}%` : '–'} sub={stats.openN ? t('Estimate, see below') : t('None in this exam')} />
      </div>

      <Card className="mb-5 p-5">
        <CardHeader title={t('Performance by topic')} sub={t('Weakest first. These results now feed your knowledge map and plan.')} />
        <div className="space-y-2.5">
          {stats.topics.map((x) => (
            <div key={x.id} className="grid grid-cols-[minmax(110px,180px)_1fr_80px] items-center gap-3 text-[13.5px]">
              <span className="truncate">{x.name}</span>
              <Progress value={x.acc} tone={x.acc >= 0.75 ? 'accent' : x.acc >= 0.5 ? 'warn' : 'bad'} />
              <span className="num text-right text-mute">{pct(x.acc)}% · {x.n}</span>
            </div>
          ))}
        </div>
      </Card>

      {stats.openN > 0 && (
        <div className="mb-5 flex gap-2.5 rounded-md border border-line bg-side/60 px-4 py-3 text-[13px] text-mute">
          <Info className="mt-0.5 h-4 w-4 shrink-0" />
          <p>{t('Open answers are scored with an estimate based on how many key terms of the model answer you used. Compare with the model answer and set your own score; your score replaces the estimate.')}</p>
        </div>
      )}

      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="text-[15px] font-semibold">{t('Review answers')}</h2>
        <Segmented size="sm" value={filter} onChange={setFilter} options={[{ value: 'all', label: t('All') }, { value: 'wrong', label: t('Incorrect only') }]} label={t('Filter')} />
      </div>
      <div className="space-y-3">
        {items.map(({ it, k }) => {
          const q = s.questions.find((x) => x.id === it.questionId);
          if (!q) return <Card key={k} className="p-4 text-[14px] text-mute">{t('This question was deleted.')}</Card>;
          const ok = (it.score ?? 0) >= 0.6;
          const fb = it.aiFeedback;
          return (
            <Card key={k} className="p-5">
              <div className="flex items-start gap-3">
                <span className={clsx('mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full', ok ? 'bg-good/15 text-good' : 'bg-bad/10 text-bad')}>{ok ? <Check className="h-3.5 w-3.5" /> : <X className="h-3.5 w-3.5" />}</span>
                <div className="min-w-0 flex-1">
                  <p className="text-[12.5px] text-mute">{t('Question {a}', { a: k + 1 })} · {s.topics.find((x) => x.id === q.topicId)?.name || t('No topic')}</p>
                  <p className="mt-1 font-serif text-[17px] leading-snug">{q.prompt}</p>
                  {q.type === 'mcq' ? (
                    <div className="mt-3 space-y-1.5 text-[14px]">
                      {q.options!.map((o, oi) => (
                        <div key={oi} className={clsx('flex items-start gap-2 rounded px-2 py-1', oi === q.answerIndex && 'bg-good/10', oi === it.choice && oi !== q.answerIndex && 'bg-bad/10')}>
                          {oi === q.answerIndex ? <Check className="mt-0.5 h-4 w-4 shrink-0 text-good" /> : oi === it.choice ? <X className="mt-0.5 h-4 w-4 shrink-0 text-bad" /> : <span className="w-4 shrink-0" />}
                          <span>{o}{oi === it.choice && <span className="ml-2 text-[12px] text-mute">({t('your answer')})</span>}</span>
                        </div>
                      ))}
                      {it.choice == null && <p className="text-[13px] text-bad">{t('Not answered')}</p>}
                    </div>
                  ) : (
                    <div className="mt-3 grid gap-3 md:grid-cols-2">
                      <div><p className="eyebrow mb-1">{t('Your answer')}</p><p className="whitespace-pre-wrap text-[14px]">{it.text?.trim() || <span className="text-bad">{t('Not answered')}</span>}</p></div>
                      <div><p className="eyebrow mb-1">{t('Model answer')}</p><p className="text-[14px] text-ink/85">{q.modelAnswer}</p></div>
                      <div className="md:col-span-2 flex flex-wrap items-center gap-2 border-t border-line pt-3">
                        <Badge tone="outline">{t('Estimate {n}%', { n: pct(it.estimate ?? 0) })}</Badge>
                        <span className="text-[13px] text-mute">{t('Your own score:')}</span>
                        <Segmented size="sm" value={it.selfScore ?? -1} onChange={(v) => setSelf(k, v)} label={t('Your own score')} options={[{ value: 0, label: t('Missed') }, { value: 0.5, label: t('Partly') }, { value: 1, label: t('Fully') }]} />
                        {ai && <Button size="sm" onClick={() => grade(k)} loading={grading === k}><Sparkles className="h-3.5 w-3.5" />{t('AI estimate')}</Button>}
                      </div>
                      {fb && <p className="md:col-span-2 rounded-md bg-side/70 px-3 py-2 text-[13.5px]"><span className="font-medium">{t('AI feedback (estimate):')}</span> {fb}</p>}
                    </div>
                  )}
                  {q.explanation && <p className="mt-3 border-l-2 border-accent/50 pl-3 text-[13.5px] text-mute">{q.explanation}</p>}
                </div>
              </div>
            </Card>
          );
        })}
        {!items.length && <p className="text-[14px] text-mute">{t('No incorrect answers. Well done.')}</p>}
      </div>
    </div>
  );
}
