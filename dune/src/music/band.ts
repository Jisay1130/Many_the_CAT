// 악단. 모든 악기를 WebAudio로 합성한다. 녹음이나 음원 파일은 쓰지 않는다.
export type Inst =
  | 'drone' | 'strings' | 'spic' | 'brass' | 'braam' | 'choir' | 'chant' | 'voice' | 'throat' | 'reed' | 'pipes' | 'pluck' | 'organ'
  | 'taiko' | 'tom' | 'dum' | 'tek' | 'boom' | 'heart' | 'metal' | 'scrape' | 'whisper' | 'riser' | 'sand' | 'crash' | 'bell';
/** t, d: 초. n: MIDI 음높이. b가 있으면 n을 차례로 잇는 가락이고, 없으면 함께 울리는 화음이다 */
export interface Note { i: Inst; t: number; d: number; n: number[]; v: number; b?: number[]; x?: string; p?: number; /** 긴장할 때만 들리는 층 */ s?: 1 }

export const hz = (m: number) => 440 * Math.pow(2, (m - 69) / 12);
export const rng = (seed: number) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

/** 모음마다 울림이 모이는 자리: [주파수, 폭, 크기] */
type Formant = [number, number, number][];
const LOW: Record<string, Formant> = {
  a: [[600, 70, 1], [1040, 90, 0.5], [2250, 130, 0.3], [2600, 150, 0.24]], o: [[400, 55, 1], [750, 80, 0.36], [2400, 130, 0.09], [2700, 140, 0.08]], u: [[350, 50, 1], [600, 80, 0.16], [2400, 130, 0.03], [2700, 140, 0.03]],
};
const HIGH: Record<string, Formant> = {
  a: [[820, 95, 1], [1180, 110, 0.62], [2850, 150, 0.17], [3650, 190, 0.09]], o: [[470, 80, 1], [840, 100, 0.42], [2830, 150, 0.08], [3600, 180, 0.04]], u: [[350, 70, 1], [700, 90, 0.26], [2700, 170, 0.03], [3400, 180, 0.02]],
};
/** 독창의 입 모양: 앞의 세 울림 자리 */
const MOUTH: Record<string, [number, number, number]> = { a: [830, 1220, 2850], o: [500, 880, 2800], e: [560, 1900, 2700], i: [380, 2300, 3000], u: [380, 760, 2700] };

const irs = new Map<number, AudioBuffer>(), noises = new Map<number, AudioBuffer>();
/** 돌로 된 거대한 홀. 낮은 소리가 오래 남고 높은 소리는 빨리 사라진다 */
function hallOf(c: BaseAudioContext) {
  let b = irs.get(c.sampleRate); if (b) return b;
  const sr = c.sampleRate, n = Math.floor(sr * 5.2), pre = Math.floor(sr * 0.024), r = rng(77); b = c.createBuffer(2, n, sr);
  for (let ch = 0; ch < 2; ch++) {
    const q = b.getChannelData(ch), a1 = 1 - Math.exp((-2 * Math.PI * 420) / sr), a2 = 1 - Math.exp((-2 * Math.PI * 3000) / sr); let l1 = 0, l2 = 0;
    for (let i = pre; i < n; i++) { const t = (i - pre) / sr, w = r() * 2 - 1; l1 += (w - l1) * a1; l2 += (w - l2) * a2; q[i] = (l1 * 2.6 * Math.exp(-t * 1.15) + (l2 - l1) * Math.exp(-t * 1.75) + (w - l2) * 0.4 * Math.exp(-t * 4.6)) * Math.min(1, t / 0.012) * (1 - (i / n) ** 6); }
    for (let k = 0; k < 9; k++) q[pre + Math.floor(sr * (0.006 + k * 0.0093 + r() * 0.006))] += (r() < 0.5 ? -1 : 1) * 1.6 * Math.exp(-k * 0.22);
  }
  irs.set(sr, b); return b;
}
function noiseOf(c: BaseAudioContext) {
  let b = noises.get(c.sampleRate); if (b) return b;
  const r = rng(5), n = c.sampleRate * 4; b = c.createBuffer(1, n, c.sampleRate); const d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = r() * 2 - 1;
  noises.set(c.sampleRate, b); return b;
}
const curve = (k: number) => { const a = new Float32Array(1025), m = Math.tanh(k); for (let i = 0; i < 1025; i++) a[i] = Math.tanh(((i - 512) / 512) * k) / m; return a; };
const SOFT = curve(1.6), WARM = curve(3), HARD = curve(9);

