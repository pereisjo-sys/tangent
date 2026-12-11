import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { clsx } from 'clsx';
import { Network, Play, Layers, MessageCircle, ArrowRight } from 'lucide-react';
import { useData, useMastery } from '@/store/data';
import { usePrefs } from '@/store/prefs';
import { useT } from '@/i18n';
import { Button, Card, CardHeader, Empty, PageHeader, Segmented, toast } from '@/components/ui';
import { CourseSelect, LevelBadge, LEVEL_COLOR, useActiveCourse, useLevelLabel } from '@/components/common';
import type { Topic } from '@/lib/types';
import type { Mastery } from '@/lib/mastery';
import { pct, today } from '@/lib/util';
import { pickQuestions, toItems } from './Exams';

/** Lays topics out in columns by depth in the prerequisite graph. */
function layout(topics: Topic[]) {
  const byId = new Map(topics.map((t) => [t.id, t]));
  const depth = new Map<string, number>();
  const d = (t: Topic, seen = new Set<string>()): number => {
    if (depth.has(t.id)) return depth.get(t.id)!;
    if (seen.has(t.id)) return 0;
    seen.add(t.id);
    const ps = t.prerequisites.map((p) => byId.get(p)).filter(Boolean) as Topic[];
    const v = ps.length ? Math.max(...ps.map((p) => d(p, seen) + 1)) : 0;
    depth.set(t.id, v);
    return v;
  };
  topics.forEach((t) => d(t));
  const cols = new Map<number, Topic[]>();
  topics.forEach((t) => { const k = depth.get(t.id)!; cols.set(k, [...(cols.get(k) || []), t]); });
  const nCols = Math.max(1, cols.size);
  const maxRows = Math.max(1, ...[...cols.values()].map((c) => c.length));
  const W = Math.max(640, nCols * 190), H = Math.max(300, maxRows * 110 + 40);
  const pos = new Map<string, { x: number; y: number }>();
  [...cols.entries()].sort((a, b) => a[0] - b[0]).forEach(([k, ts]) => {
    ts.sort((a, b) => a.order - b.order).forEach((t, i) => pos.set(t.id, { x: 90 + (k * (W - 180)) / Math.max(1, nCols - 1 || 1), y: ((i + 1) * H) / (ts.length + 1) }));
  });
  if (nCols === 1) topics.forEach((t) => { const p = pos.get(t.id)!; pos.set(t.id, { ...p, x: W / 2 }); });
  return { pos, W, H };
}

export function recommendNext(topics: Topic[], m: Record<string, Mastery>) {
  const v = (id: string) => m[id]?.value ?? null;
  return topics
    .map((tp) => {
      const val = v(tp.id);
      const prereqsReady = tp.prerequisites.every((p) => (v(p) ?? 0) >= 0.5);
      if (val != null && val >= 0.75) return null;
      const score = (val == null ? 0.7 : 1 - val) + (prereqsReady ? 0.3 : -0.4) + tp.difficulty * 0.05;
      return { tp, score, val, prereqsReady };
    })
    .filter(Boolean)
    .sort((a, b) => b!.score - a!.score)
    .slice(0, 4) as { tp: Topic; score: number; val: number | null; prereqsReady: boolean }[];
}

