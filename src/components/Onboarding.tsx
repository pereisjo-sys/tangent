import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CalendarDays, Layers, Network, FileText } from 'lucide-react';
import { usePrefs } from '@/store/prefs';
import { useData } from '@/store/data';
import { useT } from '@/i18n';
import { buildDemo } from '@/data/demo';
import { Button, Modal, Segmented } from './ui';
import { Logo } from './common';

export function Onboarding() {
  const t = useT();
  const prefs = usePrefs();
  const hasData = useData((s) => s.courses.length > 0);
  const replaceAll = useData((s) => s.replaceAll);
  const nav = useNavigate();
  const [step, setStep] = useState(0);
  const [name, setName] = useState(prefs.name);

  const finish = (mode: 'demo' | 'empty' | 'keep') => {
    if (mode === 'demo') replaceAll(buildDemo());
    prefs.set({ onboarded: true, name: name.trim().slice(0, 40) });
    if (mode === 'empty') nav('/app/courses?new=1');
    else nav('/app');
  };

  return (
    <Modal open onClose={() => finish(hasData ? 'keep' : 'demo')} title={step === 0 ? t('Welcome to Tangent') : t('How Tangent works')} wide>
      {step === 0 ? (
        <div className="space-y-5">
          <div className="flex items-center gap-3"><Logo size={28} word={false} /><p className="text-[14.5px] text-mute">{t('A calm workspace for planning, practising and understanding your courses. Everything is saved in this browser. No account needed.')}</p></div>
          <div>
            <span className="label">{t('Language')}</span>
            <Segmented value={prefs.lang} onChange={(v) => prefs.set({ lang: v })} options={[{ value: 'en', label: 'English' }, { value: 'sv', label: 'Svenska' }]} label={t('Language')} />
          </div>
          <div>
            <label htmlFor="ob-name" className="label">{t('What should we call you? (optional)')}</label>
            <input id="ob-name" className="field max-w-xs" value={name} maxLength={40} onChange={(e) => setName(e.target.value)} placeholder={t('First name')} />
          </div>
          <div className="flex justify-end"><Button variant="primary" onClick={() => setStep(1)}>{t('Continue')}</Button></div>
        </div>
      ) : (
        <div className="space-y-5">
          <ol className="grid gap-3 sm:grid-cols-2">
            {[
              [FileText, t('Add a course and its material'), t('Upload PDFs or paste notes. Tangent extracts summaries, definitions, flashcards and questions.')],
              [CalendarDays, t('Get a study plan'), t('Enter your exam date and free hours. The planner spreads topics over the days you have left.')],
              [Layers, t('Practise every day'), t('Review flashcards with spaced repetition and take practice exams with explanations.')],
              [Network, t('See where you stand'), t('Your knowledge map updates from real results, so you always know what to study next.')],
            ].map(([Icon, h, p], i) => {
              const I = Icon as typeof FileText;
              return (
                <li key={i} className="rounded-lg border border-line p-4">
                  <I className="mb-2 h-[18px] w-[18px] text-accent" strokeWidth={1.75} />
                  <div className="text-[14px] font-medium">{h as string}</div>
                  <p className="mt-1 text-[13px] text-mute">{p as string}</p>
                </li>
              );
            })}
          </ol>
          <div className="flex flex-wrap justify-between gap-2 border-t border-line pt-4">
            <Button variant="ghost" onClick={() => setStep(0)}>{t('Back')}</Button>
            <div className="flex flex-wrap gap-2">
              {hasData ? (
                <Button variant="primary" onClick={() => finish('keep')}>{t('Go to my workspace')}</Button>
              ) : (
                <>
                  <Button onClick={() => finish('empty')}>{t('Start with an empty workspace')}</Button>
                  <Button variant="primary" onClick={() => finish('demo')}>{t('Explore the demo course')}</Button>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </Modal>
  );
}
