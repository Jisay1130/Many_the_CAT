// 악보. 「매니의 듄」을 위해 새로 쓴 곡들이다. 영화 음악의 가락은 쓰지 않는다.
//
// 매니의 주제 (T): 숨을 들이쉬듯 다섯째 음까지 뛰어오르고(D→A), 내쉬듯 한 음씩 내려온다. 1장의 숨 세기에서 온 가락이다.
//   사막에서는 피리가 혼자 묻고, 벌레 위에서는 합창과 금관이 외치고, 잠든 밤에는 같은 가락이 장조의 자장가가 된다.
// 음계는 D 프리지안 도미넌트(D E♭ F♯ G A B♭ C). 투기장만 한 음 낮은 C에서 울리다가, 색이 돌아올 때 D로 올라선다.
import { rng, type Inst, type Note } from './band';

export type Mood = 'theme' | 'finale' | 'hush' | 'desert' | 'siege' | 'flight' | 'duel' | 'ride' | 'arena' | 'lullaby' | 'legend' | 'dream' | 'arrival' | 'summon' | 'crown' | 'triumph';
export interface Cue { /** 되풀이하는 끝, 되풀이할 때 돌아가는 곳, 처음 시작하는 곳 (초) */ len: number; from: number; start: number; /** 크게 들리는 곳의 크기 목표 (dB) */ level: number; notes: Note[] }

const D1 = 26, A1 = 33, D2 = 38, Eb2 = 39, G2 = 43, A2 = 45, Bb2 = 46, C3 = 48, D3 = 50, Eb3 = 51, Fs3 = 54, G3 = 55, A3 = 57, Bb3 = 58, C4 = 60, D4 = 62, Eb4 = 63, Fs4 = 66, G4 = 67, A4 = 69, Bb4 = 70, C5 = 72, D5 = 74, Eb5 = 75, G5 = 79, A5 = 81;
type Tune = [number, number][];
/** 매니의 주제. [음, 박] 네 줄, 한 줄에 여덟 박 */
export const T: Tune[] = [
  [[D4, 1.5], [A4, 2.5], [Bb4, 0.5], [A4, 0.5], [G4, 1], [A4, 2]],
  [[A4, 1], [C5, 1], [Bb4, 0.75], [A4, 0.25], [G4, 1], [Fs4, 1.5], [G4, 0.5], [Eb4, 0.5], [D4, 1.5]],
  [[D5, 2], [Eb5, 0.5], [D5, 0.5], [C5, 1], [Bb4, 1], [C5, 0.5], [A4, 2.5]],
  [[G4, 1], [A4, 0.5], [Bb4, 0.5], [A4, 0.75], [G4, 1.25], [Eb4, 1], [D4, 3]],
];
/** 주제에 붙는 화음. 네 박마다 하나 */
const H: [number, number[]][] = [[D2, [D3, A3, D4]], [G2, [D3, G3, Bb3]], [C3 - 12, [Eb3, G3, C4]], [D2, [D3, Fs3, A3]], [Bb2 - 12, [D3, G3, Bb3]], [G2, [D3, G3, Bb3]], [Eb2, [Eb3, G3, Bb3]], [D2, [D3, A3, D4]]];
/** 뿌리음 위의 완전5도. 음계에 없는 자리(B♭, A)에서는 옥타브로 비운다 */
const fifth = (m: number) => m + ([4, 5].includes((m + 7) % 12) ? 12 : 7);
/** 음계의 바로 윗음 */
const next = (m: number) => m + ({ 2: 1, 3: 3, 6: 1, 7: 2, 9: 1, 10: 2, 0: 2 }[m % 12] ?? 1);
const VOW = 'aoaeao';

class Sheet {
  notes: Note[] = []; beat: number; bar: number; private r = rng(11); private s?: 1;
  constructor(bpm: number, readonly beats: number, private key = 0) { this.beat = 60 / bpm; this.bar = this.beat * beats; }
  at(bar: number, beat = 0) { return bar * this.bar + beat * this.beat; }
  /** 긴장했을 때만 들리는 층에 적는다 */
  tense(f: () => void) { this.s = 1; f(); this.s = undefined; }
  add(i: Inst, bar: number, beat: number, beats: number, n: number[], v: number, x?: string, p?: number) { this.notes.push({ i, t: this.at(bar, beat), d: beats * this.beat, n: n.map((m) => m + this.key), v, x, p, s: this.s }); }
  line(i: Inst, bar: number, beat: number, tune: Tune, v: number, x?: string, up = 0, slow = 1) { const b = tune.map((q) => q[1] * slow * this.beat); this.notes.push({ i, t: this.at(bar, beat), d: b.reduce((a, c) => a + c, 0), n: tune.map((q) => q[0] + up + this.key), b, v, x, s: this.s }); }
  /** 북 악보. 글자 하나가 한 칸이고 | 로 마디를 나눈다. v는 처음과 끝의 세기 */
  grid(bar: number, bars: number, pat: string, v: number, v2 = v) {
    const rows = pat.split('|');
    for (let b = 0; b < bars; b++) { const row = rows[b % rows.length]; for (let k = 0; k < row.length; k++) { const c = row[k], g = GRID[c]; if (!g) continue; const u = (v + ((v2 - v) * (b + k / row.length)) / bars) * (0.92 + this.r() * 0.16); this.notes.push({ i: g[0], t: Math.max(0, this.at(bar + b) + (k / row.length) * this.bar + (k ? (this.r() - 0.5) * 0.009 : 0)), d: 0.2, n: g[2] ? [g[2]] : [], v: g[1] * u, p: k % 3 ? 1 : -1, s: this.s }); } }
  }
  /** 되풀이하는 짧은 활. deg: 칸마다의 음 (.은 쉼), 세기는 accent 무늬를 따른다 */
  ostinato(bar: number, bars: number, row: (number | null)[], accent: string, v: number, v2 = v, oct = 0) { for (let b = 0; b < bars; b++) row.forEach((m, k) => { if (m === null) return; const u = v + ((v2 - v) * (b + k / row.length)) / bars, len = this.beats / row.length; this.add('spic', bar + b, k * len, len * 0.9, oct ? [m, m + oct] : [m], u * (accent[k % accent.length] === '>' ? 1 : 0.62), undefined, k % 2 ? 1 : -1); }); }
  cue(bars: number, from: number, level: number, start = 0): Cue { return { len: this.at(bars), from: this.at(from), start, level, notes: this.notes.sort((a, b) => a.t - b.t) }; }
}
const GRID: Record<string, [Inst, number, number?]> = { X: ['taiko', 1], x: ['taiko', 0.55], O: ['tom', 0.9, 88], o: ['tom', 0.5, 88], H: ['tom', 0.75, 128], h: ['tom', 0.4, 128], D: ['dum', 0.9], d: ['dum', 0.5], T: ['tek', 0.6], t: ['tek', 0.3], B: ['boom', 1], b: ['boom', 0.5], M: ['metal', 0.8], m: ['metal', 0.4], L: ['heart', 0.8], C: ['crash', 1], c: ['crash', 0.55], G: ['bell', 1] };

