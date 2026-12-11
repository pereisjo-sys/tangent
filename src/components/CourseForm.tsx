import { useState } from 'react';
import { Plus, Trash2, ListPlus } from 'lucide-react';
import type { Course, Topic } from '@/lib/types';
import { useT } from '@/i18n';
import { addDays, today, isValidISO } from '@/lib/util';
import { Button, Field, Modal } from './ui';

export interface TopicDraft { id?: string; name: string; chapter: string; confidence: number; difficulty: 1 | 2 | 3 }
export interface CourseDraft { name: string; code: string; examDate: string; objectives: string; topics: TopicDraft[] }

export const draftFrom = (c?: Course, topics: Topic[] = []): CourseDraft => ({
  name: c?.name || '',
  code: c?.code || '',
  examDate: c?.examDate || addDays(today(), 35),
  objectives: (c?.objectives || []).join('\n'),
  topics: topics.length ? topics.map((t) => ({ id: t.id, name: t.name, chapter: t.chapter || '', confidence: t.confidence, difficulty: t.difficulty })) : [{ name: '', chapter: '', confidence: 3, difficulty: 2 }],
});

export function CourseForm({ open, onClose, initial, onSubmit, editing }: { open: boolean; onClose: () => void; initial: CourseDraft; onSubmit: (d: CourseDraft) => void; editing?: boolean }) {
  const t = useT();
  const [d, setD] = useState<CourseDraft>(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [bulk, setBulk] = useState('');
  const [showBulk, setShowBulk] = useState(false);
  const setTopic = (i: number, p: Partial<TopicDraft>) => setD((x) => ({ ...x, topics: x.topics.map((tp, j) => (j === i ? { ...tp, ...p } : tp)) }));

  const validate = () => {
    const e: Record<string, string> = {};
    if (!d.name.trim()) e.name = t('Give the course a name.');
    if (!isValidISO(d.examDate)) e.examDate = t('Choose an exam date.');
    else if (!editing && d.examDate <= today()) e.examDate = t('The exam date must be in the future.');
    const named = d.topics.filter((x) => x.name.trim());
    if (!named.length) e.topics = t('Add at least one chapter or topic.');
    const names = named.map((x) => x.name.trim().toLowerCase());
    if (new Set(names).size !== names.length) e.topics = t('Two topics have the same name.');
    setErrors(e);
    return !Object.keys(e).length;
  };

  const importBulk = () => {
    const lines = bulk.split('\n').map((l) => l.replace(/^[-•*\d.)\s]+/, '').trim()).filter(Boolean).slice(0, 60);
    if (!lines.length) return;
    setD((x) => ({ ...x, topics: [...x.topics.filter((tp) => tp.name.trim()), ...lines.map((name) => ({ name: name.slice(0, 80), chapter: '', confidence: 3, difficulty: 2 as const }))] }));
    setBulk('');
    setShowBulk(false);
  };

  return (
    <Modal open={open} onClose={onClose} wide title={editing ? t('Edit course') : t('Create a course')}
      footer={<><Button onClick={onClose}>{t('Cancel')}</Button><Button variant="primary" onClick={() => validate() && onSubmit(d)}>{editing ? t('Save changes') : t('Create course')}</Button></>}>
      <form className="space-y-5" onSubmit={(e) => { e.preventDefault(); if (validate()) onSubmit(d); }}>
        <div className="grid gap-4 sm:grid-cols-[1fr_140px]">
          <Field label={t('Course name')} error={errors.name}>{(id) => <input id={id} className="field" value={d.name} maxLength={80} onChange={(e) => setD({ ...d, name: e.target.value })} placeholder={t('e.g. Organic Chemistry')} />}</Field>
          <Field label={t('Course code (optional)')}>{(id) => <input id={id} className="field" value={d.code} maxLength={20} onChange={(e) => setD({ ...d, code: e.target.value })} placeholder="KE1010" />}</Field>
        </div>
        <Field label={t('Exam date')} error={errors.examDate}>{(id) => <input id={id} type="date" className="field max-w-[220px]" value={d.examDate} min={editing ? undefined : addDays(today(), 1)} onChange={(e) => setD({ ...d, examDate: e.target.value })} />}</Field>
        <div>
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <span className="label mb-0">{t('Chapters and topics')}</span>
            <Button size="sm" variant="ghost" onClick={() => setShowBulk((v) => !v)}><ListPlus className="h-3.5 w-3.5" />{t('Paste a list')}</Button>
          </div>
          {showBulk && (
            <div className="mb-3 rounded-md border border-line bg-bg p-3">
              <label className="label" htmlFor="bulk">{t('One topic per line, for example copied from the syllabus or table of contents.')}</label>
              <textarea id="bulk" className="field min-h-[100px]" value={bulk} onChange={(e) => setBulk(e.target.value)} />
              <div className="mt-2 flex justify-end"><Button size="sm" variant="primary" onClick={importBulk} disabled={!bulk.trim()}>{t('Add topics')}</Button></div>
            </div>
          )}
          <div className="hidden grid-cols-[1fr_110px_130px_110px_32px] gap-2 px-0.5 pb-1 text-[11.5px] text-mute sm:grid">
            <span>{t('Topic')}</span><span>{t('Chapter')}</span><span>{t('Your confidence')}</span><span>{t('Difficulty')}</span><span />
          </div>
          <div className="space-y-2">
            {d.topics.map((tp, i) => (
              <div key={i} className="grid grid-cols-2 gap-2 rounded-md border border-line p-2 sm:grid-cols-[1fr_110px_130px_110px_32px] sm:border-0 sm:p-0">
                <input className="field col-span-2 sm:col-span-1" value={tp.name} maxLength={80} placeholder={t('Topic name')} aria-label={t('Topic name')} onChange={(e) => setTopic(i, { name: e.target.value })} />
                <input className="field" value={tp.chapter} maxLength={20} placeholder={t('Ch. 3')} aria-label={t('Chapter')} onChange={(e) => setTopic(i, { chapter: e.target.value })} />
                <select className="field" value={tp.confidence} aria-label={t('Your confidence')} onChange={(e) => setTopic(i, { confidence: Number(e.target.value) })}>
                  {[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n} · {[t('Very unsure'), t('Unsure'), t('Okay'), t('Confident'), t('Very confident')][n - 1]}</option>)}
                </select>
                <select className="field" value={tp.difficulty} aria-label={t('Difficulty')} onChange={(e) => setTopic(i, { difficulty: Number(e.target.value) as 1 | 2 | 3 })}>
                  <option value={1}>{t('Easy')}</option><option value={2}>{t('Medium')}</option><option value={3}>{t('Hard')}</option>
                </select>
                <Button size="icon-sm" variant="ghost" className="justify-self-end" aria-label={t('Remove topic')} disabled={d.topics.length === 1} onClick={() => setD({ ...d, topics: d.topics.filter((_, j) => j !== i) })}><Trash2 className="h-3.5 w-3.5" /></Button>
              </div>
            ))}
          </div>
          {errors.topics && <p className="mt-1 text-[12.5px] text-bad" role="alert">{errors.topics}</p>}
          <Button size="sm" className="mt-2" onClick={() => setD({ ...d, topics: [...d.topics, { name: '', chapter: '', confidence: 3, difficulty: 2 }] })}><Plus className="h-3.5 w-3.5" />{t('Add topic')}</Button>
        </div>
        <Field label={t('Learning objectives (optional, one per line)')} hint={t('Copy them from the course syllabus. They are shown on the course page and given to the tutor.')}>
          {(id) => <textarea id={id} className="field min-h-[84px]" value={d.objectives} onChange={(e) => setD({ ...d, objectives: e.target.value })} />}
        </Field>
        <button type="submit" hidden />
      </form>
    </Modal>
  );
}
