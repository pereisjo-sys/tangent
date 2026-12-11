import type { Concept, Definition, GeneratedContent, Question, SummarySection, Card } from './types';
import { contentTokens, normalize, sectionsOf, sentences, stem, STOP, tokens } from './text';
import { newSrs } from './srs';
import { shuffle, uid, truncate } from './util';

/**
 * Rule-based study material generator. It never invents content: every summary point,
 * definition, card and question is built from sentences in the student's own text.
 * The UI labels this output as "extracted from your material", not as AI.
 */

const DEF_PATTERNS: RegExp[] = [
  // "Opportunity cost is the value of the next best alternative ..."
  /^(?:(?:the|a|an)\s+)?([\p{L}][\p{L}\p{N}'’ -]{1,60}?)\s+(?:is|are)\s+(?:defined as|called|known as\s+)?((?:the|a|an|when|how|any|one|those|that)\b.+)$/iu,
  /^(?:(?:the|a|an)\s+)?([\p{L}][\p{L}\p{N}'’ -]{1,60}?)\s+(?:refers to|means|describes|denotes|measures|is defined as)\s+(.+)$/iu,
  // Swedish: "Alternativkostnad är värdet av ..."
  /^([\p{L}][\p{L}\p{N}'’ -]{1,60}?)\s+(?:är|avser|innebär|betyder|definieras som|beskriver|mäter)\s+(.+)$/iu,
  // "Term: definition" or "Term – definition"
  /^([\p{L}][\p{L}\p{N}'’ -]{1,50}?)\s*[:–—]\s+(.{20,})$/u,
];

function cleanTerm(t: string) {
  return t.replace(/^(the|a|an|en|ett)\s+/i, '').replace(/\s+/g, ' ').trim();
}

function plausibleTerm(t: string) {
  const w = t.split(' ');
  if (w.length > 6 || t.length < 3) return false;
  if (STOP.has(w[0].toLowerCase()) && w.length === 1) return false;
  if (/^(this|it|they|these|those|that|there|which|det|den|de|detta|här|som|we|you|i|at|in|on|for|when|if|because|as|so|but|and|or|with|by|from|to|of|after|before|while|vid|när|om|för|men|och|eller|med|av|till|från)$/i.test(w[0])) return false;
  if (/^(there|it|this|that|here|det|här|som)$/i.test(w[w.length - 1])) return false;
  if (/\d{3,}/.test(t)) return false;
  return true;
}

export function extractDefinitions(text: string, max = 40): Definition[] {
  const out: Definition[] = [];
  const seen = new Set<string>();
  const lines = normalize(text).split('\n').map((l) => l.trim()).filter(Boolean);
  const candidates = [...lines.filter((l) => /[:–—]/.test(l) && l.length < 400), ...sentences(text)];
  for (const s of candidates) {
    const src = s.replace(/^[-•*\d.)\s]+/, '');
    for (const re of DEF_PATTERNS) {
      const m = src.match(re);
      if (!m) continue;
      const term = cleanTerm(m[1]);
      let def = m[2].trim().replace(/\s+/g, ' ');
      if (!plausibleTerm(term) || def.length < 15) continue;
      def = def.charAt(0).toUpperCase() + def.slice(1);
      if (!/[.!?]$/.test(def)) def += '.';
      const key = term.toLowerCase();
      if (seen.has(key)) break;
      seen.add(key);
      out.push({ term: term.charAt(0).toUpperCase() + term.slice(1), definition: truncate(def, 320), excerpt: truncate(src, 400) });
      break;
    }
    if (out.length >= max) break;
  }
  return out;
}

export function extractConcepts(text: string, max = 18, defs: Definition[] = []): Concept[] {
  const toks = tokens(normalize(text));
  const counts = new Map<string, { n: number; form: string }>();
  const add = (k: string, form: string, w = 1) => {
    const c = counts.get(k);
    if (c) c.n += w;
    else counts.set(k, { n: w, form });
  };
  for (let i = 0; i < toks.length; i++) {
    for (let len = 1; len <= 3; len++) {
      const gram = toks.slice(i, i + len);
      if (gram.length < len) break;
      if (STOP.has(gram[0]) || STOP.has(gram[gram.length - 1])) continue;
      if (gram.some((g) => g.length < 3 || /^\d+$/.test(g))) continue;
      if (len > 1 && gram.slice(1, -1).some((g) => /^(is|are|was|were|be|been|has|have|är|var|har|and|och|or|eller|the|an|that|which|who|som|den|det)$/.test(g))) continue;
      if (len > 1 && new Set(gram.map(stem)).size < len) continue;
      const key = gram.map(stem).join(' ');
      add(key, gram.join(' '), len === 1 ? 0.55 : len * 1.4);
    }
  }
  defs.forEach((d) => add(tokens(d.term).map(stem).join(' '), d.term.toLowerCase(), 6));
  const total = Math.max(1, toks.length);
  const ranked = [...counts.entries()]
    .filter(([k, v]) => v.n >= (k.includes(' ') ? 2 : 3))
    .map(([k, v]) => ({ k, term: v.form, score: v.n / Math.sqrt(total) }))
    .sort((a, b) => b.score - a.score);
  const picked: { k: string; term: string; score: number }[] = [];
  for (const r of ranked) {
    // Skip a term contained in a phrase already picked (or vice versa) to avoid near-duplicates.
    if (picked.some((p) => p.k.includes(r.k) || r.k.includes(p.k))) continue;
    picked.push(r);
    if (picked.length >= max) break;
  }
  const top = picked[0]?.score || 1;
  return picked.map((p) => ({ term: p.term.charAt(0).toUpperCase() + p.term.slice(1), score: Math.round((p.score / top) * 100) / 100 }));
}

function scoreSentences(sents: string[], concepts: Concept[]) {
  const weight = new Map<string, number>();
  concepts.forEach((c) => tokens(c.term).forEach((t) => weight.set(stem(t), Math.max(weight.get(stem(t)) || 0, c.score))));
  return sents.map((s, i) => {
    const ct = contentTokens(s).map(stem);
    const hit = ct.reduce((a, t) => a + (weight.get(t) || 0), 0);
    const cue = /\b(important|key|main|therefore|in summary|because|leads to|results in|viktig|därför|leder till|sammanfattningsvis)\b/i.test(s) ? 0.6 : 0;
    const len = s.length > 280 ? -0.5 : 0;
    return { s, i, score: hit / Math.sqrt(Math.max(4, ct.length)) + cue + len + (i === 0 ? 0.3 : 0) };
  });
}

export function summarize(text: string, concepts: Concept[], perSection = 3, maxPoints = 12): SummarySection[] {
  const secs = sectionsOf(text);
  const useSections = secs.length >= 2 && secs.length <= 14;
  if (useSections) {
    const out: SummarySection[] = [];
    let budget = maxPoints;
    for (const sec of secs) {
      const sents = sentences(sec.text);
      if (!sents.length) continue;
      const n = Math.min(perSection, Math.max(1, Math.ceil(sents.length / 4)), budget);
      const top = scoreSentences(sents, concepts).sort((a, b) => b.score - a.score).slice(0, n).sort((a, b) => a.i - b.i);
      out.push({ heading: sec.heading, points: top.map((x) => x.s) });
      budget -= n;
      if (budget <= 0) break;
    }
    if (out.length) return out;
  }
  const sents = sentences(text);
  const n = Math.min(maxPoints, Math.max(3, Math.round(sents.length / 5)));
  const top = scoreSentences(sents, concepts).sort((a, b) => b.score - a.score).slice(0, n).sort((a, b) => a.i - b.i);
  return [{ points: top.map((x) => x.s) }];
}

export function generateContent(text: string): GeneratedContent {
  const definitions = extractDefinitions(text);
  const concepts = extractConcepts(text, 18, definitions);
  const summary = summarize(text, concepts);
  return { engine: 'local', createdAt: Date.now(), summary, concepts, definitions };
}

/** Flashcards from definitions (term → definition), plus cloze cards from key sentences. */
export function cardsFrom(
  g: GeneratedContent,
  text: string,
  base: { courseId: string; topicId?: string; materialId?: string },
  lang: 'en' | 'sv',
): Card[] {
  const now = Date.now();
  const q = (term: string) => (lang === 'sv' ? `Vad är ${term.toLowerCase()}?` : `What is ${term.toLowerCase()}?`);
  const cards: Card[] = g.definitions.map((d) => ({
    id: uid(), ...base, front: q(d.term), back: d.definition, source: g.engine === 'ai' ? 'ai' : 'generated', createdAt: now, srs: newSrs(),
  }));
  const used = new Set(g.definitions.map((d) => d.term.toLowerCase()));
  const sents = sentences(text);
  for (const c of g.concepts) {
    if (cards.length >= 30) break;
    if (used.has(c.term.toLowerCase()) || c.term.split(' ').length > 3 || (c.term.split(' ').length === 1 && c.score < 0.5)) continue;
    const re = new RegExp(`\\b${c.term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');
    const s = sents.find((x) => re.test(x) && x.length < 260);
    if (!s) continue;
    used.add(c.term.toLowerCase());
    cards.push({
      id: uid(), ...base, front: s.replace(re, '_____'), back: c.term, source: 'generated', createdAt: now, srs: newSrs(),
    });
  }
  return cards;
}

export function questionsFrom(
  g: GeneratedContent,
  text: string,
  base: { courseId: string; topicId?: string; materialId?: string },
  lang: 'en' | 'sv',
): Question[] {
  const now = Date.now();
  const out: Question[] = [];
  const defs = g.definitions;
  const sv = lang === 'sv';
  // Multiple choice: "Which term matches this definition?" with other terms from the same text as distractors.
  if (defs.length >= 4) {
    defs.slice(0, 15).forEach((d, i) => {
      const others = shuffle(defs.filter((_, j) => j !== i)).slice(0, 3).map((x) => x.term);
      const options = shuffle([d.term, ...others]);
      out.push({
        id: uid(), ...base, type: 'mcq', difficulty: 1, createdAt: now, source: 'generated',
        prompt: (sv ? 'Vilket begrepp beskrivs här? ' : 'Which term is described here? ') + `“${d.definition}”`,
        options, answerIndex: options.indexOf(d.term),
        explanation: (sv ? 'Från ditt material: ' : 'From your material: ') + `“${d.excerpt}”`,
      });
    });
  }
  // Cloze multiple choice from key sentences, distractors drawn from other key concepts.
  const sents = sentences(text);
  const concepts = g.concepts.filter((c) => c.term.split(' ').length <= 3);
  if (concepts.length >= 4) {
    for (const c of concepts.slice(0, 10)) {
      const re = new RegExp(`\\b${c.term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');
      const s = sents.find((x) => re.test(x) && x.length < 280 && x.length > 50);
      if (!s) continue;
      const others = shuffle(concepts.filter((x) => x.term !== c.term)).slice(0, 3).map((x) => x.term);
      const options = shuffle([c.term, ...others]);
      out.push({
        id: uid(), ...base, type: 'mcq', difficulty: 2, createdAt: now, source: 'generated',
        prompt: (sv ? 'Fyll i luckan: ' : 'Fill in the blank: ') + s.replace(re, '_____'),
        options, answerIndex: options.indexOf(c.term),
        explanation: (sv ? 'Originalmeningen: ' : 'The original sentence: ') + `“${s}”`,
      });
    }
  }
  // Open-ended questions with a model answer built from the material and keywords for estimated grading.
  defs.slice(0, 5).forEach((d) => {
    const related = sents.filter((s) => s.toLowerCase().includes(d.term.toLowerCase()) && s !== d.excerpt).slice(0, 2);
    const model = [d.definition, ...related].join(' ');
    out.push({
      id: uid(), ...base, type: 'open', difficulty: 2, createdAt: now, source: 'generated',
      prompt: sv ? `Förklara ${d.term.toLowerCase()} med egna ord och ge ett exempel.` : `Explain ${d.term.toLowerCase()} in your own words and give an example.`,
      modelAnswer: model,
      keywords: [...new Set(contentTokens(model))].slice(0, 8),
      explanation: sv ? 'Modellsvaret bygger på meningar ur ditt material.' : 'The model answer is assembled from sentences in your material.',
    });
  });
  if (defs.length >= 2) {
    const [a, b] = defs;
    const model = `${a.term}: ${a.definition} ${b.term}: ${b.definition}`;
    out.push({
      id: uid(), ...base, type: 'open', difficulty: 3, createdAt: now, source: 'generated',
      prompt: sv ? `Jämför ${a.term.toLowerCase()} och ${b.term.toLowerCase()}. Hur hänger de ihop?` : `Compare ${a.term.toLowerCase()} and ${b.term.toLowerCase()}. How are they related?`,
      modelAnswer: model, keywords: [...new Set(contentTokens(model))].slice(0, 10),
      explanation: sv ? 'Jämför definitionerna i ditt material.' : 'Compare the definitions in your material.',
    });
  }
  return out;
}

/**
 * Keyword overlap estimate for open answers, 0–1. It rewards covering the key terms of the
 * model answer and is clearly shown to students as an estimate, not a grade.
 */
export function estimateOpenAnswer(answer: string, keywords: string[], model = ''): number {
  const ans = new Set(contentTokens(answer).map(stem));
  if (ans.size === 0) return 0;
  const keys = [...new Set((keywords.length ? keywords : contentTokens(model)).map(stem))].filter(Boolean);
  if (!keys.length) return 0;
  const hit = keys.filter((k) => ans.has(k)).length / keys.length;
  const lengthFactor = Math.min(1, ans.size / Math.max(6, keys.length * 1.2));
  return Math.round(Math.min(1, hit * 0.8 + lengthFactor * 0.2) * 100) / 100;
}
