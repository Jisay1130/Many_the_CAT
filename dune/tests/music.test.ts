import { describe, expect, it } from 'vitest';
import { T, cueOf, type Mood } from '../src/music/cues';
import tunes from '../src/music/tunes.json';

const ALL = Object.keys(tunes) as Mood[], files = Object.keys(import.meta.glob('../src/music/baked/*.m4a'));
describe('음악', () => {
  it('구운 파일과 되풀이할 자리가 악보와 맞는다 (다르면 npm run music)', () => {
    for (const m of ALL) {
      const { len, from, start, notes } = cueOf(m), name = m === 'finale' ? 'theme' : m;
      expect(tunes[m]).toEqual({ len, from, start }); expect(files.some((f) => f.endsWith(`/${name}.m4a`)), name).toBe(true); expect(files.some((f) => f.endsWith(`/${name}-tense.m4a`)), `${name} 긴장`).toBe(notes.some((n) => n.s));
    }
  });
  it('곡이 되풀이할 자리를 넘어서 새 음을 시작하지 않는다', () => { for (const m of ALL) { const c = cueOf(m); for (const n of c.notes) { expect(n.t, `${m} ${n.i}`).toBeLessThan(c.len); expect(n.t + n.d, `${m} ${n.i}`).toBeLessThan(c.len + 2); expect(n.v).toBeGreaterThan(0); } } });
  it('가락과 화음은 곡의 음계 안에 있다', () => {
    const scale = (root: number, steps: number[]) => new Set(steps.map((s) => (root + s) % 12)), hijaz = [0, 1, 4, 5, 7, 8, 10], major = [0, 2, 4, 5, 7, 9, 11];
    for (const m of ALL) { const ok = m === 'arena' ? scale(0, hijaz) : m === 'lullaby' ? scale(2, major) : scale(2, hijaz); for (const n of cueOf(m).notes) if (n.i !== 'tom') for (const p of n.n) expect(ok.has(p % 12), `${m} ${n.i} ${p}`).toBe(true); }
  });
  it('매니의 주제는 한 줄에 여덟 박이고 대부분의 곡에 나온다', () => {
    for (const q of T) expect(q.reduce((a, b) => a + b[1], 0)).toBe(8);
    const shape = T.map((q) => q.map(([p]) => p - q[0][0]).join()); for (const m of ALL.filter((q) => q !== 'lullaby')) expect(cueOf(m).notes.some((n) => n.b && shape.includes(n.n.map((p) => p - n.n[0]).join())), m).toBe(true);
  });
});