/** 첫 화면. 숨죽인 도입, 독창, 모두가 함께 외치는 절정, 여운 */
function theme(): Sheet {
  const s = new Sheet(63, 4);
  s.add('drone', 0, 0, 28 * 4, [D1, A1], 0.75); s.add('sand', 0, 0, 48, [], 1);
  s.grid(0, 4, 'B...............|................', 0.8); s.add('throat', 1, 0, 7, [D2], 0.6); s.add('whisper', 0, 2, 3, [], 0.5); s.add('scrape', 2, 0, 4, [], 0.4); s.add('strings', 2, 0, 8, [D4, A4], 0.28); s.add('riser', 3, 0, 4, [], 0.28);
  // 홀로 묻는 목소리
  T.forEach((q, k) => { s.line('voice', 4 + k * 2, 0, q, 0.72 + k * 0.05, VOW); H.slice(k * 2, k * 2 + 2).forEach(([b, c], j) => { s.add('strings', 4 + k * 2 + j, 0, 4, [b, b + 12], 0.34 + k * 0.06); if (k > 0) s.add('choir', 4 + k * 2 + j, 0, 3.9, c, 0.2 + k * 0.07, k > 2 ? 'uo' : 'u'); }); });
  s.grid(4, 8, 'B...........x...|............x.x.|b.......x.......|........x...x.xx', 0.5, 0.85); s.ostinato(8, 4, [D3, D3, A2, D3, Eb3, D3, A2, D3, D3, D3, A2, D3, G3, Fs3, Eb3, D3], '>..', 0.12, 0.36); s.add('riser', 11, 0, 4, [], 0.7);
  // 모두 함께
  T.forEach((q, k) => { s.line('brass', 12 + k * 2, 0, q, 0.78, undefined, -12); H.slice(k * 2, k * 2 + 2).forEach(([b, c], j) => { const bar = 12 + k * 2 + j; s.add(j ? 'brass' : 'braam', bar, 0, j ? 4 : 3.6, j ? [b, b + 12] : [b, fifth(b)], j ? 0.62 : 0.7); s.add('strings', bar, 0, 4, [...c, c[0] + 12], 0.6, 'trem'); s.add('choir', bar, 0, 3.9, [b + 12], 0.5, 'o'); }); });
  chorale(s, 12, 0.62); s.line('voice', 16, 0, T[2], 0.62, VOW, 0); s.line('pipes', 18, 0, T[3], 0.6, undefined, 0);
  s.grid(12, 8, 'X.....x.X...x.xx|X.....x.X.xxX.xx|X.....x.X...x.xx|X..x..x.XxxxXxXX', 0.82, 1); s.grid(12, 8, 'B...............|................', 1); s.grid(12, 8, 'h.hhh.hhh.hhH.hh', 0.5, 0.75); s.ostinato(12, 8, [D3, D3, A2, D3, Eb3, D3, A2, D3, D3, D3, A2, D3, G3, Fs3, Eb3, D3], '>..>..>.', 0.42, 0.55, 12);
  // 마지막 네 번의 외침
  [[D2, [A3, D4, Fs4]], [Eb2, [G3, Bb3, Eb4]], [Bb2 - 12, [G3, Bb3, D4]], [D2, [A3, D4, Fs4]]].forEach(([b, c], k) => { s.add('braam', 20 + k, 0, 4, [b as number, (b as number) + 12], 0.85); s.add('choir', 20 + k, 0, 3.9, [...(c as number[]), (c as number[])[0] + 12], 0.72, 'a'); s.add('strings', 20 + k, 0, 4, (c as number[]).map((m) => m + 12), 0.62, 'trem'); });
  s.grid(20, 4, 'X..X..X.X..X..X.|X..X..X.XxXxXXXX', 1); s.grid(20, 4, 'B.......', 1); s.line('voice', 20, 0, [[A4, 1], [D5, 5], [Eb5, 1], [D5, 1], [C5, 1], [Bb4, 1], [A4, 6]], 0.8, 'aaoaea');
  // 여운
  s.grid(24, 4, 'B...............|................|b...............|................', 0.9); s.add('strings', 24, 0, 15, [D3, A3, D4], 0.36); s.add('choir', 24, 0, 14, [D3, A3, D4], 0.26, 'ou'); s.line('reed', 25, 0, T[0], 0.62, undefined, 0); s.add('whisper', 27, 0, 3, [], 0.4);
  return s;
}
/** 합창이 주제를 여러 성부로 부른다. 가락 음마다 화음에서 아래 성부를 고른다 */
function chorale(s: Sheet, bar: number, v: number, slow = 1, up = 0) {
  T.forEach((q, k) => { let at = 0; for (const [m, b] of q) { const c = H[k * 2 + Math.floor(at / 4)][1], under = [...c, ...c.map((n) => n + 12)].filter((n) => n < m - 2).slice(-2); s.add('choir', bar, (k * 8 + at) * slow, b * slow * 0.97, [m + up, ...under.map((n) => n + up)], v * (b < 0.8 ? 0.85 : 1), k % 2 ? 'o' : 'a'); at += b; } });
}

/** 고통의 상자. 심장 소리 위로 두려움이 차고 빠진다 */
function hush(): Sheet {
  const s = new Sheet(50, 4), n = 20;
  s.add('drone', 0, 0, n * 4, [D1], 0.8); s.grid(0, n, 'L.......L.......', 0.55); s.grid(0, n, 'B...............|................|................|................', 0.6);
  for (let b = 0; b < n; b += 4) { s.add('choir', b, 0, 7, [D3, Eb3], 0.2 + b * 0.008, 'u'); s.add('choir', b + 2, 0, 7, [D3, A3], 0.2 + b * 0.008, 'uo'); s.add('scrape', b + 1, 2, 3.5, [], 0.45); s.add('whisper', b + (b % 8 ? 3 : 2), 1, 3.5, [], 0.55); s.add('strings', b + 2, 0, 8, [Eb4 + (b % 8 ? 12 : 0), D5], 0.17 + b * 0.007, 'trem'); }
  s.add('throat', 4, 0, 10, [D2], 0.62); s.add('throat', 12, 0, 10, [D2], 0.7); s.line('voice', 6, 0, [[A4, 2.5], [Bb4, 0.4], [A4, 0.4], [G4, 0.7], [Fs4, 1], [Eb4, 0.6], [D4, 2.6]], 0.5, 'uoaoe'); s.line('voice', 14, 0, T[0], 0.55, 'uaoeao'); s.line('reed', 10, 0, [[D4, 1.5], [Eb4, 0.5], [Fs4, 1.5], [Eb4, 0.5], [D4, 4]], 0.5);
  s.add('brass', 11, 0, 4, [D2, A2], 0.45); s.add('brass', 17, 0, 8, [D2, Eb2 + 12], 0.55); s.add('braam', 19, 0, 3, [D2], 0.42); s.grid(8, 11, '........t.......|............t.t.', 0.7); return s;
}