export class Band {
  private hall: ConvolverNode; private seats: Record<string, GainNode>; private banks = new Map<string, GainNode>(); private r: () => number; private noise: AudioBuffer; private reedWave: PeriodicWave; private organWave: PeriodicWave;
  constructor(private c: BaseAudioContext, out: AudioNode, seed: number) {
    this.r = rng(seed); this.noise = noiseOf(c);
    const mix = this.gain(0.5), low = this.filter('lowshelf', 85, 1), mid = this.filter('peaking', 2300, 0.55), air = this.filter('highshelf', 4800, 1);
    // 노트북 스피커에서도 가락이 들리도록 아주 낮은 소리는 덜고 목소리 자리를 올린다
    low.gain.value = -5; mid.gain.value = 4.5; air.gain.value = 5; mix.connect(low).connect(mid).connect(air).connect(out);
    this.hall = c.createConvolver(); this.hall.buffer = hallOf(c); const wet = this.gain(1.5), hp = this.filter('highpass', 45, 0.6); this.hall.connect(hp).connect(wet).connect(mix);
    const seat = (pan: number, dry: number, send: number, drive = false) => { const g = this.gain(1), p = c.createStereoPanner(); p.pan.value = pan; let from: AudioNode = g; if (drive) { const w = c.createWaveShaper(); w.curve = WARM; g.connect(w); from = w; } from.connect(p); p.connect(this.gain(dry)).connect(mix); p.connect(this.gain(send)).connect(this.hall); return g; };
    this.seats = { sub: seat(0, 1, 0.03), low: seat(0, 0.8, 0.22), brL: seat(-0.4, 0.62, 0.5), brR: seat(0.4, 0.62, 0.5), stL: seat(-0.65, 0.55, 0.45), stR: seat(0.65, 0.55, 0.45), chL: seat(-0.55, 0.42, 0.75), chR: seat(0.55, 0.42, 0.75), solo: seat(0.06, 0.6, 0.62), reed: seat(-0.18, 0.55, 0.55), drum: seat(0, 0.62, 0.24, true), drL: seat(-0.45, 0.5, 0.3, true), drR: seat(0.45, 0.5, 0.3, true), peL: seat(-0.6, 0.55, 0.32), peR: seat(0.6, 0.55, 0.32), far: seat(0, 0.12, 0.95) };
    const h = [0, 1, 0.42, 0.62, 0.24, 0.36, 0.13, 0.17, 0.07, 0.08, 0.04, 0.03]; this.reedWave = c.createPeriodicWave(new Float32Array(h.length), new Float32Array(h));
    // 오르간의 관: 16, 8, 5⅓, 4, 2⅔, 2, 1⅓, 1피트. 한 옥타브 아래를 기준으로 쌓는다
    const o = new Float32Array(33); for (const [k, a] of [[1, 0.62], [2, 1], [3, 0.3], [4, 0.72], [5, 0.07], [6, 0.34], [8, 0.42], [10, 0.05], [12, 0.2], [16, 0.22], [24, 0.08], [32, 0.07]]) o[k] = a; this.organWave = c.createPeriodicWave(new Float32Array(33), o);
  }
  private gain(v: number) { const g = this.c.createGain(); g.gain.value = v; return g; }
  private filter(type: BiquadFilterType, f: number, q: number) { const n = this.c.createBiquadFilter(); n.type = type; n.frequency.value = f; n.Q.value = q; n.frequency.automationRate = n.detune.automationRate = n.Q.automationRate = n.gain.automationRate = 'k-rate'; return n; }
  private shape(k: Float32Array<ArrayBuffer>) { const n = this.c.createWaveShaper(); n.curve = k; return n; }
  private osc(type: OscillatorType, f: number, t: number, end: number, cents = 0) { const o = this.c.createOscillator(); o.type = type; o.frequency.value = f; o.detune.value = cents; o.detune.automationRate = 'k-rate'; o.start(t); o.stop(end); return o; }
  private hiss(t: number, end: number) { const s = this.c.createBufferSource(); s.buffer = this.noise; s.loop = true; s.start(t, this.r() * 3); s.stop(end); return s; }
  private vib(t: number, end: number, rate: number, cents: number) { const o = this.osc('sine', rate, t, end), g = this.gain(cents); o.connect(g); return g; }
  /** 0 → 크기 v → 0. a: 차오르는 시간, rel: 잦아드는 시간 */
  private swell(g: AudioParam, t: number, d: number, v: number, a: number, rel: number) { a = Math.min(a, d * 0.6); g.setValueAtTime(0, t); g.linearRampToValueAtTime(v * 0.55, t + a * 0.6); g.linearRampToValueAtTime(v, t + a); g.setValueAtTime(v, t + d); g.setTargetAtTime(0, t + d, rel / 4); }
  private hit(g: AudioParam, t: number, v: number, d: number, a = 0.002) { g.setValueAtTime(0, t); g.linearRampToValueAtTime(v, t + a); g.exponentialRampToValueAtTime(Math.max(1e-5, v * 1e-3), t + a + d); g.linearRampToValueAtTime(0, t + a + d + 0.01); }

  play(e: Note) {
    const now = this.c.currentTime + 0.001, t = Math.max(now, e.t), v = e.v, d = e.d, f = this[e.i] as (t: number, d: number, v: number, e: Note) => void; f.call(this, t, d, v, e);
  }

