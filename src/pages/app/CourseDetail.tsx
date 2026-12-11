import { useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Pencil, Trash2, Upload, FileText, ClipboardPaste, BookText, Plus, Archive, Check, Target, ChevronRight, Layers } from 'lucide-react';
import { clsx } from 'clsx';
import { useData, useMastery } from '@/store/data';
import { usePrefs } from '@/store/prefs';
import { useT, useFormat } from '@/i18n';
import { Button, Card, CardHeader, Empty, PageHeader, Segmented, Badge, Modal, Field, confirmDialog, toast, Spinner } from '@/components/ui';
import { LevelBadge, DemoBadge } from '@/components/common';
import { CourseForm, draftFrom, type CourseDraft } from '@/components/CourseForm';
import { extractPdfText } from '@/lib/pdf';
import { today, daysBetween, pct, truncate, uid } from '@/lib/util';
import type { Question, Topic } from '@/lib/types';

type Tab = 'topics' | 'materials' | 'deadlines' | 'questions';

export default function CourseDetail() {
  const { id = '' } = useParams();
  const t = useT();
  const f = useFormat();
  const nav = useNavigate();
  const [params, setParams] = useSearchParams();
  const tab = (params.get('tab') as Tab) || 'topics';
  const s = useData();
  const course = s.courses.find((c) => c.id === id);
  const topics = useMemo(() => s.topics.filter((x) => x.courseId === id).sort((a, b) => a.order - b.order), [s.topics, id]);
  const [editing, setEditing] = useState(false);
  const setPrefs = usePrefs((p) => p.set);

  if (!course) return <Empty title={t('Course not found')} action={<Link to="/app/courses"><Button>{t('Back to courses')}</Button></Link>}>{t('It may have been deleted.')}</Empty>;

  const save = (d: CourseDraft) => {
    s.updateCourse(id, { name: d.name.trim(), code: d.code.trim() || undefined, examDate: d.examDate, objectives: d.objectives.split('\n').map((x) => x.trim()).filter(Boolean) });
    const keep = d.topics.filter((x) => x.name.trim());
    topics.filter((tp) => !keep.some((k) => k.id === tp.id)).forEach((tp) => s.deleteTopic(tp.id));
    keep.forEach((k) => {
      const p = { name: k.name.trim(), chapter: k.chapter.trim() || undefined, confidence: k.confidence, difficulty: k.difficulty };
      if (k.id) s.updateTopic(k.id, p);
      else s.addTopic({ ...p, courseId: id, prerequisites: [] });
    });
    setEditing(false);
    toast(t('Course saved and plan updated'));
  };

  const remove = async () => {
    if (await confirmDialog({ title: t('Delete {c}?', { c: course.name }), body: t('This permanently deletes the course with its topics, materials, flashcards, questions, exam results and study log.'), confirm: t('Delete course'), danger: true })) {
      s.deleteCourse(id);
      toast(t('Course deleted'));
      nav('/app/courses');
    }
  };
  const days = daysBetween(today(), course.examDate);

  return (
    <div>
      <nav className="mb-3 flex items-center gap-1 text-[13px] text-mute"><Link to="/app/courses" className="hover:text-ink">{t('My courses')}</Link><ChevronRight className="h-3.5 w-3.5" /><span className="truncate">{course.name}</span></nav>
      <PageHeader
        title={<span className="inline-flex flex-wrap items-center gap-3">{course.name}<DemoBadge course={course} /></span>}
        sub={[course.code, `${t('Exam')} ${f.long(course.examDate)}`, days >= 0 ? t('{n} days left', { n: days }) : t('Exam date passed')].filter(Boolean).join(' · ')}
        actions={<>
          <Button onClick={() => { setPrefs({ activeCourseId: id }); nav('/app/flashcards/deck/' + id); }}><Layers className="h-4 w-4" />{t('Flashcards')}</Button>
          <Button onClick={() => setEditing(true)}><Pencil className="h-4 w-4" />{t('Edit')}</Button>
          <Button size="icon" aria-label={t('Archive course')} title={t('Archive course')} onClick={() => { s.updateCourse(id, { archived: true }); toast(t('Course archived')); nav('/app/courses'); }}><Archive className="h-4 w-4" /></Button>
          <Button size="icon" variant="danger" aria-label={t('Delete course')} title={t('Delete course')} onClick={remove}><Trash2 className="h-4 w-4" /></Button>
        </>} />

      {course.objectives.length > 0 && (
        <Card className="mb-6 p-5">
          <h2 className="eyebrow mb-3">{t('Learning objectives')}</h2>
          <ul className="grid gap-2 sm:grid-cols-2">{course.objectives.map((o, i) => <li key={i} className="flex gap-2 text-[14px]"><Target className="mt-0.5 h-4 w-4 shrink-0 text-accent" strokeWidth={1.75} />{o}</li>)}</ul>
        </Card>
      )}

      <div className="mb-5">
        <Segmented value={tab} onChange={(v) => setParams({ tab: v }, { replace: true })} label={t('Course sections')} options={[
          { value: 'topics', label: `${t('Topics')} (${topics.length})` },
          { value: 'materials', label: `${t('Materials')} (${s.materials.filter((m) => m.courseId === id).length})` },
          { value: 'deadlines', label: t('Deadlines') },
          { value: 'questions', label: `${t('Question bank')} (${s.questions.filter((q) => q.courseId === id).length})` },
        ]} />
      </div>

      {tab === 'topics' && <TopicsTab courseId={id} topics={topics} />}
      {tab === 'materials' && <MaterialsTab courseId={id} topics={topics} />}
      {tab === 'deadlines' && <DeadlinesTab courseId={id} />}
      {tab === 'questions' && <QuestionsTab courseId={id} topics={topics} />}

      {editing && <CourseForm open editing onClose={() => setEditing(false)} initial={draftFrom(course, topics)} onSubmit={save} />}
    </div>
  );
}