/** 사막. 피리와 독창이 멀리서 주고받고, 벌레가 다가오면 북과 활이 끼어든다 */
function desert(): Sheet {
  const s = new Sheet(58, 4), n = 24;
  s.add('drone', 0, 0, n * 4, [D1, A1], 0.62); s.add('sand', 0, 0, n * 4, [], 1.3); s.grid(0, n, 'B...............|................|............b...|................', 0.62);
  s.line('reed', 1, 0, T[0], 0.62); s.line('reed', 3, 2, [[G4, 0.5], [Fs4, 0.5], [Eb4, 1], [D4, 3]], 0.55); s.line('voice', 6, 0, T[0], 0.6, 'aoaeao'); s.line('voice', 8, 0, T[1], 0.62, 'aeaoaoe'); s.line('reed', 12, 0, T[2], 0.62); s.line('reed', 14, 0, T[3], 0.6); s.line('voice', 17, 0, [[D5, 3], [Eb5, 0.35], [D5, 0.35], [C5, 0.6], [Bb4, 0.7], [A4, 3]], 0.62, 'aaeoa'); s.line('voice', 20, 0, T[3], 0.55, 'oaeo');
  for (const [b, c, v] of [[4, [D3, A3], 0.26], [6, [D3, G3], 0.3], [8, [C3, G3], 0.32], [10, [D3, A3], 0.34], [12, [Bb2, G3], 0.34], [14, [Eb3, Bb3], 0.34], [16, [D3, A3], 0.38], [18, [G2, D3, Bb3], 0.38], [20, [Eb3, G3], 0.34], [22, [D3, A3], 0.28]] as [number, number[], number][]) { s.add('strings', b, 0, 8, c, v); if (b >= 8 && b < 22) s.add('choir', b, 0, 7.6, c.map((m) => m + (m < D3 ? 12 : 0)), v * 0.6, 'u'); }
  s.add('throat', 10, 2, 7, [D2], 0.5); s.add('throat', 21, 0, 8, [D2], 0.55); s.add('whisper', 5, 0, 3, [], 0.35); s.add('whisper', 16, 1, 3, [], 0.4); s.grid(8, 14, 'D...t.t.d..t....|D..t..t.d...t.t.', 0.45, 0.62);
  s.tense(() => { s.grid(0, n, 'X..x..X.x.X..x..|X..x..X.x.XxX.xx', 0.85); s.grid(0, n, 'h.hhh.hhh.hhh.hh', 0.6); s.ostinato(0, n, [D3, D3, Eb3, D3, D3, Eb3, D3, D3, D3, D3, Eb3, D3, G3, Fs3, Eb3, D3], '>..>..>.', 0.6); for (let b = 0; b < n; b += 4) { s.add('braam', b, 0, 5, [D2], 0.6); s.add('strings', b, 0, 8, [D5, Eb5], 0.42, 'trem'); s.add('strings', b + 2, 0, 8, [Eb5, G5], 0.42, 'trem'); s.add('brass', b + 2, 0, 8, [D2, Eb2 + 12], 0.6); } }); return s;
}

/** 궁전이 무너지는 밤. 전쟁의 북과 남겨진 친구를 위한 노래 */
function siege(): Sheet {
  const s = new Sheet(72, 4), n = 20; s.add('drone', 0, 0, n * 4, [D1, A1], 0.8);
  [D2, Eb2, D2, Bb2 - 12, G2 - 12, Eb2, Bb2 - 12, A1, D2, Eb2].forEach((m, k) => { s.add('braam', k * 2, 0, 5, [m, m + 12], k > 1 && k < 8 ? 0.42 : 0.8); s.add('choir', k * 2, 0, 7.6, [m + 12, fifth(m + 12)], 0.42, k % 2 ? 'o' : 'a'); s.add('strings', k * 2, 0, 8, [m + 24, fifth(m + 24)], 0.4, 'trem'); });
  s.grid(0, 5, 'X...x.X.X...x.xx|X...x.X.X.x.XxXx', 0.95, 0.7); s.grid(5, 9, 'X.......x.......|X.......x...x...', 0.5, 0.75); s.grid(14, 6, 'X..xX.x.X..xX.xx', 0.8, 1); s.grid(0, n, 'B...............|................', 0.9);
  s.line('voice', 4, 0, T[0], 0.62, VOW); s.line('voice', 6, 0, T[1], 0.68, VOW); s.line('voice', 8, 0, T[2], 0.74, VOW); s.line('voice', 10, 0, T[3], 0.72, VOW); s.line('brass', 12, 0, T[0], 0.6, undefined, -12); s.line('brass', 14, 0, T[1], 0.72, undefined, -12); s.line('voice', 16, 0, T[2], 0.8, VOW); s.line('brass', 16, 0, T[2], 0.75, undefined, -12); s.add('riser', 13, 0, 4, [], 0.5); s.grid(0, n, 'm...............|........m.......', 0.6); return s;
}

