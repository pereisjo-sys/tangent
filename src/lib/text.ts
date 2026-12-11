// Text utilities shared by the local generator and the offline tutor (English + Swedish).

const EN = `a about above after again against all also am an and any are as at be because been before being below between both but by can could did do does doing down during each few for from further had has have having he her here hers herself him himself his how i if in into is it its itself just let me more most my myself no nor not now of off on once only or other our ours out over own same she should so some such than that the their theirs them themselves then there these they this those through to too under until up very was we were what when where which while who whom why will with would you your yours yourself yourselves one two may might must shall also often thus therefore however e.g i.e etc used use uses using called given each many much new well way per via within without`;
const SV = `och i att det som en på är av för med till den har de inte om ett han men var jag sig från vi så kan man när år säger hon under också efter eller nu sin där vid mot ska skulle kommer ut får finns vara hade alla andra mycket än här då sedan över bara in blir upp även vad få två vill ha många hur mer går sätt kunde dessa denna detta deras dess hans hennes vilka vilket vilken samt genom utan inom mellan både varje bland`;
export const STOP = new Set((EN + ' ' + SV).split(/\s+/));

export function normalize(s: string) {
  return s
    .replace(/­/g, '')
    .replace(/-\n(\p{Ll})/gu, '$1')
    .replace(/[ \t]+/g, ' ')
    .replace(/\r/g, '');
}

export function tokens(s: string): string[] {
  return (s.toLowerCase().match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu) || []).map((w) => w.replace(/['’]s$/, ''));
}

export const contentTokens = (s: string) => tokens(s).filter((w) => w.length > 2 && !STOP.has(w));

/** Light stemming so "markets" matches "market" and "marknaden" matches "marknad". */
export function stem(w: string) {
  return w
    .replace(/(ies)$/, 'y')
    .replace(/(sses|ches|shes|xes)$/, (m) => m.slice(0, -2))
    .replace(/([^s])s$/, '$1')
    .replace(/(arna|erna|orna|na|en|et|er|ar|or)$/, '')
    .replace(/(ing|ed)$/, '');
}

export function sentences(text: string): string[] {
  const out: string[] = [];
  text
    .split(/\n{2,}|\n(?=[-•*]\s)|\n(?=\d+[.)]\s)/)
    .forEach((block) => {
      const b = block.replace(/\n/g, ' ').trim();
      if (!b) return;
      b.split(/(?<=[.!?])\s+(?=[\p{Lu}\d"“(])/u).forEach((s) => {
        const t = s.replace(/^[-•*]\s+/, '').trim();
        if (t.length >= 25 && t.length <= 600) out.push(t);
      });
    });
  return out;
}

export interface Section { heading?: string; text: string }

/** Splits text on markdown-style headings, ALL CAPS lines or short title lines followed by a blank line. */
export function sectionsOf(text: string): Section[] {
  const lines = normalize(text).split('\n');
  const secs: Section[] = [];
  let cur: Section = { text: '' };
  const isHeading = (l: string, next: string | undefined) => {
    const t = l.trim();
    if (!t) return false;
    if (/^#{1,4}\s+\S/.test(t)) return true;
    if (t.length <= 60 && /^[\p{Lu}\d][\p{Lu}\d\s:&,-]{3,}$/u.test(t)) return true;
    if (t.length <= 70 && /^(\d+(\.\d+)*\.?|Chapter|Kapitel|Lecture|Föreläsning)\s+\S/i.test(t) && !/[.!?]$/.test(t)) return true;
    return t.length <= 50 && !/[.!?,;:]$/.test(t) && (next === undefined || next.trim() === '') && /^\p{Lu}/u.test(t) && t.split(' ').length <= 7;
  };
  lines.forEach((l, i) => {
    if (isHeading(l, lines[i + 1])) {
      if (cur.text.trim() || cur.heading) secs.push(cur);
      cur = { heading: l.replace(/^#+\s*/, '').trim(), text: '' };
    } else cur.text += l + '\n';
  });
  if (cur.text.trim() || cur.heading) secs.push(cur);
  return secs.filter((s) => s.text.trim().length > 0);
}

export function chunks(text: string, size = 700): string[] {
  const paras = normalize(text).split(/\n{2,}/).map((p) => p.replace(/\n/g, ' ').trim()).filter(Boolean);
  const out: string[] = [];
  let cur = '';
  for (const p of paras) {
    if ((cur + ' ' + p).length > size && cur) {
      out.push(cur.trim());
      cur = '';
    }
    if (p.length > size * 1.6) {
      sentences(p).forEach((s) => {
        if ((cur + ' ' + s).length > size && cur) {
          out.push(cur.trim());
          cur = '';
        }
        cur += ' ' + s;
      });
    } else cur += (cur ? '\n' : '') + p;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}
