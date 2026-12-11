import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { clsx } from 'clsx';
import { Send, Plus, Trash2, Sparkles, BookOpenText, Info, FileText, MessageCircle, Lightbulb, Layers3, FlaskConical, HelpCircle, GraduationCap, Puzzle } from 'lucide-react';
import { useData } from '@/store/data';
import { usePrefs } from '@/store/prefs';
import { useT, useFormat } from '@/i18n';
import { Button, Card, Empty, Badge, confirmDialog, Spinner } from '@/components/ui';
import { RichText, useActiveCourse, CourseSelect } from '@/components/common';
import { coachReply } from '@/lib/coach';
import { aiReady, tutorReply, AiError } from '@/lib/ai';
import { indexMaterials, search, toRef } from '@/lib/retrieval';
import type { ChatMessage, TutorMode } from '@/lib/types';
import { truncate, uid } from '@/lib/util';

export default function Tutor() {
  const t = useT();
  const f = useFormat();
  const s = useData();
  const prefs = usePrefs();
  const active = useActiveCourse();
  const [courseId, setCourseId] = useState(active?.id || '');
  const [threadId, setThreadId] = useState<string | null>(null);
  const [mode, setMode] = useState<TutorMode>('simple');
  const [materialId, setMaterialId] = useState('all');
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  const course = s.courses.find((c) => c.id === courseId);
  const threads = s.threads.filter((x) => x.courseId === courseId);
  const thread = s.threads.find((x) => x.id === threadId) || null;
  const materials = s.materials.filter((m) => m.courseId === courseId && (materialId === 'all' || m.id === materialId));
  const ai = aiReady(prefs.ai);

  const MODES: { id: TutorMode; label: string; hint: string; icon: typeof Lightbulb }[] = [
    { id: 'simple', label: t('Explain simply'), hint: t('Plain-language explanation and a Feynman check'), icon: Lightbulb },
    { id: 'depth', label: t('Explain in depth'), hint: t('Detailed explanation with connections'), icon: Layers3 },
    { id: 'example', label: t('Give me an example'), hint: t('Worked examples, then make your own'), icon: FlaskConical },
    { id: 'test', label: t('Test my understanding'), hint: t('A question, your answer, then feedback'), icon: HelpCircle },
    { id: 'socratic', label: t('Socratic tutoring'), hint: t('Guiding questions, no direct answers'), icon: Puzzle },
    { id: 'exam', label: t('Exam preparation'), hint: t('Exam-style questions with a reference answer'), icon: GraduationCap },
  ];
  const modeInfo = MODES.find((m) => m.id === mode)!;

  useEffect(() => { if (thread) setMode(thread.mode); }, [thread?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }); }, [thread?.messages.length, busy]);
  useEffect(() => { if (!courseId && active) setCourseId(active.id); }, [active, courseId]);

  const suggestions = useMemo(() => {
    const names = s.topics.filter((x) => x.courseId === courseId).map((x) => x.name).slice(0, 3);
    if (mode === 'test' || mode === 'exam') return [t('Test me on {x}', { x: names[0] || t('this course') }), t('Next')];
    if (mode === 'socratic') return names.map((n) => t('Help me understand {x}', { x: n.toLowerCase() }));
    return names.map((n) => (mode === 'example' ? t('Give me an example of {x}', { x: n.toLowerCase() }) : t('What is {x}?', { x: n.toLowerCase() })));
  }, [s.topics, courseId, mode, t]);

  if (!s.courses.filter((c) => !c.archived).length) {
    return <Empty icon={<MessageCircle className="h-8 w-8" strokeWidth={1.5} />} title={t('No courses yet')} action={<Link to="/app/courses?new=1"><Button variant="primary">{t('Create a course')}</Button></Link>}>{t('The tutor works from a course’s material. Create a course and add some notes first.')}</Empty>;
  }

  const send = async (text: string) => {
    const q = text.trim();
    if (!q || busy || !course) return;
    let tid = threadId;
    if (!tid || !thread || thread.courseId !== courseId) tid = s.createThread(courseId, mode, truncate(q, 60));
    else if (thread.mode !== mode) s.updateThread(tid, { mode });
    setThreadId(tid);
    const user: ChatMessage = { id: uid(), role: 'user', content: q, ts: Date.now() };
    s.appendMessage(tid, user);
    setInput('');
    const history = [...(useData.getState().threads.find((x) => x.id === tid)?.messages || [])];
    const qs = s.questions.filter((x) => x.courseId === courseId && (materialId === 'all' || x.materialId === materialId || !x.materialId));
    const cs = s.cards.filter((x) => x.courseId === courseId && (materialId === 'all' || x.materialId === materialId || !x.materialId));
    const topics = s.topics.filter((x) => x.courseId === courseId);
    const offline = () => coachReply({ mode, input: q, thread: history.slice(0, -1), materials, cards: cs, questions: qs, topics, t });
    if (!ai) { s.appendMessage(tid, offline()); return; }
    setBusy(true);
    try {
      const passages = indexMaterials(materials);
      const recent = history.filter((m) => m.role === 'user').slice(-3).map((m) => m.content).join(' ');
      const refs = search(passages, recent, 5).map((h) => toRef(h.p, 900));
      const r = await tutorReply(prefs.ai, { mode, lang: prefs.lang, course: course.name, history, context: refs });
      const used = (r.sources || []).map((n) => refs[n - 1]).filter(Boolean);
      s.appendMessage(tid, { id: uid(), role: 'assistant', content: r.text, ts: Date.now(), engine: 'ai', sources: used });
    } catch (e) {
      const why = e instanceof AiError ? e.message : t('Unknown error.');
      const fb = offline();
      s.appendMessage(tid, { ...fb, content: t('The AI service failed ({why}). The offline coach answered instead:', { why }) + '\n\n' + fb.content, error: true });
    } finally { setBusy(false); }
  };

  return (
    <div className="grid gap-5 lg:grid-cols-[250px_1fr]">
      <aside className="space-y-4">
        <div>
          <label className="label" htmlFor="tutor-course">{t('Course')}</label>
          <CourseSelect id="tutor-course" value={courseId} onChange={(v) => { setCourseId(v); setThreadId(null); setMaterialId('all'); prefs.set({ activeCourseId: v }); }} className="w-full" />
        </div>
        <div>
          <label className="label" htmlFor="tutor-src">{t('Answer from')}</label>
          <select id="tutor-src" className="field" value={materialId} onChange={(e) => setMaterialId(e.target.value)}>
            <option value="all">{t('All course materials ({n})', { n: s.materials.filter((m) => m.courseId === courseId).length })}</option>
            {s.materials.filter((m) => m.courseId === courseId).map((m) => <option key={m.id} value={m.id}>{truncate(m.title, 40)}</option>)}
          </select>
        </div>
        <div>
          <div className="mb-1.5 flex items-center justify-between"><span className="label mb-0">{t('Conversations')}</span><Button size="icon-sm" variant="ghost" onClick={() => setThreadId(null)} aria-label={t('New conversation')} title={t('New conversation')}><Plus className="h-4 w-4" /></Button></div>
          <ul className="space-y-0.5">
            {threads.map((th) => (
              <li key={th.id} className="group flex items-center">
                <button onClick={() => setThreadId(th.id)} className={clsx('min-w-0 flex-1 rounded-md px-2.5 py-1.5 text-left text-[13.5px]', th.id === threadId ? 'bg-card shadow-[0_0_0_1px_rgb(var(--line))]' : 'text-mute hover:bg-side hover:text-ink')}>
                  <span className="block truncate">{th.title}</span><span className="block text-[11.5px] text-mute">{f.dateTime(th.updatedAt)}</span>
                </button>
                <Button size="icon-sm" variant="ghost" className="opacity-0 group-hover:opacity-100 focus:opacity-100" aria-label={t('Delete conversation')}
                  onClick={async () => { if (await confirmDialog({ title: t('Delete this conversation?'), confirm: t('Delete'), danger: true })) { s.deleteThread(th.id); if (threadId === th.id) setThreadId(null); } }}><Trash2 className="h-3.5 w-3.5" /></Button>
              </li>
            ))}
            {!threads.length && <li className="px-1 text-[13px] text-mute">{t('No conversations yet.')}</li>}
          </ul>
        </div>
      </aside>

      <Card className="flex min-h-[70vh] min-w-0 flex-col">
        <div className="border-b border-line p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <h1 className="display text-[22px]">{t('AI tutor')}</h1>
              {ai ? <Badge tone="accent"><Sparkles className="h-3 w-3" />{t('AI on')}</Badge> : <Badge tone="outline"><BookOpenText className="h-3 w-3" />{t('Offline coach')}</Badge>}
            </div>
            {!ai && <Link to="/app/settings#ai" className="text-[12.5px] text-mute hover:text-ink">{t('Connect AI')}</Link>}
          </div>
          <div className="mt-3 flex gap-1.5 overflow-x-auto pb-1" role="radiogroup" aria-label={t('Learning mode')}>
            {MODES.map((m) => {
              const Icon = m.icon;
              return (
                <button key={m.id} role="radio" aria-checked={mode === m.id} onClick={() => setMode(m.id)} title={m.hint}
                  className={clsx('inline-flex shrink-0 items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-[13px] transition-colors', mode === m.id ? 'border-accent bg-accent-soft text-ink' : 'border-line text-mute hover:text-ink')}>
                  <Icon className={clsx('h-3.5 w-3.5', mode === m.id && 'text-accent')} />{m.label}
                </button>
              );
            })}
          </div>
          <p className="mt-2 text-[12.5px] text-mute">{modeInfo.hint}.{' '}{ai ? t('Answers are grounded in your material; anything else is marked as general knowledge.') : t('Not AI: the offline coach quotes your material and runs active-learning routines.')}</p>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto p-4 sm:p-5 scroll-thin" aria-live="polite">
          {!thread?.messages.length && (
            <div className="mx-auto max-w-md py-8 text-center">
              <p className="font-serif text-[20px]">{t('What would you like to work on?')}</p>
              <p className="mt-1 text-[13.5px] text-mute">{materials.length ? t('Ask about anything in {c}.', { c: course?.name || '' }) : t('This course has no material yet, so answers will be limited.')}</p>
              <div className="mt-5 flex flex-wrap justify-center gap-2">{suggestions.map((x) => <Button key={x} size="sm" onClick={() => send(x)}>{x}</Button>)}</div>
            </div>
          )}
          {thread?.messages.map((m) => (
            <div key={m.id} className={clsx('flex', m.role === 'user' ? 'justify-end' : 'justify-start')}>
              <div className={clsx('max-w-[92%] sm:max-w-[80%]', m.role === 'user' ? 'rounded-lg bg-side px-4 py-2.5' : '')}>
                {m.role === 'assistant' && (
                  <div className="mb-1.5 flex items-center gap-2 text-[11.5px] text-mute">
                    {m.engine === 'ai' ? <><Sparkles className="h-3 w-3 text-accent" />{t('AI tutor')}</> : <><BookOpenText className="h-3 w-3" />{t('Offline coach')}</>}
                    {m.error && <Badge tone="warn">{t('Fallback')}</Badge>}
                  </div>
                )}
                {m.role === 'user' ? <p className="whitespace-pre-wrap text-[14.5px]">{m.content}</p> : <RichText text={m.content} />}
                {m.sources && m.sources.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {m.sources.map((src, i) => (
                      <Link key={i} to={`/app/courses/${courseId}/materials/${src.materialId}`} title={src.excerpt} className="inline-flex max-w-[240px] items-center gap-1 rounded border border-line px-2 py-1 text-[12px] text-mute hover:text-ink">
                        <FileText className="h-3 w-3 shrink-0" /><span className="truncate">{t('Source')}: {src.title}</span>
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ))}
          {busy && <Spinner label={t('Thinking…')} />}
          <div ref={endRef} />
        </div>

        <form className="border-t border-line p-3 sm:p-4" onSubmit={(e) => { e.preventDefault(); send(input); }}>
          <div className="flex items-end gap-2">
            <textarea value={input} onChange={(e) => setInput(e.target.value)} rows={2} maxLength={4000}
              onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(input); } }}
              placeholder={thread?.messages.at(-1)?.pending ? t('Write your answer…') : t('Ask a question or name a topic…')}
              className="field min-h-[48px] flex-1 resize-none" aria-label={t('Message')} />
            <Button type="submit" variant="primary" size="icon" disabled={!input.trim() || busy} aria-label={t('Send')}><Send className="h-4 w-4" /></Button>
          </div>
          <p className="mt-2 flex items-center gap-1.5 text-[11.5px] text-mute"><Info className="h-3 w-3" />{t('Enter to send, Shift+Enter for a new line. Check important answers against your course material.')}</p>
        </form>
      </Card>
    </div>
  );
}