/** 수확기. 7박으로 절뚝이며 달린다 */
function flight(): Sheet {
  const s = new Sheet(212, 7), n = 48, O = [D3, D3, A2, D3, Eb3, D3, A2], O2 = [G3, G3, D3, G3, Bb3, A3, G3], O3 = [Eb3, Eb3, Bb2, Eb3, G3, Fs3, Eb3];
  s.add('drone', 0, 0, n * 7, [D1], 0.7); const roots = [D2, D2, D2, D2, G2, G2, Eb2, Eb2];
  for (let b = 0; b < n; b++) { const q = roots[Math.floor(b / 2) % 8], quiet = b >= 32 && b < 38, row = q === G2 ? O2 : q === Eb2 ? O3 : O, k = quiet ? 0.26 : 0.34 + 0.2 * Math.min(1, (b % 32) / 24); s.ostinato(b, 1, row, '>.>.>..', k, k, b >= 16 && !quiet ? 12 : 0); if (!quiet) s.add('spic', b, 0, 1.6, [q], 0.6); }
  s.grid(0, 8, 'X.x.X..|X.x.X.x|X.x.X..|X.xxXxx', 0.75, 0.9); s.grid(8, 24, 'X.x.X.x|X.xxX.x|X.x.X.x|XxX.XxX', 0.9); s.grid(38, 10, 'X.x.X.x|X.xxXxX', 0.9, 1); s.grid(0, n, 'T.tTt.t|T.tTttT', 0.9); s.grid(0, 32, 'h.hhh.h.hhh.hh', 0.5, 0.8); s.grid(32, 6, 'D.t.D.t|D.tdD..', 0.8); s.grid(38, 10, 'h.hhh.h.hhh.hh', 0.6, 0.9); s.grid(0, n, 'B......|.......|.......|.......', 0.9);
  for (let b = 4; b < n; b += 4) if (b !== 32) s.add('brass', b, 0, 13, [roots[(b / 2) % 8], roots[(b / 2) % 8] + 12], 0.62); for (const b of [0, 16, 24, 38]) s.add('braam', b, 0, 13, [D2, D3], 0.72);
  // 주제를 길게 늘여 금관과 독창이 나눠 부른다 (한 박 = 여덟분음표 셋 반)
  T.forEach((q, k) => { s.line('brass', 8 + k * 4, 0, q, 0.66, undefined, -12, 3.5); s.add('strings', 8 + k * 4, 0, 28, [H[k * 2][1][1] + 12, H[k * 2][1][2] + 12], 0.42, 'trem'); }); s.line('voice', 16, 0, T[2], 0.66, VOW, 0, 3.5); s.line('voice', 32, 0, T[0], 0.7, VOW, 0, 3.5); s.line('pipes', 40, 0, T[2], 0.62, undefined, 0, 3.5); s.line('pipes', 44, 0, T[3], 0.62, undefined, 0, 3.5); s.add('riser', 36, 0, 14, [], 0.6);
  for (let b = 24; b < 32; b++) s.add('chant', b, 0, 1.4, [D3, A3], 0.55); for (let b = 40; b < n; b++) { s.add('chant', b, 0, 1.4, [D3, A3, D4], 0.6); s.add('chant', b, 4, 1.2, [Eb3, Bb3], 0.5); }
  s.tense(() => { for (let b = 0; b < n; b += 2) { s.add('strings', b, 0, 13, [b % 4 ? Eb5 : D5, b % 4 ? G5 : Eb5, A5], 0.5, 'trem'); s.add('metal', b, 0, 1, [], 0.7); } s.grid(0, n, 'XxXxXxX', 0.8); }); return s;
}

/** 굴속의 결투. 손북과 목노래, 9박 */
function duel(): Sheet {
  const s = new Sheet(184, 9), n = 28; s.add('drone', 0, 0, n * 9, [D1, A1], 0.72);
  s.grid(0, 4, 'D.t.d.t.t|D.t.d.tTt', 0.8); s.grid(4, 20, 'D.t.d.t.t|D.ttd.tTt|D.t.dtt.t|DttTd.TtT', 0.9, 1.1); s.grid(24, 4, 'D.t.d.t.t|D.t.d.tTt', 0.8); s.grid(4, 8, 'X.....x..|X.....x.x', 0.6, 0.8); s.grid(12, 12, 'X...x.X..|X.x.x.XxX', 0.8, 1); s.grid(0, n, 'B........|.........|.........|.........', 0.8);
  for (let b = 0; b < n; b += 8) { s.add('throat', b, 0, 27, [D2], 0.72); if (b + 4 < n) s.add('throat', b + 4, 0, 26, [b % 16 ? Eb2 : D2], 0.7); }
  const P = [D3, null, D3, null, Eb3, null, D3, D3, A2]; s.ostinato(4, 20, P, '>...>.>..', 0.24, 0.5); s.ostinato(16, 8, [D4, null, D4, null, Eb4, null, Fs4, Eb4, D4], '>...>.>..', 0.24, 0.4);
  s.line('reed', 2, 0, T[0], 0.55, undefined, 0, 4.5); s.line('reed', 8, 0, T[1], 0.58, undefined, 0, 4.5); s.line('voice', 14, 0, T[2], 0.6, VOW, 0, 4.5); s.line('brass', 18, 0, T[3], 0.6, undefined, -12, 4.5);
  for (const [b, m] of [[8, D2], [12, Eb2], [16, D2], [20, Bb2 - 12], [22, Eb2]]) { s.add('brass', b, 0, 17, [m, m + 12], 0.55); s.add('choir', b, 0, 17, [m + 12, fifth(m + 12)], 0.34, 'o'); } for (let b = 12; b < 24; b += 2) { s.add('chant', b, 0, 1.4, [D3], 0.5); s.add('chant', b + 1, 6, 1.4, [D3, A3], 0.55); } s.add('scrape', 6, 0, 9, [], 0.4); s.add('scrape', 23, 0, 9, [], 0.5); return s;
}

/** 벌레 타기. 가장 큰 곡. 12박 위에서 합창과 금관이 주제를 외친다 */
function ride(): Sheet {
  const s = new Sheet(94, 4), n = 36; s.add('drone', 0, 0, n * 4, [D1, A1], 0.8);
  const G = [D3, D3, D3, A2, D3, D3, Eb3, Eb3, D3, G3, Fs3, Eb3];
  s.add('braam', 0, 0, 6, [D2, A2], 1); s.add('braam', 2, 0, 6, [Eb2, Bb2], 1); s.line('pipes', 0, 0, [[D4, 1], [Eb4, 0.33], [Fs4, 0.67], [G4, 1], [A4, 3], [Bb4, 0.67], [A4, 0.33], [G4, 1]], 0.7); s.line('pipes', 2, 0, [[Bb4, 1], [A4, 0.33], [G4, 0.67], [Fs4, 1], [G4, 1], [Eb4, 1], [D4, 3]], 0.7);
  const verse = (b: number, v: number, full: boolean) => {
    T.forEach((q, k) => { s.line('brass', b + k * 2, 0, q, v, undefined, -12); if (full && k > 1) s.line('pipes', b + k * 2, 0, q, 0.55); H.slice(k * 2, k * 2 + 2).forEach(([m, c], j) => { s.add('strings', b + k * 2 + j, 0, 4, [...c, c[1] + 12], 0.56, 'trem'); if (!j) s.add('braam', b + k * 2, 0, 4.5, [m, fifth(m)], 0.62); s.add('spic', b + k * 2 + j, 0, 0.6, [m, m - 12], 0.8); }); }); chorale(s, b, v * 0.9);
  };
  verse(4, 0.78, false); verse(12, 0.86, true);
  // 숨을 고르는 네 마디: 독창과 심장 소리만 남는다
  s.line('voice', 20, 0, T[2], 0.8, VOW); s.line('voice', 22, 0, T[3], 0.78, VOW); s.add('choir', 20, 0, 15, [D3, A3, D4], 0.34, 'uo'); s.add('strings', 20, 0, 15, [D3, Bb3, D4], 0.4); s.grid(20, 3, 'B.....x.....|x.....x...x.', 0.7); s.grid(23, 1, 'x.xx.xxxxXXX', 0.8, 1); s.add('riser', 22, 0, 8, [], 0.8);
  verse(24, 0.95, true); s.line('voice', 28, 0, T[2], 0.7, VOW);
  [[D2, [A3, D4, Fs4]], [Eb2, [G3, Bb3, Eb4]], [Bb2 - 12, [G3, Bb3, D4]], [A1, [A3, C4, Eb4]]].forEach(([b, c], k) => { s.add('braam', 32 + k, 0, 4, [b as number, (b as number) + 12], 0.95); s.add('choir', 32 + k, 0, 3.9, [...(c as number[]), (c as number[])[1] + 12], 0.7, 'a'); });
  s.grid(0, 4, 'X..x..X.xX..|X..x..X.xXxX', 0.95); s.grid(4, 16, 'X..X.xX..x.x|X..X.xX.xXxx|X..X.xX..x.x|X..XxxX.XXxX', 0.9, 1); s.grid(24, 12, 'X..X.xX..x.x|X..X.xXxxXxx|X..X.xX..x.x|XxXXxxXxXXXX', 1); s.grid(0, 20, 'hhhHhhhhhHhh', 0.65, 0.8); s.grid(24, 12, 'hhhHhhHhhHhH', 0.8, 0.95); s.grid(0, n, 'B...........|............', 1); s.grid(4, n - 4, 'M...........|............|......m.....|............', 0.7);
  s.ostinato(0, 20, G, '>..>..', 0.42, 0.52, 12); s.ostinato(24, 12, G, '>..>..', 0.55, 0.6, 12);
  for (let b = 12; b < 36; b++) if (b < 20 || b >= 24) { s.add('chant', b, 0, 0.5, [D3, A3], 0.62); s.add('chant', b, 1, 0.3, [D3, A3], 0.5); s.add('chant', b, 2.67, 0.4, [Eb3, Bb3], 0.55); }
  return s;
}

