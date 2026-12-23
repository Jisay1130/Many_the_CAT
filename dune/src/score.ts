// 장면 음악. 낮은 지속음, 북, 가사 없는 노랫소리를 실시간으로 합성한다. 모두 새로 만든 가락이다.
import type { Sound } from './audio';

export type Mood = 'none' | 'hush' | 'desert' | 'flight' | 'duel' | 'ride' | 'arena' | 'finale';
interface Part {
  bpm: number;
  /** 16분음표 단위의 무늬: 북(크게 X, 작게 x), 두드림, 저음(음계 번호) */
  drum: string; tap: string; bass: string;
  drone: number; wail: number; grit: number; root: number;
}
const PARTS: Record<Exclude<Mood, 'none'>, Part> = {
  hush:   { bpm: 54, drum: 'x..x............', tap: '................', bass: '................', drone: 0.9, wail: 0, grit: 0, root: 36.7 },
  desert: { bpm: 60, drum: 'x.......................X.......', tap: '................', bass: '................', drone: 0.7, wail: 15, grit: 0, root: 36.7 },
  flight: { bpm: 104, drum: 'X.....x.X.......X.....x.X..x....', tap: 'x.xx.x.xx.xx.x.x', bass: '0.0.0.0.0.0.1.0.', drone: 0.8, wail: 16, grit: 0.35, root: 36.7 },
  duel:   { bpm: 88, drum: 'X..x..X.....x...', tap: '....x..x....x.xx', bass: '................', drone: 0.8, wail: 19, grit: 0.15, root: 34.6 },
  ride:   { bpm: 118, drum: 'X..xX.x.X..xX.xxX..xX.x.X.xxX.xx', tap: 'x.xxx.xxx.xxx.xx', bass: '0.000.0.0.001.3.', drone: 1, wail: 8, grit: 0.9, root: 36.7 },
  arena:  { bpm: 76, drum: 'X...X...X..xX...', tap: 'x...x...x...x.x.', bass: '0...0...1...0.1.', drone: 1, wail: 0, grit: 0.7, root: 32.7 },
  finale: { bpm: 62, drum: 'X...........x...', tap: '................', bass: '................', drone: 1, wail: 7, grit: 0.2, root: 36.7 },
};
/** 프리지안 도미넌트 음계 (반음 수) */
const SCALE = [0, 1, 4, 5, 7, 8, 10, 12, 13, 16];
const PHRASES = [[4, 5, 4, 2, 1], [7, 8, 7, 5, 4], [2, 1, 2, 4, 2, 0], [4, 7, 5, 4, 1, 0], [9, 8, 7, 4]];

export class Score {
  mood: Mood = 'none';
  private bus!: GainNode; private drones: { o: OscillatorNode[]; g: GainNode; f: BiquadFilterNode } | null = null;
  private grit!: GainNode; private next = 0; private i = 0; private sing = 0; private phrase = 0;
  constructor(private s: Sound) {}

