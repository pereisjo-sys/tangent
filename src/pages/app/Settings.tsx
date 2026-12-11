import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { Download, Upload, RotateCcw, Trash2, Sparkles, ShieldCheck, PlugZap } from 'lucide-react';
import { usePrefs, applyTheme } from '@/store/prefs';
import { useData, emptyData, type DataState } from '@/store/data';
import { useT } from '@/i18n';
import { Button, Card, CardHeader, PageHeader, Segmented, Field, confirmDialog, toast, Badge } from '@/components/ui';
import { buildDemo } from '@/data/demo';
import { testConnection, AiError } from '@/lib/ai';
import { REPO_URL } from '../Landing';

const KEYS: (keyof Omit<DataState, 'hydrated'>)[] = ['courses', 'topics', 'deadlines', 'materials', 'cards', 'reviews', 'questions', 'attempts', 'tasks', 'availability', 'logs', 'threads'];

export default function Settings() {
  const t = useT();
  const prefs = usePrefs();
  const data = useData();
  const loc = useLocation();
  const [name, setName] = useState(prefs.name);
  const [endpoint, setEndpoint] = useState(prefs.ai.endpoint);
  const [testing, setTesting] = useState(false);
  const [aiMsg, setAiMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [usage, setUsage] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const aiRef = useRef<HTMLDivElement>(null);

  useEffect(() => { if (loc.hash === '#ai') aiRef.current?.scrollIntoView({ block: 'start' }); }, [loc.hash]);
  useEffect(() => {
    navigator.storage?.estimate?.().then((e) => { if (e.usage != null) setUsage((e.usage / 1024 / 1024).toFixed(1) + ' MB'); }).catch(() => undefined);
  }, [data.materials.length]);

  const validUrl = /^https:\/\/[^\s]+$/.test(endpoint.trim());
  const exportData = () => {
    const payload = { app: 'tangent', version: 1, exportedAt: new Date().toISOString(), data: Object.fromEntries(KEYS.map((k) => [k, data[k]])) };
    const blob = new Blob([JSON.stringify(payload)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `tangent-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    toast(t('Backup downloaded'));
  };
  const importData = async (file?: File) => {
    if (!file) return;
    try {
      const j = JSON.parse(await file.text());
      if (j?.app !== 'tangent' || typeof j.data !== 'object') throw new Error('format');
      const d = j.data as Partial<DataState>;
      if (!Array.isArray(d.courses) || !Array.isArray(d.topics)) throw new Error('format');
      if (!(await confirmDialog({ title: t('Replace your data with this backup?'), body: t('Your current courses, cards and history will be replaced. Download a backup first if you want to keep them.'), confirm: t('Import backup'), danger: true }))) return;
      const clean: Partial<DataState> = {};
      KEYS.forEach((k) => { if (d[k] !== undefined) (clean as Record<string, unknown>)[k] = d[k]; });
      data.replaceAll({ ...emptyData(), ...clean });
      toast(t('Backup imported'));
    } catch {
      toast(t('This file is not a Tangent backup.'), 'error');
    } finally { if (fileRef.current) fileRef.current.value = ''; }
  };
  const test = async () => {
    setTesting(true); setAiMsg(null);
    try {
      const r = await testConnection({ enabled: true, endpoint: endpoint.trim() });
      setAiMsg({ ok: true, text: t('Connected{m}.', { m: r.model ? ` (${r.model})` : '' }) });
    } catch (e) {
      setAiMsg({ ok: false, text: e instanceof AiError ? e.message : t('Connection failed.') });
    } finally { setTesting(false); }
  };

  return (
    <div className="space-y-5">
      <PageHeader title={t('Settings')} sub={t('Preferences are saved in this browser.')} />

      <div className="grid gap-5 lg:grid-cols-2">
        <Card className="p-5">
          <CardHeader title={t('Profile and appearance')} />
          <div className="space-y-5">
            <Field label={t('Your name')} hint={t('Used in the greeting on your overview.')}>
              {(id) => <div className="flex gap-2"><input id={id} className="field" value={name} maxLength={40} onChange={(e) => setName(e.target.value)} /><Button disabled={name === prefs.name} onClick={() => { prefs.set({ name: name.trim() }); toast(t('Saved')); }}>{t('Save')}</Button></div>}
            </Field>
            <div><span className="label">{t('Language')}</span><Segmented value={prefs.lang} onChange={(v) => prefs.set({ lang: v })} options={[{ value: 'en', label: 'English' }, { value: 'sv', label: 'Svenska' }]} label={t('Language')} /></div>
            <div><span className="label">{t('Theme')}</span><Segmented value={prefs.theme} onChange={(v) => { prefs.set({ theme: v }); applyTheme(v); }} options={[{ value: 'system', label: t('System') }, { value: 'light', label: t('Light') }, { value: 'dark', label: t('Dark') }]} label={t('Theme')} /></div>
            <Button variant="ghost" size="sm" onClick={() => prefs.set({ onboarded: false })}>{t('Show the welcome guide again')}</Button>
          </div>
        </Card>

        <Card className="p-5">
          <CardHeader title={t('Study defaults')} />
          <div className="space-y-5">
            <Field label={t('New flashcards per day')} hint={t('How many unseen cards are introduced each day. Due reviews are never limited.')}>
              {(id) => <input id={id} type="number" min={0} max={200} className="field w-28" value={prefs.dailyNewCards} onChange={(e) => prefs.set({ dailyNewCards: Math.max(0, Math.min(200, Number(e.target.value) || 0)) })} />}
            </Field>
            <div>
              <span className="label">{t('Focus timer (minutes)')}</span>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {([['focus', t('Focus'), 5, 120], ['short', t('Short break'), 1, 30], ['long', t('Long break'), 5, 60], ['cycles', t('Rounds before long break'), 2, 8]] as const).map(([k, l, min, max]) => (
                  <label key={k} className="text-[12.5px] text-mute">{l}<input type="number" min={min} max={max} className="field mt-1" value={prefs.pomodoro[k]} onChange={(e) => prefs.set({ pomodoro: { ...prefs.pomodoro, [k]: Math.max(min, Math.min(max, Number(e.target.value) || min)) } })} /></label>
                ))}
              </div>
              <label className="mt-3 flex items-center gap-2 text-[14px]"><input type="checkbox" checked={prefs.pomodoro.autoStartBreaks} onChange={(e) => prefs.set({ pomodoro: { ...prefs.pomodoro, autoStartBreaks: e.target.checked } })} />{t('Start breaks automatically')}</label>
              <label className="mt-2 flex items-center gap-2 text-[14px]"><input type="checkbox" checked={prefs.pomodoro.sound} onChange={(e) => prefs.set({ pomodoro: { ...prefs.pomodoro, sound: e.target.checked } })} />{t('Play a soft sound when a round ends')}</label>
            </div>
          </div>
        </Card>
      </div>

      <div ref={aiRef} id="ai" className="scroll-mt-20">
        <Card className="p-5">
          <CardHeader title={<span className="inline-flex items-center gap-2"><Sparkles className="h-4 w-4 text-accent" />{t('AI features')}</span>} action={prefs.ai.enabled ? <Badge tone="accent">{t('On')}</Badge> : <Badge>{t('Off')}</Badge>} />
          <div className="grid gap-6 lg:grid-cols-[1.2fr_1fr]">
            <div className="space-y-4">
              <p className="text-[14px] text-mute">{t('Tangent works fully without AI. To enable the AI tutor, AI processing of materials and AI grading, deploy the small proxy included in the repository and paste its URL here. Your API key stays on the proxy and is never stored in the browser.')}</p>
              <Field label={t('Proxy URL')} error={endpoint && !validUrl ? t('Use a full https:// URL.') : undefined}>
                {(id) => <input id={id} className="field font-mono text-[13px]" value={endpoint} onChange={(e) => setEndpoint(e.target.value)} placeholder="https://tangent-ai.your-name.workers.dev" spellCheck={false} />}
              </Field>
              <div className="flex flex-wrap gap-2">
                <Button onClick={test} loading={testing} disabled={!validUrl}><PlugZap className="h-4 w-4" />{t('Test connection')}</Button>
                <Button variant="primary" disabled={!validUrl} onClick={() => { prefs.set({ ai: { enabled: true, endpoint: endpoint.trim() } }); toast(t('AI turned on')); }}>{t('Save and turn on')}</Button>
                {prefs.ai.enabled && <Button onClick={() => { prefs.set({ ai: { ...prefs.ai, enabled: false } }); toast(t('AI turned off')); }}>{t('Turn off')}</Button>}
              </div>
              {aiMsg && <p className={aiMsg.ok ? 'text-[13.5px] text-good' : 'text-[13.5px] text-bad'} role="status">{aiMsg.text}</p>}
            </div>
            <div className="rounded-lg border border-line bg-bg p-4 text-[13px] text-mute">
              <p className="mb-2 flex items-center gap-2 font-medium text-ink"><ShieldCheck className="h-4 w-4 text-accent" />{t('What is sent when AI is on')}</p>
              <ul className="list-disc space-y-1 pl-5">
                <li>{t('Your question and the most relevant passages from the selected course material.')}</li>
                <li>{t('For processing: the text of the material you choose to process.')}</li>
                <li>{t('For grading: the question, the model answer and your answer.')}</li>
              </ul>
              <p className="mt-2">{t('Nothing is sent while AI is off.')} <a className="link" href={`${REPO_URL}#ai-optional`} target="_blank" rel="noreferrer">{t('Setup guide')}</a></p>
            </div>
          </div>
        </Card>
      </div>

      <Card className="p-5">
        <CardHeader title={t('Your data')} sub={usage ? t('Stored locally in this browser · about {u} used', { u: usage }) : t('Stored locally in this browser')} />
        <div className="flex flex-wrap gap-2">
          <Button onClick={exportData}><Download className="h-4 w-4" />{t('Download backup')}</Button>
          <Button onClick={() => fileRef.current?.click()}><Upload className="h-4 w-4" />{t('Import backup')}</Button>
          <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={(e) => importData(e.target.files?.[0])} />
          <Button onClick={async () => { if (await confirmDialog({ title: t('Load the demo course?'), body: t('This replaces all your current data with the demo courses.'), confirm: t('Load demo'), danger: true })) { data.replaceAll(buildDemo()); toast(t('Demo course loaded')); } }}><RotateCcw className="h-4 w-4" />{t('Load demo course')}</Button>
          <Button variant="danger" onClick={async () => { if (await confirmDialog({ title: t('Delete all data?'), body: t('All courses, materials, flashcards, results and logs in this browser will be permanently deleted.'), confirm: t('Delete everything'), danger: true })) { data.replaceAll(emptyData()); toast(t('All data deleted')); } }}><Trash2 className="h-4 w-4" />{t('Delete all data')}</Button>
        </div>
        <p className="mt-3 text-[12.5px] text-mute">{t('Clearing your browser data also deletes Tangent’s data. Download a backup regularly if your notes matter to you.')}</p>
      </Card>
    </div>
  );
}
