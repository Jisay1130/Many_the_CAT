// 장면 음악의 재생. 곡은 music/cues.ts에 적혀 있고, `npm run music`으로 구운 파일을 되풀이한다.
import type { Sound } from './audio';
import type { Mood as Piece } from './music/cues';
import tunes from './music/tunes.json';

interface Cue { len: number; from: number; start: number }
const FILES = import.meta.glob<string>('./music/baked/*.m4a', { query: '?url', import: 'default', eager: true });
const cueOf = (m: Piece): Cue => tunes[m];
/** finale는 theme을, triumph는 crown을 절정 앞에서 시작한다 */
const fileOf = (m: Piece): Piece => (m === 'finale' ? 'theme' : m === 'triumph' ? 'crown' : m);
interface Tune { bed: AudioBuffer; tense?: AudioBuffer }

export type Mood = 'none' | Piece;
/** 풀어서 함께 들고 있을 곡의 수. 곡 하나가 40MB 남짓이다 */
const KEEP = 4;
/** 되돌아갈 때 겹치는 시간 */
const LAP = 1.4;
interface Deck { mood: Piece; cue: Cue; tune: Tune; out: GainNode; drive: GainNode; nodes: AudioBufferSourceNode[]; /** 악보의 0초가 놓인 오디오 시각 */ base: number; next: number }

export class Score {
  mood: Mood = 'none';
  private bus: GainNode | null = null; private ready = new Map<string, Tune>(); private coming = new Map<string, Promise<Tune>>(); private deck: Deck | null = null; private held: { mood: Piece; at: number } | null = null; private tense = 0; private turn: { at: number; base: number } | null = null;
  constructor(private s: Sound) {}

  /** 곧 쓸 곡을 미리 받아 둔다 */
  prepare(...moods: Piece[]) { for (const m of moods) this.load(m).catch(() => {}); }
  private load(m: Piece): Promise<Tune> {
    const key = fileOf(m), done = this.ready.get(key); if (done) { this.ready.delete(key); this.ready.set(key, done); return Promise.resolve(done); }
    const now = this.coming.get(key); if (now) return now;
    const get = async (name: string) => { const url = FILES[`./music/baked/${name}.m4a`]; if (!url) return undefined; const r = await fetch(url); if (!r.ok) throw new Error(`${name}: ${r.status}`); return (this.s.ctx ?? new OfflineAudioContext(2, 1, 48000)).decodeAudioData(await r.arrayBuffer()); };
    const p = Promise.all([get(key), get(`${key}-tense`)]).then(([bed, tense]) => {
      const t = { bed: bed!, tense }; this.ready.set(key, t); for (const k of [...this.ready.keys()]) if (this.ready.size > KEEP && k !== key && k !== (this.deck && fileOf(this.deck.mood))) this.ready.delete(k); return t;
    }).finally(() => this.coming.delete(key));
    this.coming.set(key, p); return p;
  }

  play(mood: Mood) {
    const paused = !!this.held; this.held = null; if (mood === this.mood && !paused) return;
    this.mood = mood; this.stop(0.55); if (mood === 'none') return;
    this.load(mood).then((b) => { if (this.mood === mood && !this.deck && !this.held) this.begin(mood, b, cueOf(mood).start, 0.25); }, () => { /* 음악 없이도 게임은 이어진다 */ });
  }
  /** 멈춤 화면. 이어 할 때 같은 자리에서 다시 흐른다 */
  hold(on: boolean) {
    if (on) { const d = this.deck, c = this.s.ctx; if (this.mood === 'none') return; this.held = { mood: this.mood, at: d && c ? c.currentTime - d.base : cueOf(this.mood).start }; this.stop(0.12); return; }
    const h = this.held; this.held = null; if (!h || h.mood !== this.mood) return;
    this.load(h.mood).then((b) => { if (this.mood === h.mood && !this.deck && !this.held) this.begin(h.mood, b, h.at, 0.3); }, () => {});
  }
  /** 0이면 바탕만, 1이면 긴장한 층까지 모두 들린다 */
  tension(v: number) { this.tense = v; const d = this.deck, c = this.s.ctx; if (d?.tune.tense && c) d.drive.gain.setTargetAtTime(v, c.currentTime, v > d.drive.gain.value ? 0.35 : 1.4); }

  private stop(fade: number) {
    const d = this.deck, c = this.s.ctx; this.deck = this.turn = null; if (!d || !c) return; const t = c.currentTime;
    d.out.gain.cancelScheduledValues(t); d.out.gain.setTargetAtTime(0, t, fade); for (const n of d.nodes) n.stop(t + fade * 7);
  }
  private begin(mood: Piece, tune: Tune, at: number, fade: number) {
    const c = this.s.ctx; if (!c) { this.mood = 'none'; return; }
    if (!this.bus) { this.bus = c.createGain(); this.bus.gain.value = 1.2; this.bus.connect(this.s.master); }
    const cue = cueOf(mood), out = c.createGain(), drive = c.createGain(), t = c.currentTime + 0.05; if (at >= cue.len) at = cue.from + ((at - cue.from) % (cue.len - cue.from));
    out.gain.setValueAtTime(0, t); out.gain.setTargetAtTime(1, t, fade); drive.gain.value = this.tense; drive.connect(out); out.connect(this.bus);
    this.deck = { mood, cue, tune, out, drive, nodes: [], base: t - at, next: t - at + cue.len }; this.lay(t, at, 0);
  }
  /** 바탕과 긴장한 층을 같은 시각에 놓는다. 앞의 꼬리는 그대로 두고 겹친다 */
  private lay(t: number, at: number, fade: number) {
    const c = this.s.ctx!, d = this.deck!;
    for (const [buf, to] of [[d.tune.bed, d.out], [d.tune.tense, d.drive]] as const) {
      if (!buf) continue; const n = c.createBufferSource(), g = c.createGain(); n.buffer = buf; g.gain.setValueAtTime(fade ? 0 : 1, t); if (fade) g.gain.linearRampToValueAtTime(1, t + fade);
      n.connect(g).connect(to); n.start(t, at); d.nodes.push(n); n.onended = () => { d.nodes = d.nodes.filter((q) => q !== n); g.disconnect(); };
    }
  }
  update() {
    const d = this.deck, c = this.s.ctx; if (!d || !c) return;
    if (d.next - c.currentTime < 8) { // 끝이 다가오면 다음 바퀴를 미리 놓는다
      const lap = Math.min(LAP, d.cue.from), t = Math.max(c.currentTime + 0.05, d.next - lap); this.lay(t, d.cue.from - lap, lap); this.turn = { at: d.next, base: d.next - d.cue.from }; d.next += d.cue.len - d.cue.from;
    }
    if (this.turn && c.currentTime > this.turn.at) { d.base = this.turn.base; this.turn = null; }
  }
}
