import { useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Timer, Layers, FileCheck2, MessageCircle, FilePlus2, CalendarDays, FileText, Flame, ArrowRight, GraduationCap, ClipboardList } from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts';
import { useData } from '@/store/data';
import { usePrefs } from '@/store/prefs';
import { useT, useFormat } from '@/i18n';
import { Button, Card, CardHeader, Empty, Progress, Badge } from '@/components/ui';
import { DemoBadge } from '@/components/common';
import { TaskRow } from '@/components/TaskRow';
import { useCourseStats, minutesByDay, streak } from '@/hooks/stats';
import { today, daysBetween, formatMinutes, pct } from '@/lib/util';
import { useChartTheme, ChartTip } from '@/components/charts';

export default function Overview() {
  const t = useT();
  const f = useFormat();
  const nav = useNavigate();
  const name = usePrefs((p) => p.name);
  const { tasks, deadlines, materials, logs, reviews, courses } = useData();
  const { list } = useCourseStats();
  const ct = useChartTheme();
  const t0 = today();

  const todays = tasks.filter((k) => k.date === t0);
  const overdue = tasks.filter((k) => k.missed && !k.done && daysBetween(k.date, t0) <= 3).length;
  const week = useMemo(() => minutesByDay(logs, 7).map((d) => ({ ...d, label: f.weekday(d.date) })), [logs, f]);
  const weekTotal = week.reduce((a, d) => a + d.minutes, 0);
  const due = list.reduce((a, c) => a + c.due, 0);
  const st = streak(logs, reviews);
  const h = new Date().getHours();
  const greet = h < 5 ? t('Good night') : h < 12 ? t('Good morning') : h < 18 ? t('Good afternoon') : t('Good evening');
  const upcoming = [
    ...courses.filter((c) => !c.archived && c.examDate >= t0).map((c) => ({ id: c.id, title: t('Exam: {c}', { c: c.name }), date: c.examDate, exam: true, course: c.name, to: `/app/courses/${c.id}` })),
    ...deadlines.filter((d) => !d.done && d.date >= t0).map((d) => ({ id: d.id, title: d.title, date: d.date, exam: false, course: courses.find((c) => c.id === d.courseId)?.name, to: `/app/courses/${d.courseId}` })),
  ].sort((a, b) => (a.date < b.date ? -1 : 1)).slice(0, 5);

  if (!courses.length) {
    return (
      <div>
        <h1 className="display text-[34px]">{greet}{name ? `, ${name}` : ''}.</h1>
        <div className="mt-8">
          <Empty icon={<GraduationCap className="h-8 w-8" strokeWidth={1.5} />} title={t('Start with your first course')}
            action={<><Link to="/app/courses?new=1"><Button variant="primary">{t('Create a course')}</Button></Link><Link to="/app/settings"><Button>{t('Load the demo course')}</Button></Link></>}>
            {t('Add a course with its exam date and chapters. Tangent then builds your plan, and you can add notes and flashcards.')}
          </Empty>
        </div>
      </div>
    );
  }

  const quick = [
    { icon: Timer, label: t('Focus session'), to: '/focus' },
    { icon: Layers, label: due ? t('Review {n} cards', { n: due }) : t('Flashcards'), to: due ? '/app/flashcards/review/all' : '/app/flashcards' },
    { icon: FileCheck2, label: t('Practice exam'), to: '/app/exams' },
    { icon: MessageCircle, label: t('Ask the tutor'), to: '/app/tutor' },
    { icon: FilePlus2, label: t('Add material'), to: list[0] ? `/app/courses/${list[0].course.id}?tab=materials` : '/app/courses' },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[13px] text-mute">{f.long(t0)}</p>
          <h1 className="display mt-1 text-[32px] leading-tight sm:text-[36px]">{greet}{name ? `, ${name}` : ''}.</h1>
          <p className="mt-1.5 text-[14.5px] text-mute">
            {todays.filter((k) => !k.done).length
              ? t('You have {n} study sessions planned today, about {m}.', { n: todays.filter((k) => !k.done).length, m: formatMinutes(todays.filter((k) => !k.done).reduce((a, k) => a + k.minutes, 0)) })
              : todays.length ? t('All of today’s sessions are done. Nice work.') : t('Nothing planned for today.')}
            {overdue > 0 && ' ' + t('{n} recent sessions were missed and have been rescheduled.', { n: overdue })}
          </p>
        </div>
        {st > 0 && <Badge tone="accent"><Flame className="h-3 w-3" />{t('{n}-day streak', { n: st })}</Badge>}
      </div>

      <div className="flex gap-2 overflow-x-auto pb-1">
        {quick.map(({ icon: Icon, label, to }) => (
          <Button key={label} onClick={() => nav(to)} className="shrink-0"><Icon className="h-4 w-4 text-accent" strokeWidth={1.75} />{label}</Button>
        ))}
      </div>

      <div className="grid gap-5 lg:grid-cols-[1.5fr_1fr]">
        <Card className="p-5">
          <CardHeader title={t('Today’s study tasks')} sub={t('Recommended by your study plan')} action={<Link to="/app/planner" className="text-[13px] text-mute hover:text-ink">{t('Open planner')}</Link>} />
          {todays.length ? <div className="-my-3 divide-y divide-line">{todays.map((k) => <TaskRow key={k.id} task={k} />)}</div>
            : <p className="text-[14px] text-mute">{t('No sessions today. Check your available hours in the planner, or use the time for a flashcard review.')}</p>}
        </Card>
        <Card className="p-5">
          <CardHeader title={t('Upcoming exams and deadlines')} />
          {upcoming.length ? (
            <ul className="space-y-3">
              {upcoming.map((u) => {
                const d = daysBetween(t0, u.date);
                return (
                  <li key={u.id}>
                    <Link to={u.to} className="flex items-center gap-3 rounded-md p-1 -m-1 hover:bg-side/60">
                      <div className="flex h-11 w-11 shrink-0 flex-col items-center justify-center rounded-md border border-line bg-bg leading-none">
                        <span className="num font-serif text-[18px]">{d}</span><span className="text-[10px] text-mute">{t('days')}</span>
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 truncate text-[14px] font-medium">{u.exam ? <GraduationCap className="h-3.5 w-3.5 text-accent" /> : <ClipboardList className="h-3.5 w-3.5 text-mute" />}<span className="truncate">{u.title}</span></div>
                        <div className="text-[12.5px] text-mute">{f.long(u.date)}{!u.exam && u.course ? ` · ${u.course}` : ''}</div>
                      </div>
                    </Link>
                  </li>
                );
              })}
            </ul>
          ) : <p className="text-[14px] text-mute">{t('No upcoming exams or deadlines.')}</p>}
        </Card>
      </div>

      <div>
        <h2 className="mb-3 text-[15px] font-semibold">{t('Course progress')}</h2>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {list.map((c) => (
            <Link key={c.course.id} to={`/app/courses/${c.course.id}`} className="card block p-5 transition-colors hover:border-mute/40">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0"><div className="truncate font-serif text-[19px]">{c.course.name}</div><div className="text-[12.5px] text-mute">{c.days >= 0 ? t('Exam in {n} days', { n: c.days }) : t('Exam date passed')}</div></div>
                <DemoBadge course={c.course} />
              </div>
              <div className="mt-4 space-y-3 text-[13px]">
                <div><div className="mb-1 flex justify-between"><span className="text-mute">{t('Readiness indicator')}</span><span className="num">{c.readiness ? pct(c.readiness.value) + '%' : '–'}</span></div><Progress value={c.readiness?.value || 0} /></div>
                <div className="flex justify-between"><span className="text-mute">{t('Average mastery')}</span><span className="num">{c.mastery != null ? pct(c.mastery) + '%' : t('Not assessed')}</span></div>
                <div className="flex justify-between"><span className="text-mute">{t('Topics assessed')}</span><span className="num">{c.assessed} / {c.topics.length}</span></div>
                <div className="flex justify-between"><span className="text-mute">{t('Sessions done')}</span><span className="num">{c.tasksDone} / {c.tasksTotal}</span></div>
              </div>
            </Link>
          ))}
        </div>
        <p className="mt-2 text-[12px] text-mute">{t('The readiness indicator combines mastery, coverage and plan adherence. It is a rough guide, not a grade prediction.')}</p>
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        <Card className="p-5 lg:col-span-2">
          <CardHeader title={t('Weekly study activity')} sub={t('{m} in the last 7 days', { m: formatMinutes(weekTotal) })} action={<Link to="/app/analytics" className="text-[13px] text-mute hover:text-ink">{t('Analytics')}</Link>} />
          <div className="h-[190px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={week} margin={{ top: 4, right: 4, left: -18, bottom: 0 }}>
                <CartesianGrid vertical={false} stroke={ct.grid} />
                <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fill: ct.mute, fontSize: 12 }} />
                <YAxis tickLine={false} axisLine={false} tick={{ fill: ct.mute, fontSize: 12 }} allowDecimals={false} />
                <Tooltip cursor={{ fill: ct.cursor }} content={<ChartTip unit="min" />} />
                <Bar dataKey="minutes" name={t('Minutes')} fill={ct.accent} radius={[3, 3, 0, 0]} maxBarSize={36} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
        <Card className="p-5">
          <CardHeader title={t('Flashcards due')} action={due > 0 && <Link to="/app/flashcards/review/all"><Button size="sm" variant="primary">{t('Review all')}</Button></Link>} />
          {list.filter((c) => c.cards > 0).length ? (
            <ul className="space-y-2.5">
              {list.filter((c) => c.cards > 0).map((c) => (
                <li key={c.course.id} className="flex items-center justify-between gap-3 text-[14px]">
                  <span className="truncate">{c.course.name}</span>
                  {c.due > 0 ? <Link to={`/app/flashcards/review/${c.course.id}`} className="num inline-flex items-center gap-1 text-accent hover:underline">{t('{n} due', { n: c.due })}<ArrowRight className="h-3.5 w-3.5" /></Link> : <span className="text-[13px] text-mute">{t('All caught up')}</span>}
                </li>
              ))}
            </ul>
          ) : <p className="text-[14px] text-mute">{t('No flashcards yet. Create them in a course or generate them from your material.')}</p>}
        </Card>
      </div>

      <Card className="p-5">
        <CardHeader title={t('Recent study materials')} action={<Link to="/app/courses" className="text-[13px] text-mute hover:text-ink">{t('All courses')}</Link>} />
        {materials.length ? (
          <ul className="grid gap-3 sm:grid-cols-2">
            {[...materials].sort((a, b) => b.createdAt - a.createdAt).slice(0, 4).map((m) => (
              <li key={m.id} className="min-w-0">
                <Link to={`/app/courses/${m.courseId}/materials/${m.id}`} className="flex min-w-0 items-start gap-3 rounded-md border border-line p-3 hover:border-mute/40">
                  <FileText className="mt-0.5 h-4 w-4 shrink-0 text-mute" />
                  <div className="min-w-0">
                    <div className="truncate text-[14px] font-medium">{m.title}</div>
                    <div className="text-[12.5px] text-mute">{courses.find((c) => c.id === m.courseId)?.name} · {f.dateTime(m.createdAt)}</div>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="flex items-center gap-2 text-[14px] text-mute"><CalendarDays className="h-4 w-4" />{t('No materials yet. Upload a PDF or paste lecture notes in a course.')}</p>
        )}
      </Card>
    </div>
  );
}