  // ── 낮게 깔리는 것 ──
  private drone(t: number, d: number, v: number, e: Note) {
    const end = t + d + 5, lp = this.filter('lowpass', 210, 1.4), g = this.gain(0), l = this.osc('sine', 0.045 + this.r() * 0.04, t, end), lg = this.gain(95); l.connect(lg).connect(lp.frequency); this.swell(g.gain, t, d, v * 0.3, 3, 3.2);
    for (const m of e.n) for (const [k, c, a] of [[1, -6, 0.5], [1, 5, 0.5], [2, 3, 0.2], [3, -2, 0.1]]) this.osc('sawtooth', hz(m) * k, t, end, c).connect(this.gain(a)).connect(lp);
    const s = this.osc('sine', hz(e.n[0]), t, end), sg = this.gain(0); this.swell(sg.gain, t, d, v * 0.26, 3, 3); s.connect(sg).connect(this.seats.sub); lp.connect(g).connect(this.seats.low);
  }
  /** 목노래: 낮은 소리 하나에서 휘파람 같은 배음이 떠오른다 */
  private throat(t: number, d: number, v: number, e: Note) {
    const end = t + d + 1.5, f = hz(e.n[0]), g = this.gain(0), mix = this.gain(1); this.swell(g.gain, t, d, v * 0.5, 0.5, 0.9);
    const vb = this.vib(t, end, 5.1, 9), o = this.osc('sawtooth', f, t, end), o2 = this.osc('sawtooth', f / 2, t, end, 4); vb.connect(o.detune); vb.connect(o2.detune); o.connect(mix); o2.connect(this.gain(0.7)).connect(mix);
    for (const [q, w, a] of [[320, 4, 0.7], [560, 6, 0.8], [1050, 8, 0.4]]) mix.connect(this.filter('bandpass', q, w)).connect(this.gain(a)).connect(g);
    const w = this.filter('bandpass', f * 8, 38), step = [6, 8, 9, 8, 10, 12, 10, 9, 8, 6]; mix.connect(w).connect(this.gain(4.2)).connect(g);
    step.forEach((k, i) => w.frequency.setTargetAtTime(f * k, t + 0.3 + (d * i) / step.length, 0.07)); g.connect(this.seats.low); g.connect(this.gain(0.25)).connect(this.seats.far);
  }
  private boom(t: number, _d: number, v: number) {
    const o = this.osc('sine', 70, t, t + 4), g = this.gain(0); o.frequency.setValueAtTime(82, t); o.frequency.exponentialRampToValueAtTime(33, t + 0.5); this.hit(g.gain, t, v * 0.95, 3.4, 0.006); o.connect(g); g.connect(this.seats.sub);
    const n = this.hiss(t, t + 1.4), ng = this.gain(0); this.hit(ng.gain, t, v * 0.5, 1.1, 0.004); n.connect(this.filter('lowpass', 210, 0.6)).connect(ng); ng.connect(this.seats.drum); ng.connect(this.seats.far);
  }
  private heart(t: number, _d: number, v: number) { for (const [k, a] of [[0, 1], [0.24, 0.62]]) { const o = this.osc('sine', 60, t + k, t + k + 0.5), g = this.gain(0); o.frequency.setValueAtTime(66, t + k); o.frequency.exponentialRampToValueAtTime(38, t + k + 0.12); this.hit(g.gain, t + k, v * a * 0.8, 0.34, 0.008); o.connect(g).connect(this.seats.sub); } }

