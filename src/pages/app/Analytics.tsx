import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, LineChart, Line, Legend, ComposedChart } from 'recharts';
import { BarChart3 } from 'lucide-react';
import { useData } from '@/store/data';
import { useT, useFormat } from '@/i18n';
import { Card, CardHeader, Empty, PageHeader, Segmented, Stat, Progress, Button } from '@/components/ui';
import { CourseSelect, LEVEL_COLOR } from '@/components/common';
import { useChartTheme, ChartTip } from '@/components/charts';
import { useCourseStats, minutesByWeek, retention, examAccuracy, streak } from '@/hooks/stats';
import { addDays, dateOf, formatMinutes, pct, today } from '@/lib/util';
import type { LogKind } from '@/lib/types';

export default function Analytics() {
  const t = useT();
  const f = useFormat();
  const ct = useChartTheme();
  const s = useData();
  const [course, setCourse] = useState('all');
  const [range, setRange] = useState<7 | 30 | 90>(30);
  const cid = course === 'all' ? undefined : course;
  const { list, mastery } = useCourseStats(cid);
  const t0 = today();
  const since = addDays(t0, -(range - 1));

  const logs = useMemo(() => s.logs.filter((l) => (!cid || l.courseId === cid) && dateOf(l.ts) >= since), [s.logs, cid, since]);
  const daily = useMemo(() => {
    const rows: Record<string, Record<LogKind | 'date' | 'label', number | string>> = {};
    for (let d = since; d <= t0; d = addDays(d, 1)) rows[d] = { date: d, label: range > 30 ? f.date(d) : f.date(d, { day: 'numeric', month: 'numeric' }), focus: 0, task: 0, flashcards: 0, exam: 0, manual: 0 };
    logs.forEach((l) => { const r = rows[dateOf(l.ts)]; if (r) (r[l.kind] as number) += l.minutes; });
    return Object.values(rows);
  }, [logs, since, t0, range, f]);
  const weekly = useMemo(() => minutesByWeek(s.logs, 8, cid).map((w) => ({ ...w, label: f.date(w.week) })), [s.logs, cid, f]);
  const reviewsDaily = useMemo(() => {
    const rows: Record<string, { label: string; reviews: number; correct: number; rate: number | null }> = {};
    for (let d = since; d <= t0; d = addDays(d, 1)) rows[d] = { label: f.date(d, { day: 'numeric', month: 'numeric' }), reviews: 0, correct: 0, rate: null };
    s.reviews.forEach((r) => { if (cid && r.courseId !== cid) return; const row = rows[dateOf(r.ts)]; if (row) { row.reviews++; if (r.rating > 1) row.correct++; } });
    return Object.values(rows).map((r) => ({ ...r, rate: r.reviews ? Math.round((r.correct / r.reviews) * 100) : null }));
  }, [s.reviews, cid, since, t0, f]);
  const exams = examAccuracy(s.attempts, cid).map((e, i) => ({ ...e, label: `#${i + 1}`, pct: Math.round(e.score * 100), date: f.dateTime(e.ts) }));
  const total = logs.reduce((a, l) => a + l.minutes, 0);
  const ret = retention(s.reviews, range, cid);
  const recentExams = exams.filter((e) => dateOf(e.ts) >= since);
  const quizAcc = recentExams.length ? recentExams.reduce((a, e) => a + e.score * e.n, 0) / Math.max(1, recentExams.reduce((a, e) => a + e.n, 0)) : null;
  const topics = s.topics.filter((x) => !cid ? s.courses.some((c) => c.id === x.courseId && !c.archived) : x.courseId === cid);

  if (!s.courses.length) return <div><PageHeader title={t('Analytics')} /><Empty icon={<BarChart3 className="h-8 w-8" strokeWidth={1.5} />} title={t('No data yet')} action={<Link to="/app/courses?new=1"><Button variant="primary">{t('Create a course')}</Button></Link>}>{t('Statistics appear once you study, review flashcards or take practice exams.')}</Empty></div>;
  const kinds: [LogKind, string, string][] = [['task', t('Planned sessions'), ct.accent], ['focus', t('Focus sessions'), ct.accent2], ['flashcards', t('Flashcards'), ct.warn], ['exam', t('Practice exams'), ct.ink]];

  return (
    <div className="space-y-5">
      <PageHeader title={t('Analytics')} sub={t('How you study, and what it is doing for your understanding.')}
        actions={<><CourseSelect value={course} onChange={setCourse} allowAll /><Segmented value={range} onChange={setRange} options={[{ value: 7, label: t('7 days') }, { value: 30, label: t('30 days') }, { value: 90, label: t('90 days') }]} label={t('Range')} /></>} />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label={t('Study time')} value={formatMinutes(total)} sub={t('{m} per day on average', { m: formatMinutes(total / range) })} />
        <Stat label={t('Quiz accuracy')} value={quizAcc != null ? pct(quizAcc) + '%' : '–'} sub={t('{n} practice exams', { n: recentExams.length })} />
        <Stat label={t('Flashcard retention')} value={ret.value != null ? pct(ret.value) + '%' : '–'} sub={ret.n ? t('{n} reviews of previously learned cards', { n: ret.n }) : t('Not enough reviews yet')} />
        <Stat label={t('Current streak')} value={t('{n} d', { n: streak(s.logs, s.reviews) })} sub={t('Days in a row with study')} />
      </div>

      <Card className="p-5">
        <CardHeader title={t('Daily study activity')} sub={t('Minutes per day by activity')} />
        <div className="h-[240px]">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={daily} margin={{ top: 4, right: 4, left: -16, bottom: 0 }}>
              <CartesianGrid vertical={false} stroke={ct.grid} />
              <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fill: ct.mute, fontSize: 11 }} interval="preserveStartEnd" minTickGap={14} />
              <YAxis tickLine={false} axisLine={false} tick={{ fill: ct.mute, fontSize: 11 }} />
              <Tooltip cursor={{ fill: ct.cursor }} content={<ChartTip unit="min" />} />
              <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12, color: ct.mute }} />
              {kinds.map(([k, l, c], i) => <Bar key={k} dataKey={k} name={l} stackId="a" fill={c} radius={i === kinds.length - 1 ? [3, 3, 0, 0] : 0} maxBarSize={28} />)}
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Card>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card className="p-5">
          <CardHeader title={t('Weekly study time')} sub={t('Last 8 weeks, hours')} />
          <div className="h-[210px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={weekly.map((w) => ({ ...w, hours: Math.round((w.minutes / 60) * 10) / 10 }))} margin={{ top: 4, right: 4, left: -20, bottom: 0 }}>
                <CartesianGrid vertical={false} stroke={ct.grid} />
                <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fill: ct.mute, fontSize: 11 }} />
                <YAxis tickLine={false} axisLine={false} tick={{ fill: ct.mute, fontSize: 11 }} />
                <Tooltip cursor={{ fill: ct.cursor }} content={<ChartTip unit="h" />} />
                <Bar dataKey="hours" name={t('Hours')} fill={ct.accent} radius={[3, 3, 0, 0]} maxBarSize={36} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
        <Card className="p-5">
          <CardHeader title={t('Quiz accuracy over time')} sub={t('Score of each practice exam')} />
          {exams.length ? (
            <div className="h-[210px]">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={exams} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                  <CartesianGrid vertical={false} stroke={ct.grid} />
                  <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fill: ct.mute, fontSize: 11 }} />
                  <YAxis domain={[0, 100]} tickLine={false} axisLine={false} tick={{ fill: ct.mute, fontSize: 11 }} />
                  <Tooltip content={<ChartTip unit="%" />} />
                  <Line dataKey="pct" name={t('Score')} stroke={ct.accent} strokeWidth={2} dot={{ r: 3.5, fill: ct.accent }} activeDot={{ r: 5 }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          ) : <p className="text-[14px] text-mute">{t('Take a practice exam to see your trend.')}</p>}
        </Card>
      </div>

      <Card className="p-5">
        <CardHeader title={t('Flashcard reviews')} sub={t('Reviews per day and share answered Hard, Good or Easy')} />
        <div className="h-[220px]">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={reviewsDaily} margin={{ top: 4, right: 0, left: -16, bottom: 0 }}>
              <CartesianGrid vertical={false} stroke={ct.grid} />
              <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fill: ct.mute, fontSize: 11 }} interval="preserveStartEnd" minTickGap={14} />
              <YAxis yAxisId="l" tickLine={false} axisLine={false} tick={{ fill: ct.mute, fontSize: 11 }} />
              <YAxis yAxisId="r" orientation="right" domain={[0, 100]} tickLine={false} axisLine={false} tick={{ fill: ct.mute, fontSize: 11 }} hide />
              <Tooltip content={<ChartTip />} />
              <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12, color: ct.mute }} />
              <Bar yAxisId="l" dataKey="reviews" name={t('Reviews')} fill={ct.accent2} radius={[3, 3, 0, 0]} maxBarSize={24} />
              <Line yAxisId="r" dataKey="rate" name={t('% recalled')} stroke={ct.accent} strokeWidth={2} dot={false} connectNulls />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </Card>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card className="p-5">
          <CardHeader title={t('Topic mastery')} sub={t('From practice results only')} />
          <div className="space-y-2.5">
            {topics.map((x) => {
              const m = mastery[x.id];
              return (
                <div key={x.id} className="grid grid-cols-[minmax(100px,170px)_1fr_52px] items-center gap-3 text-[13.5px]">
                  <span className="truncate" title={x.name}>{x.name}</span>
                  <div className="h-1.5 overflow-hidden rounded-full bg-side"><div className="h-full rounded-full" style={{ width: `${(m?.value || 0) * 100}%`, background: LEVEL_COLOR[m?.level || 'none'] }} /></div>
                  <span className="num text-right text-mute">{m?.value != null ? pct(m.value) + '%' : '–'}</span>
                </div>
              );
            })}
            {!topics.length && <p className="text-[14px] text-mute">{t('No topics yet.')}</p>}
          </div>
        </Card>
        <Card className="p-5">
          <CardHeader title={t('Course completion and exam readiness')} />
          <ul className="space-y-5">
            {list.map((c) => (
              <li key={c.course.id}>
                <div className="mb-2 flex items-baseline justify-between gap-2"><span className="font-medium">{c.course.name}</span><span className="text-[12.5px] text-mute">{c.days >= 0 ? t('Exam in {n} days', { n: c.days }) : t('Exam date passed')}</span></div>
                <div className="space-y-2 text-[13px]">
                  <div className="grid grid-cols-[150px_1fr_48px] items-center gap-3"><span className="text-mute">{t('Planned sessions done')}</span><Progress value={c.tasksTotal ? c.tasksDone / c.tasksTotal : 0} tone="ink" /><span className="num text-right">{c.tasksTotal ? pct(c.tasksDone / c.tasksTotal) : 0}%</span></div>
                  <div className="grid grid-cols-[150px_1fr_48px] items-center gap-3"><span className="text-mute">{t('Topics assessed')}</span><Progress value={c.topics.length ? c.assessed / c.topics.length : 0} tone="ink" /><span className="num text-right">{c.assessed}/{c.topics.length}</span></div>
                  <div className="grid grid-cols-[150px_1fr_48px] items-center gap-3"><span className="text-mute">{t('Readiness indicator')}</span><Progress value={c.readiness?.value || 0} /><span className="num text-right">{c.readiness ? pct(c.readiness.value) : 0}%</span></div>
                </div>
                {c.readiness && <p className="mt-1.5 text-[12px] text-mute">{t('Mastery {a}% · coverage {b}% · plan adherence {c}%', { a: pct(c.readiness.avg), b: pct(c.readiness.coverage), c: pct(c.readiness.adherence) })}</p>}
              </li>
            ))}
          </ul>
          <p className="mt-5 border-t border-line pt-3 text-[12px] text-mute">{t('Readiness = 50% average mastery (untested topics count as 30%) + 25% share of topics tested + 25% planned sessions completed in the last two weeks. It is a study aid, not a validated prediction of your exam result.')}</p>
        </Card>
      </div>
    </div>
  );
}
