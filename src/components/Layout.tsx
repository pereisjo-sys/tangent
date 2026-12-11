import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { clsx } from 'clsx';
import {
  LayoutDashboard, BookOpen, CalendarDays, MessageCircle, Layers, FileCheck2, Network, BarChart3, Settings,
  PanelLeftClose, PanelLeftOpen, Menu, Search, Timer, Moon, Sun, X,
} from 'lucide-react';
import { usePrefs, applyTheme } from '@/store/prefs';
import { useData } from '@/store/data';
import { useT } from '@/i18n';
import { Logo, useActiveCourse } from './common';
import { Button, Kbd, Spinner } from './ui';
import { CommandPalette } from './CommandPalette';
import { Onboarding } from './Onboarding';
import { storageWarning } from '@/store/idb';

export const NAV = [
  { to: '/app', label: 'Overview', icon: LayoutDashboard, end: true },
  { to: '/app/courses', label: 'My courses', icon: BookOpen },
  { to: '/app/planner', label: 'Study planner', icon: CalendarDays },
  { to: '/app/tutor', label: 'AI tutor', icon: MessageCircle },
  { to: '/app/flashcards', label: 'Flashcards', icon: Layers },
  { to: '/app/exams', label: 'Practice exams', icon: FileCheck2 },
  { to: '/app/map', label: 'Knowledge map', icon: Network },
  { to: '/app/analytics', label: 'Analytics', icon: BarChart3 },
  { to: '/app/settings', label: 'Settings', icon: Settings },
] as const;