  // ── 관현악 ──
  private strings(t: number, d: number, v: number, e: Note) {
    const trem = e.x === 'trem', rel = 1.5, end = t + d + rel + 0.6;
    e.n.forEach((m, k) => {
      const lp = this.filter('lowpass', 700 + v * 2600, 0.5), hp = this.filter('highpass', 95, 0.5), g = this.gain(0), vb = this.vib(t, end, 5 + this.r(), 7); this.swell(g.gain, t, d, v * 0.15, trem ? 0.5 : 1.5, rel); lp.frequency.setValueAtTime(380, t); lp.frequency.linearRampToValueAtTime(700 + v * 2600, t + Math.min(d * 0.7, 2.4));
      for (const c of [-11, -3, 4, 12]) { const o = this.osc('sawtooth', hz(m), t, end, c + this.r() * 3); vb.connect(o.detune); o.connect(lp); }
      let out: AudioNode = g; lp.connect(hp).connect(g);
      if (trem) { const a = this.gain(0.55), l = this.osc('triangle', 11.5 + this.r() * 1.5, t, end), lg = this.gain(0.45); l.connect(lg).connect(a.gain); g.connect(a); out = a; }
      const far = this.gain(0.6); out.connect(this.seats[k % 2 ? 'stR' : 'stL']); out.connect(far).connect(this.seats[k % 2 ? 'stL' : 'stR']);
    });
  }
  /** 짧게 끊어 긋는 활 */
  private spic(t: number, d: number, v: number, e: Note) {
    const len = Math.max(0.14, d);
    for (const m of e.n) {
      const lp = this.filter('lowpass', 500, 1.6), g = this.gain(0); lp.frequency.setValueAtTime(700 + v * 3400, t); lp.frequency.exponentialRampToValueAtTime(300, t + len); this.hit(g.gain, t, v * 0.42, len + 0.05, 0.008);
      for (const c of [-9, 8]) this.osc('sawtooth', hz(m), t, t + len + 0.1, c).connect(lp); this.osc('sawtooth', hz(m - 12), t, t + len + 0.1).connect(this.gain(0.5)).connect(lp);
      const n = this.hiss(t, t + 0.05), ng = this.gain(0); this.hit(ng.gain, t, v * 0.09, 0.03); n.connect(this.filter('bandpass', 2600, 0.8)).connect(ng).connect(g); ng.connect(this.seats.stL);
      lp.connect(g).connect(this.seats[(e.p ?? 0) > 0 ? 'stR' : 'stL']);
    }
  }
  /** 천천히 부풀어 오르는 호른과 트롬본 */
  private brass(t: number, d: number, v: number, e: Note) {
    const end = t + d + 1.6;
    if (e.b) { this.horn(t, v, e); return; }
    e.n.forEach((m, k) => {
      const lp = this.filter('lowpass', 150, 0.9), g = this.gain(0), top = Math.min(5200, 420 + v * 2600); lp.frequency.setValueAtTime(150, t); lp.frequency.exponentialRampToValueAtTime(top, t + d * 0.72); lp.frequency.exponentialRampToValueAtTime(220, t + d + 0.9);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v * 0.1, t + d * 0.35); g.gain.linearRampToValueAtTime(v * 0.33, t + d * 0.78); g.gain.setTargetAtTime(0, t + d, 0.3);
      for (const c of [-8, 1, 9]) this.osc('sawtooth', hz(m), t, end, c).connect(this.gain(0.36)).connect(lp); lp.connect(this.shape(SOFT)).connect(g).connect(this.seats[k % 2 ? 'brR' : 'brL']);
    });
  }
  /** 가락을 부는 호른 */
  private horn(t: number, v: number, e: Note) {
    const total = e.b!.reduce((a, b) => a + b, 0), end = t + total + 1.6;
    for (const [oct, a, side] of [[0, 1, 'brL'], [-12, 0.8, 'brR']] as const) {
      const lp = this.filter('lowpass', 900, 0.8), g = this.gain(0), os = [-7, 0, 8].map((c) => { const o = this.osc('sawtooth', hz(e.n[0] + oct), t, end, c); o.connect(this.gain(0.36)).connect(lp); return o; }); let at = t;
      e.n.forEach((m, i) => { const q = e.b![i]; for (const o of os) o.frequency.setTargetAtTime(hz(m + oct), at, 0.02); lp.frequency.setTargetAtTime(500 + v * 900, at, 0.02); lp.frequency.setTargetAtTime(700 + v * 2600, at + 0.05, Math.min(0.5, q * 0.4)); g.gain.setTargetAtTime(v * 0.29 * a, at, 0.03); g.gain.setTargetAtTime(v * 0.45 * a, at + 0.08, q * 0.4); at += q; });
      g.gain.setTargetAtTime(0, at, 0.35); lp.frequency.setTargetAtTime(200, at, 0.4); lp.connect(this.shape(SOFT)).connect(g).connect(this.seats[side]);
    }
  }
  /** 화면을 덮는 금관 한 방 */
  private braam(t: number, d: number, v: number, e: Note) {
    const end = t + d + 2.4;
    e.n.forEach((m, k) => {
      const lp = this.filter('lowpass', 200, 1.1), g = this.gain(0), sum = this.gain(0.4); lp.frequency.setValueAtTime(160, t); lp.frequency.exponentialRampToValueAtTime(500 + v * 3100, t + 0.13); lp.frequency.exponentialRampToValueAtTime(420, t + d * 0.7); lp.frequency.exponentialRampToValueAtTime(110, t + d + 1.6);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v * 0.4, t + 0.06); g.gain.linearRampToValueAtTime(v * 0.3, t + d * 0.5); g.gain.setTargetAtTime(0, t + d * 0.75, d * 0.22);
      for (const [q, c, a] of [[1, -13, 1], [1, 0, 1], [1, 12, 1], [0.5, 4, 0.9], [2, -5, 0.35]]) { const o = this.osc('sawtooth', hz(m) * q, t, end, c - 45); o.detune.setValueAtTime(c - 45, t); o.detune.linearRampToValueAtTime(c, t + 0.1); o.connect(this.gain(a)).connect(sum); }
      const growl = this.gain(0.8), l = this.osc('sawtooth', 27 + k * 2, t, end), lg = this.gain(0.2); l.connect(lg).connect(growl.gain);
      sum.connect(this.shape(WARM)).connect(lp).connect(growl).connect(g); g.connect(this.seats[k % 2 ? 'brR' : 'brL']); g.connect(this.gain(0.5)).connect(this.seats.low);
    });
  }

  /** 돌로 된 홀을 채우는 파이프 오르간. 세게 치면 혀관이 더해진다. x가 '<'이면 스웰 상자를 열듯 끝까지 커진다 */
  private organ(t: number, d: number, v: number, e: Note) {
    const end = t + d + 1.4, open = e.x === '<';
    e.n.forEach((m, k) => {
      const f = hz(m), g = this.gain(0), lp = this.filter('lowpass', 1200 + v * 5200, 0.4), low = m < 50; g.gain.setValueAtTime(0, t);
      if (open) { lp.frequency.setValueAtTime(420, t); lp.frequency.exponentialRampToValueAtTime(1200 + v * 5200, t + d); g.gain.linearRampToValueAtTime(v * 0.05, t + 0.12); g.gain.exponentialRampToValueAtTime(v * 0.21, t + d); } else { g.gain.linearRampToValueAtTime(v * 0.21, t + 0.07); g.gain.setValueAtTime(v * 0.21, t + d); }
      g.gain.setTargetAtTime(0, t + d, 0.13);
      for (const [c, side] of [[-4, 'stL'], [5, 'stR']] as const) { const o = this.osc('sine', f / 2, t, end, c + this.r() * 2), p = this.gain(1); o.setPeriodicWave(this.organWave); o.connect(lp); p.gain.value = 0.5; g.connect(p).connect(this.seats[side]); }
      if (v > 0.55) { const s = this.gain((v - 0.45) * (low ? 0.9 : 0.5)), q = this.filter('lowpass', low ? 1100 : 2600, 0.7); for (const c of [-3, 4]) this.osc('sawtooth', f, t, end, c).connect(q); q.connect(s).connect(lp); }
      lp.connect(g); g.connect(this.gain(0.7)).connect(this.seats.far); if (low && k === 0) { const s = this.osc('sine', f, t, end), a = this.gain(0.5); s.connect(a); const q = this.gain(0); q.gain.setValueAtTime(0, t); q.gain.linearRampToValueAtTime(v * 0.4, t + (open ? d : 0.15)); q.gain.setTargetAtTime(0, t + d, 0.15); a.connect(q).connect(this.seats.sub); }
      if (!open) { const n = this.hiss(t, t + 0.1), a = this.gain(0); this.hit(a.gain, t, v * 0.03, 0.06, 0.006); n.connect(this.filter('bandpass', Math.min(6000, f * 4), 2)).connect(a).connect(this.seats.stL); }
    });
  }

  // ── 목소리 ──
  private bank(vowel: string, low: boolean, side: string) {
    const key = vowel + low + side; let g = this.banks.get(key); if (g) return g;
    g = this.gain(1); for (const [f, w, a] of (low ? LOW : HIGH)[vowel]) g.connect(this.filter('bandpass', f * (side === 'chL' ? 0.98 : 1.03), f / w)).connect(this.gain(a)).connect(this.seats[side]);
    g.connect(this.filter('lowpass', 500, 0.5)).connect(this.gain(0.06)).connect(this.seats[side]); this.banks.set(key, g); return g;
  }
  /** 여럿이 부르는 합창. x: 모음(두 글자면 도중에 바뀐다) */
  private choir(t: number, d: number, v: number, e: Note) {
    const vow = e.x ?? 'a', rel = 1.3, end = t + d + rel + 0.8;
    for (const m of e.n) for (const side of ['chL', 'chR']) {
      const lp = this.filter('lowpass', 900 + v * 2600, 0.4), env = this.gain(0), low = m < 57; this.swell(env.gain, t, d, v * 0.7, 0.9 + this.r() * 0.4, rel);
      for (let k = 0; k < 3; k++) { const o = this.osc('sawtooth', hz(m), t, end, (this.r() - 0.5) * 30), vb = this.vib(t, end, 4.6 + this.r() * 1.4, 10 + this.r() * 12); vb.connect(o.detune); o.connect(lp); }
      lp.connect(env); [...vow].forEach((q, i) => { const g = this.gain(vow.length > 1 ? 1 - i : 1); if (vow.length > 1) { g.gain.setValueAtTime(1 - i, t + d * 0.25); g.gain.linearRampToValueAtTime(i, t + d * 0.6); } env.connect(g).connect(this.bank(q, low, side)); });
    }
  }
  /** 북에 맞춰 내지르는 소리 */
  private chant(t: number, d: number, v: number, e: Note) {
    const vow = e.x ?? 'a', len = Math.max(0.12, d);
    for (const m of e.n) for (const side of ['chL', 'chR']) {
      const g = this.gain(0), low = m < 57, b = this.bank(vow, low, side); this.hit(g.gain, t, v * 0.85, len + 0.12, 0.018);
      for (let k = 0; k < 4; k++) { const o = this.osc('sawtooth', hz(m), t, t + len + 0.2, (this.r() - 0.5) * 60); o.frequency.setValueAtTime(hz(m) * 1.05, t); o.frequency.exponentialRampToValueAtTime(hz(m), t + 0.05); o.connect(g); }
      const n = this.hiss(t, t + 0.12), ng = this.gain(0); this.hit(ng.gain, t, v * 0.7, 0.08); n.connect(ng).connect(b); g.connect(b);
    }
  }
  /** 독창. 사막 너머의 노래와 고양이 울음 사이, 가사는 없다. x: 음마다의 모음 */
  private voice(t: number, _d: number, v: number, e: Note) {
    const total = e.b!.reduce((a, b) => a + b, 0), end = t + total + 1.4, o = this.osc('sawtooth', hz(e.n[0]), t, end), o2 = this.osc('triangle', hz(e.n[0]), t, end), g = this.gain(0), mix = this.gain(1), l = this.osc('sine', 5.3, t, end), depth = this.gain(0), vow = e.x ?? 'a';
    l.connect(depth); depth.connect(o.detune); depth.connect(o2.detune); const wob = this.osc('sine', 0.9 + this.r() * 0.5, t, end); wob.connect(this.gain(6)).connect(o.detune);
    const src = this.filter('lowpass', 2600 + v * 2600, 0.4); o.connect(src); o2.connect(this.gain(0.5)).connect(src);
    const n = this.hiss(t, end), ng = this.gain(0.045); n.connect(this.filter('highpass', 1200, 0.5)).connect(ng).connect(src);
    const fm = [0, 1, 2].map((k) => { const f = MOUTH[vow[0]][k], b = this.filter('bandpass', f, f / [120, 135, 190][k]); src.connect(b).connect(this.gain([1, 0.6, 0.24][k])).connect(mix); return b; }); src.connect(this.filter('lowpass', 700, 0.4)).connect(this.gain(0.1)).connect(mix);
    let at = t; const pitch = [o.frequency, o2.frequency]; for (const p of pitch) p.setValueAtTime(hz(e.n[0]) * 0.91, t);
    g.gain.setValueAtTime(0, t);
    e.n.forEach((m, i) => {
      const q = e.b![i], f = hz(m), long = q > 0.8, slow = i === 0 ? 0.09 : Math.min(0.07, q * 0.25);
      for (const p of pitch) { if (long && i && e.n[i - 1] !== m) { p.setTargetAtTime(f * 1.06, at, 0.022); p.setTargetAtTime(f * 0.995, at + 0.09, 0.03); p.setTargetAtTime(f, at + 0.2, 0.05); } else p.setTargetAtTime(f, at, slow); }
      depth.gain.setTargetAtTime(long ? 6 : 10, at, 0.05); if (long) depth.gain.setTargetAtTime(34, at + q * 0.35, q * 0.18);
      const mo = MOUTH[vow[i % vow.length]]; fm.forEach((b, k) => b.frequency.setTargetAtTime(k === 0 ? Math.max(mo[0], f * 1.04) : mo[k], at, 0.06));
      const lvl = v * 0.62 * (long ? 1 : 0.85); g.gain.setTargetAtTime(lvl * 0.7, at, i ? 0.04 : 0.13); g.gain.setTargetAtTime(lvl, at + 0.12, Math.max(0.1, q * 0.25)); if (long) g.gain.setTargetAtTime(lvl * 0.72, at + q * 0.7, q * 0.15);
      at += q;
    });
    g.gain.setTargetAtTime(0, at - 0.12, 0.2); for (const p of pitch) p.setTargetAtTime(hz(e.n[e.n.length - 1]) * 0.94, at - 0.05, 0.25);
    mix.connect(g); g.connect(this.seats.solo); g.connect(this.gain(0.45)).connect(this.seats.far);
  }
  private whisper(t: number, d: number, v: number) {
    const n = this.hiss(t, t + d + 0.3), g = this.gain(0), a = this.filter('bandpass', 2200, 4), b = this.filter('bandpass', 5200, 3), p = this.c.createStereoPanner(); n.connect(a).connect(g); n.connect(b).connect(this.gain(0.6)).connect(g);
    for (let at = t; at < t + d - 0.1;) { const q = 0.07 + this.r() * 0.13, k = v * (0.25 + this.r() * 0.35); g.gain.setTargetAtTime(k, at, 0.012); g.gain.setTargetAtTime(0, at + q * 0.55, 0.025); a.frequency.setTargetAtTime(1200 + this.r() * 2400, at, 0.02); b.frequency.setTargetAtTime(3800 + this.r() * 3200, at, 0.02); at += q + (this.r() < 0.2 ? 0.22 : 0); }
    p.pan.setValueAtTime(this.r() < 0.5 ? -0.9 : 0.9, t); p.pan.linearRampToValueAtTime(this.r() - 0.5, t + d); g.connect(p); p.connect(this.hall); p.connect(this.gain(0.5)).connect(this.seats.far);
  }

  // ── 피리와 백파이프 ──
  private reed(t: number, _d: number, v: number, e: Note) {
    const total = e.b!.reduce((a, b) => a + b, 0), end = t + total + 1, g = this.gain(0), lp = this.filter('lowpass', 1500 + v * 900, 0.7), pk = this.filter('peaking', 1050, 1.4), l = this.osc('sine', 4.7, t, end), dg = this.gain(0); pk.gain.value = 7; l.connect(dg);
    const os = [-4, 5].map((c) => { const o = this.osc('sine', hz(e.n[0]), t, end, c); o.setPeriodicWave(this.reedWave); dg.connect(o.detune); o.connect(this.gain(0.5)).connect(lp); o.frequency.setValueAtTime(hz(e.n[0]) * 0.94, t); return o; });
    const n = this.hiss(t, end); n.connect(this.filter('bandpass', 1900, 1.2)).connect(this.gain(0.05)).connect(lp); let at = t; g.gain.setValueAtTime(0, t);
    e.n.forEach((m, i) => { const q = e.b![i]; for (const o of os) o.frequency.setTargetAtTime(hz(m), at, i ? 0.035 : 0.07); dg.gain.setTargetAtTime(4, at, 0.05); if (q > 0.7) dg.gain.setTargetAtTime(22, at + q * 0.4, q * 0.2); g.gain.setTargetAtTime(v * 0.2, at, i ? 0.05 : 0.1); g.gain.setTargetAtTime(v * 0.3, at + q * 0.2, q * 0.25); if (q > 1) g.gain.setTargetAtTime(v * 0.17, at + q * 0.7, q * 0.15); at += q; });
    g.gain.setTargetAtTime(0, at - 0.08, 0.14); lp.connect(pk).connect(g); g.connect(this.seats.reed); g.connect(this.gain(0.3)).connect(this.seats.far);
  }
  /** 전기 기타처럼 일그러뜨린 백파이프 */
  private pipes(t: number, _d: number, v: number, e: Note) {
    const total = e.b!.reduce((a, b) => a + b, 0), end = t + total + 0.8, sum = this.gain(0.7), g = this.gain(0), bp = this.filter('peaking', 1500, 0.8), lp = this.filter('lowpass', 4300, 0.7), hp = this.filter('highpass', 260, 0.7); bp.gain.value = 8;
    const os = [[1, -5, 1], [1, 6, 1], [2, 0, 0.35], [0.5, 2, 0.6]].map(([k, c, a]) => { const o = this.osc('sawtooth', hz(e.n[0]) * k, t, end, c); o.connect(this.gain(a * 0.4)).connect(sum); return [o, k] as const; }); let at = t; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v * 0.17, t + 0.05);
    e.n.forEach((m, i) => { const q = e.b![i], up = m + (i % 2 ? 2 : 3); for (const [o, k] of os) { if (q > 0.3) { o.frequency.setValueAtTime(hz(up) * k, at); o.frequency.setValueAtTime(hz(m) * k, at + 0.045); } else o.frequency.setValueAtTime(hz(m) * k, at); if (q > 1.2) { o.frequency.setTargetAtTime(hz(m) * k * 1.018, at + q * 0.55, 0.12); o.frequency.setTargetAtTime(hz(m) * k, at + q * 0.78, 0.1); } } at += q; });
    g.gain.setTargetAtTime(0, at - 0.03, 0.08); sum.connect(this.shape(HARD)).connect(hp).connect(bp).connect(lp).connect(g); g.connect(this.seats.brL); g.connect(this.seats.brR);
  }
  private pluck(t: number, _d: number, v: number, e: Note) { for (const m of e.n) for (const [k, a, d] of [[1, 1, 2.4], [2, 0.32, 1.1], [3.01, 0.16, 0.6], [5.4, 0.07, 0.18]]) { const o = this.osc('sine', hz(m) * k, t, t + d + 0.1), g = this.gain(0); this.hit(g.gain, t, v * a * 0.34, d, 0.004); o.connect(g); g.connect(this.seats[(e.p ?? 0) > 0 ? 'peR' : 'peL']); g.connect(this.gain(0.3)).connect(this.seats.far); } }

  // ── 타악기 ──
  /** 여러 명이 함께 치는 큰북. 조금씩 어긋나야 커진다 */
  private skin(t: number, v: number, f: number, d: number, men: number, seats: string[]) {
    for (let k = 0; k < men; k++) {
      const at = t + (k ? this.r() * 0.017 : 0), q = f * (1 + (this.r() - 0.5) * 0.07), a = v * (k ? 0.55 : 1), to = this.seats[seats[k % seats.length]];
      const o = this.osc('sine', q, at, at + d + 0.1), g = this.gain(0); o.frequency.setValueAtTime(q * 2.5, at); o.frequency.exponentialRampToValueAtTime(q * 1.08, at + 0.055); o.frequency.exponentialRampToValueAtTime(q * 0.92, at + d); this.hit(g.gain, at, a * 0.95, d); o.connect(g).connect(to);
      const o2 = this.osc('triangle', q * 1.59, at, at + d * 0.5), g2 = this.gain(0); o2.frequency.setValueAtTime(q * 3.4, at); o2.frequency.exponentialRampToValueAtTime(q * 1.66, at + 0.04); this.hit(g2.gain, at, a * 0.32, d * 0.35); o2.connect(g2).connect(to);
      const n = this.hiss(at, at + 0.2), lp = this.filter('lowpass', 700 + v * 3200, 0.7), ng = this.gain(0); lp.frequency.setValueAtTime(900 + v * 4200, at); lp.frequency.exponentialRampToValueAtTime(260, at + 0.12); this.hit(ng.gain, at, a * 0.6, 0.13, 0.0012); n.connect(lp).connect(ng).connect(to);
    }
  }
  private taiko(t: number, _d: number, v: number) { this.skin(t, v, 50, 0.95, 4, ['drum', 'drL', 'drR']); }
  private tom(t: number, _d: number, v: number, e: Note) { this.skin(t, v * 0.8, e.n[0] ?? 84, 0.42, 2, [(e.p ?? 0) > 0 ? 'drR' : 'drL', 'drum']); }
  private dum(t: number, _d: number, v: number) { this.skin(t, v * 0.6, 76, 0.38, 1, ['peL']); }
  private tek(t: number, _d: number, v: number, e: Note) {
    const n = this.hiss(t, t + 0.12), g = this.gain(0), side = (e.p ?? 0) > 0 ? 'peR' : 'peL'; this.hit(g.gain, t, v * 0.6, 0.055 + this.r() * 0.03, 0.001); n.connect(this.filter('bandpass', 1900 + this.r() * 700, 1.3)).connect(g).connect(this.seats[side]);
    const o = this.osc('triangle', 410 + this.r() * 40, t, t + 0.08), og = this.gain(0); this.hit(og.gain, t, v * 0.2, 0.05, 0.001); o.connect(og).connect(this.seats[side]);
  }
  /** 거대한 쇳덩이 */
  private metal(t: number, _d: number, v: number) {
    const f = 118 + this.r() * 14; for (const [k, a, d] of [[1, 0.5, 3.2], [1.47, 0.42, 2.6], [2.09, 0.36, 2.1], [2.76, 0.26, 1.5], [4.13, 0.18, 1], [5.87, 0.12, 0.6]]) { const o = this.osc('triangle', f * k, t, t + d + 0.1), g = this.gain(0); this.hit(g.gain, t, v * a * 0.35, d, 0.002); o.connect(g); g.connect(this.seats.drum); g.connect(this.gain(0.5)).connect(this.seats.far); }
    const n = this.hiss(t, t + 0.4), g = this.gain(0); this.hit(g.gain, t, v * 0.4, 0.22, 0.001); n.connect(this.filter('bandpass', 3100, 0.8)).connect(g).connect(this.seats.drR);
  }
  /** 맞부딪친 큰 심벌 */
  private crash(t: number, _d: number, v: number) {
    for (const side of ['peL', 'peR']) { const n = this.hiss(t, t + 4.4), hp = this.filter('highpass', 2100, 0.5), pk = this.filter('peaking', 5200 + this.r() * 1500, 0.8), g = this.gain(0); pk.gain.value = 6; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v * 0.3, t + 0.004); g.gain.exponentialRampToValueAtTime(v * 0.1, t + 0.35); g.gain.exponentialRampToValueAtTime(0.0001, t + 4.2); n.connect(hp).connect(pk).connect(g); g.connect(this.seats[side]); g.connect(this.gain(0.35)).connect(this.seats.far); }
  }
  /** 성벽만 한 종 */
  private bell(t: number, _d: number, v: number) {
    for (const [k, a, d] of [[0.5, 0.5, 6], [1, 0.62, 5], [1.189, 0.34, 3.6], [1.498, 0.24, 3], [2, 0.42, 2.8], [2.67, 0.16, 1.6], [3.01, 0.14, 1.3], [4.2, 0.1, 0.7]]) { const o = this.osc('sine', 146.83 * k, t, t + d + 0.1, (this.r() - 0.5) * 6), g = this.gain(0); this.hit(g.gain, t, v * a * 0.34, d, 0.003); o.connect(g); g.connect(this.seats.peR); g.connect(this.gain(0.7)).connect(this.seats.far); }
  }
  private scrape(t: number, d: number, v: number) {
    const n = this.hiss(t, t + d + 0.4), a = this.filter('bandpass', 500, 14), b = this.filter('bandpass', 1300, 18), g = this.gain(0), up = this.r() < 0.5; for (const [q, f] of [[a, 430], [b, 1210]] as const) { q.frequency.setValueAtTime(f * (up ? 0.8 : 1.35), t); q.frequency.exponentialRampToValueAtTime(f * (up ? 1.4 : 0.75), t + d); n.connect(q).connect(g); }
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v * 1.1, t + d * 0.8); g.gain.setTargetAtTime(0, t + d, 0.06); g.connect(this.seats.far);
  }
  private riser(t: number, d: number, v: number) {
    const n = this.hiss(t, t + d + 0.2), lp = this.filter('bandpass', 200, 0.9), g = this.gain(0); lp.frequency.setValueAtTime(180, t); lp.frequency.exponentialRampToValueAtTime(4200, t + d); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v * 0.4, t + d); g.gain.setTargetAtTime(0, t + d, 0.02); n.connect(lp).connect(g); g.connect(this.seats.stL); g.connect(this.seats.stR);
  }
  /** 바람에 구르는 모래알 */
  private sand(t: number, d: number, v: number) { const end = t + d + 2, n = this.hiss(t, end), bp = this.filter('bandpass', 5200, 0.7), g = this.gain(0), l = this.osc('sine', 0.13, t, end), lg = this.gain(1700); l.connect(lg).connect(bp.frequency); this.swell(g.gain, t, d, v * 0.05, 3, 2); n.connect(bp).connect(g); g.connect(this.seats.peL); g.connect(this.seats.peR); }
}
