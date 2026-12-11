import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ChevronRight, Wand2, Sparkles, Trash2, Quote, Layers, FileCheck2, Info, Check, ChevronDown, Pencil } from 'lucide-react';
import { clsx } from 'clsx';
import { useData } from '@/store/data';
import { usePrefs } from '@/store/prefs';
import { useT } from '@/i18n';
import { Button, Card, CardHeader, Empty, Badge, confirmDialog, toast, Modal, Field } from '@/components/ui';
import { generateContent, cardsFrom, questionsFrom } from '@/lib/generate';
import { aiGenerate, aiReady, AiError } from '@/lib/ai';
import type { Card as TCard, Question } from '@/lib/types';

export default function MaterialView() {
  const { id = '', mid = '' } = useParams();
  const t = useT();
  const nav = useNavigate();
  const s = useData();
  const prefs = usePrefs();
  const m = s.materials.find((x) => x.id === mid);
  const course = s.courses.find((c) => c.id === id);
  const topics = s.topics.filter((x) => x.courseId === id);
  const [busy, setBusy] = useState<null | 'local' | 'ai'>(null);
  const [aiErr, setAiErr] = useState('');
  const [showText, setShowText] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [name, setName] = useState(m?.title || '');
  const [openDef, setOpenDef] = useState<number | null>(null);

  const base = { courseId: id, topicId: m?.topicId, materialId: mid };
  const preview = useMemo(() => {
    if (!m?.generated) return { cards: [] as TCard[], qs: [] as Question[] };
    return { cards: cardsFrom(m.generated, m.text, base, prefs.lang), qs: questionsFrom(m.generated, m.text, base, prefs.lang) };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [m?.generated, m?.text, m?.topicId, prefs.lang]);
  const [skipCards, setSkipCards] = useState<Set<number>>(new Set());
  const [skipQs, setSkipQs] = useState<Set<number>>(new Set());

  if (!m || !course) return <Empty title={t('Material not found')} action={<Link to={`/app/courses/${id}?tab=materials`}><Button>{t('Back to course')}</Button></Link>}>{t('It may have been deleted.')}</Empty>;

  const existingCards = s.cards.filter((c) => c.materialId === mid).length;
  const existingQs = s.questions.filter((q) => q.materialId === mid).length;
  const ai = aiReady(prefs.ai);
  const g = m.generated;

  const runLocal = () => {
    setBusy('local');
    setTimeout(() => {
      try { s.setGenerated(mid, generateContent(m.text)); setSkipCards(new Set()); setSkipQs(new Set()); toast(t('Summary, concepts and definitions extracted')); }
      finally { setBusy(null); }
    }, 30);
  };
  const runAi = async () => {
    setBusy('ai'); setAiErr('');
    try { s.setGenerated(mid, await aiGenerate(prefs.ai, { lang: prefs.lang, title: m.title, text: m.text })); toast(t('AI processing finished')); }
    catch (e) { setAiErr(e instanceof AiError ? e.message : t('AI processing failed.')); }
    finally { setBusy(null); }
  };
  const addCards = () => {
    const pick = preview.cards.filter((_, i) => !skipCards.has(i));
    if (!pick.length) return;
    s.addCards(pick);
    toast(t('{n} flashcards added to {c}', { n: pick.length, c: course.name }));
  };
  const addQs = () => {
    const pick = preview.qs.filter((_, i) => !skipQs.has(i));
    if (!pick.length) return;
    s.addQuestions(pick);
    toast(t('{n} questions added to the question bank', { n: pick.length }));
  };
  const toggle = (set: Set<number>, i: number, f: (s: Set<number>) => void) => { const n = new Set(set); n.has(i) ? n.delete(i) : n.add(i); f(n); };

  return (
    <div>
      <nav className="mb-3 flex flex-wrap items-center gap-1 text-[13px] text-mute">
        <Link to="/app/courses" className="hover:text-ink">{t('My courses')}</Link><ChevronRight className="h-3.5 w-3.5" />
        <Link to={`/app/courses/${id}?tab=materials`} className="hover:text-ink">{course.name}</Link><ChevronRight className="h-3.5 w-3.5" /><span className="truncate">{m.title}</span>
      </nav>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="display text-[30px] leading-tight">{m.title}</h1>
          <p className="mt-1 text-[13.5px] text-mute">{t('{n} words', { n: m.text.split(/\s+/).length.toLocaleString() })}{m.pages ? ` · ${m.pages} ${t('pages')}` : ''}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select className="field h-9 w-auto" value={m.topicId || ''} onChange={(e) => s.updateMaterial(mid, { topicId: e.target.value || undefined })} aria-label={t('Topic')}>
            <option value="">{t('Whole course')}</option>{topics.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
          </select>
          <Button size="icon" onClick={() => { setName(m.title); setRenaming(true); }} aria-label={t('Rename')}><Pencil className="h-4 w-4" /></Button>
          <Button size="icon" variant="danger" aria-label={t('Delete material')} onClick={async () => {
            if (await confirmDialog({ title: t('Delete {c}?', { c: m.title }), body: t('Flashcards and questions you already added are kept.'), confirm: t('Delete'), danger: true })) { s.deleteMaterial(mid); toast(t('Material deleted')); nav(`/app/courses/${id}?tab=materials`); }
          }}><Trash2 className="h-4 w-4" /></Button>
        </div>
      </div>

      <Card className="mb-5 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-[15px] font-semibold">{g ? t('Processed material') : t('Process this material')}</h2>
            <p className="mt-0.5 text-[13px] text-mute">
              {g ? (g.engine === 'ai' ? t('Generated by AI from your material.') : t('Extracted from your material with rule-based text analysis. Nothing is invented: every item quotes or rearranges your text.'))
                : t('Create a structured summary, key concepts and definitions, then turn them into flashcards and questions.')}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant={ai ? 'secondary' : 'primary'} onClick={runLocal} loading={busy === 'local'} disabled={!!busy}><Wand2 className="h-4 w-4" />{g?.engine === 'local' ? t('Run again') : t('Extract (offline)')}</Button>
            <Button variant={ai ? 'primary' : 'secondary'} onClick={runAi} loading={busy === 'ai'} disabled={!!busy || !ai} title={ai ? undefined : t('Turn on AI in Settings to use this')}><Sparkles className="h-4 w-4" />{t('Process with AI')}</Button>
          </div>
        </div>
        {!ai && <p className="mt-3 flex items-center gap-1.5 text-[12.5px] text-mute"><Info className="h-3.5 w-3.5" />{t('AI is off. You can connect your own AI proxy in Settings.')}</p>}
        {aiErr && <p className="mt-3 rounded-md border border-bad/30 bg-bad/5 px-3 py-2 text-[13px] text-bad" role="alert">{aiErr} {t('The offline extraction still works.')}</p>}
      </Card>

      {g && (
        <div className="grid gap-5 lg:grid-cols-[1.3fr_1fr]">
          <div className="space-y-5">
            <Card className="p-5">
              <CardHeader title={t('Structured summary')} action={<Badge tone={g.engine === 'ai' ? 'accent' : 'outline'}>{g.engine === 'ai' ? t('AI, from your material') : t('Extracted from your material')}</Badge>} />
              {g.summary.length ? (
                <div className="space-y-5">
                  {g.summary.map((sec, i) => (
                    <section key={i}>
                      {sec.heading && <h3 className="mb-2 font-serif text-[18px]">{sec.heading}</h3>}
                      <ul className="space-y-2">{sec.points.map((p, j) => <li key={j} className="flex gap-2.5 text-[14.5px] leading-relaxed"><span className="mt-[9px] h-1 w-1 shrink-0 rounded-full bg-accent" />{p}</li>)}</ul>
                    </section>
                  ))}
                </div>
              ) : <p className="text-[14px] text-mute">{t('No summary could be built. The text may be too short or not in full sentences.')}</p>}
              {g.generalNotes && g.generalNotes.length > 0 && (
                <div className="mt-5 rounded-md border border-warn/30 bg-warn/5 p-4">
                  <p className="mb-2 text-[12.5px] font-medium text-warn">{t('General knowledge (not from your material)')}</p>
                  <ul className="list-disc space-y-1 pl-5 text-[14px]">{g.generalNotes.map((n, i) => <li key={i}>{n}</li>)}</ul>
                </div>
              )}
            </Card>
            <Card className="p-5">
              <CardHeader title={t('Definitions')} sub={t('Select a definition to see the sentence it came from.')} />
              {g.definitions.length ? (
                <dl className="divide-y divide-line">
                  {g.definitions.map((d, i) => (
                    <div key={i} className="py-2.5">
                      <button className="flex w-full items-start gap-2 text-left" onClick={() => setOpenDef(openDef === i ? null : i)} aria-expanded={openDef === i}>
                        <dt className="w-[34%] shrink-0 text-[14px] font-medium">{d.term}</dt>
                        <dd className="flex-1 text-[14px] text-ink/85">{d.definition}</dd>
                        <ChevronDown className={clsx('mt-1 h-3.5 w-3.5 shrink-0 text-mute transition-transform', openDef === i && 'rotate-180')} />
                      </button>
                      {openDef === i && <p className="mt-2 flex gap-2 rounded-md bg-side/70 px-3 py-2 font-serif text-[14px] italic text-mute"><Quote className="mt-0.5 h-3.5 w-3.5 shrink-0" />{d.excerpt}</p>}
                    </div>
                  ))}
                </dl>
              ) : <p className="text-[14px] text-mute">{t('No definitions found. Sentences like "X is …" or "X: …" are recognised.')}</p>}
            </Card>
          </div>
          <div className="space-y-5">
            <Card className="p-5">
              <CardHeader title={t('Key concepts')} />
              <div className="flex flex-wrap gap-1.5">
                {g.concepts.map((c) => <span key={c.term} className="rounded border border-line px-2 py-1 text-[13px]" style={{ opacity: 0.55 + 0.45 * c.score }}>{c.term}</span>)}
              </div>
            </Card>
            <Card className="p-5">
              <CardHeader title={t('Flashcards')} sub={existingCards ? t('{n} already added from this material', { n: existingCards }) : t('Untick any you do not want.')}
                action={<Button size="sm" variant="primary" onClick={addCards} disabled={!preview.cards.length || skipCards.size === preview.cards.length}><Layers className="h-3.5 w-3.5" />{t('Add {n}', { n: preview.cards.length - skipCards.size })}</Button>} />
              {preview.cards.length ? (
                <ul className="max-h-[360px] space-y-2 overflow-y-auto pr-1 scroll-thin">
                  {preview.cards.map((c, i) => (
                    <li key={i}><label className="flex cursor-pointer gap-2.5 rounded-md border border-line p-2.5 text-[13.5px]">
                      <input type="checkbox" className="mt-0.5" checked={!skipCards.has(i)} onChange={() => toggle(skipCards, i, setSkipCards)} />
                      <span className="min-w-0"><span className="block font-medium">{c.front}</span><span className="mt-0.5 block text-mute">{c.back}</span></span>
                    </label></li>
                  ))}
                </ul>
              ) : <p className="text-[14px] text-mute">{t('No flashcards could be built from this text.')}</p>}
            </Card>
            <Card className="p-5">
              <CardHeader title={t('Practice questions')} sub={t('{a} multiple choice, {b} open', { a: preview.qs.filter((q) => q.type === 'mcq').length, b: preview.qs.filter((q) => q.type === 'open').length }) + (existingQs ? ' · ' + t('{n} already added', { n: existingQs }) : '')}
                action={<Button size="sm" variant="primary" onClick={addQs} disabled={!preview.qs.length || skipQs.size === preview.qs.length}><FileCheck2 className="h-3.5 w-3.5" />{t('Add {n}', { n: preview.qs.length - skipQs.size })}</Button>} />
              {preview.qs.length ? (
                <ul className="max-h-[360px] space-y-2 overflow-y-auto pr-1 scroll-thin">
                  {preview.qs.map((q, i) => (
                    <li key={i}><label className="flex cursor-pointer gap-2.5 rounded-md border border-line p-2.5 text-[13.5px]">
                      <input type="checkbox" className="mt-0.5" checked={!skipQs.has(i)} onChange={() => toggle(skipQs, i, setSkipQs)} />
                      <span className="min-w-0">
                        <span className="block">{q.prompt}</span>
                        {q.type === 'mcq' ? <span className="mt-1 block text-mute"><Check className="mr-1 inline h-3 w-3 text-accent" />{q.options?.[q.answerIndex || 0]}</span> : <Badge className="mt-1">{t('Open')}</Badge>}
                      </span>
                    </label></li>
                  ))}
                </ul>
              ) : <p className="text-[14px] text-mute">{t('At least four definitions or key concepts are needed to build multiple-choice questions.')}</p>}
            </Card>
          </div>
        </div>
      )}

      <Card className="mt-5 p-5">
        <button className="flex w-full items-center justify-between text-left" onClick={() => setShowText((v) => !v)} aria-expanded={showText}>
          <span className="text-[15px] font-semibold">{t('Full text')}</span><ChevronDown className={clsx('h-4 w-4 transition-transform', showText && 'rotate-180')} />
        </button>
        {showText && <div className="mt-4 max-h-[560px] overflow-y-auto whitespace-pre-wrap font-serif text-[15.5px] leading-relaxed text-ink/90 scroll-thin">{m.text}</div>}
      </Card>

      <Modal open={renaming} onClose={() => setRenaming(false)} title={t('Rename material')}
        footer={<><Button onClick={() => setRenaming(false)}>{t('Cancel')}</Button><Button variant="primary" disabled={!name.trim()} onClick={() => { s.updateMaterial(mid, { title: name.trim().slice(0, 120) }); setRenaming(false); }}>{t('Save')}</Button></>}>
        <Field label={t('Title')}>{(fid) => <input id={fid} className="field" value={name} onChange={(e) => setName(e.target.value)} maxLength={120} />}</Field>
      </Modal>
    </div>
  );
}
