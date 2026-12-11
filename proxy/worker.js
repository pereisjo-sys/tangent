/**
 * Tangent AI proxy — a Cloudflare Worker that keeps the API key on the server.
 *
 * The browser sends { task, ... } to this Worker. The Worker adds the secret key,
 * calls the Anthropic Messages API and returns plain JSON. The key is stored as a
 * Worker secret (wrangler secret put ANTHROPIC_API_KEY) and never reaches the browser.
 *
 * Environment:
 *   ANTHROPIC_API_KEY  (secret, required)
 *   ALLOWED_ORIGIN     comma-separated origins allowed to call the proxy, e.g. https://you.github.io
 *   MODEL              optional model id (default below)
 */

const DEFAULT_MODEL = 'claude-sonnet-4-5';
const MAX_BODY = 200_000; // bytes
const hits = new Map(); // best-effort per-instance rate limit

const LANG = { en: 'English', sv: 'Swedish' };

function cors(origin, env) {
  const allowed = (env.ALLOWED_ORIGIN || '').split(',').map((s) => s.trim()).filter(Boolean);
  const ok = allowed.length === 0 ? false : allowed.includes('*') || allowed.includes(origin);
  return {
    'Access-Control-Allow-Origin': ok ? origin : allowed[0] || 'null',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
    ok,
  };
}

const json = (data, status, headers) => {
  const { ok: _ok, ...h } = headers;
  return new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json', ...h } });
};

async function claude(env, system, messages, maxTokens = 1500) {
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'x-api-key': env.ANTHROPIC_API_KEY,
      'anthropic-version': '2023-06-01',
      'content-type': 'application/json',
    },
    body: JSON.stringify({ model: env.MODEL || DEFAULT_MODEL, max_tokens: maxTokens, system, messages }),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Upstream error ${res.status}: ${text.slice(0, 200)}`);
  }
  const data = await res.json();
  return (data.content || []).filter((c) => c.type === 'text').map((c) => c.text).join('\n').trim();
}

function parseJson(text) {
  const m = text.match(/\{[\s\S]*\}/);
  if (!m) throw new Error('Model did not return JSON');
  return JSON.parse(m[0]);
}

const MODE_GUIDE = {
  simple: 'Explain the concept in plain language in at most 120 words, then ask the student to explain it back in their own words (Feynman check).',
  depth: 'Give a thorough, structured explanation: definition, mechanism, connections to related concepts, common misconceptions. Close with one question that makes the student elaborate.',
  example: 'Give one or two concrete worked examples, then ask the student to construct their own example.',
  test: 'Do not explain. Ask the student one question at a time about the topic. When they answer, evaluate it against the sources, say what was right and what was missing, then ask the next question.',
  socratic: 'Never give the answer directly. Ask one guiding question at a time that leads the student to reason it out. Build on what they said. Only summarise after they have reasoned through it.',
  exam: 'Act as an examiner. Pose one exam-style question. After the student answers, give an estimated mark out of 10 with brief justification and a model answer outline. State clearly that the mark is an estimate.',
};

async function tutor(env, body) {
  const ctx = (body.context || []).slice(0, 6).map((c) => `[${c.n}] ${c.title}\n${String(c.text).slice(0, 1500)}`).join('\n\n');
  const system = `You are Tangent, a study tutor for the university course "${String(body.course || '').slice(0, 120)}".
Respond in ${LANG[body.lang] || 'English'}.
Teaching mode: ${MODE_GUIDE[body.mode] || MODE_GUIDE.simple}
Ground your answer in the numbered SOURCES from the student's own material. Cite them inline as [1], [2].
If you add anything that is not in the sources, put it in a separate paragraph that starts with "**General knowledge:**" so the student can tell the difference.
If the sources do not cover the question, say so honestly.
Encourage active learning. Keep formatting simple: short paragraphs, **bold** for key terms, "- " for lists, "> " for quotes.

SOURCES:
${ctx || '(no sources found for this question)'}`;
  const messages = (body.messages || []).slice(-12).map((m) => ({ role: m.role === 'assistant' ? 'assistant' : 'user', content: String(m.content).slice(0, 4000) }));
  if (!messages.length || messages[messages.length - 1].role !== 'user') throw new Error('Last message must be from the user');
  const text = await claude(env, system, messages, 1200);
  const sources = [...new Set([...text.matchAll(/\[(\d)\]/g)].map((m) => Number(m[1])))];
  return { text, sources };
}

async function generate(env, body) {
  const system = `You turn a student's study material into study aids. Respond in ${LANG[body.lang] || 'English'}.
Return ONLY JSON with this shape:
{"summary":[{"heading":"...","points":["..."]}],"concepts":["..."],"definitions":[{"term":"...","definition":"...","excerpt":"exact sentence from the text"}],"general":["..."]}
Rules: summary points and definitions must come from the material. "excerpt" must be copied verbatim from the material.
Put any helpful context that is NOT in the material into "general" (max 3 items). 3–8 summary sections, up to 15 concepts, up to 20 definitions.`;
  const text = await claude(env, system, [{ role: 'user', content: `Title: ${String(body.title || '').slice(0, 200)}\n\n${String(body.text || '').slice(0, 60000)}` }], 4000);
  return parseJson(text);
}

async function grade(env, body) {
  const system = `You estimate how well a student's answer matches a model answer. Respond in ${LANG[body.lang] || 'English'}.
Return ONLY JSON: {"score": number between 0 and 1, "feedback": "two or three sentences: what was right, what was missing"}.
Be fair: reward correct reasoning in different words. This is an estimate, not an official grade.`;
  const user = `Question: ${String(body.question).slice(0, 2000)}\n\nModel answer: ${String(body.model).slice(0, 4000)}\n\nStudent answer: ${String(body.answer).slice(0, 6000)}`;
  return parseJson(await claude(env, system, [{ role: 'user', content: user }], 500));
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin') || '';
    const h = cors(origin, env);
    if (request.method === 'OPTIONS') return new Response(null, { status: h.ok ? 204 : 403, headers: (({ ok, ...x }) => x)(h) });
    if (request.method !== 'POST') return json({ error: 'Use POST.' }, 405, h);
    if (!h.ok) return json({ error: 'This origin is not allowed. Set ALLOWED_ORIGIN on the proxy.' }, 403, h);
    if (!env.ANTHROPIC_API_KEY) return json({ error: 'The proxy has no API key configured.' }, 500, h);

    const ip = request.headers.get('CF-Connecting-IP') || 'anon';
    const now = Date.now();
    const recent = (hits.get(ip) || []).filter((t) => now - t < 60_000);
    if (recent.length >= 30) return json({ error: 'Too many requests. Wait a minute and try again.' }, 429, h);
    recent.push(now);
    hits.set(ip, recent);

    const raw = await request.text();
    if (raw.length > MAX_BODY) return json({ error: 'Request too large.' }, 413, h);
    let body;
    try { body = JSON.parse(raw); } catch { return json({ error: 'Invalid JSON.' }, 400, h); }

    try {
      switch (body.task) {
        case 'ping': return json({ ok: true, model: env.MODEL || DEFAULT_MODEL }, 200, h);
        case 'tutor': return json(await tutor(env, body), 200, h);
        case 'generate': return json(await generate(env, body), 200, h);
        case 'grade': return json(await grade(env, body), 200, h);
        default: return json({ error: 'Unknown task.' }, 400, h);
      }
    } catch (e) {
      return json({ error: String(e.message || e).slice(0, 300) }, 502, h);
    }
  },
};