/** 검은 태양. 쇠와 남자 목소리로 짜인 5박. 한 음 낮은 C에서 울린다 */
function arena(): Sheet {
  const s = new Sheet(84, 5, -2), n = 24; s.add('drone', 0, 0, n * 5, [D1, A1], 0.9);
  s.grid(0, 4, 'X...X...X.....x.....', 0.95); s.grid(4, 16, 'X...X...X..xX...x.x.|X...X...X..xX.x.xxxx', 1); s.grid(20, 4, 'X...X...X.....x.....', 0.95); s.grid(0, n, 'M...................|........m...........', 0.95); s.grid(4, 16, 't.t.T.t.t.t.T.t.t.tt', 0.9); s.grid(8, 12, 'h.h.H.h.h.hhH.h.h.hh', 0.6, 0.8); s.grid(0, n, 'B...................|....................', 1);
  [D2, D2, Eb2, D2, Bb2 - 12, Eb2, D2, Eb2, G2 - 12, Eb2, D2, D2].forEach((m, k) => { s.add('braam', k * 2, 0, 5, [m, k % 3 ? m + 12 : next(m)], 0.78); s.add('choir', k * 2, 0, 9.6, [m + 12, fifth(m + 12)], 0.42, 'o'); if (k > 3 && k < 10) s.add('strings', k * 2, 0, 10, [m + 36, next(m + 36)], 0.4, 'trem'); });
  for (let b = 2; b < 22; b++) { s.add('chant', b, 0, 0.5, [D2, D3], 0.85, 'o'); s.add('chant', b, 1, 0.4, [D2, D3], 0.65, 'o'); s.add('chant', b, 2, 0.4, [D2, D3], 0.7, 'o'); s.add('chant', b, 3, 0.7, [Eb2, Eb3], 0.8, 'a'); }
  s.ostinato(4, 16, [D2, null, D2, D2, Eb2, null, D2, null, D2, Eb2, D2, null, G2, null, Eb2, null, D2, null, D2, D2], '>...', 0.5, 0.62, 12); s.line('brass', 8, 0, T[0], 0.7, undefined, -12, 1.25); s.line('brass', 10, 0, T[1], 0.72, undefined, -12, 1.25); s.line('pipes', 14, 0, T[2], 0.55, undefined, 0, 1.25); s.line('voice', 16, 0, T[2], 0.6, 'aoaeo', 0, 1.25); s.line('voice', 18, 0, T[3], 0.6, 'aoaeo', 0, 1.25); s.add('scrape', 1, 0, 5, [], 0.8); s.add('scrape', 7, 0, 5, [], 0.8); s.add('scrape', 21, 0, 5, [], 0.8); return s;
}

/** 모두 잠든 밤. 같은 가락이 3박의 자장가가 된다 */
function lullaby(): Sheet {
  const s = new Sheet(63, 3), n = 24, Fs = Fs4, B4 = 71, E4 = 64;
  const L: Tune[] = [[[D4, 1], [A4, 2], [B4, 0.5], [A4, 0.5], [G4, 0.5], [A4, 1.5]], [[A4, 1], [D5, 1], [B4, 0.5], [A4, 0.5], [Fs, 1], [G4, 0.5], [E4, 1.5]], [[D5, 2], [E4 + 12, 0.5], [D5, 0.5], [B4, 1], [A4, 2]], [[G4, 1], [A4, 0.5], [B4, 0.5], [A4, 1], [E4, 1], [D4, 2]]];
  const C: [number, number[]][] = [[D2, [Fs3, A3, D4]], [G2, [G3, 59, D4]], [Fs3 - 12, [Fs3, A3, D4]], [G2, [G3, 59, E4]], [G2, [G3, 59, D4]], [D2, [Fs3, A3, D4]], [G2, [G3, 59, D4]], [A2, [A3, D4, E4]]];
  s.add('drone', 0, 0, n * 3, [D2], 0.3); s.add('sand', 0, 0, n * 3, [], 0.9);
  for (let b = 0; b < n; b++) { const [r, c] = b % 8 === 7 ? [D2, [Fs3, A3, D4]] as [number, number[]] : C[b % 8]; s.add('pluck', b, 0, 1, [r + 12], 0.6, undefined, -1); [1, 1.5, 2, 2.5].forEach((q, k) => s.add('pluck', b, q, 1, [c[k % 3] + 12], 0.3, undefined, k % 2 ? 1 : -1)); if (b % 2 === 0) s.add('strings', b, 0, 5.8, [r, ...c], b < 8 ? 0.26 : 0.38); if (b >= 8) s.add('choir', b, 0, 2.9, c, 0.26, 'u'); }
  L.forEach((q, k) => { s.line('reed', k * 2, 0, q, 0.55); s.line('voice', 8 + k * 2, 0, q, 0.5, 'uoaoue'); s.line('reed', 16 + k * 2, 0, q, 0.42); s.line('voice', 16 + k * 2, 0, q.map(([m, b]) => [m, b] as [number, number]), 0.36, 'uuoouo'); }); s.grid(0, n, 'L.....|......', 0.4); return s;
}

