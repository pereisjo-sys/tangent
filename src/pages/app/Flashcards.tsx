import { Link } from 'react-router-dom';
import { Layers, Play, Settings2 } from 'lucide-react';
import { useData } from '@/store/data';
import { usePrefs } from '@/store/prefs';
import { useT } from '@/i18n';
import { Button, Card, Empty, PageHeader, Progress, Stat } from '@/components/ui';
import { DemoBadge } from '@/components/common';
import { useCourseStats, retention } from '@/hooks/stats';
import { dateOf, today, pct } from '@/lib/util';

export function newIntroducedToday(reviews: { cardId: string; ts: number; prevInterval: number }[], cards: { id: string; createdAt: number }[]) {
  const t0 = today();
  const firsts = new Map<string, number>();
  reviews.forEach((r) => { const f = firsts.get(r.cardId); if (f == null || r.ts < f) firsts.set(r.cardId, r.ts); });
  let n = 0;
  firsts.forEach((ts) => { if (dateOf(ts) === t0) n++; });
  return cards.length ? n : 0;
}

export default function Flashcards() {
  const t = useT();
  const { list } = useCourseStats();
  const { reviews, cards } = useData();
  const daily = usePrefs((p) => p.dailyNewCards);
  const t0 = today();
  const todayReviews = reviews.filter((r) => dateOf(r.ts) === t0).length;
  const ret = retention(reviews);
  const due = list.reduce((a, c) => a + c.due, 0);
  const newLeft = Math.max(0, daily - newIntroducedToday(reviews, cards));

  return (
    <div>
      <PageHeader title={t('Flashcards')} sub={t('Spaced repetition: each card comes back just before you are likely to forget it.')}
        actions={<Link to="/app/flashcards/review/all"><Button variant="primary" disabled={!due && !list.some((c) => c.newCards)}><Play className="h-4 w-4" />{due ? t('Review {n} due cards', { n: due }) : t('Study new cards')}</Button></Link>} />
      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <Stat label={t('Due today')} value={due} sub={t('Plus up to {n} new cards', { n: newLeft })} />
        <Stat label={t('Reviewed today')} value={todayReviews} />
        <Stat label={t('Retention, 30 days')} value={ret.value != null ? pct(ret.value) + '%' : '–'} sub={ret.value != null ? (ret.mature ? t('Mature cards answered correctly') : t('Reviewed cards answered correctly')) : t('Not enough reviews yet')} />
      </div>
      {list.length === 0 ? (
        <Empty icon={<Layers className="h-8 w-8" strokeWidth={1.5} />} title={t('No courses yet')} action={<Link to="/app/courses?new=1"><Button variant="primary">{t('Create a course')}</Button></Link>}>{t('Decks belong to courses. Create a course first.')}</Empty>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {list.map((c) => (
            <Card key={c.course.id} className="p-5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0"><div className="flex items-center gap-2"><h2 className="truncate font-serif text-[21px]">{c.course.name}</h2><DemoBadge course={c.course} /></div><p className="text-[13px] text-mute">{t('{n} cards', { n: c.cards })}</p></div>
                <Link to={`/app/flashcards/deck/${c.course.id}`}><Button size="sm"><Settings2 className="h-3.5 w-3.5" />{t('Manage')}</Button></Link>
              </div>
              <div className="mt-4 grid grid-cols-3 gap-3 text-[12.5px]">
                <div><div className="text-mute">{t('Due')}</div><div className="num text-[18px] text-accent">{c.due}</div></div>
                <div><div className="text-mute">{t('New')}</div><div className="num text-[18px]">{c.newCards}</div></div>
                <div><div className="text-mute">{t('Mature')}</div><div className="num text-[18px]">{c.mature}</div></div>
              </div>
              <div className="mt-3"><Progress value={c.cards ? c.mature / c.cards : 0} label={t('Mature share')} /></div>
              <div className="mt-4">
                {c.cards === 0 ? (
                  <Link to={`/app/flashcards/deck/${c.course.id}?new=1`}><Button className="w-full">{t('Create the first card')}</Button></Link>
                ) : (
                  <Link to={`/app/flashcards/review/${c.course.id}`}><Button variant={c.due ? 'primary' : 'secondary'} className="w-full justify-center" disabled={!c.due && !c.newCards}>{c.due ? t('Review {n} cards', { n: c.due }) : c.newCards ? t('Study new cards') : t('All caught up')}</Button></Link>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}
      <p className="mt-6 text-[12.5px] text-mute">{t('Scheduling uses a simplified SM-2 algorithm. Again resets a card, Hard grows its interval a little, Good grows it by the card’s ease factor and Easy grows it further.')}</p>
    </div>
  );
}
