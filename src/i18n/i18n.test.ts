import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { sv } from './sv';

const files = (dir: string): string[] => readdirSync(dir).flatMap((f) => {
  const p = join(dir, f);
  return statSync(p).isDirectory() ? files(p) : /\.tsx?$/.test(f) && !f.endsWith('.test.ts') && f !== 'sv.ts' ? [p] : [];
});

describe('Swedish translation', () => {
  it('covers every UI string and keeps placeholders', () => {
    const keys = new Set<string>();
    files('src').forEach((f) => {
      for (const m of readFileSync(f, 'utf8').matchAll(/\bt\(\s*'((?:[^'\\]|\\.)*)'/g)) keys.add(m[1].replace(/\\'/g, "'"));
    });
    const missing = [...keys].filter((k) => !(k in sv));
    expect(missing).toEqual([]);
    const ph = (s: string) => (s.match(/\{\w+\}/g) || []).sort().join();
    expect([...keys].filter((k) => ph(k) !== ph(sv[k]))).toEqual([]);
  });
});
