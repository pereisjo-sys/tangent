import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { clsx } from 'clsx';
import { Search, CornerDownLeft, BookOpen, FileText, Layers, Hash, ArrowRight, Zap } from 'lucide-react';
import { useData } from '@/store/data';
import { usePrefs, applyTheme } from '@/store/prefs';
import { useT } from '@/i18n';
import { NAV } from './Layout';
import { truncate } from '@/lib/util';

interface Item { id: string; group: string; label: string; sub?: string; icon: typeof Search; run: () => void }

export function CommandPalette({ open, onClose }: { open: boolean; onClose: () => void }) {
  const t = useT();
  const nav = useNavigate();
  const [q, setQ] = useState('');
  const [i, setI] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const { courses, topics, materials, cards } = useData();
  const prefs = usePrefs();

  useEffect(() => { if (open) { setQ(''); setI(0); setTimeout(() => input.current?.focus(), 10); } }, [open]);

  const items = useMemo<Item[]>(() => {
    const go = (to: string) => () => { nav(to); onClose(); };
    const query = q.trim().toLowerCase();
    const m = (s: string) => s.toLowerCase().includes(query);
    const out: Item[] = [];
    const pages = NAV.map((n) => ({ id: 'p' + n.to, group: t('Pages'), label: t(n.label), icon: n.icon, run: go(n.to) }));
    const actions: Item[] = [
      { id: 'a-new', group: t('Actions'), label: t('Create a course'), icon: Zap, run: go('/app/courses?new=1') },
      { id: 'a-focus', group: t('Actions'), label: t('Start a focus session'), icon: Zap, run: go('/focus') },
      { id: 'a-review', group: t('Actions'), label: t('Review due flashcards'), icon: Zap, run: go('/app/flashcards/review/all') },
      { id: 'a-exam', group: t('Actions'), label: t('Start a practice exam'), icon: Zap, run: go('/app/exams') },
      { id: 'a-theme', group: t('Actions'), label: t('Toggle dark mode'), icon: Zap, run: () => { const dark = document.documentElement.classList.contains('dark'); const th = dark ? 'light' : 'dark'; prefs.set({ theme: th }); applyTheme(th); onClose(); } },
      { id: 'a-lang', group: t('Actions'), label: prefs.lang === 'en' ? 'Byt språk till svenska' : 'Switch language to English', icon: Zap, run: () => { prefs.set({ lang: prefs.lang === 'en' ? 'sv' : 'en' }); onClose(); } },
    ];
    if (!query) return [...actions, ...pages];
    out.push(...[...actions, ...pages].filter((x) => m(x.label)));
    courses.filter((c) => m(c.name) || m(c.code || '')).slice(0, 5).forEach((c) => out.push({ id: c.id, group: t('Courses'), label: c.name, sub: c.code, icon: BookOpen, run: go(`/app/courses/${c.id}`) }));
    topics.filter((x) => m(x.name)).slice(0, 6).forEach((x) => out.push({ id: x.id, group: t('Topics'), label: x.name, sub: courses.find((c) => c.id === x.courseId)?.name, icon: Hash, run: go(`/app/map?course=${x.courseId}&topic=${x.id}`) }));
    materials.filter((x) => m(x.title) || m(x.text)).slice(0, 6).forEach((x) => {
      const at = x.text.toLowerCase().indexOf(query);
      const sub = at >= 0 ? '…' + truncate(x.text.slice(Math.max(0, at - 30), at + 70).replace(/\s+/g, ' '), 90) : courses.find((c) => c.id === x.courseId)?.name;
      out.push({ id: x.id, group: t('Study materials'), label: x.title, sub, icon: FileText, run: go(`/app/courses/${x.courseId}/materials/${x.id}`) });
    });
    cards.filter((x) => m(x.front) || m(x.back)).slice(0, 6).forEach((x) => out.push({ id: x.id, group: t('Flashcards'), label: truncate(x.front, 80), sub: truncate(x.back, 90), icon: Layers, run: go(`/app/flashcards/deck/${x.courseId}?card=${x.id}`) }));
    return out;
  }, [q, courses, topics, materials, cards, t, nav, onClose, prefs]);

  useEffect(() => setI(0), [q]);
  useEffect(() => { list.current?.querySelector(`[data-i="${i}"]`)?.scrollIntoView({ block: 'nearest' }); }, [i]);

  if (!open) return null;
  let last = '';
  return createPortal(
    <div className="fixed inset-0 z-[85] flex items-start justify-center bg-ink/25 px-4 pt-[12vh] backdrop-blur-[2px]" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" aria-label={t('Search')} className="w-full max-w-xl animate-fade-in overflow-hidden rounded-xl border border-line bg-card shadow-pop"
        onKeyDown={(e) => {
          if (e.key === 'Escape') onClose();
          else if (e.key === 'ArrowDown') { e.preventDefault(); setI((x) => Math.min(items.length - 1, x + 1)); }
          else if (e.key === 'ArrowUp') { e.preventDefault(); setI((x) => Math.max(0, x - 1)); }
          else if (e.key === 'Enter') { e.preventDefault(); items[i]?.run(); }
        }}>
        <div className="flex items-center gap-3 border-b border-line px-4">
          <Search className="h-4 w-4 text-mute" />
          <input ref={input} value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('Search courses, cards, notes…')}
            className="h-12 flex-1 bg-transparent text-[15px] outline-none placeholder:text-mute" aria-label={t('Search')} role="combobox" aria-expanded aria-controls="cmd-list" aria-activedescendant={`cmd-${i}`} />
        </div>
        <div ref={list} id="cmd-list" role="listbox" className="max-h-[50vh] overflow-y-auto p-2 scroll-thin">
          {items.length === 0 && <p className="px-3 py-8 text-center text-[14px] text-mute">{t('No results for "{q}".', { q })}</p>}
          {items.map((it, k) => {
            const head = it.group !== last ? (last = it.group) : null;
            const Icon = it.icon;
            return (
              <div key={it.id + k}>
                {head && <div className="eyebrow px-3 pb-1 pt-3">{head}</div>}
                <button id={`cmd-${k}`} data-i={k} role="option" aria-selected={k === i} onMouseMove={() => setI(k)} onClick={it.run}
                  className={clsx('flex w-full items-center gap-3 rounded-md px-3 py-2 text-left', k === i ? 'bg-side' : '')}>
                  <Icon className="h-4 w-4 shrink-0 text-mute" strokeWidth={1.75} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[14px]">{it.label}</span>
                    {it.sub && <span className="block truncate text-[12.5px] text-mute">{it.sub}</span>}
                  </span>
                  {k === i ? <CornerDownLeft className="h-3.5 w-3.5 text-mute" /> : <ArrowRight className="h-3.5 w-3.5 text-transparent" />}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>,
    document.body,
  );
}