export function useIsDark() {
  const theme = usePrefs((p) => p.theme);
  const [sys, setSys] = useState(() => window.matchMedia('(prefers-color-scheme: dark)').matches);
  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const on = () => setSys(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return theme === 'dark' || (theme === 'system' && sys);
}

export function ThemeButton() {
  const t = useT();
  const dark = useIsDark();
  const set = usePrefs((p) => p.set);
  return (
    <Button size="icon" variant="ghost" aria-label={dark ? t('Switch to light mode') : t('Switch to dark mode')} title={dark ? t('Switch to light mode') : t('Switch to dark mode')}
      onClick={() => { const next = dark ? 'light' : 'dark'; set({ theme: next }); applyTheme(next); }}>
      {dark ? <Sun className="h-[17px] w-[17px]" /> : <Moon className="h-[17px] w-[17px]" />}
    </Button>
  );
}

export function LangButton() {
  const lang = usePrefs((p) => p.lang);
  const set = usePrefs((p) => p.set);
  return (
    <Button size="sm" variant="ghost" className="w-11 justify-center font-semibold tracking-wide" aria-label={lang === 'en' ? 'Byt till svenska' : 'Switch to English'}
      onClick={() => set({ lang: lang === 'en' ? 'sv' : 'en' })}>
      {lang === 'en' ? 'SV' : 'EN'}
    </Button>
  );
}

function SideNav({ collapsed, onNavigate }: { collapsed: boolean; onNavigate?: () => void }) {
  const t = useT();
  const due = useData((s) => s.cards.filter((c) => !c.suspended && c.srs.due <= new Date().toISOString().slice(0, 10)).length);
  return (
    <nav aria-label={t('Main')} className="flex flex-col gap-0.5">
      {NAV.map(({ to, label, icon: Icon, ...rest }) => (
        <NavLink key={to} to={to} end={'end' in rest} onClick={onNavigate} title={collapsed ? t(label) : undefined}
          className={({ isActive }) => clsx(
            'group relative flex h-9 items-center gap-3 rounded-md px-2.5 text-[14px] transition-colors',
            isActive ? 'bg-card font-medium text-ink shadow-[0_0_0_1px_rgb(var(--line))]' : 'text-mute hover:bg-card/60 hover:text-ink',
            collapsed && 'justify-center px-0',
          )}>
          {({ isActive }) => (
            <>
              {isActive && <span className="absolute -left-3 top-2 h-5 w-[3px] rounded-r bg-accent" aria-hidden />}
              <Icon className={clsx('h-[17px] w-[17px] shrink-0', isActive && 'text-accent')} strokeWidth={1.75} />
              {!collapsed && <span className="truncate">{t(label)}</span>}
              {!collapsed && to === '/app/flashcards' && due > 0 && <span className="num ml-auto rounded bg-accent-soft px-1.5 text-[11.5px] font-medium text-accent">{due}</span>}
            </>
          )}
        </NavLink>
      ))}
    </nav>
  );
}

export function AppLayout() {
  const t = useT();
  const { sidebarCollapsed: collapsed, set, onboarded } = usePrefs();
  const hydrated = useData((s) => s.hydrated);
  const [drawer, setDrawer] = useState(false);
  const [palette, setPalette] = useState(false);
  const loc = useLocation();
  const nav = useNavigate();
  const course = useActiveCourse();

  useEffect(() => setDrawer(false), [loc.pathname]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setPalette((v) => !v); }
      if (e.key === '/' && !/input|textarea|select/i.test((e.target as HTMLElement).tagName) && !(e.target as HTMLElement).isContentEditable) { e.preventDefault(); setPalette(true); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  useEffect(() => { window.scrollTo(0, 0); }, [loc.pathname]);

  const focusTo = '/focus' + (course ? `?course=${course.id}` : '');

  return (
    <div className="min-h-screen bg-bg">
      {/* Desktop sidebar */}
      <aside className={clsx('fixed inset-y-0 left-0 z-30 hidden flex-col border-r border-line bg-side px-3 pb-4 pt-4 transition-[width] duration-200 lg:flex', collapsed ? 'w-[64px]' : 'w-[240px]')}>
        <div className={clsx('mb-6 flex items-center', collapsed ? 'justify-center' : 'justify-between pl-1.5')}>
          {!collapsed && <NavLink to="/" aria-label="Tangent"><Logo /></NavLink>}
          <Button size="icon-sm" variant="ghost" onClick={() => set({ sidebarCollapsed: !collapsed })} aria-label={collapsed ? t('Expand sidebar') : t('Collapse sidebar')} title={collapsed ? t('Expand sidebar') : t('Collapse sidebar')}>
            {collapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
          </Button>
        </div>
        <SideNav collapsed={collapsed} />
        <div className="mt-auto">
          <Button variant="primary" className={clsx('w-full', collapsed && 'px-0 justify-center')} onClick={() => nav(focusTo)} title={t('Focus mode')}>
            <Timer className="h-4 w-4" />{!collapsed && t('Focus mode')}
          </Button>
        </div>
      </aside>

      {/* Mobile drawer */}
      {drawer && (
        <div className="fixed inset-0 z-[70] lg:hidden">
          <div className="absolute inset-0 bg-ink/30" onClick={() => setDrawer(false)} />
          <aside className="absolute inset-y-0 left-0 flex w-[272px] animate-fade-in flex-col border-r border-line bg-side px-3 pb-[max(16px,env(safe-area-inset-bottom))] pt-[max(16px,env(safe-area-inset-top))]">
            <div className="mb-6 flex items-center justify-between pl-1.5">
              <Logo />
              <Button size="icon-sm" variant="ghost" onClick={() => setDrawer(false)} aria-label={t('Close menu')}><X className="h-4 w-4" /></Button>
            </div>
            <SideNav collapsed={false} onNavigate={() => setDrawer(false)} />
            <Button variant="primary" className="mt-auto w-full" onClick={() => nav(focusTo)}><Timer className="h-4 w-4" />{t('Focus mode')}</Button>
          </aside>
        </div>
      )}

      <div className={clsx('transition-[padding] duration-200', collapsed ? 'lg:pl-[64px]' : 'lg:pl-[240px]')}>
        <header className="sticky top-0 z-20 border-b border-line bg-bg/90 pt-[env(safe-area-inset-top)] backdrop-blur">
          <div className="mx-auto flex h-14 max-w-[1200px] items-center gap-2 px-4 sm:px-6 lg:px-8">
            <Button size="icon" variant="ghost" className="lg:hidden" onClick={() => setDrawer(true)} aria-label={t('Open menu')}><Menu className="h-[18px] w-[18px]" /></Button>
            <span className="lg:hidden"><Logo size={20} word={false} /></span>
            <button onClick={() => setPalette(true)} className="ml-1 flex h-9 min-w-0 flex-1 items-center gap-2 rounded-md border border-line bg-card px-3 text-left text-[13.5px] text-mute transition-colors hover:border-mute/40 sm:max-w-[360px]">
              <Search className="h-4 w-4 shrink-0" />
              <span className="truncate">{t('Search courses, cards, notes…')}</span>
              <span className="ml-auto hidden gap-1 sm:flex"><Kbd>⌘</Kbd><Kbd>K</Kbd></span>
            </button>
            <div className="ml-auto flex items-center gap-1">
              <LangButton />
              <ThemeButton />
            </div>
          </div>
        </header>
        <main className="mx-auto max-w-[1200px] px-4 pb-24 pt-6 sm:px-6 sm:pt-8 lg:px-8">
          {storageWarning && <div className="mb-4 rounded-md border border-warn/40 bg-warn/5 px-4 py-2.5 text-[13.5px] text-ink">{t('Your browser blocks local storage. Changes will be lost when you close this tab.')}</div>}
          {hydrated ? <div key={loc.pathname} className="animate-fade-in"><Outlet /></div> : <div className="py-24"><Spinner label={t('Loading your workspace…')} /></div>}
        </main>
      </div>
      <CommandPalette open={palette} onClose={() => setPalette(false)} />
      {hydrated && !onboarded && <Onboarding />}
    </div>
  );
}