/** 전설을 부르는 낮은 노래. 빗속의 군대도, 큰 굴의 고양이들도 같은 노래를 부른다. 목노래 하나에서 시작해 온 무리의 외침이 된다 */
function legend(): Sheet {
  const s = new Sheet(66, 4), n = 20; s.add('drone', 0, 0, n * 4, [D1, A1], 0.8);
  s.add('throat', 0, 0, 11, [D2], 0.95); s.add('throat', 2, 3, 9, [Eb2], 0.9); s.add('throat', 5, 0, 12, [D2], 0.8); s.add('throat', 16, 0, 15, [D2], 0.9); s.add('scrape', 1, 2, 4, [], 0.5); s.add('metal', 0, 0, 1, [], 0.5);
  s.grid(0, 4, 'B.......X.......|........x.......', 0.85); s.grid(4, 3, 'X.......X.....x.|X.......X...x.xx', 0.8, 1); s.grid(7, 9, 'X...x.X.X...x.xx|X...x.X.X.x.XxXX', 0.95, 1); s.grid(16, 4, 'B.......X.......|........x.......', 0.9); s.grid(4, 12, 'B...............|................', 1); s.grid(8, 8, 'h.hhh.hhh.hhH.hh', 0.6, 0.85); s.grid(0, n, '........m.......|................', 0.6);
  for (let b = 3; b < 16; b++) { const v = 0.4 + Math.min(b - 3, 5) * 0.09, up = b % 4 === 3; s.add('chant', b, 0, 0.8, [D2, D3], v, 'o'); s.add('chant', b, 1.5, 0.4, [D2, D3], v * 0.8, 'o'); s.add('chant', b, 2, 1.3, up ? [Eb2, Eb3] : [A2, A3], v, 'a'); }
  [D2, Eb2, D2, Bb2 - 12, G2, Eb2, D2, Eb2, D2].forEach((m, k) => { s.add('braam', 7 + k, 0, 3.8, [m, m + 12], k % 2 ? 0.6 : 0.82); s.add('choir', 7 + k, 0, 3.9, [m + 12, fifth(m + 12), m + 24], 0.5, k % 2 ? 'o' : 'a'); s.add('strings', 7 + k, 0, 4, [m + 24, fifth(m + 24)], 0.45, 'trem'); });
  s.line('brass', 8, 0, T[0], 0.78, undefined, -12); s.line('brass', 10, 0, T[1], 0.8, undefined, -12); s.line('brass', 12, 0, T[2], 0.86, undefined, -12); s.line('pipes', 12, 0, T[2], 0.55); s.line('brass', 14, 0, T[3], 0.82, undefined, -12); s.line('voice', 4, 0, T[0], 0.5, VOW); s.line('voice', 12, 0, T[2], 0.7, VOW); s.add('riser', 6, 0, 4, [], 0.8); s.add('strings', 16, 0, 15, [D3, A3], 0.34); s.line('reed', 17, 0, T[3], 0.5); return s;
}

/** 푸른 물의 꿈. 가락이 멀리서 끊어져 들리고, 시간이 다 되어 가면 북이 쫓아온다 */
function dream(): Sheet {
  const s = new Sheet(54, 4), n = 20; s.add('drone', 0, 0, n * 4, [D1, A1], 0.6); s.add('sand', 0, 0, n * 4, [], 1.1); s.grid(0, n, 'L.......|L.....L.', 0.42); s.grid(0, n, 'B...............|................|................|................', 0.6);
  for (let b = 0; b < n; b += 2) { const c = [[D3, A3, D4], [Eb3, Bb3, Eb4], [G3, Bb3, D4], [Fs3, A3, D4], [C4, Eb4, G4]][(b / 2) % 5]; s.add('choir', b, 0, 7.8, c, 0.3, b % 4 ? 'uo' : 'ua'); s.add('strings', b, 0, 8, [c[0] + 24, c[1] + 12], 0.2, 'trem'); s.add('strings', b, 0, 8, [c[0] - 12], 0.3); }
  for (const b of [1, 5, 9, 13, 17]) s.add('whisper', b, 1, 3.5, [], 0.62);
  s.line('voice', 2, 0, [[A4, 2], [Bb4, 0.5], [A4, 3]], 0.5, 'uoa'); s.line('voice', 6, 0, T[0], 0.62, 'uaoeao'); s.line('voice', 8, 0, T[1], 0.6, 'uaoeaoe'); s.line('reed', 11, 0, T[2], 0.5); s.line('voice', 14, 0, T[2], 0.62, 'aoaeo', 0); s.line('voice', 16, 0, T[3], 0.55, 'oaeo');
  [D5, Eb5, D5, A4, Bb4, D5, G4, A4, C5, Bb4].forEach((m, k) => { s.add('pluck', k * 2, 1, 1.5, [m], 0.34, undefined, k % 2 ? 0.8 : -0.8); s.add('pluck', k * 2 + 1, 2.5, 1.5, [m - 12], 0.26, undefined, k % 2 ? -0.8 : 0.8); }); s.add('throat', 10, 0, 12, [D2], 0.5); s.add('scrape', 4, 2, 4, [], 0.35);
  s.tense(() => { s.grid(0, n, 'X..x..x.X..x..xx|X..x..x.X.x.X.xx', 0.8); s.grid(0, n, 'h.h.h.h.h.h.h.hh', 0.6); s.ostinato(0, n, [D3, D3, Eb3, D3, D3, Eb3, D3, D3], '>..>..>.', 0.55); for (let b = 0; b < n; b += 2) { s.add('strings', b, 0, 8, [D5, Eb5], 0.4, 'trem'); if (b % 4 === 0) s.add('braam', b, 0, 6, [D2], 0.5); } }); return s;
}

/** 오르간이 주제의 화음을 두 손과 발로 짚는다. 한 마디에 화음 하나 */
function pipesOf(s: Sheet, bar: number, v: number, high = 0) { H.forEach(([b, c], j) => s.add('organ', bar + j, 0, 3.92, [b, c[1], c[2], ...(high ? [c[1] + 12, c[2] + 12] : [])], v * 0.72)); }
/** 온 금관이 가락을 외친다. 낮은 호른 위에 한 옥타브 높은 나팔을 겹쳐 반주 밖으로 끌어낸다 */
function call(s: Sheet, bar: number, v: number) { T.forEach((q, k) => { s.line('brass', bar + k * 2, 0, q, v * 0.8, undefined, -12); s.line('brass', bar + k * 2, 0, q, v, undefined, 0); }); }
/** 주제가 불릴 때 아래에서 함께 걷는 낮은 금관과 활 */
function march(s: Sheet, bar: number, v: number) { H.forEach(([b, c], j) => { s.add('braam', bar + j, 0, 3.7, j % 2 ? [b, b + 12] : [b, fifth(b)], v * (j % 2 ? 0.5 : 0.8)); s.add('strings', bar + j, 0, 4, [c[1] + 12, c[2] + 12, c[1] + 24], v * 0.66, 'trem'); }); }
const RUN = [D3, D3, A2, D3, Eb3, D3, A2, D3, Fs3, D3, A2, D3, G3, Fs3, Eb3, D3];

