import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { clsx } from 'clsx';
import { Flag, ChevronLeft, ChevronRight, Clock } from 'lucide-react';
import { useData } from '@/store/data';
import { useT } from '@/i18n';
import { Button, Card, Empty, Badge, confirmDialog, toast } from '@/components/ui';
import { estimateOpenAnswer } from '@/lib/generate';
import type { ExamItem } from '@/lib/types';
import { pad } from '@/lib/util';

export default function ExamTake() {
  const { id = '' } = useParams();
  const t = useT();
  const nav = useNavigate();
  const s = useData();
  const a = s.attempts.find((x) => x.id === id);
  const [i, setI] = useState(0);
  const [now, setNow] = useState(Date.now());
  const submitted = useRef(false);

  const submit = useCallback((auto = false) => {
    const st = useData.getState();
    const att = st.attempts.find((x) => x.id === id);
    if (!att || att.status === 'finished' || submitted.current) return;
    submitted.current = true;
    const items: ExamItem[] = att.items.map((it) => {
      const q = st.questions.find((x) => x.id === it.questionId);
      if (!q) return { ...it, score: undefined };
      if (it.type === 'mcq') { const ok = it.choice === q.answerIndex; return { ...it, correct: ok, score: ok ? 1 : 0 }; }
      const est = estimateOpenAnswer(it.text || '', q.keywords || [], q.modelAnswer || '');
      return { ...it, estimate: est, score: est, correct: est >= 0.6 };
    });
    const end = Date.now();
    st.updateAttempt(id, { items, status: 'finished', finishedAt: end });
    const minutes = Math.max(1, Math.round((end - (att.startedAt || att.createdAt)) / 60000));
    st.log({ minutes: att.timed && att.minutes ? Math.min(minutes, att.minutes) : Math.min(minutes, 240), kind: 'exam', courseId: att.courseId, note: `${items.length} questions` });
    if (auto) toast(t('Time is up. Your exam was submitted.'));
    nav(`/app/exams/${id}/results`, { replace: true });
  }, [id, nav, t]);

  const endsAt = a?.timed && a.minutes ? (a.startedAt || a.createdAt) + a.minutes * 60000 : null;
  useEffect(() => {
    if (!endsAt) return;
    const h = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(h);
  }, [endsAt]);
  useEffect(() => { if (endsAt && now >= endsAt) submit(true); }, [now, endsAt, submit]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (/input|textarea|select/i.test((e.target as HTMLElement).tagName)) return;
      if (!a) return;
      if (e.key === 'ArrowRight') setI((x) => Math.min(a.items.length - 1, x + 1));
      if (e.key === 'ArrowLeft') setI((x) => Math.max(0, x - 1));
      const it = a.items[i];
      if (it?.type === 'mcq' && /^[1-6]$/.test(e.key)) {
        const k = Number(e.key) - 1;
        if (it.order && k < it.order.length) setItem(i, { choice: it.order[k] });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  if (!a) return <Empty title={t('Exam not found')} action={<Link to="/app/exams"><Button>{t('Back to practice exams')}</Button></Link>} />;
  if (a.status === 'finished') { nav(`/app/exams/${id}/results`, { replace: true }); return null; }

  const setItem = (k: number, p: Partial<ExamItem>) => s.updateAttempt(id, { items: a.items.map((x, j) => (j === k ? { ...x, ...p } : x)) });
  const it = a.items[i];
  const q = s.questions.find((x) => x.id === it.questionId);
  const answered = (x: ExamItem) => (x.type === 'mcq' ? x.choice != null : !!x.text?.trim());
  const left = endsAt ? Math.max(0, Math.round((endsAt - now) / 1000)) : null;
  const topic = s.topics.find((x) => x.id === it.topicId);

  const finish = async () => {
    const open = a.items.filter((x) => !answered(x)).length;
    if (await confirmDialog({ title: t('Submit your exam?'), body: open ? t('{n} questions are unanswered and will count as wrong.', { n: open }) : t('You have answered every question.'), confirm: t('Submit') })) submit();
  };

  return (
    <div className="mx-auto max-w-3xl">
      <div className="sticky top-14 z-10 -mx-4 mb-5 flex items-center justify-between gap-3 border-b border-line bg-bg/95 px-4 py-3 backdrop-blur sm:mx-0 sm:rounded-lg sm:border sm:px-4">
        <span className="text-[14px] font-medium">{t('Question {a} of {b}', { a: i + 1, b: a.items.length })}</span>
        <div className="flex items-center gap-3">
          {left != null && <span className={clsx('num inline-flex items-center gap-1.5 text-[14px] font-medium', left < 60 ? 'text-bad' : left < 300 ? 'text-warn' : '')} role="timer" aria-label={t('Time left')}><Clock className="h-4 w-4" />{pad(Math.floor(left / 60))}:{pad(left % 60)}</span>}
          <Button size="sm" variant="primary" onClick={finish}>{t('Submit')}</Button>
        </div>
      </div>

      <Card className="p-6">
        {!q ? <p className="text-mute">{t('This question was deleted.')}</p> : (
          <>
            <div className="mb-4 flex flex-wrap items-center gap-2">
              <Badge>{q.type === 'mcq' ? t('Multiple choice') : t('Open question')}</Badge>
              {topic && <Badge tone="outline">{topic.name}</Badge>}
              <Badge tone="outline">{[t('Easy'), t('Medium'), t('Hard')][q.difficulty - 1]}</Badge>
              <button className={clsx('ml-auto inline-flex items-center gap-1 text-[13px]', it.flagged ? 'text-warn' : 'text-mute hover:text-ink')} onClick={() => setItem(i, { flagged: !it.flagged })} aria-pressed={!!it.flagged}><Flag className="h-3.5 w-3.5" />{it.flagged ? t('Flagged') : t('Flag for review')}</button>
            </div>
            <h2 className="font-serif text-[21px] leading-snug">{q.prompt}</h2>
            {q.type === 'mcq' ? (
              <div className="mt-5 space-y-2" role="radiogroup" aria-label={t('Answer options')}>
                {(it.order || q.options!.map((_, k) => k)).map((oi, k) => (
                  <button key={oi} role="radio" aria-checked={it.choice === oi} onClick={() => setItem(i, { choice: oi })}
                    className={clsx('flex w-full items-start gap-3 rounded-md border px-4 py-3 text-left text-[14.5px] transition-colors', it.choice === oi ? 'border-accent bg-accent-soft' : 'border-line hover:border-mute/50')}>
                    <span className={clsx('mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border text-[11px]', it.choice === oi ? 'border-accent bg-accent text-white dark:text-on-ink' : 'border-line text-mute')}>{String.fromCharCode(65 + k)}</span>
                    {q.options![oi]}
                  </button>
                ))}
              </div>
            ) : (
              <div className="mt-5">
                <label className="label" htmlFor="ans">{t('Your answer')}</label>
                <textarea id="ans" className="field min-h-[220px] text-[15px]" value={it.text || ''} onChange={(e) => setItem(i, { text: e.target.value })} placeholder={t('Define the key terms, explain the mechanism, give an example.')} />
                <p className="mt-1 text-[12px] text-mute">{t('{n} words', { n: (it.text || '').trim() ? (it.text || '').trim().split(/\s+/).length : 0 })}</p>
              </div>
            )}
          </>
        )}
        <div className="mt-6 flex items-center justify-between gap-2 border-t border-line pt-4">
          <Button onClick={() => setI(i - 1)} disabled={i === 0}><ChevronLeft className="h-4 w-4" />{t('Previous')}</Button>
          {i < a.items.length - 1 ? <Button variant="primary" onClick={() => setI(i + 1)}>{t('Next')}<ChevronRight className="h-4 w-4" /></Button> : <Button variant="primary" onClick={finish}>{t('Submit exam')}</Button>}
        </div>
      </Card>

      <nav className="mt-5 flex flex-wrap gap-1.5" aria-label={t('Questions')}>
        {a.items.map((x, k) => (
          <button key={k} onClick={() => setI(k)} aria-current={k === i} aria-label={t('Question {a}', { a: k + 1 })}
            className={clsx('num relative h-8 w-8 rounded-md border text-[12.5px]', k === i ? 'border-ink bg-ink text-on-ink' : answered(x) ? 'border-accent/50 bg-accent-soft' : 'border-line bg-card text-mute')}>
            {k + 1}{x.flagged && <span className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full bg-warn" />}
          </button>
        ))}
      </nav>
      <p className="mt-3 text-[12px] text-mute">{t('Use ← → to move between questions and 1–4 to pick an option. Your answers are saved as you go.')}</p>
    </div>
  );
}
