import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { clsx } from 'clsx';
import {
  ArrowRight, CalendarDays, FileText, Layers, MessageCircle, FileCheck2, Network, BarChart3, Timer, Github, Check, RotateCcw, Lock, Globe,
} from 'lucide-react';
import { useT } from '@/i18n';
import { Logo, LEVEL_COLOR } from '@/components/common';
import { Button, Badge, Progress } from '@/components/ui';
import { ThemeButton, LangButton } from '@/components/Layout';
import { buildDemo } from '@/data/demo';
import { computeMastery } from '@/lib/mastery';
import { replan } from '@/lib/planner';
import { today, addDays, daysBetween, dateOf } from '@/lib/util';

export const REPO_URL: string = import.meta.env.VITE_REPO_URL || 'https://github.com';

const scrollTo = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });

function Preview() {
  const t = useT();
  const [tab, setTab] = useState<'today' | 'card' | 'map'>('today');
  const [flipped, setFlipped] = useState(false);
  const demo = useMemo(() => {
    const d = buildDemo();
    const m = computeMastery(d.topics, d.attempts, d.reviews);
    const { tasks } = replan({ courses: d.courses, topics: d.topics, availability: d.availability, tasks: d.tasks, mastery: m, logs: d.logs });
    return { d, m, tasks };
  }, []);
  const t0 = today();
  const todays = demo.tasks.filter((k) => k.date === t0 || k.date === addDays(t0, 1)).slice(0, 4);
  const topics = demo.d.topics.filter((x) => x.courseId === 'demo-micro');
  const card = demo.d.cards[16];
  const examDays = daysBetween(t0, demo.d.courses[0].examDate);
  const weekMin = demo.d.logs.filter((l) => dateOf(l.ts) > addDays(t0, -7)).reduce((a, l) => a + l.minutes, 0);
  const weekHours = demo.d.availability.hours.reduce((a, b) => a + b, 0);
  const kind = { learn: t('Learn'), recall: t('Active recall'), review: t('Review'), practice: t('Practice') };
  return (
    <div className="card overflow-hidden shadow-pop">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-side/60 px-4 py-2.5">
        <div className="flex items-center gap-2 text-[13px]"><span className="font-medium">Microeconomics</span><Badge tone="outline">{t('Demo')}</Badge></div>
        <div className="flex gap-1" role="tablist" aria-label={t('Preview')}>
          {([['today', t('Today')], ['card', t('Flashcards')], ['map', t('Knowledge map')]] as const).map(([k, l]) => (
            <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}
              className={clsx('h-7 rounded px-2.5 text-[12.5px] font-medium', tab === k ? 'bg-card text-ink shadow-[0_0_0_1px_rgb(var(--line))]' : 'text-mute hover:text-ink')}>{l}</button>
          ))}
        </div>
      </div>
      <div className="grid min-h-[340px] gap-0 md:grid-cols-[1.35fr_1fr]">
        <div className="p-5">
          {tab === 'today' && (
            <div className="animate-fade-in">
              <p className="eyebrow mb-3">{t('Recommended study tasks')}</p>
              <ul className="divide-y divide-line">
                {todays.map((k, i) => (
                  <li key={k.id} className="flex items-center gap-3 py-2.5">
                    <span className={clsx('flex h-4 w-4 items-center justify-center rounded border', i === 0 ? 'border-accent bg-accent text-white' : 'border-line')}>{i === 0 && <Check className="h-3 w-3" />}</span>
                    <span className="min-w-0 flex-1">
                      <span className={clsx('block truncate text-[14px]', i === 0 && 'text-mute line-through')}>{demo.d.topics.find((x) => x.id === k.topicId)?.name}</span>
                      <span className="text-[12px] text-mute">{kind[k.kind]} · {k.minutes} min</span>
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {tab === 'card' && (
            <div className="animate-fade-in">
              <p className="eyebrow mb-3">{t('Click the card to flip it')}</p>
              <button className="flip block w-full text-left" onClick={() => setFlipped((f) => !f)} aria-label={t('Flip card')}>
                <div className={clsx('flip-inner relative h-[190px]', flipped && 'on')}>
                  <div className="flip-face absolute inset-0 flex items-center justify-center rounded-lg border border-line bg-bg p-6 text-center font-serif text-[21px]">{card.front}</div>
                  <div className="flip-face flip-back absolute inset-0 flex items-center justify-center rounded-lg border border-line bg-card p-6 text-center text-[15px]">{card.back}</div>
                </div>
              </button>
              <div className="mt-3 grid grid-cols-4 gap-2 text-center text-[12px]">
                {[t('Again'), t('Hard'), t('Good'), t('Easy')].map((l, i) => <div key={l} className={clsx('rounded border border-line py-1.5', i === 2 && 'border-accent text-accent')}>{l}</div>)}
              </div>
            </div>
          )}
          {tab === 'map' && (
            <div className="animate-fade-in space-y-2.5">
              <p className="eyebrow mb-3">{t('Mastery from your practice results')}</p>
              {topics.map((x) => {
                const v = demo.m[x.id];
                return (
                  <div key={x.id} className="grid grid-cols-[130px_1fr_38px] items-center gap-3 text-[13px]">
                    <span className="truncate">{x.name}</span>
                    <div className="h-1.5 overflow-hidden rounded-full bg-side"><div className="h-full rounded-full" style={{ width: `${(v.value || 0) * 100}%`, background: LEVEL_COLOR[v.level] }} /></div>
                    <span className="num text-right text-mute">{Math.round((v.value || 0) * 100)}%</span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
        <div className="border-t border-line bg-bg/50 p-5 md:border-l md:border-t-0">
          <p className="eyebrow">{t('Final exam')}</p>
          <p className="num mt-1 font-serif text-[40px] leading-none">{examDays} <span className="text-[16px] text-mute">{t('days')}</span></p>
          <div className="mt-5 space-y-3 text-[13px]">
            <div><div className="mb-1 flex justify-between"><span>{t('Flashcards due')}</span><span className="num text-mute">{demo.d.cards.filter((c) => c.srs.due <= t0).length}</span></div></div>
            <div><div className="mb-1 flex justify-between"><span>{t('Topics assessed')}</span><span className="num text-mute">7 / 7</span></div><Progress value={1} /></div>
            <div><div className="mb-1 flex justify-between"><span>{t('This week')}</span><span className="num text-mute">{t('{h} h studied', { h: Math.round(weekMin / 6) / 10 })}</span></div><Progress value={weekMin / 60 / weekHours} /></div>
          </div>
          <p className="mt-6 text-[12px] text-mute">{t('Live demo data, computed by the same planner and mastery model as the app.')}</p>
        </div>
      </div>
    </div>
  );
}

export default function Landing() {
  const t = useT();
  const features = [
    [CalendarDays, t('Study planner'), t('Enter exam dates, chapters and free hours. Tangent spreads topics over the days you have and replans when life gets in the way.')],
    [FileText, t('Study materials'), t('Upload PDFs or paste lecture notes. Get structured summaries, key concepts and definitions, all traced back to your text.')],
    [Layers, t('Adaptive flashcards'), t('Spaced repetition with Again, Hard, Good and Easy. Keyboard shortcuts, course decks and a daily review queue.')],
    [MessageCircle, t('AI tutor'), t('Six learning modes, from simple explanations to Socratic questioning. It asks you to think before it tells you anything.')],
    [FileCheck2, t('Practice exams'), t('Multiple-choice and open questions, timed or untimed, with explanations and a breakdown by topic.')],
    [Network, t('Knowledge map'), t('See strong, developing and weak topics and how they connect, based on your real results.')],
    [BarChart3, t('Analytics'), t('Study time, accuracy, flashcard retention and course progress in calm, readable charts.')],
    [Timer, t('Focus mode'), t('A minimal Pomodoro timer with session goals. Finished sessions are logged automatically.')],
  ] as const;
  const principles = [
    [t('Active recall'), t('Every card, question and tutor prompt asks you to produce an answer before you see it.')],
    [t('Spaced repetition'), t('Reviews are scheduled with a documented SM-2 variant, so you see material just before you would forget it.')],
    [t('Interleaving'), t('Practice exams and the planner mix topics instead of drilling one block at a time.')],
    [t('Retrieval practice'), t('Low-stakes tests with immediate feedback turn checking into learning.')],
    [t('The Feynman technique'), t('The tutor asks you to explain ideas in plain words and compare with your material.')],
    [t('Metacognition'), t('You rate your confidence and see how it compares with your actual results.')],
  ];
  return (
    <div className="min-h-screen bg-bg">
      <header className="sticky top-0 z-40 border-b border-line/70 bg-bg/90 pt-[env(safe-area-inset-top)] backdrop-blur">
        <div className="mx-auto flex h-16 max-w-[1160px] items-center gap-6 px-5 sm:px-8">
          <Link to="/" aria-label="Tangent"><Logo /></Link>
          <nav className="hidden items-center gap-6 text-[14px] text-mute md:flex" aria-label={t('Main')}>
            <button className="hover:text-ink" onClick={() => scrollTo('features')}>{t('Features')}</button>
            <button className="hover:text-ink" onClick={() => scrollTo('how')}>{t('How it works')}</button>
            <button className="hover:text-ink" onClick={() => scrollTo('about')}>{t('About')}</button>
          </nav>
          <div className="ml-auto flex items-center gap-1">
            <LangButton />
            <ThemeButton />
            <Link to="/app" className="ml-1"><Button variant="primary">{t('Start studying')}</Button></Link>
          </div>
        </div>
      </header>

      <main>
        <section className="mx-auto max-w-[1160px] px-5 pb-16 pt-16 sm:px-8 sm:pt-24">
          <div className="max-w-3xl">
            <p className="eyebrow">Study smarter. Think deeper.</p>
            <h1 className="display mt-5 text-[44px] leading-[1.04] sm:text-[64px]">{t('Your knowledge, connected.')}</h1>
            <p className="mt-6 max-w-2xl text-[17px] leading-relaxed text-mute">
              {t('Tangent turns your lecture notes, slides and textbook chapters into a personal study plan, flashcards and practice exams, then shows you which topics you have mastered and what to study next.')}
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link to="/app"><Button variant="primary" size="lg">{t('Start studying')}<ArrowRight className="h-4 w-4" /></Button></Link>
              <Button size="lg" onClick={() => scrollTo('how')}>{t('How it works')}</Button>
            </div>
            <p className="mt-4 text-[13px] text-mute">{t('Free. No account. Your data stays in your browser.')}</p>
          </div>
          <div className="mt-14"><Preview /></div>
        </section>

        <section id="features" className="scroll-mt-20 border-t border-line">
          <div className="mx-auto max-w-[1160px] px-5 py-20 sm:px-8">
            <p className="eyebrow">{t('Features')}</p>
            <h2 className="display mt-3 max-w-2xl text-[34px] leading-tight sm:text-[40px]">{t('One workspace instead of six tabs.')}</h2>
            <p className="mt-4 max-w-2xl text-[15.5px] text-mute">{t('Planning, materials, flashcards, practice and progress share one model of your course, so each part makes the others smarter.')}</p>
            <div className="mt-12 grid gap-px overflow-hidden rounded-lg border border-line bg-line sm:grid-cols-2 lg:grid-cols-4">
              {features.map(([Icon, h, p]) => (
                <div key={h} className="bg-card p-6">
                  <Icon className="h-5 w-5 text-accent" strokeWidth={1.6} />
                  <h3 className="mt-4 text-[15px] font-semibold">{h}</h3>
                  <p className="mt-1.5 text-[13.5px] leading-relaxed text-mute">{p}</p>
                </div>
              ))}
            </div>
            <div className="mt-16 grid gap-10 lg:grid-cols-2">
              <div>
                <h3 className="display text-[26px]">{t('From notes to practice in one step')}</h3>
                <p className="mt-3 text-[15px] text-mute">{t('Paste a lecture or upload a PDF. Tangent pulls out definitions and key sentences and builds flashcards and questions from them. Every item links back to the passage it came from, so you can check it.')}</p>
                <ul className="mt-5 space-y-2 text-[14px]">
                  {[t('Structured summary by section'), t('Key concepts and definitions'), t('Flashcards, multiple-choice and open questions')].map((x) => <li key={x} className="flex gap-2"><Check className="mt-0.5 h-4 w-4 text-accent" />{x}</li>)}
                </ul>
              </div>
              <div>
                <h3 className="display text-[26px]">{t('A tutor that makes you think')}</h3>
                <p className="mt-3 text-[15px] text-mute">{t('Choose how you want help: explain simply, explain in depth, give an example, test me, Socratic tutoring or exam preparation. Answers are grounded in your own material, and general knowledge is marked as such.')}</p>
                <p className="mt-3 text-[13.5px] text-mute">{t('AI is optional. Without it, an offline coach retrieves passages from your notes and runs the same active-learning routines. It is always labelled, so you know which one you are using.')}</p>
              </div>
            </div>
          </div>
        </section>

        <section id="how" className="scroll-mt-20 border-t border-line bg-side/50">
          <div className="mx-auto max-w-[1160px] px-5 py-20 sm:px-8">
            <p className="eyebrow">{t('How it works')}</p>
            <h2 className="display mt-3 max-w-2xl text-[34px] leading-tight sm:text-[40px]">{t('Built on how memory actually works.')}</h2>
            <ol className="mt-10 grid gap-6 md:grid-cols-4">
              {[t('Add your course, exam date and material.'), t('Follow the daily plan Tangent builds for you.'), t('Review cards and take practice exams.'), t('Your map and plan update from the results.')].map((s, i) => (
                <li key={s} className="border-t border-ink/80 pt-4"><span className="num font-serif text-[28px] text-accent">{i + 1}</span><p className="mt-2 text-[14.5px]">{s}</p></li>
              ))}
            </ol>
            <div className="mt-14 grid gap-x-10 gap-y-7 sm:grid-cols-2 lg:grid-cols-3">
              {principles.map(([h, p]) => (
                <div key={h}>
                  <h3 className="font-serif text-[19px]">{h}</h3>
                  <p className="mt-1.5 text-[14px] leading-relaxed text-mute">{p}</p>
                </div>
              ))}
            </div>
            <p className="mt-10 max-w-3xl text-[13px] text-mute">{t('Readiness and mastery figures are estimates from your own practice data. They are useful for deciding what to study, not predictions of your grade.')}</p>
          </div>
        </section>

        <section id="about" className="scroll-mt-20 border-t border-line">
          <div className="mx-auto grid max-w-[1160px] gap-10 px-5 py-20 sm:px-8 lg:grid-cols-[1.2fr_1fr]">
            <div>
              <p className="eyebrow">{t('About')}</p>
              <h2 className="display mt-3 text-[34px] leading-tight sm:text-[40px]">{t('An independent, open-source study tool.')}</h2>
              <p className="mt-4 text-[15.5px] text-mute">{t('Tangent is an early-stage project built for university students who want a calmer, more systematic way to prepare. The code is public on GitHub and the app is free to use.')}</p>
            </div>
            <ul className="space-y-5 text-[14.5px]">
              <li className="flex gap-3"><Lock className="mt-0.5 h-[18px] w-[18px] shrink-0 text-accent" /><span><strong className="font-medium">{t('Private by default.')}</strong> <span className="text-mute">{t('Everything is stored locally in your browser. Nothing is uploaded unless you turn on AI.')}</span></span></li>
              <li className="flex gap-3"><RotateCcw className="mt-0.5 h-[18px] w-[18px] shrink-0 text-accent" /><span><strong className="font-medium">{t('Works without AI.')}</strong> <span className="text-mute">{t('All study tools run without a subscription or an API key.')}</span></span></li>
              <li className="flex gap-3"><Globe className="mt-0.5 h-[18px] w-[18px] shrink-0 text-accent" /><span><strong className="font-medium">{t('English and Swedish.')}</strong> <span className="text-mute">{t('Switch language at any time.')}</span></span></li>
            </ul>
          </div>
          <div className="mx-auto max-w-[1160px] px-5 pb-20 sm:px-8">
            <div className="card flex flex-wrap items-center justify-between gap-6 p-8">
              <div>
                <h3 className="display text-[26px]">{t('Ready for your next exam?')}</h3>
                <p className="mt-1 text-[14.5px] text-mute">{t('Open the workspace and explore the demo course, or start with your own.')}</p>
              </div>
              <Link to="/app"><Button variant="primary" size="lg">{t('Start studying')}<ArrowRight className="h-4 w-4" /></Button></Link>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-line">
        <div className="mx-auto flex max-w-[1160px] flex-wrap items-center justify-between gap-4 px-5 py-8 text-[13px] text-mute sm:px-8">
          <div className="flex items-center gap-3"><Logo size={18} /><span>Study smarter. Think deeper.</span></div>
          <div className="flex items-center gap-5">
            <a href={REPO_URL} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 hover:text-ink"><Github className="h-4 w-4" />GitHub</a>
            <span>MIT License</span>
            <span>© {new Date().getFullYear()} Tangent</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
