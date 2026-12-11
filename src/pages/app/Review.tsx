import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { clsx } from 'clsx';
import { Undo2, X, Check, Pencil } from 'lucide-react';
import { useData } from '@/store/data';
import { usePrefs } from '@/store/prefs';
import { useT } from '@/i18n';
import { Button, Empty, Kbd, Progress, Modal, Field, toast } from '@/components/ui';
import { nextIntervals } from '@/lib/srs';
import { shuffle, today } from '@/lib/util';
import type { Card, Rating, SrsState } from '@/lib/types';
import { newIntroducedToday } from './Flashcards';

const fmtIv = (d: number, t: (s: string, v?: Record<string, string | number>) => string) =>
  d === 0 ? t('<10 min') : d < 30 ? t('{n} d', { n: d }) : d < 365 ? t('{n} mo', { n: Math.round(d / 30) }) : t('{n} y', { n: Math.round(d / 365) });

export default function Review() {
  const { courseId = 'all' } = useParams();
  const t = useT();
  const nav = useNavigate();
  const s = useData();
  const daily = usePrefs((p) => p.dailyNewCards);
  const course = s.courses.find((c) => c.id === courseId);
  const started = useRef(Date.now());

  // Snapshot the queue when the session starts so cards do not jump around while reviewing.
  const [queue, setQueue] = useState<string[]>(() => {
    const t0 = today();
    const pool = s.cards.filter((c) => !c.suspended && (courseId === 'all' || c.courseId === courseId));
    const due = pool.filter((c) => c.srs.due <= t0 && (c.srs.reps > 0 || c.srs.lastReviewed != null)).sort((a, b) => (a.srs.due < b.srs.due ? -1 : 1));
    const left = Math.max(0, daily - newIntroducedToday(s.reviews, s.cards));
    const fresh = pool.filter((c) => c.srs.reps === 0 && c.srs.lastReviewed == null).slice(0, left);
    return shuffle(due).concat(fresh).map((c) => c.id);
  });
  const [total] = useState(queue.length);
  const [flipped, setFlipped] = useState(false);
  const [history, setHistory] = useState<{ cardId: string; reviewId: string; prev: SrsState; rating: Rating; requeued: boolean }[]>([]);
  const [editing, setEditing] = useState<Card | null>(null);
  const [logged, setLogged] = useState(false);
  const card = s.cards.find((c) => c.id === queue[0]);
  const done = queue.length === 0;
  const ivs = useMemo(() => (card ? nextIntervals(card.srs) : null), [card]);

  const rate = useCallback((r: Rating) => {
    if (!card || !flipped) return;
    const prev = card.srs;
    const rev = s.rateCard(card.id, r);
    if (!rev) return;
    const requeue = r === 1;
    setHistory((h) => [...h, { cardId: card.id, reviewId: rev.id, prev, rating: r, requeued: requeue }]);
    setQueue((q) => (requeue ? [...q.slice(1), q[0]] : q.slice(1)));
    setFlipped(false);
  }, [card, flipped, s]);

  const undo = useCallback(() => {
    const last = history[history.length - 1];
    if (!last) return;
    s.undoReview(last.reviewId, last.prev);
    setHistory((h) => h.slice(0, -1));
    setQueue((q) => (last.requeued ? [last.cardId, ...q.filter((_, i) => i !== q.length - 1)] : [last.cardId, ...q]));
    setFlipped(true);
  }, [history, s]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (editing || /input|textarea|select/i.test((e.target as HTMLElement).tagName)) return;
      if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); if (!flipped) setFlipped(true); else if (e.key === 'Enter' || e.key === ' ') rate(3); }
      else if (['1', '2', '3', '4'].includes(e.key) && flipped) rate(Number(e.key) as Rating);
      else if (e.key.toLowerCase() === 'u' || ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z')) { e.preventDefault(); undo(); }
      else if (e.key.toLowerCase() === 'e' && card) setEditing(card);
      else if (e.key === 'Escape') nav('/app/flashcards');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [flipped, rate, undo, card, editing, nav]);

  // Log study time once the session is finished.
  useEffect(() => {
    if (done && history.length && !logged) {
      const minutes = Math.max(1, Math.round((Date.now() - started.current) / 60000));
      const courses = [...new Set(history.map((h) => s.cards.find((c) => c.id === h.cardId)?.courseId).filter(Boolean))] as string[];
      s.log({ minutes, kind: 'flashcards', courseId: courses.length === 1 ? courses[0] : undefined, note: `${history.length} reviews` });
      setLogged(true);
    }
  }, [done, history, logged, s]);

  if (total === 0) {
    return <Empty title={t('Nothing to review right now')} action={<><Link to="/app/flashcards"><Button>{t('Back to decks')}</Button></Link><Link to={courseId === 'all' ? '/app/flashcards' : `/app/flashcards/deck/${courseId}?new=1`}><Button variant="primary">{t('Add cards')}</Button></Link></>}>{t('All due cards are done and today’s new-card limit is reached. Come back tomorrow, or raise the daily limit in Settings.')}</Empty>;
  }

  if (done) {
    const counts = [1, 2, 3, 4].map((r) => history.filter((h) => h.rating === r).length);
    const unique = new Set(history.map((h) => h.cardId)).size;
    return (
      <div className="mx-auto max-w-lg py-10 text-center">
        <p className="eyebrow">{t('Session complete')}</p>
        <h1 className="display mt-2 text-[34px]">{t('{n} cards reviewed', { n: unique })}</h1>
        <p className="mt-2 text-[14.5px] text-mute">{t('{n} answers in total, including repeats of cards you missed.', { n: history.length })}</p>
        <div className="mx-auto mt-6 grid max-w-sm grid-cols-4 gap-2 text-[13px]">
          {[t('Again'), t('Hard'), t('Good'), t('Easy')].map((l, i) => <div key={l} className="card p-3"><div className="num font-serif text-[24px]">{counts[i]}</div><div className="text-mute">{l}</div></div>)}
        </div>
        <p className="mt-4 text-[12.5px] text-mute">{t('Study time has been added to your log.')}</p>
        <div className="mt-6 flex justify-center gap-2"><Button onClick={undo} disabled={!history.length}><Undo2 className="h-4 w-4" />{t('Undo last')}</Button><Link to="/app/flashcards"><Button variant="primary">{t('Back to decks')}</Button></Link></div>
      </div>
    );
  }

  if (!card) return null;
  const doneCount = total - new Set(queue).size;
  const isNew = card.srs.reps === 0 && card.srs.lastReviewed == null;
  const cName = course?.name || s.courses.find((c) => c.id === card.courseId)?.name;
  const topic = s.topics.find((x) => x.id === card.topicId);

  return (
    <div className="mx-auto max-w-2xl">
      <div className="mb-4 flex items-center gap-3">
        <Button size="icon-sm" variant="ghost" onClick={() => nav('/app/flashcards')} aria-label={t('End session')}><X className="h-4 w-4" /></Button>
        <Progress value={Math.max(0, doneCount) / total} label={t('Session progress')} />
        <span className="num shrink-0 text-[13px] text-mute">{queue.length} {t('left')}</span>
      </div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-[12.5px] text-mute">
        <span>{[cName, topic?.name].filter(Boolean).join(' · ')}</span>
        <span className="flex items-center gap-2">{isNew && <span className="rounded bg-accent-soft px-1.5 py-0.5 text-accent">{t('New')}</span>}<button className="inline-flex items-center gap-1 hover:text-ink" onClick={() => setEditing(card)}><Pencil className="h-3 w-3" />{t('Edit')}</button></span>
      </div>

      <button className="flip block w-full text-left" onClick={() => setFlipped((f) => !f)} aria-label={flipped ? t('Show question') : t('Show answer')} aria-live="polite">
        <div className={clsx('flip-inner relative min-h-[300px]', flipped && 'on')}>
          <div className="flip-face card absolute inset-0 flex flex-col items-center justify-center p-8 text-center">
            <p className="font-serif text-[24px] leading-snug sm:text-[26px]">{card.front}</p>
            <p className="absolute bottom-4 text-[12px] text-mute">{t('Recall the answer, then press Space to flip')}</p>
          </div>
          <div className="flip-face flip-back card absolute inset-0 flex flex-col items-center justify-center p-8 text-center">
            <p className="mb-4 text-[13px] text-mute">{card.front}</p>
            <p className="text-[18px] leading-relaxed">{card.back}</p>
          </div>
        </div>
      </button>

      <div className="mt-5">
        {!flipped ? (
          <Button variant="primary" size="lg" className="w-full justify-center" onClick={() => setFlipped(true)}>{t('Show answer')} <Kbd>Space</Kbd></Button>
        ) : (
          <div className="grid grid-cols-4 gap-2">
            {([1, 2, 3, 4] as Rating[]).map((r) => (
              <button key={r} onClick={() => rate(r)} className={clsx('flex flex-col items-center gap-0.5 rounded-md border py-2.5 text-[14px] font-medium transition-colors',
                r === 1 ? 'border-line bg-card text-bad hover:border-bad/50' : r === 3 ? 'border-accent bg-accent text-white dark:text-on-ink hover:bg-accent/90' : 'border-line bg-card hover:border-mute/50')}>
                {[t('Again'), t('Hard'), t('Good'), t('Easy')][r - 1]}
                <span className={clsx('num text-[11.5px] font-normal', r === 3 ? 'opacity-80' : 'text-mute')}>{ivs && fmtIv(ivs[r], t)} · {r}</span>
              </button>
            ))}
          </div>
        )}
      </div>
      <div className="mt-5 flex flex-wrap items-center justify-between gap-3 text-[12px] text-mute">
        <span className="flex flex-wrap items-center gap-x-3 gap-y-1"><span><Kbd>Space</Kbd> {t('flip')}</span><span><Kbd>1</Kbd>–<Kbd>4</Kbd> {t('rate')}</span><span><Kbd>U</Kbd> {t('undo')}</span><span><Kbd>E</Kbd> {t('edit')}</span><span><Kbd>Esc</Kbd> {t('quit')}</span></span>
        <Button size="sm" variant="ghost" onClick={undo} disabled={!history.length}><Undo2 className="h-3.5 w-3.5" />{t('Undo')}</Button>
      </div>
      {editing && <CardEditor card={editing} onClose={() => setEditing(null)} />}
    </div>
  );
}

