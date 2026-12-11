import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Plus, BookOpen, Archive, ArchiveRestore } from 'lucide-react';
import { useData } from '@/store/data';
import { usePrefs } from '@/store/prefs';
import { useT } from '@/i18n';
import { Button, Empty, PageHeader, Progress, toast, Badge } from '@/components/ui';
import { DemoBadge } from '@/components/common';
import { CourseForm, draftFrom, type CourseDraft } from '@/components/CourseForm';
import { useCourseStats } from '@/hooks/stats';
import { pct } from '@/lib/util';

export function useCreateCourse() {
  const createCourse = useData((s) => s.createCourse);
  const setPrefs = usePrefs((p) => p.set);
  return (d: CourseDraft) => {
    const id = createCourse(
      { name: d.name.trim(), code: d.code.trim() || undefined, examDate: d.examDate, objectives: d.objectives.split('\n').map((s) => s.trim()).filter(Boolean) },
      d.topics.filter((x) => x.name.trim()).map((x) => ({ name: x.name.trim(), chapter: x.chapter.trim() || undefined, confidence: x.confidence, difficulty: x.difficulty })),
    );
    setPrefs({ activeCourseId: id });
    return id;
  };
}

export default function Courses() {
  const t = useT();
  const nav = useNavigate();
  const [params, setParams] = useSearchParams();
  const [open, setOpen] = useState(params.get('new') === '1');
  const [showArchived, setShowArchived] = useState(false);
  const all = useData((s) => s.courses);
  const updateCourse = useData((s) => s.updateCourse);
  const { list } = useCourseStats();
  const create = useCreateCourse();
  useEffect(() => { if (params.get('new') === '1') { setOpen(true); setParams({}, { replace: true }); } }, [params, setParams]);
  const archived = all.filter((c) => c.archived);

  return (
    <div>
      <PageHeader title={t('My courses')} sub={t('Each course holds its topics, materials, flashcards and questions.')}
        actions={<Button variant="primary" onClick={() => setOpen(true)}><Plus className="h-4 w-4" />{t('New course')}</Button>} />
      {list.length === 0 ? (
        <Empty icon={<BookOpen className="h-8 w-8" strokeWidth={1.5} />} title={t('No courses yet')} action={<Button variant="primary" onClick={() => setOpen(true)}>{t('Create a course')}</Button>}>
          {t('Create a course with its exam date and chapters to get a study plan.')}
        </Empty>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {list.map((c) => (
            <Link to={`/app/courses/${c.course.id}`} key={c.course.id} className="card group block p-5 transition-colors hover:border-mute/40">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2"><h2 className="truncate font-serif text-[22px]">{c.course.name}</h2><DemoBadge course={c.course} /></div>
                  <p className="text-[13px] text-mute">{[c.course.code, c.days >= 0 ? t('Exam in {n} days', { n: c.days }) : t('Exam date passed')].filter(Boolean).join(' · ')}</p>
                </div>
                <Badge tone={c.due ? 'accent' : 'neutral'}>{t('{n} due', { n: c.due })}</Badge>
              </div>
              <div className="mt-4 grid grid-cols-3 gap-3 text-[12.5px]">
                <div><div className="text-mute">{t('Topics')}</div><div className="num text-[15px]">{c.topics.length}</div></div>
                <div><div className="text-mute">{t('Flashcards')}</div><div className="num text-[15px]">{c.cards}</div></div>
                <div><div className="text-mute">{t('Mastery')}</div><div className="num text-[15px]">{c.mastery != null ? pct(c.mastery) + '%' : '–'}</div></div>
              </div>
              <div className="mt-4"><div className="mb-1 flex justify-between text-[12.5px] text-mute"><span>{t('Plan progress')}</span><span className="num">{c.tasksDone} / {c.tasksTotal}</span></div><Progress value={c.tasksTotal ? c.tasksDone / c.tasksTotal : 0} /></div>
            </Link>
          ))}
        </div>
      )}
      {archived.length > 0 && (
        <div className="mt-8">
          <Button variant="ghost" size="sm" onClick={() => setShowArchived((v) => !v)}><Archive className="h-3.5 w-3.5" />{t('Archived courses ({n})', { n: archived.length })}</Button>
          {showArchived && (
            <ul className="mt-2 divide-y divide-line rounded-lg border border-line bg-card">
              {archived.map((c) => (
                <li key={c.id} className="flex items-center justify-between gap-3 px-4 py-3 text-[14px]">
                  <span>{c.name}</span>
                  <Button size="sm" onClick={() => { updateCourse(c.id, { archived: false }); toast(t('Course restored')); }}><ArchiveRestore className="h-3.5 w-3.5" />{t('Restore')}</Button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      {open && (
        <CourseForm open onClose={() => setOpen(false)} initial={draftFrom()}
          onSubmit={(d) => { const id = create(d); setOpen(false); toast(t('Course created and study plan generated')); nav(`/app/courses/${id}`); }} />
      )}
    </div>
  );
}