  play(mood: Mood) {
    if (mood === this.mood) return;
    this.mood = mood;
    const c = this.s.ctx;
    if (!c) return;
    if (!this.drones) this.build(c);
    const p = mood === 'none' ? null : PARTS[mood], t = c.currentTime, d = this.drones!;
    d.g.gain.setTargetAtTime(p ? p.drone * 0.17 : 0, t, 1.1); this.grit.gain.setTargetAtTime(p ? p.grit * 0.05 : 0, t, 0.8);
    if (p) d.o.forEach((o, k) => o.frequency.setTargetAtTime(p.root * [1, 1.004, 2, 2.991, 4.01, 1, 1.5][k], t, 0.5));
    this.next = t + 0.25; this.i = 0; this.sing = t + (p ? p.wail * 0.35 : 0);
  }
  private build(c: AudioContext) {
    this.bus = c.createGain(); this.bus.gain.value = 0.85; this.bus.connect(this.s.master); this.bus.connect(this.s.hall);
    const g = c.createGain(), f = this.s.filter('lowpass', 260, 1.2); g.gain.value = 0; f.connect(g).connect(this.bus);
    const lfo = c.createOscillator(), lg = c.createGain(); lfo.frequency.value = 0.07; lg.gain.value = 130; lfo.connect(lg).connect(f.frequency); lfo.start();
    const o = [1, 1.004, 2, 2.991, 4.01].map((k, i) => { const v = c.createOscillator(), a = c.createGain(); v.type = 'sawtooth'; v.frequency.value = 36.7 * k; a.gain.value = [1, 1, 0.55, 0.3, 0.16][i]; v.connect(a).connect(f); v.start(); return v; });
    // 거친 층: 백파이프와 일그러진 기타 사이의 소리
    this.grit = c.createGain(); this.grit.gain.value = 0;
    const shape = c.createWaveShaper(), curve = new Float32Array(257); for (let i = 0; i < 257; i++) curve[i] = Math.tanh(((i - 128) / 128) * 7); shape.curve = curve;
    for (const k of [1, 1.5]) { const v = c.createOscillator(), a = c.createGain(); v.type = 'sawtooth'; v.frequency.value = 36.7 * k; a.gain.value = 0.35; v.connect(a).connect(shape); v.start(); o.push(v); }
    shape.connect(this.s.filter('bandpass', 620, 0.7)).connect(this.grit).connect(this.bus);
    this.drones = { o, g, f };
  }
  private drum(t: number, peak: number, f: number, d: number) {
    const c = this.s.ctx!, o = c.createOscillator(), g = c.createGain();
    o.frequency.setValueAtTime(f * 2.3, t); o.frequency.exponentialRampToValueAtTime(f * 0.7, t + 0.13);
    g.gain.setValueAtTime(peak, t); g.gain.exponentialRampToValueAtTime(0.0001, t + d); o.connect(g).connect(this.bus); o.start(t); o.stop(t + d + 0.02);
    this.click(t, peak * 0.4, f * 9, 0.05);
  }
  private click(t: number, peak: number, f: number, d: number) {
    const c = this.s.ctx!, n = c.createBufferSource(), g = c.createGain(); n.buffer = this.s.noise;
    g.gain.setValueAtTime(peak, t); g.gain.exponentialRampToValueAtTime(0.0001, t + d); n.connect(this.s.filter('bandpass', f, 0.9)).connect(g).connect(this.bus); n.start(t, Math.random() * 2, d + 0.03);
  }
  private bass(t: number, f: number, d: number) {
    const c = this.s.ctx!, o = c.createOscillator(), g = c.createGain(), q = this.s.filter('lowpass', 340, 5); o.type = 'sawtooth'; o.frequency.value = f;
    q.frequency.setValueAtTime(900, t); q.frequency.exponentialRampToValueAtTime(130, t + d); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.2, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    o.connect(q).connect(g).connect(this.bus); o.start(t); o.stop(t + d + 0.02);
  }
  /** 모음 '아'에 가까운 울림으로 음 사이를 미끄러지는 노래 */
  private wail(t: number, notes: number[], root: number, power: number) {
    const c = this.s.ctx!, o = c.createOscillator(), o2 = c.createOscillator(), g = c.createGain(), vib = c.createOscillator(), vg = c.createGain(), f = (n: number) => root * 8 * Math.pow(2, SCALE[n] / 12);
    o.type = 'sawtooth'; o2.type = 'triangle'; vib.frequency.value = 5.4; vib.connect(vg); vg.connect(o.detune); vg.connect(o2.detune);
    let at = t; o.frequency.setValueAtTime(f(notes[0]) * 0.94, t); o2.frequency.setValueAtTime(f(notes[0]) * 0.94, t);
    notes.forEach((n, i) => { const d = (i === 0 || i === notes.length - 1 ? 1.35 : 0.42) + Math.random() * 0.2; for (const v of [o, o2]) { v.frequency.exponentialRampToValueAtTime(f(n), at + 0.13); v.frequency.setValueAtTime(f(n), at + d - 0.02); } vg.gain.setTargetAtTime(d > 1 ? 38 : 12, at + 0.3, 0.25); at += d; });
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(power, t + 0.45); g.gain.setValueAtTime(power, at - 0.7); g.gain.exponentialRampToValueAtTime(0.0001, at + 0.5);
    for (const [q, w, a] of [[820, 6, 1], [1180, 8, 0.6], [2850, 9, 0.28]]) { const b = this.s.filter('bandpass', q, w), m = c.createGain(); m.gain.value = a; o.connect(b).connect(m).connect(g); }
    const soft = c.createGain(); soft.gain.value = 0.16; o2.connect(soft).connect(g);
    g.connect(this.bus); for (const v of [o, o2, vib]) { v.start(t); v.stop(at + 0.6); }
  }
  update() {
    const c = this.s.ctx;
    if (!c || this.mood === 'none') return;
    if (!this.drones) { const m = this.mood; this.mood = 'none'; this.play(m); }
    const p = PARTS[this.mood as Exclude<Mood, "none">], dur = 60 / p.bpm / 4, now = c.currentTime;
    if (this.next < now - 0.3) this.next = now + 0.05; // 멈췄다 돌아왔을 때 밀린 박자를 버린다
    while (this.next < now + 0.14) {
      const t = this.next, d = p.drum[this.i % p.drum.length], b = p.bass[this.i % p.bass.length];
      if (d === 'X') this.drum(t, 0.85, 52, 0.75); else if (d === 'x') this.drum(t, 0.45, 74, 0.4);
      if (p.tap[this.i % p.tap.length] === 'x') this.click(t, 0.09 + (this.i % 4 === 0 ? 0.06 : 0), 1500, 0.06);
      if (b !== '.') this.bass(t, p.root * 2 * Math.pow(2, SCALE[+b] / 12), dur * 1.7);
      this.i++; this.next += dur;
    }
    if (p.wail && now > this.sing) { this.wail(now + 0.05, PHRASES[this.phrase++ % PHRASES.length], p.root, 0.3); this.sing = now + p.wail * (0.8 + Math.random() * 0.4) + 2.5; }
  }
}
