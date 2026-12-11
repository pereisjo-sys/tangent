import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { clsx } from 'clsx';
import { Play, Pause, RotateCcw, SkipForward, Maximize2, Minimize2, X, Plus, Check, Settings2 } from 'lucide-react';
import { useData } from '@/store/data';
import { usePrefs } from '@/store/prefs';
import { useT } from '@/i18n';
import { Button, Kbd, Modal, toast } from '@/components/ui';
import { Logo } from '@/components/common';
import { ThemeButton } from '@/components/Layout';
import { kindHint, kindLabel } from '@/components/TaskRow';
import { pad, uid } from '@/lib/util';

type Phase = 'focus' | 'short' | 'long';

function chime() {
  try {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Ctx();
    [523.25, 659.25, 783.99].forEach((f, i) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'sine'; o.frequency.value = f;
      g.gain.setValueAtTime(0, ctx.currentTime + i * 0.18);
      g.gain.linearRampToValueAtTime(0.12, ctx.currentTime + i * 0.18 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + i * 0.18 + 0.9);
      o.connect(g).connect(ctx.destination);
      o.start(ctx.currentTime + i * 0.18); o.stop(ctx.currentTime + i * 0.18 + 1);
    });
    setTimeout(() => ctx.close(), 2000);
  } catch { /* audio not available */ }
}

