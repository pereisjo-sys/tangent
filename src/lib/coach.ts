import type { Card, ChatMessage, Material, Question, Topic, TutorMode } from './types';
import type { TFn } from '@/i18n';
import { indexMaterials, search, toRef, findExamples, type Passage } from './retrieval';
import { estimateOpenAnswer } from './generate';
import { contentTokens, stem, sentences } from './text';
import { uid } from './util';

/**
 * Offline study coach. Not AI: it retrieves passages from the course's own material and
 * runs scripted active-learning routines (Feynman prompts, Socratic questioning, self-tests).
 * Every message it produces is labelled "offline coach" in the UI.
 */

export interface CoachCtx {
  mode: TutorMode;
  input: string;
  thread: ChatMessage[];
  materials: Material[];
  cards: Card[];
  questions: Question[];
  topics: Topic[];
  t: TFn;
}

const msg = (content: string, extra: Partial<ChatMessage> = {}): ChatMessage => ({ id: uid(), role: 'assistant', content, ts: Date.now(), engine: 'local', ...extra });

function overlap(a: string, b: string) {
  const A = new Set(contentTokens(a).map(stem));
  const B = contentTokens(b).map(stem);
  return B.filter((x) => A.has(x)).length;
}

function bestSentences(p: Passage, query: string, n: number) {
  const s = sentences(p.text);
  if (!s.length) return [p.text];
  return s
    .map((x, i) => ({ x, i, o: overlap(query, x) }))
    .sort((a, b) => b.o - a.o || a.i - b.i)
    .slice(0, n)
    .sort((a, b) => a.i - b.i)
    .map((y) => y.x);
}

function feedback(score: number, t: TFn) {
  if (score >= 0.75) return t('Strong answer. You covered most of the key ideas.');
  if (score >= 0.45) return t('Partly there. Some key ideas are missing.');
  return t('Not yet. Compare your answer with the reference below and note what you missed.');
}

function conceptOf(input: string, topics: Topic[]) {
  const hit = topics.find((tp) => input.toLowerCase().includes(tp.name.toLowerCase()));
  if (hit) return hit.name;
  const toks = contentTokens(input);
  return toks.slice(0, 4).join(' ') || input.trim();
}

