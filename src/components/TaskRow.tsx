import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { clsx } from 'clsx';
import { Play, CalendarClock, SkipForward, Pin } from 'lucide-react';
import type { PlanTask } from '@/lib/types';
import { useData } from '@/store/data';
import { useT, useFormat, type TFn } from '@/i18n';
import { today, addDays } from '@/lib/util';
import { Button, Badge, Modal, toast } from './ui';

export const kindLabel = (t: TFn) => ({ learn: t('Learn'), recall: t('Active recall'), review: t('Review'), practice: t('Practice') });

export function reasonText(t: TFn, k: PlanTask) {
  const r = k.reason;
  switch (r.code) {
    case 'new': return t('Not studied yet');
    case 'gap': return t('Estimated knowledge {n}%', { n: Math.round((r.value || 0) * 100) });
    case 'review': return t('Spaced review: last studied {n} days ago', { n: r.value || 0 });
    case 'exam': return t('Exam in {n} days: practise under exam conditions', { n: r.value || 0 });
    default: return t('Added by you');
  }
}

export const kindHint = (t: TFn) => ({
  learn: t('Read the material, then close it and write down the main ideas from memory.'),
  recall: t('Without notes, write out everything you know, then check and fill the gaps.'),
  review: t('Quick retrieval: flashcards or a few questions on this topic.'),
  practice: t('Answer exam-style questions under time pressure.'),
});

export function changedToast(t: TFn, n: number, what: string) {
  toast(n ? t('{what}. {n} upcoming sessions were rescheduled.', { what, n }) : t('{what}. Your plan is unchanged.', { what }));
}

export function TaskRow({ task, showDate, showCourse = true }: { task: PlanTask; showDate?: boolean; showCourse?: boolean }) {
  const t = useT();
  const f = useFormat();
  const nav = useNavigate();
  const { topics, courses, toggleTask, moveTask, skipTask } = useData();
  const [moving, setMoving] = useState(false);
  const [date, setDate] = useState(task.date);
  const topic = topics.find((x) => x.id === task.topicId);
  const course = courses.find((c) => c.id === task.courseId);
  const t0 = today();
  const future = task.date > t0;
  const maxDate = course ? addDays(course.examDate, -1) : undefined;
  const label = kindLabel(t)[task.kind];

  return (
    <div className={clsx('group flex items-start gap-3 py-3', task.done && 'opacity-60')}>
      <input type="checkbox" checked={task.done} disabled={future}
        title={future ? t('You can complete this on the day') : undefined}
        onChange={() => changedToast(t, toggleTask(task.id), task.done ? t('Session reopened') : t('Session completed and logged'))}
        className="mt-[3px] h-4 w-4 shrink-0 cursor-pointer disabled:cursor-not-allowed" aria-label={t('Mark as done')} />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className={clsx('text-[14.5px] font-medium', task.done && 'line-through')}>{topic?.name || t('Removed topic')}</span>
          <Badge tone={task.kind === 'learn' ? 'accent' : 'neutral'}>{label}</Badge>
          {task.pinned && <Pin className="h-3 w-3 text-mute" aria-label={t('Pinned')} />}
          {task.missed && !task.done && <Badge tone="bad">{t('Missed')}</Badge>}
        </div>
        <div className="mt-0.5 text-[12.5px] text-mute">
          {showCourse && course && <>{course.name} · </>}
          {showDate && <>{f.weekday(task.date)} {f.date(task.date)} · </>}
          {task.minutes} min · {reasonText(t, task)}
        </div>
      </div>
      {!task.done && (
        <div className="flex shrink-0 items-center gap-0.5 opacity-100 sm:opacity-60 sm:group-hover:opacity-100 sm:focus-within:opacity-100">
          {!future && !task.missed && (
            <Button size="icon-sm" variant="ghost" title={t('Start in focus mode')} aria-label={t('Start in focus mode')}
              onClick={() => nav(`/focus?course=${task.courseId}&topic=${task.topicId}&task=${task.id}&min=${task.minutes}`)}><Play className="h-3.5 w-3.5" /></Button>
          )}
          <Button size="icon-sm" variant="ghost" title={t('Reschedule')} aria-label={t('Reschedule')} onClick={() => setMoving(true)}><CalendarClock className="h-3.5 w-3.5" /></Button>
          {!future && !task.missed && (
            <Button size="icon-sm" variant="ghost" title={t('Skip')} aria-label={t('Skip')} onClick={() => changedToast(t, skipTask(task.id), t('Session skipped'))}><SkipForward className="h-3.5 w-3.5" /></Button>
          )}
        </div>
      )}
      <Modal open={moving} onClose={() => setMoving(false)} title={t('Reschedule session')}
        footer={<><Button onClick={() => setMoving(false)}>{t('Cancel')}</Button><Button variant="primary" disabled={!date || date < t0 || (!!maxDate && date > maxDate)}
          onClick={() => { const n = moveTask(task.id, date); setMoving(false); changedToast(t, n, t('Moved to {d}', { d: f.date(date) })); }}>{t('Move session')}</Button></>}>
        <p className="mb-3 text-[14px] text-mute">{topic?.name} · {label} · {task.minutes} min</p>
        <label className="label" htmlFor={'mv' + task.id}>{t('New date')}</label>
        <input id={'mv' + task.id} type="date" className="field" value={date} min={t0} max={maxDate} onChange={(e) => setDate(e.target.value)} />
        <p className="mt-2 text-[12.5px] text-mute">{t('The session is pinned to this date. Other sessions are rearranged around it.')}</p>
      </Modal>
    </div>
  );
}