/** 모래별에 내리다. 우주선의 문이 열리고, 오르간과 금관이 산처럼 걸어 나온다 */
function arrival(): Sheet {
  const s = new Sheet(58, 4), n = 22; s.add('drone', 0, 0, n * 4, [D1, A1], 0.8); s.add('sand', 0, 0, n * 4, [], 0.8);
  // 문이 열리기 전의 한 숨
  s.add('organ', 0, 0, 7.9, [D1 + 12, A2, D3, A3], 0.7, '<'); s.add('riser', 0, 0, 8, [], 0.9); s.add('choir', 0, 0, 7.6, [D3, A3], 0.4, 'uo'); s.grid(0, 1, 'B.......x.......', 0.7); s.grid(1, 1, 'x...x...x.x.xxXX', 0.6, 1);
  // 첫 행진
  pipesOf(s, 2, 0.86); march(s, 2, 0.84); call(s, 2, 0.9); chorale(s, 2, 0.62);
  s.grid(2, 8, 'X.......X.....x.|X.......X...x.xx|X.......X.....x.|X...x...X.x.XxXX', 0.95, 1); s.grid(2, 8, 'B...............', 1); s.grid(2, 8, 'C...............|................|................|................', 0.9); s.grid(2, 8, 'G...............|................', 0.7);
  // 바람만 남은 거리. 고양이들이 수군거린다
  s.line('voice', 10, 0, T[2], 0.74, VOW); s.line('voice', 12, 0, T[3], 0.72, VOW); H.slice(4).forEach(([b, c], j) => { s.add('organ', 10 + j, 0, 3.9, [b, ...c], 0.34); s.add('strings', 10 + j, 0, 4, [b, ...c], 0.36); }); s.add('whisper', 10, 1, 3, [], 0.5); s.add('whisper', 12, 0, 3, [], 0.5); s.grid(10, 3, 'B.......x.......|........x...x...', 0.7); s.grid(13, 1, 'x.x.x.x.xxxxXXXX', 0.6, 1); s.add('riser', 12, 0, 8, [], 0.9); s.add('throat', 10, 0, 14, [D2], 0.6);
  // 모두가 함께
  pipesOf(s, 14, 0.96, 1); march(s, 14, 0.95); T.forEach((q, k) => { if (k > 1) s.line('pipes', 14 + k * 2, 0, q, 0.6); }); call(s, 14, 1); chorale(s, 14, 0.8); s.line('voice', 18, 0, T[2], 0.6, VOW);
  s.grid(14, 8, 'X...x.X.X...x.xx|X...x.X.X.x.XxXx|X...x.X.X...x.xx|X.x.X.xxXxXxXXXX', 1); s.grid(14, 8, 'B.......b.......', 1); s.grid(14, 8, 'C...............|................', 0.95); s.grid(14, 8, 'G.......', 0.62); s.grid(14, 8, 'h.hhh.hhh.hhH.hh', 0.6, 0.85); s.ostinato(14, 8, RUN, '>..>..>.', 0.42, 0.55, 12); return s;
}

/** 벌레를 부르다. 북 하나, 둘, 그리고 온 사막. 한 번도 물러서지 않고 커지기만 한다 */
function summon(): Sheet {
  const s = new Sheet(84, 4), n = 24; s.add('drone', 0, 0, n * 4, [D1, A1], 0.8); const up = (b: number, a: number, z: number) => a + (z - a) * Math.min(1, b / 16);
  s.grid(0, 8, 'B...............', 0.8, 1); s.grid(8, 16, 'B.......b.......', 1); s.grid(4, 4, 'X...............|X.......x.......', 0.7, 0.9); s.grid(8, 4, 'X.....x.X.......|X.....x.X...x...', 0.8, 0.95); s.grid(12, 4, 'X..x..X.X..x..X.|X..x..X.X.x.XxXx', 0.9, 1); s.grid(16, 8, 'X..x..X.X..xX.X.|X..X..X.XxXxXXXX', 1); s.grid(8, 16, 'h.hhh.hhh.hhH.hh', 0.4, 0.95); s.grid(16, 8, 'C...............|................|................|................', 0.9);
  s.ostinato(2, 14, [D3, D3, Eb3, D3, D3, Eb3, D3, D3], '>..>..>.', 0.14, 0.5); s.ostinato(16, 8, RUN, '>..>..>.', 0.5, 0.6, 12);
  // 낮은 금관이 두 배로 늘인 주제를 한 줄씩 밀어 올린다
  s.line('brass', 4, 0, T[0], 0.6, undefined, -24, 2); s.line('brass', 8, 0, T[0], 0.74, undefined, -12, 2); s.line('brass', 12, 0, T[2], 0.88, undefined, -12, 2);
  [D2, D2, Eb2, D2, G2, Eb2, Bb2 - 12, A1].forEach((m, k) => { const b = k * 2, v = up(b, 0.24, 0.86); s.add('organ', b, 0, 7.9, [m, m + 12, fifth(m + 12), ...(k > 3 ? [m + 24] : [])], v, k % 2 ? '<' : undefined); s.add('strings', b, 0, 8, [m + 24, fifth(m + 24), ...(k > 4 ? [m + 36] : [])], v * 0.7, 'trem'); if (k > 2) s.add('choir', b, 0, 7.7, [m + 12, fifth(m + 12)], v * 0.62, 'uo'); if (k > 1) s.add('braam', b, 0, 5, [m, m + 12], v * 0.9); });
  s.add('throat', 1, 0, 11, [D2], 0.7); s.add('throat', 6, 0, 12, [D2], 0.7); for (let b = 10; b < n; b++) { const v = up(b - 4, 0.3, 0.8); s.add('chant', b, 0, 0.7, [D2, D3], v, 'o'); s.add('chant', b, 1.5, 0.4, [D2, D3], v * 0.8, 'o'); s.add('chant', b, 3, 0.7, b % 2 ? [Eb2, Eb3] : [A2, A3], v, 'a'); } s.add('riser', 14, 0, 8, [], 1);
  // 모래가 갈라진다
  pipesOf(s, 16, 0.92, 1); march(s, 16, 0.92); T.forEach((q, k) => { if (k > 1) s.line('pipes', 16 + k * 2, 0, q, 0.6); }); call(s, 16, 1); chorale(s, 16, 0.72); return s;
}