export function coachReply(ctx: CoachCtx): ChatMessage {
  const { t, input, thread, mode } = ctx;
  const lastA = [...thread].reverse().find((m) => m.role === 'assistant');
  const passages = indexMaterials(ctx.materials);

  // 1. Answering a pending question from the coach.
  if (lastA?.pending) {
    const p = lastA.pending;
    if (p.kind === 'test' || p.kind === 'exam') {
      const score = estimateOpenAnswer(input, p.keywords || [], p.answer || '');
      const missing = (p.keywords || []).filter((k) => !contentTokens(input).map(stem).includes(stem(k))).slice(0, 5);
      let c = `**${t('Estimated match: {n}%', { n: Math.round(score * 100) })}** ${feedback(score, t)}\n\n`;
      c += `**${t('Reference answer')}**\n${p.answer}\n\n`;
      if (missing.length && score < 0.9) c += `${t('Terms you could include:')} ${missing.join(', ')}.\n\n`;
      c += t('The match is a keyword estimate, not a grade. Judge your answer against the reference yourself.');
      c += '\n\n' + (p.kind === 'test' ? t('Ask for another question, or name a topic to be tested on.') : t('Want another exam question? Name a topic or just say "next".'));
      return msg(c);
    }
    if (p.kind === 'socratic') {
      const step = (p.step || 0) + 1;
      const concept = p.concept || '';
      const hits = search(passages, concept + ' ' + input, 2);
      if (step === 1) {
        return msg(t('Good. Now go one level deeper: why is that true? What causes it, or what does it depend on?'), { pending: { ...p, step } });
      }
      if (step === 2) {
        return msg(t('Can you apply it? Describe a concrete situation where {c} matters, and predict what happens.', { c: concept }), { pending: { ...p, step } });
      }
      if (step === 3) {
        return msg(t('Last question: what would change if one of your assumptions were false? Where are the limits of the idea?'), { pending: { ...p, step } });
      }
      let c = t('Now compare your reasoning with your material. Where does it agree, and where did you add or miss something?');
      if (hits.length) c += '\n\n' + hits.map((h) => `> ${bestSentences(h.p, concept, 3).join(' ')}`).join('\n\n');
      else c += '\n\n' + t('I could not find a passage about this in your material, so check your textbook or lecture notes.');
      return msg(c, { sources: hits.map((h) => toRef(h.p)) });
    }
  }

  if (!ctx.materials.length && mode !== 'test') {
    return msg(t('This course has no study material yet. Add lecture notes or a PDF under My courses → Materials, and I can work from it.'));
  }

  const q = input.trim();
  const concept = conceptOf(q, ctx.topics);
  const hits = search(passages, q, 3);
  const noHit = () => {
    const words = [...new Set(ctx.topics.map((x) => x.name))].slice(0, 6);
    return msg(t('I found nothing about "{q}" in this course’s material.', { q }) + (words.length ? '\n\n' + t('Try one of the course topics: {list}.', { list: words.join(', ') }) : ''));
  };

  switch (mode) {
    case 'simple': {
      if (!hits.length) return noHit();
      const lines = bestSentences(hits[0].p, q, 2);
      return msg(
        `${t('Here is what your material says:')}\n\n> ${lines.join(' ')}\n\n${t('Feynman check: explain {c} in two sentences, as if to someone who has never studied it. Avoid jargon. Then compare with the passage above.', { c: concept })}`,
        { sources: [toRef(hits[0].p)] },
      );
    }
    case 'depth': {
      if (!hits.length) return noHit();
      const defs = ctx.materials.flatMap((m) => m.generated?.definitions || []).filter((d) => overlap(q, d.term + ' ' + d.definition) > 0).slice(0, 3);
      let c = `${t('The most relevant passages in your material:')}\n\n` + hits.map((h, i) => `**[${i + 1}] ${h.p.title}**\n> ${bestSentences(h.p, q, 3).join(' ')}`).join('\n\n');
      if (defs.length) c += `\n\n**${t('Related definitions')}**\n` + defs.map((d) => `- **${d.term}**: ${d.definition}`).join('\n');
      const related = ctx.topics.filter((tp) => hits.some((h) => h.p.text.toLowerCase().includes(tp.name.toLowerCase())) && tp.name !== concept).slice(0, 4);
      if (related.length) c += `\n\n${t('Connected topics:')} ${related.map((r) => r.name).join(', ')}.`;
      c += `\n\n${t('Elaboration: for each passage, ask yourself why it is true and how it connects to what you already know.')}`;
      return msg(c, { sources: hits.map((h) => toRef(h.p)) });
    }
    case 'example': {
      const ex = findExamples(passages, q);
      if (ex.length) {
        return msg(`${t('Examples from your material:')}\n\n` + ex.map((e) => `> ${e}`).join('\n\n') + `\n\n${t('Now make your own example, different from these. A good example changes one detail and still works.')}`,
          { sources: hits.slice(0, 2).map((h) => toRef(h.p)) });
      }
      if (!hits.length) return noHit();
      return msg(`${t('Your material has no worked example for this. Here is the core idea:')}\n\n> ${bestSentences(hits[0].p, q, 2).join(' ')}\n\n${t('Try to build an example yourself: pick a real situation, name the variables, and say what happens. Then ask for an explanation in depth to check it.')}`,
        { sources: [toRef(hits[0].p)] });
    }
    case 'test': {
      const pool = [
        ...ctx.cards.map((c) => ({ q: c.front, a: c.back })),
        ...ctx.questions.filter((x) => x.type === 'open').map((x) => ({ q: x.prompt, a: x.modelAnswer || '' })),
        ...ctx.questions.filter((x) => x.type === 'mcq' && x.options && x.answerIndex != null).map((x) => ({ q: x.prompt, a: `${x.options![x.answerIndex!]}. ${x.explanation}` })),
      ].filter((x) => x.a);
      if (!pool.length) return msg(t('There are no flashcards or questions in this course yet. Generate some from your material first.'));
      const generic = !q || /^(next|another|again|nästa|en till|igen)$/i.test(q);
      const ranked = generic ? pool.map((x) => ({ x, s: Math.random() })) : pool.map((x) => ({ x, s: overlap(q, x.q + ' ' + x.a) + Math.random() * 0.3 }));
      const pick = ranked.sort((a, b) => b.s - a.s)[0].x;
      return msg(`${t('Answer in your own words, without looking at your notes:')}\n\n**${pick.q}**`, {
        pending: { kind: 'test', answer: pick.a, keywords: [...new Set(contentTokens(pick.a))].slice(0, 8) },
      });
    }
    case 'socratic': {
      return msg(t('Let us reason it through together. I will not give you the answer. To start: what do you already know about {c}? Write it in your own words, even if you are unsure.', { c: concept }), {
        pending: { kind: 'socratic', step: 0, concept },
        sources: [],
      });
    }
    case 'exam': {
      const opens = ctx.questions.filter((x) => x.type === 'open' && x.modelAnswer);
      const generic = !q || /^(next|another|nästa|en till)$/i.test(q);
      let pick = opens.length ? (generic ? opens[Math.floor(Math.random() * opens.length)] : opens.map((x) => ({ x, s: overlap(q, x.prompt + ' ' + x.modelAnswer) })).sort((a, b) => b.s - a.s)[0].x) : null;
      if (!pick || (!generic && overlap(q, pick.prompt + ' ' + pick.modelAnswer) === 0)) {
        if (!hits.length) return opens.length ? msg(t('No exam question matches that. Say "next" for a random one.')) : noHit();
        const ans = bestSentences(hits[0].p, q, 4).join(' ');
        pick = { id: '', courseId: '', type: 'open', difficulty: 2, prompt: t('Explain {c} and why it matters. Use the course’s terminology.', { c: concept }), modelAnswer: ans, keywords: [...new Set(contentTokens(ans))].slice(0, 8), explanation: '', source: 'generated', createdAt: 0 };
      }
      return msg(`${t('Exam question. Give yourself about 8 minutes and write a full answer: definition, explanation, an example and a conclusion.')}\n\n**${pick.prompt}**`, {
        pending: { kind: 'exam', answer: pick.modelAnswer, keywords: pick.keywords || [...new Set(contentTokens(pick.modelAnswer || ''))].slice(0, 8) },
      });
    }
  }
}
