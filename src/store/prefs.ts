import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { AiSettings, Lang, Pomodoro, Theme } from '@/lib/types';

export interface Prefs {
  lang: Lang;
  theme: Theme;
  name: string;
  onboarded: boolean;
  sidebarCollapsed: boolean;
  dailyNewCards: number;
  pomodoro: Pomodoro;
  ai: AiSettings;
  activeCourseId: string | null;
  set: (p: Partial<Omit<Prefs, 'set'>>) => void;
}

const browserLang = (): Lang => (typeof navigator !== 'undefined' && /^sv\b/i.test(navigator.language) ? 'sv' : 'en');

export const usePrefs = create<Prefs>()(
  persist(
    (set) => ({
      lang: browserLang(),
      theme: 'system',
      name: '',
      onboarded: false,
      sidebarCollapsed: false,
      dailyNewCards: 20,
      pomodoro: { focus: 25, short: 5, long: 15, cycles: 4, autoStartBreaks: false, sound: true },
      ai: { enabled: false, endpoint: '' },
      activeCourseId: null,
      set: (p) => set(p),
    }),
    { name: 'tangent-prefs', version: 1 },
  ),
);

export function applyTheme(theme: Theme) {
  const dark = theme === 'dark' || (theme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.classList.toggle('dark', dark);
}
