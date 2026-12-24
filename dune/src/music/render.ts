// 악보를 소리로 굽는다. 게임에는 들어가지 않고 `npm run music`만 쓴다.
import { Band } from './band';
import type { Cue } from './cues';

/** 곡이 끝난 뒤 울림이 남는 시간 (초) */
export const TAIL = 5.5;
const PART = 8;
/** 곡을 짧은 토막으로 나눠 동시에 연주한 뒤 겹쳐 더한다. [왼쪽, 오른쪽], 긴장할 때만 들리는 층이 있으면 두 줄을 더 돌려준다 */
export async function render(cue: Cue, rate: number, lanes = 6): Promise<Float32Array[]> {
  const total = Math.ceil((cue.len + TAIL) * rate), out = Array.from({ length: cue.notes.some((n) => n.s) ? 4 : 2 }, () => new Float32Array(total));
  // 울리는 악기가 많을수록 느려지므로 긴 음은 시간으로, 짧은 음은 개수로 나눈다
  const parts: { at: number; notes: typeof cue.notes }[] = [];
  for (const layer of [undefined, 1]) for (const long of [true, false]) {
    let part: typeof cue.notes = [];
    for (const n of cue.notes) if (n.s === layer && n.d > 4 === long) { if (part.length && (part.length >= 40 || n.t - part[0].t > PART)) part = []; if (!part.length) parts.push({ at: layer ? 2 : 0, notes: part }); part.push(n); }
  }
  const jobs = parts.map(({ at, notes }) => async () => {
    const t0 = Math.max(0, Math.min(...notes.map((n) => n.t)) - 0.02), first = Math.floor(t0 * rate), last = Math.min(total, Math.ceil((Math.max(...notes.map((n) => n.t + n.d)) + 6.5) * rate)), c = new OfflineAudioContext(2, last - first, rate);
    const b = new Band(c, c.destination, 7 + notes.length + first % 9973); for (const n of notes) b.play({ ...n, t: n.t - first / rate });
    const got = await c.startRendering(); for (let k = 0; k < 2; k++) { const d = got.getChannelData(k), o = out[at + k]; for (let i = 0; i < d.length; i++) o[first + i] += d[i]; }
  });
  await Promise.all(Array.from({ length: lanes }, async () => { for (let j; (j = jobs.shift()); ) await j(); })); return out;
}
