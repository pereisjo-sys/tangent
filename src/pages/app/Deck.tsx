import { useEffect, useMemo, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { clsx } from 'clsx';
import { Plus, Search, Pencil, Trash2, Pause, Play, ChevronRight } from 'lucide-react';
import { useData } from '@/store/data';
import { useT, useFormat } from '@/i18n';
import { Button, Card, Empty, PageHeader, Badge, confirmDialog, toast } from '@/components/ui';
import { CardEditor } from './Review';
import { today } from '@/lib/util';
import type { Card as TCard } from '@/lib/types';

export default function Deck() {
  const { courseId = '' } = useParams();
  const [params, setParams] = useSearchParams();
  const t = useT();
  const f = useFormat();
  const s = useData();
  const course = s.courses.find((c) => c.id === courseId);
  const topics = s.topics.filter((x) => x.courseId === courseId);
  const [q, setQ] = useState('');
  const [topic, setTopic] = useState('all');
  const [state, setState] = useState<'all' | 'due' | 'new' | 'suspended'>('all');
  const [editing, setEditing] = useState<TCard | null>(null);
  const [creating, setCreating] = useState(params.get('new') === '1');
  const highlight = params.get('card');
  useEffect(() => { if (params.get('new')) setParams({}, { replace: true }); }, [params, setParams]);
  useEffect(() => { if (highlight) setTimeout(() => document.getElementById('card-' + highlight)?.scrollIntoView({ block: 'center' }), 50); }, [highlight]);
  const t0 = today();
  const cards = useMemo(() => s.cards.filter((c) => c.courseId === courseId)
    .filter((c) => topic === 'all' || (topic === 'none' ? !c.topicId : c.topicId === topic))
    .filter((c) => state === 'all' || (state === 'due' ? c.srs.due <= t0 && !c.suspended : state === 'new' ? c.srs.reps === 0 && c.srs.lastReviewed == null : !!c.suspended))
    .filter((c) => !q.trim() || (c.front + ' ' + c.back).toLowerCase().includes(q.trim().toLowerCase())), [s.cards, courseId, topic, state, q, t0]);

  if (!course) return <Empty title={t('Course not found')} action={<Link to="/app/flashcards"><Button>{t('Back to decks')}</Button></Link>} />;
  const src = { demo: t('Demo'), generated: t('From material'), manual: t('Manual'), ai: 'AI' };

  return (
    <div>
      <nav className="mb-3 flex items-center gap-1 text-[13px] text-mute"><Link to="/app/flashcards" className="hover:text-ink">{t('Flashcards')}</Link><ChevronRight className="h-3.5 w-3.5" /><span>{course.name}</span></nav>
      <PageHeader title={t('{c} deck', { c: course.name })} sub={t('{n} cards', { n: s.cards.filter((c) => c.courseId === courseId).length })}
        actions={<><Link to={`/app/flashcards/review/${courseId}`}><Button><Play className="h-4 w-4" />{t('Review')}</Button></Link><Button variant="primary" onClick={() => setCreating(true)}><Plus className="h-4 w-4" />{t('New card')}</Button></>} />
      <div className="mb-4 flex flex-wrap gap-2">
        <div className="relative min-w-[220px] flex-1"><Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-mute" /><input className="field pl-9" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('Search cards')} aria-label={t('Search cards')} /></div>
        <select className="field w-auto" value={topic} onChange={(e) => setTopic(e.target.value)} aria-label={t('Topic')}><option value="all">{t('All topics')}</option>{topics.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}<option value="none">{t('No topic')}</option></select>
        <select className="field w-auto" value={state} onChange={(e) => setState(e.target.value as typeof state)} aria-label={t('Status')}><option value="all">{t('All cards')}</option><option value="due">{t('Due')}</option><option value="new">{t('New')}</option><option value="suspended">{t('Suspended')}</option></select>
      </div>
      {cards.length ? (
        <Card className="divide-y divide-line">
          {cards.map((c) => (
            <div id={'card-' + c.id} key={c.id} className={clsx('flex items-start gap-3 px-5 py-3.5', highlight === c.id && 'bg-accent-soft/50', c.suspended && 'opacity-55')}>
              <div className="grid min-w-0 flex-1 gap-1 sm:grid-cols-2 sm:gap-6">
                <p className="text-[14px] font-medium">{c.front}</p>
                <p className="text-[14px] text-mute">{c.back}</p>
              </div>
              <div className="hidden shrink-0 flex-col items-end gap-1 text-[12px] text-mute md:flex">
                <span>{c.srs.reps === 0 && c.srs.lastReviewed == null ? t('New') : c.srs.due <= t0 ? t('Due now') : t('Due {d}', { d: f.date(c.srs.due) })}</span>
                <Badge tone="outline">{src[c.source]}</Badge>
              </div>
              <div className="flex shrink-0">
                <Button size="icon-sm" variant="ghost" aria-label={t('Edit card')} onClick={() => setEditing(c)}><Pencil className="h-3.5 w-3.5" /></Button>
                <Button size="icon-sm" variant="ghost" aria-label={c.suspended ? t('Resume card') : t('Suspend card')} title={c.suspended ? t('Resume card') : t('Suspend card')} onClick={() => s.updateCard(c.id, { suspended: !c.suspended })}>{c.suspended ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}</Button>
                <Button size="icon-sm" variant="ghost" aria-label={t('Delete card')} onClick={async () => { if (await confirmDialog({ title: t('Delete this card?'), body: t('Its review history is deleted too.'), confirm: t('Delete'), danger: true })) { s.deleteCard(c.id); toast(t('Card deleted')); } }}><Trash2 className="h-3.5 w-3.5" /></Button>
              </div>
            </div>
          ))}
        </Card>
      ) : (
        <Empty title={q || topic !== 'all' || state !== 'all' ? t('No cards match') : t('This deck is empty')} action={<Button variant="primary" onClick={() => setCreating(true)}><Plus className="h-4 w-4" />{t('New card')}</Button>}>
          {t('Write cards yourself, or generate them from a material in the course.')}
        </Empty>
      )}
      {editing && <CardEditor card={editing} onClose={() => setEditing(null)} />}
      {creating && <CardEditor courseId={courseId} topicDefault={topic !== 'all' && topic !== 'none' ? topic : undefined} onClose={() => setCreating(false)} />}
    </div>
  );
}