function TopicsTab({ courseId, topics }: { courseId: string; topics: Topic[] }) {
  const t = useT();
  const s = useData();
  const mastery = useMastery();
  const [edit, setEdit] = useState<Topic | null>(null);
  const [newName, setNewName] = useState('');
  const conf = [t('Very unsure'), t('Unsure'), t('Okay'), t('Confident'), t('Very confident')];
  const add = () => {
    const n = newName.trim();
    if (!n) return;
    if (topics.some((x) => x.name.toLowerCase() === n.toLowerCase())) { toast(t('That topic already exists.'), 'error'); return; }
    s.addTopic({ courseId, name: n.slice(0, 80), confidence: 3, difficulty: 2, prerequisites: [] });
    setNewName('');
    toast(t('Topic added and plan updated'));
  };
  return (
    <Card className="overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[640px] text-[14px]">
          <thead><tr className="border-b border-line text-left text-[11.5px] uppercase tracking-[0.08em] text-mute">
            <th className="px-5 py-3 font-medium">{t('Topic')}</th><th className="px-3 py-3 font-medium">{t('Your confidence')}</th><th className="px-3 py-3 font-medium">{t('Difficulty')}</th><th className="px-3 py-3 font-medium">{t('Measured mastery')}</th><th className="px-3 py-3" />
          </tr></thead>
          <tbody className="divide-y divide-line">
            {topics.map((tp) => {
              const m = mastery[tp.id];
              return (
                <tr key={tp.id}>
                  <td className="px-5 py-3"><div className="font-medium">{tp.name}</div><div className="text-[12.5px] text-mute">{[tp.chapter, tp.prerequisites.length ? t('Builds on {list}', { list: tp.prerequisites.map((p) => topics.find((x) => x.id === p)?.name).filter(Boolean).join(', ') }) : ''].filter(Boolean).join(' · ')}</div></td>
                  <td className="px-3 py-3">
                    <select className="field h-8 w-[150px]" value={tp.confidence} aria-label={t('Your confidence')} onChange={(e) => { s.updateTopic(tp.id, { confidence: Number(e.target.value) }); toast(t('Confidence saved and plan updated')); }}>
                      {conf.map((l, i) => <option key={i} value={i + 1}>{i + 1} · {l}</option>)}
                    </select>
                  </td>
                  <td className="px-3 py-3 text-mute">{[t('Easy'), t('Medium'), t('Hard')][tp.difficulty - 1]}</td>
                  <td className="px-3 py-3"><div className="flex items-center gap-2"><LevelBadge level={m?.level || 'none'} />{m?.value != null && <span className="num text-[13px] text-mute">{pct(m.value)}% · n={m.evidence}</span>}</div></td>
                  <td className="px-3 py-3 text-right">
                    <Button size="icon-sm" variant="ghost" aria-label={t('Edit topic')} onClick={() => setEdit(tp)}><Pencil className="h-3.5 w-3.5" /></Button>
                    <Button size="icon-sm" variant="ghost" aria-label={t('Delete topic')} onClick={async () => { if (await confirmDialog({ title: t('Delete {c}?', { c: tp.name }), body: t('Planned sessions for this topic are removed. Its flashcards and questions are kept without a topic.'), confirm: t('Delete topic'), danger: true })) { s.deleteTopic(tp.id); toast(t('Topic deleted')); } }}><Trash2 className="h-3.5 w-3.5" /></Button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <form className="flex flex-wrap gap-2 border-t border-line p-4" onSubmit={(e) => { e.preventDefault(); add(); }}>
        <input className="field max-w-sm" value={newName} maxLength={80} onChange={(e) => setNewName(e.target.value)} placeholder={t('New topic name')} aria-label={t('New topic name')} />
        <Button type="submit" disabled={!newName.trim()}><Plus className="h-4 w-4" />{t('Add topic')}</Button>
      </form>
      <p className="border-t border-line px-5 py-3 text-[12.5px] text-mute">{t('Confidence is your own estimate and only guides the planner. Measured mastery comes from your flashcard reviews and practice exams.')}</p>
      {edit && <TopicEditor topic={edit} topics={topics} onClose={() => setEdit(null)} />}
    </Card>
  );
}

function TopicEditor({ topic, topics, onClose }: { topic: Topic; topics: Topic[]; onClose: () => void }) {
  const t = useT();
  const updateTopic = useData((s) => s.updateTopic);
  const [d, setD] = useState(topic);
  const others = topics.filter((x) => x.id !== topic.id);
  return (
    <Modal open onClose={onClose} title={t('Edit topic')}
      footer={<><Button onClick={onClose}>{t('Cancel')}</Button><Button variant="primary" disabled={!d.name.trim()} onClick={() => { updateTopic(topic.id, { name: d.name.trim(), chapter: d.chapter?.trim() || undefined, difficulty: d.difficulty, prerequisites: d.prerequisites }); toast(t('Topic saved')); onClose(); }}>{t('Save')}</Button></>}>
      <div className="space-y-4">
        <Field label={t('Topic name')}>{(id) => <input id={id} className="field" value={d.name} maxLength={80} onChange={(e) => setD({ ...d, name: e.target.value })} />}</Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label={t('Chapter')}>{(id) => <input id={id} className="field" value={d.chapter || ''} maxLength={20} onChange={(e) => setD({ ...d, chapter: e.target.value })} />}</Field>
          <Field label={t('Difficulty')}>{(id) => <select id={id} className="field" value={d.difficulty} onChange={(e) => setD({ ...d, difficulty: Number(e.target.value) as 1 | 2 | 3 })}><option value={1}>{t('Easy')}</option><option value={2}>{t('Medium')}</option><option value={3}>{t('Hard')}</option></select>}</Field>
        </div>
        {others.length > 0 && (
          <fieldset>
            <legend className="label">{t('Builds on (shown as connections in the knowledge map)')}</legend>
            <div className="grid gap-1.5 sm:grid-cols-2">
              {others.map((o) => (
                <label key={o.id} className="flex items-center gap-2 text-[14px]">
                  <input type="checkbox" checked={d.prerequisites.includes(o.id)} onChange={(e) => setD({ ...d, prerequisites: e.target.checked ? [...d.prerequisites, o.id] : d.prerequisites.filter((p) => p !== o.id) })} />{o.name}
                </label>
              ))}
            </div>
          </fieldset>
        )}
      </div>
    </Modal>
  );
}

function MaterialsTab({ courseId, topics }: { courseId: string; topics: Topic[] }) {
  const t = useT();
  const f = useFormat();
  const nav = useNavigate();
  const s = useData();
  const materials = s.materials.filter((m) => m.courseId === courseId);
  const [mode, setMode] = useState<'upload' | 'paste' | 'text'>('upload');
  const [title, setTitle] = useState('');
  const [text, setText] = useState('');
  const [topicId, setTopicId] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [drag, setDrag] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const save = (o: { title: string; text: string; kind: 'pdf' | 'notes' | 'text'; pages?: number }) => {
    const clean = o.text.trim();
    if (clean.length < 200) { setErr(t('The text is too short. Add at least a few paragraphs (200+ characters).')); return; }
    const mid = s.addMaterial({ courseId, topicId: topicId || undefined, title: o.title.trim().slice(0, 120) || t('Untitled material'), kind: o.kind, text: clean.slice(0, 400000), pages: o.pages });
    toast(t('Material saved'));
    setTitle(''); setText(''); setErr('');
    nav(`/app/courses/${courseId}/materials/${mid}`);
  };

  const onFiles = async (files: FileList | null) => {
    const file = files?.[0];
    if (!file) return;
    setErr('');
    if (file.size > 40 * 1024 * 1024) { setErr(t('The file is larger than 40 MB.')); return; }
    const isPdf = /\.pdf$/i.test(file.name) || file.type === 'application/pdf';
    const isText = /\.(txt|md|markdown|csv)$/i.test(file.name) || file.type.startsWith('text/');
    if (!isPdf && !isText) { setErr(t('Use a PDF or a plain text file (.txt, .md).')); return; }
    try {
      setBusy(t('Reading file…'));
      if (isPdf) {
        const r = await extractPdfText(file, (p, n) => setBusy(t('Reading page {p} of {n}…', { p, n })));
        if (r.text.replace(/\s/g, '').length < 150) { setErr(t('No readable text found. The PDF may be scanned images; Tangent needs a PDF with a text layer.')); return; }
        save({ title: title || file.name.replace(/\.pdf$/i, ''), text: r.text, kind: 'pdf', pages: r.pages });
      } else {
        save({ title: title || file.name.replace(/\.\w+$/, ''), text: await file.text(), kind: 'text' });
      }
    } catch (e) {
      console.error(e);
      setErr(t('The file could not be read. It may be damaged or password-protected.'));
    } finally {
      setBusy(null);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  return (
    <div className="grid gap-5 lg:grid-cols-[1fr_1.1fr]">
      <Card className="p-5">
        <CardHeader title={t('Add study material')} sub={t('Stored only in this browser.')} />
        <Segmented value={mode} onChange={(v) => { setMode(v); setErr(''); }} label={t('Material type')} options={[
          { value: 'upload', label: <span className="inline-flex items-center gap-1.5"><Upload className="h-3.5 w-3.5" />{t('Upload PDF')}</span> },
          { value: 'paste', label: <span className="inline-flex items-center gap-1.5"><ClipboardPaste className="h-3.5 w-3.5" />{t('Lecture notes')}</span> },
          { value: 'text', label: <span className="inline-flex items-center gap-1.5"><BookText className="h-3.5 w-3.5" />{t('Textbook text')}</span> },
        ]} />
        <div className="mt-4 space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={mode === 'upload' ? t('Title (optional)') : t('Title')}>{(id) => <input id={id} className="field" value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} placeholder={mode === 'text' ? t('e.g. Chapter 4: Elasticity') : t('e.g. Lecture 3')} />}</Field>
            <Field label={t('Topic (optional)')}>{(id) => <select id={id} className="field" value={topicId} onChange={(e) => setTopicId(e.target.value)}><option value="">{t('Whole course')}</option>{topics.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select>}</Field>
          </div>
          {mode === 'upload' ? (
            <div
              onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)}
              onDrop={(e) => { e.preventDefault(); setDrag(false); onFiles(e.dataTransfer.files); }}
              className={clsx('flex flex-col items-center gap-2 rounded-lg border border-dashed px-6 py-10 text-center transition-colors', drag ? 'border-accent bg-accent-soft' : 'border-line bg-bg')}>
              {busy ? <Spinner label={busy} /> : <>
                <Upload className="h-6 w-6 text-mute" strokeWidth={1.5} />
                <p className="text-[14px]">{t('Drop a PDF or text file here')}</p>
                <Button size="sm" onClick={() => fileRef.current?.click()}>{t('Choose file')}</Button>
                <p className="text-[12px] text-mute">{t('PDF, TXT or MD up to 40 MB. Text is extracted in your browser.')}</p>
              </>}
              <input ref={fileRef} type="file" accept=".pdf,.txt,.md,.markdown,text/plain,application/pdf" hidden onChange={(e) => onFiles(e.target.files)} />
            </div>
          ) : (
            <form onSubmit={(e) => { e.preventDefault(); if (!title.trim()) { setErr(t('Give the material a title.')); return; } save({ title, text, kind: mode === 'paste' ? 'notes' : 'text' }); }} className="space-y-3">
              <Field label={mode === 'paste' ? t('Paste your lecture notes') : t('Paste or type textbook content')} hint={t('{n} characters', { n: text.length.toLocaleString() })}>
                {(id) => <textarea id={id} className="field min-h-[220px] font-serif text-[15px]" value={text} onChange={(e) => setText(e.target.value)} placeholder={t('Headings on their own line help Tangent build a structured summary.')} />}
              </Field>
              <Button type="submit" variant="primary" disabled={!text.trim()}>{t('Save material')}</Button>
            </form>
          )}
          {err && <p className="rounded-md border border-bad/30 bg-bad/5 px-3 py-2 text-[13.5px] text-bad" role="alert">{err}</p>}
        </div>
      </Card>
      <Card className="p-5">
        <CardHeader title={t('Materials in this course')} />
        {materials.length ? (
          <ul className="divide-y divide-line">
            {materials.map((m) => (
              <li key={m.id}>
                <Link to={`/app/courses/${courseId}/materials/${m.id}`} className="-mx-2 flex items-start gap-3 rounded-md px-2 py-3 hover:bg-side/50">
                  <FileText className="mt-0.5 h-4 w-4 shrink-0 text-mute" />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[14.5px] font-medium">{m.title}</div>
                    <div className="text-[12.5px] text-mute">{[m.kind === 'pdf' ? `PDF${m.pages ? ` · ${m.pages} ${t('pages')}` : ''}` : m.kind === 'notes' ? t('Lecture notes') : t('Text'), t('{n} words', { n: m.text.split(/\s+/).length.toLocaleString() }), f.date(new Date(m.createdAt).toISOString().slice(0, 10))].join(' · ')}</div>
                  </div>
                  {m.generated ? <Badge tone="accent"><Check className="h-3 w-3" />{t('Processed')}</Badge> : <Badge>{t('Not processed')}</Badge>}
                </Link>
              </li>
            ))}
          </ul>
        ) : <p className="text-[14px] text-mute">{t('No materials yet. Add your first lecture notes or PDF to generate summaries, flashcards and questions.')}</p>}
      </Card>
    </div>
  );
}

function DeadlinesTab({ courseId }: { courseId: string }) {
  const t = useT();
  const f = useFormat();
  const s = useData();
  const list = s.deadlines.filter((d) => d.courseId === courseId).sort((a, b) => (a.date < b.date ? -1 : 1));
  const [title, setTitle] = useState('');
  const [date, setDate] = useState('');
  const [err, setErr] = useState('');
  return (
    <Card className="p-5">
      <CardHeader title={t('Deadlines')} sub={t('Assignments, labs and seminars. They appear on your overview.')} />
      <form className="mb-5 flex flex-wrap items-end gap-2" onSubmit={(e) => {
        e.preventDefault();
        if (!title.trim()) return setErr(t('Add a title.'));
        if (!date) return setErr(t('Choose a date.'));
        s.addDeadline({ courseId, title: title.trim().slice(0, 120), date }); setTitle(''); setDate(''); setErr(''); toast(t('Deadline added'));
      }}>
        <div className="min-w-[200px] flex-1"><label className="label" htmlFor="dl-t">{t('Title')}</label><input id="dl-t" className="field" value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} placeholder={t('e.g. Problem set 3')} /></div>
        <div><label className="label" htmlFor="dl-d">{t('Date')}</label><input id="dl-d" type="date" className="field w-[170px]" value={date} onChange={(e) => setDate(e.target.value)} /></div>
        <Button type="submit"><Plus className="h-4 w-4" />{t('Add')}</Button>
        {err && <p className="w-full text-[12.5px] text-bad" role="alert">{err}</p>}
      </form>
      {list.length ? (
        <ul className="divide-y divide-line">
          {list.map((d) => (
            <li key={d.id} className="flex items-center gap-3 py-2.5">
              <input type="checkbox" checked={!!d.done} onChange={() => s.updateDeadline(d.id, { done: !d.done })} aria-label={t('Mark as done')} />
              <span className={clsx('flex-1 text-[14px]', d.done && 'text-mute line-through')}>{d.title}</span>
              <span className={clsx('text-[13px]', d.date < today() && !d.done ? 'text-bad' : 'text-mute')}>{f.long(d.date)}</span>
              <Button size="icon-sm" variant="ghost" aria-label={t('Delete deadline')} onClick={() => { s.deleteDeadline(d.id); toast(t('Deadline deleted')); }}><Trash2 className="h-3.5 w-3.5" /></Button>
            </li>
          ))}
        </ul>
      ) : <p className="text-[14px] text-mute">{t('No deadlines yet.')}</p>}
    </Card>
  );
}

function QuestionsTab({ courseId, topics }: { courseId: string; topics: Topic[] }) {
  const t = useT();
  const s = useData();
  const [filter, setFilter] = useState('all');
  const [adding, setAdding] = useState(false);
  const qs = s.questions.filter((q) => q.courseId === courseId && (filter === 'all' || q.topicId === filter || (filter === 'none' && !q.topicId)));
  const src = { demo: t('Demo'), generated: t('From material'), manual: t('Manual'), ai: 'AI' };
  return (
    <Card className="p-5">
      <CardHeader title={t('Question bank')} sub={t('Practice exams draw from these questions.')}
        action={<div className="flex flex-wrap gap-2">
          <select className="field h-8 w-auto" value={filter} onChange={(e) => setFilter(e.target.value)} aria-label={t('Filter by topic')}>
            <option value="all">{t('All topics')}</option>{topics.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}<option value="none">{t('No topic')}</option>
          </select>
          <Button size="sm" variant="primary" onClick={() => setAdding(true)}><Plus className="h-3.5 w-3.5" />{t('Add question')}</Button>
        </div>} />
      {qs.length ? (
        <ul className="divide-y divide-line">
          {qs.map((q) => (
            <li key={q.id} className="flex items-start gap-3 py-3">
              <div className="min-w-0 flex-1">
                <p className="text-[14px]">{truncate(q.prompt, 220)}</p>
                <div className="mt-1 flex flex-wrap gap-1.5">
                  <Badge>{q.type === 'mcq' ? t('Multiple choice') : t('Open')}</Badge>
                  <Badge tone="outline">{[t('Easy'), t('Medium'), t('Hard')][q.difficulty - 1]}</Badge>
                  <Badge tone="outline">{src[q.source]}</Badge>
                  {q.topicId && <Badge tone="outline">{topics.find((x) => x.id === q.topicId)?.name}</Badge>}
                </div>
              </div>
              <Button size="icon-sm" variant="ghost" aria-label={t('Delete question')} onClick={async () => { if (await confirmDialog({ title: t('Delete this question?'), confirm: t('Delete'), danger: true })) s.deleteQuestion(q.id); }}><Trash2 className="h-3.5 w-3.5" /></Button>
            </li>
          ))}
        </ul>
      ) : <p className="text-[14px] text-mute">{t('No questions yet. Generate them from a material, or add your own.')}</p>}
      {adding && <QuestionEditor courseId={courseId} topics={topics} onClose={() => setAdding(false)} />}
    </Card>
  );
}

function QuestionEditor({ courseId, topics, onClose }: { courseId: string; topics: Topic[]; onClose: () => void }) {
  const t = useT();
  const addQuestions = useData((s) => s.addQuestions);
  const [type, setType] = useState<'mcq' | 'open'>('mcq');
  const [prompt, setPrompt] = useState('');
  const [opts, setOpts] = useState(['', '', '', '']);
  const [answer, setAnswer] = useState(0);
  const [model, setModel] = useState('');
  const [expl, setExpl] = useState('');
  const [topicId, setTopicId] = useState(topics[0]?.id || '');
  const [difficulty, setDifficulty] = useState<1 | 2 | 3>(2);
  const [err, setErr] = useState('');
  const submit = () => {
    if (prompt.trim().length < 8) return setErr(t('Write the question first.'));
    if (type === 'mcq' && opts.filter((o) => o.trim()).length < 2) return setErr(t('Add at least two answer options.'));
    if (type === 'mcq' && !opts[answer].trim()) return setErr(t('The correct option cannot be empty.'));
    if (type === 'open' && model.trim().length < 10) return setErr(t('Write a model answer so your answer can be compared.'));
    const options = opts.map((o) => o.trim()).filter(Boolean);
    const q: Question = {
      id: uid(), courseId, topicId: topicId || undefined, type, difficulty, prompt: prompt.trim(), source: 'manual', createdAt: Date.now(),
      explanation: expl.trim() || (type === 'open' ? t('Compare your answer with the model answer.') : ''),
      ...(type === 'mcq' ? { options, answerIndex: options.indexOf(opts[answer].trim()) } : { modelAnswer: model.trim(), keywords: [] }),
    };
    addQuestions([q]);
    toast(t('Question added'));
    onClose();
  };
  return (
    <Modal open onClose={onClose} wide title={t('Add question')} footer={<><Button onClick={onClose}>{t('Cancel')}</Button><Button variant="primary" onClick={submit}>{t('Add question')}</Button></>}>
      <div className="space-y-4">
        <div className="flex flex-wrap gap-3">
          <Segmented value={type} onChange={setType} options={[{ value: 'mcq', label: t('Multiple choice') }, { value: 'open', label: t('Open') }]} label={t('Question type')} />
          <select className="field h-9 w-auto" value={topicId} onChange={(e) => setTopicId(e.target.value)} aria-label={t('Topic')}><option value="">{t('No topic')}</option>{topics.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select>
          <select className="field h-9 w-auto" value={difficulty} onChange={(e) => setDifficulty(Number(e.target.value) as 1 | 2 | 3)} aria-label={t('Difficulty')}><option value={1}>{t('Easy')}</option><option value={2}>{t('Medium')}</option><option value={3}>{t('Hard')}</option></select>
        </div>
        <Field label={t('Question')}>{(id) => <textarea id={id} className="field min-h-[80px]" value={prompt} onChange={(e) => setPrompt(e.target.value)} />}</Field>
        {type === 'mcq' ? (
          <fieldset className="space-y-2">
            <legend className="label">{t('Options (select the correct one)')}</legend>
            {opts.map((o, i) => (
              <div key={i} className="flex items-center gap-2">
                <input type="radio" name="correct" checked={answer === i} onChange={() => setAnswer(i)} aria-label={t('Correct option {n}', { n: i + 1 })} />
                <input className="field" value={o} onChange={(e) => setOpts(opts.map((x, j) => (j === i ? e.target.value : x)))} placeholder={t('Option {n}', { n: i + 1 })} />
              </div>
            ))}
          </fieldset>
        ) : (
          <Field label={t('Model answer')} hint={t('Key terms from the model answer are used to estimate how complete an answer is.')}>{(id) => <textarea id={id} className="field min-h-[100px]" value={model} onChange={(e) => setModel(e.target.value)} />}</Field>
        )}
        <Field label={t('Explanation (optional)')}>{(id) => <textarea id={id} className="field min-h-[64px]" value={expl} onChange={(e) => setExpl(e.target.value)} />}</Field>
        {err && <p className="text-[13px] text-bad" role="alert">{err}</p>}
      </div>
    </Modal>
  );
}
