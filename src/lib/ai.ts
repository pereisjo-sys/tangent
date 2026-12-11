import type { AiSettings, ChatMessage, GeneratedContent, Lang, SourceRef, TutorMode } from './types';

/**
 * Client for the optional AI proxy (see /proxy/worker.js).
 * The browser never sees an API key: it only knows the URL of the student's own proxy,
 * and the proxy adds the key server-side. When AI is off, every feature uses the local fallback.
 */

export class AiError extends Error {
  constructor(message: string, public code: 'disabled' | 'network' | 'http' | 'timeout' | 'format') {
    super(message);
  }
}

export const aiReady = (s: AiSettings) => s.enabled && /^https:\/\/\S+$/.test(s.endpoint.trim());

async function call<T>(s: AiSettings, body: unknown, timeoutMs = 45000): Promise<T> {
  if (!aiReady(s)) throw new AiError('AI is turned off', 'disabled');
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  let res: Response;
  try {
    res = await fetch(s.endpoint.trim(), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: ctrl.signal,
    });
  } catch (e) {
    throw new AiError((e as Error).name === 'AbortError' ? 'The AI service took too long to answer.' : 'Could not reach the AI service.', (e as Error).name === 'AbortError' ? 'timeout' : 'network');
  } finally {
    clearTimeout(timer);
  }
  if (!res.ok) {
    let msg = `The AI service answered with status ${res.status}.`;
    try { const j = await res.json(); if (j.error) msg = String(j.error); } catch { /* ignore */ }
    throw new AiError(msg, 'http');
  }
  try {
    return (await res.json()) as T;
  } catch {
    throw new AiError('The AI service returned an unreadable answer.', 'format');
  }
}

export async function testConnection(s: AiSettings) {
  return call<{ ok: boolean; model?: string }>(s, { task: 'ping' }, 15000);
}

export interface TutorReply { text: string; sources: number[] }

export async function tutorReply(s: AiSettings, args: { mode: TutorMode; lang: Lang; course: string; history: ChatMessage[]; context: SourceRef[] }) {
  return call<TutorReply>(s, {
    task: 'tutor',
    mode: args.mode,
    lang: args.lang,
    course: args.course,
    messages: args.history.slice(-12).map((m) => ({ role: m.role, content: m.content })),
    context: args.context.map((c, i) => ({ n: i + 1, title: c.title, text: c.excerpt })),
  });
}

export async function aiGenerate(s: AiSettings, args: { lang: Lang; title: string; text: string }): Promise<GeneratedContent> {
  const r = await call<{ summary: { heading?: string; points: string[] }[]; concepts: string[]; definitions: { term: string; definition: string; excerpt: string }[]; general?: string[] }>(
    s,
    { task: 'generate', lang: args.lang, title: args.title, text: args.text.slice(0, 60000) },
    90000,
  );
  if (!r || !Array.isArray(r.summary) || !Array.isArray(r.definitions)) throw new AiError('The AI service returned an unexpected format.', 'format');
  return {
    engine: 'ai',
    createdAt: Date.now(),
    summary: r.summary,
    concepts: (r.concepts || []).map((term, i, a) => ({ term, score: 1 - i / Math.max(1, a.length) })),
    definitions: r.definitions,
    generalNotes: r.general || [],
  };
}

export async function aiGrade(s: AiSettings, args: { lang: Lang; question: string; model: string; answer: string }) {
  return call<{ score: number; feedback: string }>(s, { task: 'grade', ...args }, 30000);
}
