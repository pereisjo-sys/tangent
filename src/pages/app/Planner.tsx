import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { RefreshCw, ChevronLeft, ChevronRight, X, AlertTriangle, CalendarDays, Info } from 'lucide-react';
import { clsx } from 'clsx';
import { useData, useMastery } from '@/store/data';
import { useT, useFormat } from '@/i18n';
import { Button, Card, CardHeader, Empty, PageHeader, Segmented, Badge } from '@/components/ui';
import { CourseSelect } from '@/components/common';
import { TaskRow, changedToast, kindLabel } from '@/components/TaskRow';
import { workload } from '@/lib/planner';
import { addDays, startOfWeek, today, formatMinutes, daysBetween } from '@/lib/util';
import type { Availability } from '@/lib/types';

export default function Planner() {
  const t = useT();
  const f = useFormat();
  const s = useData();
  const mastery = useMastery();
  const [view, setView] = useState<'week' | 'agenda'>('week');
  const [week, setWeek] = useState(0);
  const [course, setCourse] = useState('all');
  const [av, setAv] = useState<Availability>(s.availability);
  const [block, setBlock] = useState('');
  const [showHow, setShowHow] = useState(false);
  const dirty = JSON.stringify(av) !== JSON.stringify(s.availability);
  const t0 = today();
  const active = s.courses.filter((c) => !c.archived);
  const tasks = useMemo(() => s.tasks.filter((k) => course === 'all' || k.courseId === course), [s.tasks, course]);
  const days = DAYS(t);

  if (!active.length) return <div><PageHeader title={t('Study planner')} /><Empty icon={<CalendarDays className="h-8 w-8" strokeWidth={1.5} />} title={t('No courses to plan')} action={<Link to="/app/courses?new=1"><Button variant="primary">{t('Create a course')}</Button></Link>}>{t('Add a course with an exam date and topics, and Tangent builds a schedule from your available hours.')}</Empty></div>;

  const ws = addDays(startOfWeek(t0), week * 7);
  const weekDays = Array.from({ length: 7 }, (_, i) => addDays(ws, i));
  const missed = s.tasks.filter((k) => k.missed && !k.done && daysBetween(k.date, t0) <= 7);
  const kinds = kindLabel(t);

  return (
    <div>
      <PageHeader title={t('Study planner')} sub={t('A day-by-day schedule built from your exam dates, workload, measured mastery and free time.')}
        actions={<Button onClick={() => changedToast(t, s.replan(), t('Plan recalculated'))}><RefreshCw className="h-4 w-4" />{t('Recalculate')}</Button>} />

      <div className="grid gap-5 xl:grid-cols-[1fr_300px]">
        <div className="min-w-0 space-y-5">
          <Card className="p-5">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <Segmented value={view} onChange={setView} options={[{ value: 'week', label: t('Week') }, { value: 'agenda', label: t('Agenda') }]} label={t('View')} />
              <div className="flex flex-wrap items-center gap-2">
                <CourseSelect value={course} onChange={setCourse} allowAll className="h-8" />
                {view === 'week' && (
                  <div className="flex items-center gap-1">
                    <Button size="icon-sm" onClick={() => setWeek((w) => w - 1)} aria-label={t('Previous week')}><ChevronLeft className="h-4 w-4" /></Button>
                    <Button size="sm" onClick={() => setWeek(0)}>{t('This week')}</Button>
                    <Button size="icon-sm" onClick={() => setWeek((w) => w + 1)} aria-label={t('Next week')}><ChevronRight className="h-4 w-4" /></Button>
                  </div>
                )}
              </div>
            </div>
            {view === 'week' ? (
              <>
                <p className="mb-3 text-[13px] text-mute">{f.date(ws, { day: 'numeric', month: 'long' })} – {f.date(addDays(ws, 6), { day: 'numeric', month: 'long' })}</p>
                <div className="grid gap-2 md:grid-cols-7">
                  {weekDays.map((d) => {
                    const ks = tasks.filter((k) => k.date === d);
                    const blocked = s.availability.blocked.includes(d);
                    const exam = active.find((c) => c.examDate === d);
                    const mins = ks.filter((k) => !k.missed).reduce((a, k) => a + k.minutes, 0);
                    return (
                      <div key={d} className={clsx('min-h-[120px] rounded-md border p-2', d === t0 ? 'border-accent bg-accent-soft/40' : 'border-line bg-bg', blocked && 'bg-[repeating-linear-gradient(135deg,transparent_0_6px,rgb(var(--line))_6px_7px)]')}>
                        <div className="mb-2 text-[12px] leading-tight"><div className={clsx('font-medium', d === t0 ? 'text-accent' : 'text-mute')}>{f.weekday(d)} {f.date(d, { day: 'numeric' })}</div>{mins > 0 && <div className="num text-[11px] text-mute">{formatMinutes(mins)}</div>}</div>
                        {exam && <div className="mb-1.5 rounded bg-ink px-2 py-1 text-[11.5px] font-medium text-on-ink">{t('Exam')}: {exam.name}</div>}
                        <div className="space-y-1.5">
                          {ks.map((k) => (
                            <div key={k.id} title={`${kinds[k.kind]} · ${k.minutes} min`} className={clsx('rounded border border-line bg-card px-1.5 py-1.5 text-[11.5px] leading-snug', k.done && 'opacity-50 line-through', k.missed && !k.done && 'border-bad/40')}>
                              <div className="line-clamp-2 break-words font-medium [hyphens:auto]">{s.topics.find((x) => x.id === k.topicId)?.name}</div>
                              <div className="truncate text-mute">{kinds[k.kind]} · {k.minutes}m</div>
                            </div>
                          ))}
                          {blocked && !ks.length && <span className="text-[11.5px] text-mute">{t('Unavailable')}</span>}
                        </div>
                      </div>
                    );
                  })}
                </div>
                <div className="mt-5 border-t border-line pt-4">
                  <h3 className="eyebrow mb-1">{t('Sessions this week')}</h3>
                  {tasks.filter((k) => k.date >= ws && k.date <= addDays(ws, 6)).length
                    ? <div className="divide-y divide-line">{tasks.filter((k) => k.date >= ws && k.date <= addDays(ws, 6)).map((k) => <TaskRow key={k.id} task={k} showDate />)}</div>
                    : <p className="py-3 text-[14px] text-mute">{t('No sessions this week.')}</p>}
                </div>
              </>
            ) : (
              <div className="space-y-5">
                {Array.from({ length: 21 }, (_, i) => addDays(t0, i)).map((d) => {
                  const ks = tasks.filter((k) => k.date === d);
                  if (!ks.length) return null;
                  return (
                    <section key={d}>
                      <h3 className="mb-1 flex items-baseline gap-2 text-[14px] font-semibold">{d === t0 ? t('Today') : d === addDays(t0, 1) ? t('Tomorrow') : f.long(d)}<span className="num text-[12.5px] font-normal text-mute">{formatMinutes(ks.reduce((a, k) => a + k.minutes, 0))}</span></h3>
                      <div className="divide-y divide-line">{ks.map((k) => <TaskRow key={k.id} task={k} />)}</div>
                    </section>
                  );
                })}
                {!tasks.some((k) => k.date >= t0) && <p className="text-[14px] text-mute">{t('No upcoming sessions. Check your available hours.')}</p>}
              </div>
            )}
          </Card>

          {missed.length > 0 && (
            <Card className="p-5">
              <CardHeader title={t('Missed recently')} sub={t('These topics have been moved into the coming days automatically.')} />
              <div className="divide-y divide-line">{missed.map((k) => <TaskRow key={k.id} task={k} showDate />)}</div>
            </Card>
          )}
        </div>

        <div className="space-y-5">
          <Card className="p-5">
            <CardHeader title={t('Your availability')} sub={t('Hours you can study on a normal week.')} />
            <div className="space-y-2.5">
              {days.map((d, i) => (
                <div key={d} className="grid grid-cols-[40px_1fr_52px] items-center gap-3 text-[13.5px]">
                  <label htmlFor={'h' + i}>{d}</label>
                  <input id={'h' + i} type="range" min={0} max={8} step={0.5} value={av.hours[i]} onChange={(e) => { const h = [...av.hours] as Availability['hours']; h[i] = Number(e.target.value); setAv({ ...av, hours: h }); }} />
                  <span className="num text-right text-mute">{av.hours[i]} h</span>
                </div>
              ))}
            </div>
            <p className="mt-2 text-[12.5px] text-mute">{t('{h} hours per week', { h: av.hours.reduce((a, b) => a + b, 0) })}</p>
            <div className="mt-5">
              <label className="label" htmlFor="blk">{t('Days off (no study)')}</label>
              <div className="flex gap-2">
                <input id="blk" type="date" className="field" min={t0} value={block} onChange={(e) => setBlock(e.target.value)} />
                <Button disabled={!block || av.blocked.includes(block)} onClick={() => { setAv({ ...av, blocked: [...av.blocked, block].sort() }); setBlock(''); }}>{t('Add')}</Button>
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {av.blocked.filter((d) => d >= t0).map((d) => (
                  <Badge key={d} tone="outline">{f.date(d)}<button onClick={() => setAv({ ...av, blocked: av.blocked.filter((x) => x !== d) })} aria-label={t('Remove {d}', { d: f.date(d) })}><X className="h-3 w-3" /></button></Badge>
                ))}
              </div>
            </div>
            <div className="mt-5 flex gap-2">
              <Button variant="primary" disabled={!dirty} onClick={() => changedToast(t, s.setAvailability(av), t('Availability saved'))}>{t('Save and replan')}</Button>
              {dirty && <Button variant="ghost" onClick={() => setAv(s.availability)}>{t('Reset')}</Button>}
            </div>
          </Card>

          <Card className="p-5">
            <CardHeader title={t('Workload check')} />
            <ul className="space-y-4">
              {active.map((c) => {
                const w = workload(c, s.topics, mastery, s.availability);
                const short = w.cap < w.need;
                return (
                  <li key={c.id} className="text-[13.5px]">
                    <div className="flex justify-between gap-2"><span className="truncate font-medium">{c.name}</span><span className="text-mute">{t('{n} days', { n: w.days })}</span></div>
                    <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-side"><div className={clsx('h-full rounded-full', short ? 'bg-bad' : 'bg-accent')} style={{ width: `${Math.min(100, (w.need / Math.max(1, w.cap)) * 100)}%` }} /></div>
                    <p className="mt-1 text-[12.5px] text-mute">{t('About {need} needed, {cap} available', { need: formatMinutes(w.need), cap: formatMinutes(w.cap) })}</p>
                    {short && <p className="mt-1 flex items-start gap-1.5 text-[12.5px] text-bad"><AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />{t('Not enough time at your current hours. Add hours, remove days off, or focus on the most important topics.')}</p>}
                  </li>
                );
              })}
            </ul>
            <p className="mt-4 text-[12px] text-mute">{t('Available time is shared between courses, so the estimate per course is optimistic when exams overlap.')}</p>
          </Card>

          <Card className="p-5">
            <button className="flex w-full items-center justify-between text-left text-[14px] font-semibold" onClick={() => setShowHow((v) => !v)} aria-expanded={showHow}><span className="flex items-center gap-2"><Info className="h-4 w-4 text-mute" />{t('How the plan is made')}</span><ChevronRight className={clsx('h-4 w-4 transition-transform', showHow && 'rotate-90')} /></button>
            {showHow && (
              <div className="mt-3 space-y-2 text-[13px] leading-relaxed text-mute">
                <p>{t('Each day, Tangent fills your free time with the topic that has the highest priority at that moment. Priority combines:')}</p>
                <ul className="list-disc space-y-1 pl-5">
                  <li>{t('the knowledge gap: measured mastery when you have practised a topic, otherwise your own confidence rating;')}</li>
                  <li>{t('topic difficulty;')}</li>
                  <li>{t('how close the exam is;')}</li>
                  <li>{t('whether a spaced review is due (after 1, 3, 7 and 14 days).')}</li>
                </ul>
                <p>{t('New topics start with a learning session. Close to the exam, sessions switch to exam-style practice. Completed, skipped and pinned sessions stay; the rest is recalculated whenever something changes.')}</p>
              </div>
            )}
          </Card>
          <p className="px-1 text-[12px] text-mute">{toastHint(t)}</p>
        </div>
      </div>
    </div>
  );
}

const DAYS = (t: (s: string) => string) => [t('Mon'), t('Tue'), t('Wed'), t('Thu'), t('Fri'), t('Sat'), t('Sun')];
const toastHint = (t: (s: string) => string) => t('Tip: tick a session when you finish it. The time is logged and the rest of the plan adapts.');