/** 전설의 이름. 굴 전체가, 그리고 성벽 앞의 모두가 한 이름을 외친다. 이 게임에서 가장 큰 소리 */
function crown(): Sheet {
  const s = new Sheet(72, 4), n = 28; s.add('drone', 0, 0, n * 4, [D1, A1], 0.85);
  // 물가의 정적. 혼자 부르는 노래와 오르간의 가장 작은 관
  s.line('voice', 0, 0, T[0], 0.66, VOW); s.line('voice', 2, 0, T[1], 0.72, VOW); H.slice(0, 4).forEach(([b, c], j) => { s.add('organ', j, 0, 3.9, [b, ...c], 0.26 + j * 0.05); s.add('choir', j, 0, 3.9, c, 0.2 + j * 0.06, 'u'); }); s.grid(0, 4, 'L.......L.......', 0.7); s.grid(0, 4, 'B...............', 0.6);
  s.add('organ', 4, 0, 7.9, [A1, A2, D3, A3, D4], 0.9, '<'); s.add('riser', 4, 0, 8, [], 1); s.add('choir', 4, 0, 7.7, [D3, A3, D4], 0.5, 'oa'); s.grid(4, 1, 'x...x...x.x.x.x.', 0.6, 0.8); s.grid(5, 1, 'xxxxxxxxXXXXXXXX', 0.7, 1); for (const q of [0, 2, 4, 5, 6, 7]) s.add('chant', 4, q, 0.4, [D2, D3], 0.5 + q * 0.06, 'o');
  const tutti = (b: number, v: number) => { pipesOf(s, b, v, 1); march(s, b, v); chorale(s, b, v * 0.9); T.forEach((q, k) => { s.line('pipes', b + k * 2, 0, q, 0.58); }); call(s, b, v * 1.05); s.grid(b, 8, 'X..x..X.X..xX.xx|X..x..X.X.x.XxXx|X..x..X.X..xX.xx|X.xXx.XxXxXxXXXX', 1); s.grid(b, 8, 'B.......b.......', 1); s.grid(b, 8, 'C...............|................', 1); s.grid(b, 8, 'G...............', 0.75); s.grid(b, 8, 'hhhHhhHhhhHhHhHh', 0.62, 0.85); s.ostinato(b, 8, RUN, '>..>..>.', 0.5, 0.62, 12); };
  tutti(6, 0.94);
  // 네 번의 외침. 외칠 때마다 한 층씩 오른다
  [[D2, [A3, D4, Fs4]], [Eb2, [Bb3, Eb4, G4]], [G2, [Bb3, D4, G4]], [A1, [C4, Eb4, A4]]].forEach(([r, q], k) => { const b = r as number, c = q as number[]; s.add('braam', 14 + k, 0, 3.9, [b, b + 12], 1); s.add('organ', 14 + k, 0, 3.9, [b, b + 12, ...c, c[0] + 12], 0.98); s.add('choir', 14 + k, 0, 3.8, [...c, c[1] + 12], 0.84, 'a'); s.add('strings', 14 + k, 0, 4, c.map((m) => m + 12), 0.66, 'trem'); for (const [at, v] of [[0, 1], [1.5, 0.8], [3, 0.9], [3.5, 0.9]]) s.add('chant', 14 + k, at, 0.45, [D3, c[0]], v * 0.8, 'a'); });
  s.grid(14, 4, 'X.....X.....X.X.|X.....X...X.XXXX', 1); s.grid(14, 4, 'C...............', 1); s.grid(14, 4, 'B.....B.....B...', 0.95); s.grid(14, 4, 'G...............', 0.8); s.line('voice', 14, 0, [[A4, 1], [D5, 7], [G5, 1], [Fs4 + 12, 1], [Eb5, 1], [D5, 1], [C5, 1], [A4, 3]], 0.8, 'aaoaeoaa');
  // 숨 한 번, 그리고 다시
  s.grid(18, 2, 'B...............|x.x.x.x.xxxxXXXX', 0.8, 1); s.add('throat', 18, 0, 7, [D2], 0.9); s.add('organ', 18, 0, 7.9, [D2, A2, D3], 0.8, '<'); s.add('riser', 18, 0, 8, [], 1); s.line('voice', 18, 0, T[3], 0.6, VOW); tutti(20, 1); for (let b = 20; b < n; b++) { s.add('chant', b, 0, 0.5, [D3, A3], 0.62); s.add('chant', b, 1.5, 0.4, [D3, A3], 0.5); s.add('chant', b, 3, 0.5, [Eb3, Bb3], 0.55); } return s;
}

/** 다른 곡의 파일을 함께 쓰는 곡: 시작하는 자리만 다르다 */
export const SHARED: Partial<Record<Mood, Mood>> = { finale: 'theme', triumph: 'crown' };
const cache = new Map<Mood, Cue>();
/** 곡 하나의 악보. 절정이 매끈이에게 목도리를 두르는 순간(결말이 시작되고 8.8초 뒤)에 오도록 finale는 주제의 가운데에서 시작한다 */
export function cueOf(m: Mood): Cue {
  let c = cache.get(m); if (c) return c;
  switch (m) {
    case 'theme': c = theme().cue(28, 4, -14); break;
    case 'finale': { const s = theme(); c = s.cue(28, 4, -14, s.at(12) - 8.8); break; }
    case 'hush': c = hush().cue(20, 0, -20); break;
    case 'desert': c = desert().cue(24, 0, -19); break;
    case 'siege': c = siege().cue(20, 0, -15.5); break;
    case 'flight': c = flight().cue(48, 0, -15); break;
    case 'duel': c = duel().cue(28, 0, -16.5); break;
    case 'ride': c = ride().cue(36, 4, -13.5); break;
    case 'arena': c = arena().cue(24, 0, -14); break;
    case 'legend': c = legend().cue(20, 7, -14.5); break;
    case 'arrival': c = arrival().cue(22, 2, -13.5, 3.2); break;
    case 'summon': c = summon().cue(24, 16, -13.5); break;
    // 연설이 끝나고 굴이 우는 순간(16초 뒤)에 모두가 들어온다. triumph는 성벽을 넘는 순간 바로 터진다
    case 'crown': { const s = crown(); c = s.cue(28, 6, -13, s.at(6) - 16); break; }
    case 'triumph': { const s = crown(); c = s.cue(28, 6, -13, s.at(5, 2)); break; }
    case 'dream': c = dream().cue(20, 0, -19); break;
    case 'lullaby': c = lullaby().cue(24, 0, -20); break;
  }
  cache.set(m, c); return c;
}