export function CardEditor({ card, onClose, courseId, topicDefault }: { card?: Card; onClose: () => void; courseId?: string; topicDefault?: string }) {
  const t = useT();
  const s = useData();
  const cid = card?.courseId || courseId || '';
  const topics = s.topics.filter((x) => x.courseId === cid);
  const [front, setFront] = useState(card?.front || '');
  const [back, setBack] = useState(card?.back || '');
  const [topicId, setTopicId] = useState(card?.topicId || topicDefault || '');
  const [err, setErr] = useState('');
  const [again, setAgain] = useState(false);
  const save = () => {
    if (!front.trim() || !back.trim()) return setErr(t('Both sides need text.'));
    if (card) { s.updateCard(card.id, { front: front.trim(), back: back.trim(), topicId: topicId || undefined }); toast(t('Card saved')); onClose(); return; }
    s.addCards([{ id: Math.random().toString(36).slice(2, 12), courseId: cid, topicId: topicId || undefined, front: front.trim(), back: back.trim(), source: 'manual', createdAt: Date.now(), srs: { ease: 2.5, interval: 0, reps: 0, lapses: 0, due: today() } }]);
    toast(t('Card added'));
    if (again) { setFront(''); setBack(''); setErr(''); } else onClose();
  };
  return (
    <Modal open onClose={onClose} title={card ? t('Edit card') : t('New card')}
      footer={<>{!card && <label className="mr-auto flex items-center gap-2 text-[13px] text-mute"><input type="checkbox" checked={again} onChange={(e) => setAgain(e.target.checked)} />{t('Add another')}</label>}<Button onClick={onClose}>{t('Cancel')}</Button><Button variant="primary" onClick={save}><Check className="h-4 w-4" />{card ? t('Save') : t('Add card')}</Button></>}>
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); save(); }} onKeyDown={(e) => { if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') save(); }}>
        <Field label={t('Front (question)')}>{(id) => <textarea id={id} className="field min-h-[80px]" value={front} maxLength={1000} onChange={(e) => setFront(e.target.value)} />}</Field>
        <Field label={t('Back (answer)')}>{(id) => <textarea id={id} className="field min-h-[100px]" value={back} maxLength={2000} onChange={(e) => setBack(e.target.value)} />}</Field>
        <Field label={t('Topic')}>{(id) => <select id={id} className="field" value={topicId} onChange={(e) => setTopicId(e.target.value)}><option value="">{t('No topic')}</option>{topics.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select>}</Field>
        {err && <p className="text-[13px] text-bad" role="alert">{err}</p>}
        <p className="text-[12px] text-mute">{t('Tip: keep one idea per card. Press Ctrl+Enter to save.')}</p>
      </form>
    </Modal>
  );
}