export default function Focus() {
  const t = useT();
  const nav = useNavigate();
  const [params] = useSearchParams();
  const s = useData();
  const prefs = usePrefs();
  const p = prefs.pomodoro;
  const task = s.tasks.find((k) => k.id === params.get('task'));
  const [courseId, setCourseId] = useState(params.get('course') || task?.courseId || s.courses.find((c) => !c.archived)?.id || '');
  const [topicId, setTopicId] = useState(params.get('topic') || task?.topicId || '');
  const initialFocus = Number(params.get('min')) || p.focus;
  const [focusLen, setFocusLen] = useState(Math.min(120, Math.max(5, initialFocus)));
  const [phase, setPhase] = useState<Phase>('focus');
  const [round, setRound] = useState(1);
  const [running, setRunning] = useState(false);
  const [endAt, setEndAt] = useState<number | null>(null);
  const [left, setLeft] = useState(focusLen * 60);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [loggedMin, setLoggedMin] = useState(0);
  const [full, setFull] = useState(false);
  const [settings, setSettings] = useState(false);
  const topic = s.topics.find((x) => x.id === topicId);
  const [goals, setGoals] = useState<{ id: string; text: string; done: boolean }[]>(() =>
    task && topic ? [{ id: uid(), text: `${topic.name}: ${kindLabel(t)[task.kind]}`, done: false }, { id: uid(), text: kindHint(t)[task.kind], done: false }] : []);
  const [goal, setGoal] = useState('');
  // Data loads asynchronously; fill course, topic and objectives once the planned task is available.
  useEffect(() => {
    if (!task) return;
    if (!courseId) setCourseId(task.courseId);
    if (!topicId) setTopicId(task.topicId);
    const tp = s.topics.find((x) => x.id === task.topicId);
    if (tp) setGoals((g) => (g.length ? g : [{ id: uid(), text: `${tp.name}: ${kindLabel(t)[task.kind]}`, done: false }, { id: uid(), text: kindHint(t)[task.kind], done: false }]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [task?.id]);
  useEffect(() => { if (!courseId && s.hydrated) setCourseId(s.courses.find((c) => !c.archived)?.id || ''); }, [s.hydrated]); // eslint-disable-line react-hooks/exhaustive-deps
  const doneRef = useRef(false);

  const lenOf = useCallback((ph: Phase) => (ph === 'focus' ? focusLen : ph === 'short' ? p.short : p.long) * 60, [focusLen, p.short, p.long]);

  const logFocus = useCallback((minutes: number) => {
    if (minutes < 1) return;
    s.log({ minutes, kind: 'focus', courseId: courseId || undefined, topicId: topicId || undefined, note: goals.map((g) => g.text).join('; ').slice(0, 200) || undefined });
    setLoggedMin((m) => m + minutes);
  }, [s, courseId, topicId, goals]);

  const finishPhase = useCallback(() => {
    if (prefs.pomodoro.sound) chime();
    if (phase === 'focus') {
      logFocus(Math.round(focusLen));
      toast(t('Focus round complete. {m} min logged.', { m: Math.round(focusLen) }));
      const next: Phase = round % p.cycles === 0 ? 'long' : 'short';
      setPhase(next); setLeft(lenOf(next)); setStartedAt(null);
      if (p.autoStartBreaks) { setEndAt(Date.now() + lenOf(next) * 1000); setRunning(true); } else { setRunning(false); setEndAt(null); }
    } else {
      setPhase('focus'); setRound((r) => r + 1); setLeft(lenOf('focus')); setRunning(false); setEndAt(null);
      toast(t('Break over. Ready for the next round?'));
    }
  }, [phase, focusLen, round, p.cycles, p.autoStartBreaks, prefs.pomodoro.sound, lenOf, logFocus, t]);

  useEffect(() => {
    if (!running || !endAt) return;
    doneRef.current = false;
    const h = setInterval(() => {
      const l = Math.max(0, Math.round((endAt - Date.now()) / 1000));
      setLeft(l);
      if (l === 0 && !doneRef.current) { doneRef.current = true; finishPhase(); }
    }, 250);
    return () => clearInterval(h);
  }, [running, endAt, finishPhase]);

  useEffect(() => {
    const label = phase === 'focus' ? t('Focus') : t('Break');
    document.title = running ? `${pad(Math.floor(left / 60))}:${pad(left % 60)} · ${label} · Tangent` : 'Tangent';
    return () => { document.title = 'Tangent — Study smarter. Think deeper.'; };
  }, [left, running, phase, t]);

  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => { if (running && phase === 'focus') { e.preventDefault(); e.returnValue = ''; } };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [running, phase]);

  useEffect(() => {
    const on = () => setFull(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', on);
    return () => document.removeEventListener('fullscreenchange', on);
  }, []);

  const toggle = useCallback(() => {
    if (running) { setRunning(false); setEndAt(null); }
    else { setEndAt(Date.now() + left * 1000); setRunning(true); if (phase === 'focus' && !startedAt) setStartedAt(Date.now()); }
  }, [running, left, phase, startedAt]);

  const stopEarly = () => {
    if (phase === 'focus') {
      const elapsed = Math.round((lenOf('focus') - left) / 60);
      if (elapsed >= 1) { logFocus(elapsed); toast(t('{m} min logged.', { m: elapsed })); }
    }
    setRunning(false); setEndAt(null); setPhase('focus'); setLeft(lenOf('focus')); setStartedAt(null);
  };
  const skip = () => { if (phase === 'focus') stopEarly(); else { setPhase('focus'); setRound((r) => r + 1); setLeft(lenOf('focus')); setRunning(false); setEndAt(null); } };
  const exit = () => { if (document.fullscreenElement) document.exitFullscreen().catch(() => undefined); nav(-1); };
  const fullscreen = () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => toast(t('Fullscreen is not available here.')));

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (/input|textarea|select/i.test((e.target as HTMLElement).tagName) || settings) return;
      if (e.key === ' ') { e.preventDefault(); toggle(); }
      if (e.key.toLowerCase() === 'f') fullscreen();
      if (e.key === 'Escape' && !document.fullscreenElement) exit();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const total = lenOf(phase);
  const progress = 1 - left / total;
  const R = 130, C = 2 * Math.PI * R;
  const courseTopics = s.topics.filter((x) => x.courseId === courseId);

  return (
    <div className="flex min-h-screen flex-col bg-bg pb-[env(safe-area-inset-bottom)] pt-[env(safe-area-inset-top)]">
      <header className="flex items-center justify-between px-5 py-4 sm:px-8">
        <Logo size={20} word={false} />
        <div className="flex items-center gap-1">
          <Button size="icon" variant="ghost" onClick={() => setSettings(true)} aria-label={t('Timer settings')} disabled={running}><Settings2 className="h-[17px] w-[17px]" /></Button>
          <ThemeButton />
          <Button size="icon" variant="ghost" onClick={fullscreen} aria-label={full ? t('Exit fullscreen') : t('Fullscreen')}>{full ? <Minimize2 className="h-[17px] w-[17px]" /> : <Maximize2 className="h-[17px] w-[17px]" />}</Button>
          <Button size="icon" variant="ghost" onClick={exit} aria-label={t('Leave focus mode')}><X className="h-[18px] w-[18px]" /></Button>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col items-center justify-center gap-10 px-5 pb-10 lg:flex-row lg:items-center lg:gap-16">
        <div className="flex flex-col items-center">
          <p className="eyebrow mb-4">{phase === 'focus' ? t('Focus · round {n}', { n: round }) : phase === 'short' ? t('Short break') : t('Long break')}</p>
          <div className="relative h-[290px] w-[290px] sm:h-[320px] sm:w-[320px]">
            <svg viewBox="0 0 300 300" className="h-full w-full -rotate-90" aria-hidden>
              <circle cx="150" cy="150" r={R} fill="none" stroke="rgb(var(--line))" strokeWidth="3" />
              {progress > 0.002 && <circle cx="150" cy="150" r={R} fill="none" stroke={phase === 'focus' ? 'rgb(var(--accent))' : 'rgb(var(--mute))'} strokeWidth="3" strokeLinecap="round" strokeDasharray={`${C * progress} ${C}`} style={{ transition: 'stroke-dasharray .3s linear' }} />}
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="num font-serif text-[76px] leading-none tracking-tight sm:text-[84px]" role="timer" aria-live="off">{pad(Math.floor(left / 60))}:{pad(left % 60)}</span>
              <span className="mt-2 text-[13px] text-mute">{topic ? topic.name : s.courses.find((c) => c.id === courseId)?.name || t('Free study')}</span>
            </div>
          </div>
          <div className="mt-8 flex items-center gap-3">
            <Button size="icon" onClick={stopEarly} aria-label={t('Reset')} title={t('Stop and reset')}><RotateCcw className="h-4 w-4" /></Button>
            <Button variant="primary" size="lg" className="w-40 justify-center" onClick={toggle}>{running ? <><Pause className="h-4 w-4" />{t('Pause')}</> : <><Play className="h-4 w-4" />{startedAt || left !== total ? t('Resume') : t('Start')}</>}</Button>
            <Button size="icon" onClick={skip} aria-label={t('Skip')} title={phase === 'focus' ? t('End round early') : t('Skip break')}><SkipForward className="h-4 w-4" /></Button>
          </div>
          <p className="mt-4 flex items-center gap-3 text-[12px] text-mute"><span><Kbd>Space</Kbd> {t('start/pause')}</span><span><Kbd>F</Kbd> {t('fullscreen')}</span><span><Kbd>Esc</Kbd> {t('leave')}</span></p>
          {loggedMin > 0 && <p className="mt-3 text-[13px] text-accent">{t('{m} min logged this session', { m: loggedMin })}</p>}
        </div>

        <div className="w-full max-w-sm space-y-5">
          <div className="grid grid-cols-2 gap-2">
            <select className="field" value={courseId} onChange={(e) => { setCourseId(e.target.value); setTopicId(''); }} aria-label={t('Course')} disabled={running}>
              <option value="">{t('No course')}</option>{s.courses.filter((c) => !c.archived).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            <select className="field" value={topicId} onChange={(e) => setTopicId(e.target.value)} aria-label={t('Topic')} disabled={running || !courseId}>
              <option value="">{t('Any topic')}</option>{courseTopics.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
            </select>
          </div>
          <div>
            <h2 className="eyebrow mb-2">{t('Session objectives')}</h2>
            <ul className="space-y-1.5">
              {goals.map((g) => (
                <li key={g.id} className="group flex items-start gap-2.5">
                  <button onClick={() => setGoals(goals.map((x) => (x.id === g.id ? { ...x, done: !x.done } : x)))} aria-pressed={g.done} aria-label={t('Mark as done')}
                    className={clsx('mt-0.5 flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded border', g.done ? 'border-accent bg-accent text-white dark:text-on-ink' : 'border-line bg-card')}>{g.done && <Check className="h-3 w-3" />}</button>
                  <span className={clsx('flex-1 text-[14px]', g.done && 'text-mute line-through')}>{g.text}</span>
                  <button className="opacity-0 group-hover:opacity-100 focus:opacity-100" onClick={() => setGoals(goals.filter((x) => x.id !== g.id))} aria-label={t('Remove objective')}><X className="h-3.5 w-3.5 text-mute" /></button>
                </li>
              ))}
            </ul>
            <form className="mt-2 flex gap-2" onSubmit={(e) => { e.preventDefault(); if (goal.trim()) { setGoals([...goals, { id: uid(), text: goal.trim().slice(0, 140), done: false }]); setGoal(''); } }}>
              <input className="field" value={goal} onChange={(e) => setGoal(e.target.value)} placeholder={t('What will you get done?')} aria-label={t('New objective')} />
              <Button type="submit" size="icon" aria-label={t('Add objective')} disabled={!goal.trim()}><Plus className="h-4 w-4" /></Button>
            </form>
          </div>
          {task && !task.done && (
            <div className="rounded-lg border border-line bg-card p-4 text-[13.5px]">
              <p className="text-mute">{t('Planned session')}: <span className="text-ink">{topic?.name} · {kindLabel(t)[task.kind]} · {task.minutes} min</span></p>
              <Button size="sm" className="mt-3" disabled={loggedMin === 0} onClick={() => {
                // The focus minutes are already logged, so mark the task done without logging its minutes a second time.
                useData.setState((st) => ({ tasks: st.tasks.map((k) => (k.id === task.id ? { ...k, done: true, doneAt: Date.now() } : k)) }));
                s.replan(); toast(t('Planned session marked as done'));
              }}><Check className="h-3.5 w-3.5" />{t('Mark planned session done')}</Button>
              {loggedMin === 0 && <p className="mt-2 text-[12px] text-mute">{t('Available after your first focus round.')}</p>}
            </div>
          )}
          {task?.done && <p className="text-[13px] text-accent">{t('Planned session completed.')}</p>}
        </div>
      </main>

      <Modal open={settings} onClose={() => setSettings(false)} title={t('Timer settings')} footer={<Button variant="primary" onClick={() => { setSettings(false); if (!running) setLeft(lenOf(phase)); }}>{t('Done')}</Button>}>
        <div className="grid grid-cols-2 gap-3 text-[13px] text-mute">
          <label>{t('Focus')} ({t('min')})<input type="number" min={5} max={120} className="field mt-1" value={focusLen} onChange={(e) => { const v = Math.max(5, Math.min(120, Number(e.target.value) || 5)); setFocusLen(v); if (phase === 'focus' && !running) setLeft(v * 60); }} /></label>
          <label>{t('Short break')} ({t('min')})<input type="number" min={1} max={30} className="field mt-1" value={p.short} onChange={(e) => prefs.set({ pomodoro: { ...p, short: Math.max(1, Math.min(30, Number(e.target.value) || 1)) } })} /></label>
          <label>{t('Long break')} ({t('min')})<input type="number" min={5} max={60} className="field mt-1" value={p.long} onChange={(e) => prefs.set({ pomodoro: { ...p, long: Math.max(5, Math.min(60, Number(e.target.value) || 5)) } })} /></label>
          <label>{t('Rounds before long break')}<input type="number" min={2} max={8} className="field mt-1" value={p.cycles} onChange={(e) => prefs.set({ pomodoro: { ...p, cycles: Math.max(2, Math.min(8, Number(e.target.value) || 4)) } })} /></label>
        </div>
        <label className="mt-4 flex items-center gap-2 text-[14px]"><input type="checkbox" checked={p.autoStartBreaks} onChange={(e) => prefs.set({ pomodoro: { ...p, autoStartBreaks: e.target.checked } })} />{t('Start breaks automatically')}</label>
        <label className="mt-2 flex items-center gap-2 text-[14px]"><input type="checkbox" checked={p.sound} onChange={(e) => prefs.set({ pomodoro: { ...p, sound: e.target.checked } })} />{t('Play a soft sound when a round ends')}</label>
      </Modal>
    </div>
  );
}
