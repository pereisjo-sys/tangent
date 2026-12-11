import { Fragment, type ReactNode } from 'react';
import { clsx } from 'clsx';
import { useData } from '@/store/data';
import { usePrefs } from '@/store/prefs';
import { useT } from '@/i18n';
import type { Level } from '@/lib/mastery';
import type { Course } from '@/lib/types';
import { Badge } from './ui';

export function Logo({ size = 22, word = true, className }: { size?: number; word?: boolean; className?: string }) {
  return (
    <span className={clsx('inline-flex items-center gap-2', className)}>
      <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden>
        <circle cx="14" cy="18" r="8" stroke="currentColor" strokeWidth="2" />
        <path d="M8 5.5 28 25.5" stroke="rgb(var(--accent))" strokeWidth="2" strokeLinecap="round" />
        <circle cx="19.66" cy="12.34" r="2.3" fill="rgb(var(--accent))" />
      </svg>
      {word && <span className="font-serif text-[21px] leading-none tracking-[-0.02em]">Tangent</span>}
    </span>
  );
}

export const LEVEL_TONE: Record<Level, 'good' | 'warn' | 'bad' | 'outline'> = { strong: 'good', developing: 'warn', weak: 'bad', none: 'outline' };
export const LEVEL_COLOR: Record<Level, string> = {
  strong: 'rgb(var(--good))', developing: 'rgb(var(--warn))', weak: 'rgb(var(--bad))', none: 'rgb(var(--mute))',
};
export function useLevelLabel() {
  const t = useT();
  return (l: Level) => ({ strong: t('Strong'), developing: t('Developing'), weak: t('Weak'), none: t('Not assessed') })[l];
}
export function LevelBadge({ level }: { level: Level }) {
  const label = useLevelLabel();
  return <Badge tone={LEVEL_TONE[level]}><span className="h-1.5 w-1.5 rounded-full" style={{ background: LEVEL_COLOR[level] }} />{label(level)}</Badge>;
}

export function DemoBadge({ course }: { course?: Course }) {
  const t = useT();
  if (!course?.demo) return null;
  return <Badge tone="outline">{t('Demo')}</Badge>;
}

/** Active course: the one chosen in the course switcher, falling back to the first course. */
export function useActiveCourse() {
  const courses = useData((s) => s.courses);
  const id = usePrefs((p) => p.activeCourseId);
  const active = courses.filter((c) => !c.archived);
  return active.find((c) => c.id === id) || active[0] || null;
}

export function CourseSelect({ value, onChange, allowAll, className, id }: { value: string; onChange: (v: string) => void; allowAll?: boolean; className?: string; id?: string }) {
  const courses = useData((s) => s.courses).filter((c) => !c.archived);
  const t = useT();
  return (
    <select id={id} className={clsx('field w-auto min-w-[180px]', className)} value={value} onChange={(e) => onChange(e.target.value)} aria-label={t('Course')}>
      {allowAll && <option value="all">{t('All courses')}</option>}
      {courses.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
    </select>
  );
}

/** Minimal, safe markdown for chat: **bold**, > quotes, - lists, paragraphs. No HTML is rendered. */
export function RichText({ text }: { text: string }) {
  const blocks = text.split(/\n{2,}/);
  const inline = (s: string) =>
    s.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
      part.startsWith('**') && part.endsWith('**') ? <strong key={i} className="font-semibold">{part.slice(2, -2)}</strong> : <Fragment key={i}>{part}</Fragment>,
    );
  return (
    <div className="space-y-3 text-[14.5px] leading-relaxed">
      {blocks.map((b, i) => {
        const lines = b.split('\n');
        if (lines.every((l) => l.startsWith('> '))) {
          return <blockquote key={i} className="border-l-2 border-accent/60 pl-3 font-serif text-[15.5px] italic text-ink/90">{lines.map((l, j) => <Fragment key={j}>{inline(l.slice(2))}{j < lines.length - 1 && ' '}</Fragment>)}</blockquote>;
        }
        if (lines.every((l) => /^- /.test(l))) {
          return <ul key={i} className="list-disc space-y-1 pl-5">{lines.map((l, j) => <li key={j}>{inline(l.slice(2))}</li>)}</ul>;
        }
        return <p key={i}>{lines.map((l, j) => <Fragment key={j}>{inline(l)}{j < lines.length - 1 && <br />}</Fragment>)}</p>;
      })}
    </div>
  );
}

export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-3 flex items-center justify-between gap-3">
      <h3 className="eyebrow">{children}</h3>
      {action}
    </div>
  );
}