export default function KnowledgeMap() {
  const t = useT();
  const nav = useNavigate();
  const [params] = useSearchParams();
  const active = useActiveCourse();
  const s = useData();
  const prefs = usePrefs();
  const mastery = useMastery();
  const levelLabel = useLevelLabel();
  const [courseId, setCourseId] = useState(params.get('course') || active?.id || '');
  const [sel, setSel] = useState<string | null>(params.get('topic'));
  const [view, setView] = useState<'map' | 'list'>('map');
  const topics = useMemo(() => s.topics.filter((x) => x.courseId === courseId).sort((a, b) => a.order - b.order), [s.topics, courseId]);
  const { pos, W, H } = useMemo(() => layout(topics), [topics]);
  const rec = useMemo(() => recommendNext(topics, mastery), [topics, mastery]);
  useEffect(() => { if (!sel && topics[0]) setSel(rec[0]?.tp.id || topics[0].id); }, [topics, sel, rec]);

  if (!s.courses.filter((c) => !c.archived).length) return <div><PageHeader title={t('Knowledge map')} /><Empty icon={<Network className="h-8 w-8" strokeWidth={1.5} />} title={t('No courses yet')} action={<Link to="/app/courses?new=1"><Button variant="primary">{t('Create a course')}</Button></Link>}>{t('The map shows your mastery per topic once you have a course.')}</Empty></div>;

  const topic = topics.find((x) => x.id === sel) || null;
  const m = topic ? mastery[topic.id] : undefined;
  const dueInTopic = topic ? s.cards.filter((c) => c.topicId === topic.id && !c.suspended && c.srs.due <= today()).length : 0;
  const qInTopic = topic ? s.questions.filter((q) => q.topicId === topic.id).length : 0;
  const chapters = [...new Set(topics.map((x) => x.chapter || t('Other')))];
  const calib = topic && m?.value != null ? (topic.confidence - 1) / 4 - m.value : null;

  const practice = (tp: Topic) => {
    const pool = s.questions.filter((q) => q.topicId === tp.id);
    if (!pool.length) { toast(t('No questions for this topic yet.'), 'error'); return; }
    const history = s.attempts.filter((a) => a.status === 'finished').flatMap((a) => a.items);
    const id = s.createAttempt({ courseId: tp.courseId, timed: false, difficulty: 'mixed', items: toItems(pickQuestions(pool, 6, history)), startedAt: Date.now() });
    nav(`/app/exams/${id}`);
  };

  return (
    <div>
      <PageHeader title={t('Knowledge map')} sub={t('Mastery per topic, measured from your flashcard reviews and practice exams. Lines show which topics build on others.')}
        actions={<><CourseSelect value={courseId} onChange={(v) => { setCourseId(v); setSel(null); prefs.set({ activeCourseId: v }); }} /><Segmented value={view} onChange={setView} options={[{ value: 'map', label: t('Map') }, { value: 'list', label: t('List') }]} label={t('View')} /></>} />
      {!topics.length ? <Empty title={t('This course has no topics')} action={<Link to={`/app/courses/${courseId}`}><Button>{t('Add topics')}</Button></Link>} /> : (
        <div className="grid gap-5 lg:grid-cols-[1fr_320px]">
          <div className="min-w-0 space-y-5">
            <Card className="p-4">
              {view === 'map' ? (
                <div className="overflow-x-auto">
                  <svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full min-w-[560px]" role="group" aria-label={t('Knowledge map')}>
                    <defs><marker id="arr" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill="rgb(var(--line))" /></marker></defs>
                    {topics.flatMap((tp) => tp.prerequisites.filter((p) => pos.has(p)).map((p) => {
                      const a = pos.get(p)!, b = pos.get(tp.id)!;
                      const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy) || 1;
                      const hl = sel === tp.id || sel === p;
                      return <line key={p + tp.id} x1={a.x + (dx / len) * 34} y1={a.y + (dy / len) * 34} x2={b.x - (dx / len) * 36} y2={b.y - (dy / len) * 36} stroke={hl ? 'rgb(var(--accent))' : 'rgb(var(--line))'} strokeWidth={hl ? 1.8 : 1.4} markerEnd="url(#arr)" />;
                    }))}
                    {topics.map((tp) => {
                      const p = pos.get(tp.id)!;
                      const mm = mastery[tp.id];
                      const r = 28, C = 2 * Math.PI * r;
                      const col = LEVEL_COLOR[mm?.level || 'none'];
                      const name = tp.name.length > 22 ? tp.name.slice(0, 21) + '…' : tp.name;
                      return (
                        <g key={tp.id} role="button" tabIndex={0} aria-label={`${tp.name}: ${levelLabel(mm?.level || 'none')}${mm?.value != null ? `, ${pct(mm.value)}%` : ''}`} className="cursor-pointer outline-none"
                          onClick={() => setSel(tp.id)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setSel(tp.id); } }}>
                          {sel === tp.id && <circle cx={p.x} cy={p.y} r={r + 8} fill="none" stroke="rgb(var(--accent))" strokeWidth={1.4} strokeDasharray="3 4" />}
                          <circle cx={p.x} cy={p.y} r={r} fill="rgb(var(--card))" stroke="rgb(var(--line))" strokeWidth={5} />
                          {mm?.value != null
                            ? <circle cx={p.x} cy={p.y} r={r} fill="none" stroke={col} strokeWidth={5} strokeLinecap="round" strokeDasharray={`${C * mm.value} ${C}`} transform={`rotate(-90 ${p.x} ${p.y})`} />
                            : <circle cx={p.x} cy={p.y} r={r} fill="none" stroke="rgb(var(--mute))" strokeWidth={1.3} strokeDasharray="3 4" />}
                          <text x={p.x} y={p.y + 4.5} textAnchor="middle" fontSize="13" fill="rgb(var(--ink))" style={{ fontVariantNumeric: 'tabular-nums' }}>{mm?.value != null ? pct(mm.value) + '%' : '–'}</text>
                          <text x={p.x} y={p.y + r + 20} textAnchor="middle" fontSize="13" fill="rgb(var(--ink))" fontWeight={sel === tp.id ? 600 : 400}>{name}</text>
                        </g>
                      );
                    })}
                  </svg>
                </div>
              ) : (
                <div className="space-y-5">
                  {chapters.map((ch) => (
                    <section key={ch}>
                      <h3 className="eyebrow mb-2">{ch}</h3>
                      <ul className="divide-y divide-line">
                        {topics.filter((x) => (x.chapter || t('Other')) === ch).map((x) => {
                          const mm = mastery[x.id];
                          return (
                            <li key={x.id}>
                              <button onClick={() => setSel(x.id)} className={clsx('grid w-full grid-cols-[1fr_120px_auto] items-center gap-3 px-1 py-2.5 text-left text-[14px]', sel === x.id && 'bg-accent-soft/50')}>
                                <span className="truncate">{x.name}</span>
                                <span className="h-1.5 overflow-hidden rounded-full bg-side"><span className="block h-full rounded-full" style={{ width: `${(mm?.value || 0) * 100}%`, background: LEVEL_COLOR[mm?.level || 'none'] }} /></span>
                                <LevelBadge level={mm?.level || 'none'} />
                              </button>
                            </li>
                          );
                        })}
                      </ul>
                    </section>
                  ))}
                </div>
              )}
              <div className="mt-3 flex flex-wrap gap-4 border-t border-line pt-3 text-[12.5px] text-mute">
                {(['strong', 'developing', 'weak', 'none'] as const).map((l) => <span key={l} className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full" style={{ background: LEVEL_COLOR[l], opacity: l === 'none' ? 0.5 : 1 }} />{levelLabel(l)}{l === 'strong' ? ' ≥ 75%' : l === 'developing' ? ' 50–74%' : l === 'weak' ? ' < 50%' : ''}</span>)}
              </div>
            </Card>
            <Card className="p-5">
              <CardHeader title={t('Recommended next topics')} sub={t('Weak or untested topics whose foundations are in place come first.')} />
              {rec.length ? (
                <ol className="space-y-2">
                  {rec.map(({ tp, val, prereqsReady }, i) => (
                    <li key={tp.id}>
                      <button onClick={() => setSel(tp.id)} className="flex w-full items-center gap-3 rounded-md border border-line px-3 py-2.5 text-left hover:border-mute/50">
                        <span className="num font-serif text-[18px] text-accent">{i + 1}</span>
                        <span className="min-w-0 flex-1">
                          <span className="block text-[14px] font-medium">{tp.name}</span>
                          <span className="block text-[12.5px] text-mute">{val == null ? t('Not assessed yet: take a short test to find your level.') : t('Measured {n}%.', { n: pct(val) })} {!prereqsReady && t('Strengthen its foundations first.')}</span>
                        </span>
                        <ArrowRight className="h-4 w-4 text-mute" />
                      </button>
                    </li>
                  ))}
                </ol>
              ) : <p className="text-[14px] text-mute">{t('Every topic is strong. Keep reviewing to hold on to it.')}</p>}
            </Card>
          </div>

          <Card className="h-fit p-5 lg:sticky lg:top-20">
            {topic ? (
              <>
                <p className="eyebrow">{topic.chapter || t('Topic')}</p>
                <h2 className="display mt-1 text-[24px] leading-tight">{topic.name}</h2>
                <div className="mt-2"><LevelBadge level={m?.level || 'none'} /></div>
                <div className="mt-5 grid grid-cols-2 gap-4 text-[13px]">
                  <div><div className="text-mute">{t('Mastery')}</div><div className="num font-serif text-[26px]">{m?.value != null ? pct(m.value) + '%' : '–'}</div></div>
                  <div><div className="text-mute">{t('Accuracy')}</div><div className="num font-serif text-[26px]">{m?.accuracy != null ? pct(m.accuracy) + '%' : '–'}</div></div>
                  <div><div className="text-mute">{t('Exam answers')}</div><div className="num">{m?.examAnswers || 0}</div></div>
                  <div><div className="text-mute">{t('Card reviews')}</div><div className="num">{m?.cardReviews || 0}</div></div>
                </div>
                {calib != null && Math.abs(calib) >= 0.2 && (
                  <p className="mt-4 rounded-md bg-side/70 px-3 py-2 text-[13px]">
                    {calib > 0 ? t('You rated your confidence {c}/5, but your results are lower. Worth testing yourself more often here.', { c: topic.confidence }) : t('You rated your confidence {c}/5, but your results are better than you think.', { c: topic.confidence })}
                  </p>
                )}
                {topic.prerequisites.length > 0 && <p className="mt-4 text-[13px] text-mute">{t('Builds on')}: {topic.prerequisites.map((p) => topics.find((x) => x.id === p)?.name).filter(Boolean).join(', ')}</p>}
                <div className="mt-5 space-y-2">
                  <Button variant="primary" className="w-full justify-center" onClick={() => practice(topic)} disabled={!qInTopic}><Play className="h-4 w-4" />{qInTopic ? t('Quick test ({n} questions)', { n: Math.min(6, qInTopic) }) : t('No questions yet')}</Button>
                  <Button className="w-full justify-center" disabled={!dueInTopic} onClick={() => nav(`/app/flashcards/review/${topic.courseId}`)}><Layers className="h-4 w-4" />{dueInTopic ? t('Review {n} due cards', { n: dueInTopic }) : t('No cards due')}</Button>
                  <Button className="w-full justify-center" onClick={() => { prefs.set({ activeCourseId: topic.courseId }); nav('/app/tutor'); }}><MessageCircle className="h-4 w-4" />{t('Ask the tutor')}</Button>
                </div>
                {m?.value == null && <p className="mt-4 text-[12.5px] text-mute">{t('No evidence yet. Mastery appears after your first flashcard review or practice question on this topic.')}</p>}
              </>
            ) : <p className="text-[14px] text-mute">{t('Select a topic to see details.')}</p>}
          </Card>
        </div>
      )}
    </div>
  );
}
