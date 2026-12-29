// 이야기 모드의 규칙. 화면을 모르는 순수 로직이라 테스트에서 그대로 돌릴 수 있다.
import { clamp } from '../terrain';

export type Result = '' | 'won' | 'lost';
const pull = <T>(list: T[]) => list.splice(0);
export { pull };

export function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ── 1장. 고통의 상자: 숨을 고르며 앞발을 빼지 않는다 ──
export const BOX = { breaths: 7, inhale: 2.4, exhale: 2.6, grace: 0.5, start: 30, calm: 6.5 };
export interface BoxSim { t: number; fear: number; breath: number; inhale: boolean; ok: boolean; result: Result; events: ('in' | 'out' | 'breath' | 'won' | 'lost')[] }
export const createBox = (): BoxSim => ({ t: 0, fear: BOX.start, breath: 0, inhale: true, ok: true, result: '', events: ['in'] });

export function stepBox(s: BoxSim, hold: boolean, dt: number) {
  if (s.result) return;
  s.t += dt;
  const cycle = BOX.inhale + BOX.exhale, n = Math.floor(s.t / cycle), c = s.t - n * cycle, inhale = c < BOX.inhale;
  if (inhale !== s.inhale) { s.inhale = inhale; s.events.push(inhale ? 'in' : 'out'); }
  if (n > s.breath) { s.breath = n; s.events.push('breath'); }
  const since = inhale ? c : c - BOX.inhale;
  s.ok = hold === inhale || since < BOX.grace;
  s.fear += (1.8 + s.breath * 0.8) * dt; // 고통은 점점 세진다
  if (hold === inhale) s.fear -= BOX.calm * dt;
  else if (since >= BOX.grace) s.fear += (13 + s.breath * 2) * dt;
  s.fear = clamp(s.fear, 0, 100);
  if (s.fear >= 100) { s.result = 'lost'; s.events.push('lost'); }
  else if (s.breath >= BOX.breaths) { s.result = 'won'; s.events.push('won'); }
}

// ── 2장. 사냥하는 빛: 붉은 눈이 딴 데를 볼 때만 다가간다 ──
export const SEEK = { far: 5.2, near: 1.15, walk: 0.74, warn: 0.62, away: [1.5, 2.8], stare: [1.1, 2.1], alarm: 125, calm: 9, voice: 5.5, hold: 14, sweep: 1.6, lo: 0.36, hi: 0.64, grabs: 3 } as const;
export interface SeekInput { go: boolean; voice: boolean; grab: boolean }
export interface SeekSim {
  phase: 'stalk' | 'friend' | 'catch'; eye: 'away' | 'turn' | 'stare'; t: number; et: number; wait: number; /** 붉은 눈까지의 거리 */ d: number; v: number; alert: number;
  /** 붙잡을 때 붉은 눈이 오가는 자리 0~1 */ p: number; tries: number; held: boolean; result: Result; cause: '' | 'milk'; rand: () => number;
  events: ('turn' | 'stare' | 'away' | 'seen' | 'half' | 'milk' | 'stay' | 'slip' | 'won' | 'lost')[];
}
export const createSeek = (seed = 1): SeekSim => ({ phase: 'stalk', eye: 'away', t: 0, et: 0, wait: 2.6, d: SEEK.far, v: 0, alert: 0, p: 0, tries: 0, held: false, result: '', cause: '', rand: rng(seed), events: [] });

export function stepSeek(s: SeekSim, i: SeekInput, dt: number) {
  if (s.result) return;
  const lose = (cause: SeekSim['cause']) => { s.result = 'lost'; s.cause = cause; s.events.push('lost'); }, pick = ([a, b]: readonly [number, number] | readonly number[]) => a + s.rand() * (b - a);
  s.t += dt; s.et += dt;
  const grab = i.grab && !s.held; s.held = i.grab;
  s.v += ((i.go && s.phase === 'stalk' ? SEEK.walk : 0) - s.v) * Math.min(1, dt * 9);
  if (s.phase === 'stalk') {
    const half = (SEEK.far + SEEK.near) / 2, was = s.d; s.d = Math.max(SEEK.near, s.d - s.v * dt); if (was > half && s.d <= half) s.events.push('half');
    if (s.et >= s.wait) {
      s.et = 0; s.eye = s.eye === 'away' ? 'turn' : s.eye === 'turn' ? 'stare' : 'away'; s.wait = s.eye === 'turn' ? SEEK.warn : pick(SEEK[s.eye]); s.events.push(s.eye);
    }
    // 멈추는 데 걸리는 짧은 시간은 봐준다
    const moving = s.v / SEEK.walk;
    if (s.eye === 'stare' && s.et > 0.18 && moving > 0.1) { if (s.alert < 1) s.events.push('seen'); s.alert += SEEK.alarm * moving * dt; } else s.alert = Math.max(0, s.alert - SEEK.calm * dt);
    if (s.alert >= 100) { lose(''); return; }
    if (s.d <= SEEK.near) { s.phase = 'friend'; s.t = 0; s.events.push('milk'); }
  } else if (s.phase === 'friend') {
    if (i.voice) { s.phase = 'catch'; s.t = 0; s.events.push('stay'); } else if (s.t > SEEK.voice) lose('milk');
  } else {
    s.p = 0.5 - 0.5 * Math.cos(s.t * SEEK.sweep);
    if (grab && s.t > 0.4) {
      if (s.p >= SEEK.lo && s.p <= SEEK.hi) { s.result = 'won'; s.events.push('won'); return; }
      s.tries++; s.events.push('slip'); if (s.tries >= SEEK.grabs) { lose('milk'); return; }
    }
    if (s.t > SEEK.hold) lose('milk');
  }
}

// ── 3장. 수확기 구조 비행 ──
export const FLIGHT = { spawn: 430, wormAt: 92, pickR: 10, pickAlt: 10, pickSpeed: 9, pickTime: 1.5, safe: 125, swallow: 52, speed: 34, climb: 15, turn: 1.25 };
export interface FlightInput { fwd: number; turn: number; lift: number }
export interface FlightSim {
  t: number; x: number; z: number; alt: number; yaw: number; speed: number; vy: number;
  crew: { x: number; z: number; p: number; aboard: boolean }[];
  worm: number; result: Result; cause: '' | 'crew' | 'near'; events: ('aboard' | 'full' | 'sign' | 'close' | 'swallow')[];
}
export const createFlight = (): FlightSim => ({
  t: 0, x: 0, z: FLIGHT.spawn, alt: 26, yaw: Math.PI, speed: 20, vy: 0,
  crew: [[-30, 14], [27, 22], [6, -33]].map(([x, z]) => ({ x, z, p: 0, aboard: false })),
  worm: FLIGHT.wormAt, result: '', cause: '', events: [],
});

/** alt는 지면으로부터의 높이. 수확기는 원점에 있다. */
export function stepFlight(s: FlightSim, i: FlightInput, dt: number) {
  if (s.result) return;
  s.t += dt;
  s.yaw += i.turn * FLIGHT.turn * dt;
  s.speed += (i.fwd * (i.fwd < 0 ? FLIGHT.speed * 0.4 : FLIGHT.speed) - s.speed) * Math.min(1, dt * 1.7);
  s.vy += (i.lift * FLIGHT.climb - s.vy) * Math.min(1, dt * 3);
  s.x += Math.sin(s.yaw) * s.speed * dt; s.z += Math.cos(s.yaw) * s.speed * dt;
  const far = Math.hypot(s.x, s.z);
  if (far > 560) { s.x *= 560 / far; s.z *= 560 / far; }
  s.alt = clamp(s.alt + s.vy * dt, 2.6, 95);
  // 수확기 몸체와는 부딪히지 않고 밀려난다
  const d = Math.hypot(s.x, s.z);
  if (d < 17 && s.alt < 17) { s.x *= 17 / (d || 1); s.z *= 17 / (d || 1); s.speed *= 0.9; }

  for (const c of s.crew) {
    if (c.aboard) continue;
    const near = Math.hypot(c.x - s.x, c.z - s.z) < FLIGHT.pickR && s.alt < FLIGHT.pickAlt && Math.abs(s.speed) < FLIGHT.pickSpeed;
    c.p = clamp(c.p + (near ? dt / FLIGHT.pickTime : -dt * 0.5), 0, 1);
    if (c.p >= 1) { c.aboard = true; s.events.push(s.crew.every((q) => q.aboard) ? 'full' : 'aboard'); }
  }
  const before = s.worm;
  s.worm -= dt;
  const full = s.crew.every((c) => c.aboard);
  if (full && s.worm > 12) s.worm = 12; // 다 태우면 곧바로 절정으로
  if (before > 55 && s.worm <= 55 && !full) s.events.push('sign');
  if (before > 20 && s.worm <= 20 && !full) s.events.push('close');
  if (s.worm <= 0 || (full && Math.hypot(s.x, s.z, s.alt) > FLIGHT.safe && s.worm < 10)) {
    s.worm = 0; s.events.push('swallow');
    const caught = Math.hypot(s.x, s.z) < FLIGHT.swallow && s.alt < 48;
    s.result = full && !caught ? 'won' : 'lost'; s.cause = caught ? 'near' : full ? '' : 'crew';
  }
}

// ── 5장과 8장. 결투 ──
export interface DuelRules {
  myHp: number; foeHp: number; shield: boolean; wind: number; idle: [number, number]; open: number;
  /** 앞발을 뻗는 속도와, 명중하는 구간 */
  rate: number; lo: number; hi: number; chain: [number, number]; feint: number; voices: number;
}
export const CAVE: DuelRules = { myHp: 4, foeHp: 4, shield: true, wind: 1.0, idle: [0.8, 1.5], open: 2.8, rate: 0.6, lo: 0.6, hi: 0.88, chain: [1, 1], feint: 0, voices: 1 };
export const ARENA: DuelRules = { myHp: 5, foeHp: 6, shield: false, wind: 0.78, idle: [0.6, 1.2], open: 1.9, rate: 0.95, lo: 0.6, hi: 0.86, chain: [1, 3], feint: 0.22, voices: 2 };
export const DODGE = { active: 0.46, cooldown: 0.62 };
export type FoeState = 'circle' | 'wind' | 'strike' | 'open' | 'done';
/** 공격 방향: -1 매니의 왼쪽에서, 1 오른쪽에서, 0 위에서 덮치기 */
export type Side = -1 | 0 | 1;
export interface DuelInput { dodge: Side | null; hold: boolean; voice: boolean }
export interface DuelSim {
  r: DuelRules; t: number; hp: number; foeHp: number; foe: FoeState; ft: number; wait: number; side: Side; left: number; feinted: boolean;
  dodge: Side | null; dt: number; charge: number; voices: number; stunned: boolean; result: Result; rand: () => number;
  events: ('wind' | 'feint' | 'dodged' | 'hurt' | 'open' | 'hit' | 'fast' | 'late' | 'voice' | 'won' | 'lost')[];
}
export const createDuel = (r: DuelRules, seed = 1): DuelSim => ({
  r, t: 0, hp: r.myHp, foeHp: r.foeHp, foe: 'circle', ft: 0, wait: 1.6, side: 1, left: 1, feinted: false,
  dodge: null, dt: 9, charge: 0, voices: r.voices, stunned: false, result: '', rand: rng(seed), events: [],
});

export function stepDuel(s: DuelSim, i: DuelInput, dt: number) {
  if (s.result) return;
  const R = s.r, to = (f: FoeState) => { s.foe = f; s.ft = 0; };
  const rest = () => { to('circle'); s.stunned = false; s.charge = 0; s.wait = R.idle[0] + s.rand() * (R.idle[1] - R.idle[0]); s.left = R.chain[0] + Math.floor(s.rand() * (R.chain[1] - R.chain[0] + 1)); };
  const wind = () => { to('wind'); s.side = ([-1, 0, 1] as Side[])[Math.floor(s.rand() * 3)]; s.feinted = s.rand() >= R.feint; s.events.push('wind'); };
  s.t += dt; s.ft += dt; s.dt += dt;
  if (i.dodge !== null && s.dt > DODGE.cooldown) { s.dodge = i.dodge; s.dt = 0; }
  if (i.voice && s.voices > 0 && (s.foe === 'circle' || s.foe === 'wind')) {
    s.voices--; s.stunned = true; s.charge = 0; to('open'); s.events.push('voice'); return;
  }
  if (s.foe === 'circle') { if (s.ft >= s.wait) wind(); }
  else if (s.foe === 'wind') {
    if (!s.feinted && s.ft > R.wind * 0.45) { // 속임 동작: 방향을 바꾸는 대신 준비가 길어진다
      s.feinted = true; s.side = s.side === 0 ? 1 : ((-s.side) as Side); s.ft = R.wind * 0.1; s.events.push('feint');
    }
    if (s.ft >= R.wind) {
      to('strike');
      const safe = s.dt < DODGE.active && s.dodge === (s.side === 0 ? 0 : -s.side);
      if (safe) { s.left--; s.events.push('dodged'); }
      else { s.hp--; s.left = -1; s.events.push('hurt'); if (s.hp <= 0) { s.result = 'lost'; s.events.push('lost'); } }
    }
  } else if (s.foe === 'strike') {
    if (s.ft > 0.42) { if (s.left < 0) rest(); else if (s.left > 0) wind(); else { to('open'); s.charge = 0; s.events.push('open'); } }
  } else if (s.foe === 'open') {
    if (i.hold) {
      s.charge += R.rate * dt;
      if (s.charge >= 1) { s.events.push('late'); rest(); }
    } else if (s.charge > 0.02) {
      if (s.charge >= R.lo && s.charge <= R.hi) {
        s.foeHp--; s.events.push('hit');
        if (s.foeHp <= 0) { s.result = 'won'; to('done'); s.events.push('won'); return; }
      } else s.events.push(s.charge < R.lo ? 'fast' : 'late');
      rest();
    }
    if (s.foe === 'open' && s.ft > R.open + (s.stunned ? 0.8 : 0) + (i.hold ? 1.2 : 0)) rest();
  }
}

// ── 6장. 깊은 물: 셋 가운데 진짜 우유를 찾는다 ──
export const DREAM = { time: [13, 12, 11, 10, 9.5], ready: 0.7, walk: 3.4, fall: 2.6, misses: 3, lies: 10 };
export interface DreamSim {
  phase: 'ask' | 'walk' | 'fall'; t: number; round: number; miss: number; /** 진짜가 선 자리 */ right: Side; picked: Side | null; /** 왼쪽부터 거짓말의 번호. 진짜 자리는 -1 */ lies: number[];
  result: Result; rand: () => number; deck: number[]; events: ('ask' | 'right' | 'wrong' | 'late' | 'won' | 'lost')[];
}
function deal(s: DreamSim) {
  if (s.deck.length < 2) { s.deck = Array.from({ length: DREAM.lies }, (_, i) => i); for (let i = s.deck.length - 1; i > 0; i--) { const j = Math.floor(s.rand() * (i + 1)); [s.deck[i], s.deck[j]] = [s.deck[j], s.deck[i]]; } }
  const at = Math.floor(s.rand() * 3); s.right = (at - 1) as Side; s.lies = [0, 1, 2].map((k) => (k === at ? -1 : s.deck.pop()!)); s.phase = 'ask'; s.t = 0; s.picked = null; s.events.push('ask');
}
export function createDream(seed = 1): DreamSim { const s: DreamSim = { phase: 'ask', t: 0, round: 0, miss: 0, right: 0, picked: null, lies: [], result: '', rand: rng(seed), deck: [], events: [] }; deal(s); return s; }
export function stepDream(s: DreamSim, pick: Side | null, dt: number) {
  if (s.result) return;
  s.t += dt;
  if (s.phase === 'ask') {
    const late = s.t >= DREAM.time[s.round];
    if (!late && (pick === null || s.t < DREAM.ready)) return;
    s.picked = late ? null : pick; s.t = 0;
    if (!late && pick === s.right) { s.phase = 'walk'; s.events.push('right'); return; }
    s.miss++; s.phase = 'fall'; s.events.push(late ? 'late' : 'wrong');
  } else if (s.phase === 'walk') {
    if (s.t < DREAM.walk) return;
    if (++s.round >= DREAM.time.length) { s.result = 'won'; s.events.push('won'); } else deal(s);
  } else if (s.t >= DREAM.fall) { if (s.miss >= DREAM.misses) { s.result = 'lost'; s.events.push('lost'); } else deal(s); }
}

// ── 7장. 벌레 타기 ──
export const RIDE = {
  wait: 9.5, window: 1.9, lo: 0.42, hi: 0.86, tries: 3, length: 1750, v0: 25, v1: 37, half: 46, lead: 34,
  hit: 34, gust: 40, warn: 1.7, blow: 1.5, regen: 1.3,
};
export interface RideInput { steer: number; brace: boolean; jump: boolean }
export interface RideSim {
  phase: 'wait' | 'mount' | 'ride'; t: number; tries: number; d: number; x: number; a: number; v: number; grip: number; gold: number;
  rocks: { d: number; x: number; r: number; broken: boolean }[]; nips: { d: number; x: number; got: boolean }[];
  /** 돌풍이 불어오는 지점들 */
  gusts: number[]; gt: number; result: Result; events: ('come' | 'mount' | 'miss' | 'crash' | 'gold' | 'warn' | 'held' | 'slip' | 'won' | 'lost')[];
}
export function createRide(seed = 1): RideSim {
  const rand = rng(seed), rocks: RideSim['rocks'] = [], nips: RideSim['nips'] = [];
  let x = 0;
  for (let d = 190; d < RIDE.length - 60; d += 74 - (d / RIDE.length) * 16) {
    // 지나온 쪽 앞을 막아 방향을 바꾸게 한다
    const gap = clamp(x + (rand() - 0.5) * 66, -RIDE.half + 12, RIDE.half - 12), r = 5.5 + rand() * 4;
    rocks.push({ d, x: clamp(gap + (x > gap ? 1 : -1) * (r + 13), -RIDE.half, RIDE.half), r, broken: false });
    if (rand() < 0.6) nips.push({ d: d + 6, x: gap, got: false });
    x = gap;
  }
  return { phase: 'wait', t: 0, tries: 0, d: 0, x: 0, a: 0, v: RIDE.v0, grip: 100, gold: 0, rocks, nips, gusts: [420, 760, 1060, 1330, 1560], gt: -1, result: '', events: [] };
}

/** x, d는 벌레 머리의 위치. a는 진행 방향에서 틀어진 각도. */
export function stepRide(s: RideSim, i: RideInput, dt: number) {
  if (s.result) return;
  s.t += dt;
  if (s.phase === 'wait') { if (s.t >= RIDE.wait) { s.phase = 'mount'; s.t = 0; s.events.push('come'); } return; }
  if (s.phase === 'mount') {
    const u = s.t / RIDE.window;
    if (i.jump && u >= RIDE.lo && u <= RIDE.hi) { s.phase = 'ride'; s.t = 0; s.events.push('mount'); }
    else if (u >= 1 || (i.jump && u > 0.12)) {
      s.tries++; s.t = 0; s.grip -= 12; s.events.push('miss');
      if (s.tries >= RIDE.tries) { s.result = 'lost'; s.events.push('lost'); }
    }
    return;
  }
  s.v = RIDE.v0 + (RIDE.v1 - RIDE.v0) * clamp(s.d / RIDE.length, 0, 1);
  const steer = i.steer * (i.brace ? 0.35 : 1);
  s.a += (steer * 0.62 - s.a) * Math.min(1, dt * 1.9);
  s.d += Math.cos(s.a) * s.v * dt; s.x += Math.sin(s.a) * s.v * dt;
  if (Math.abs(s.x) > RIDE.half + 8) { s.x = Math.sign(s.x) * (RIDE.half + 8); s.a *= 0.8; }
  s.grip = Math.min(100, s.grip + (i.brace ? 0 : RIDE.regen) * dt);
  for (const k of s.rocks) if (!k.broken && Math.abs(k.d - s.d) < 5 && Math.abs(k.x - s.x) < k.r + 5) { k.broken = true; s.grip -= RIDE.hit; s.a += Math.sign(s.x - k.x || 1) * 0.35; s.events.push('crash'); }
  for (const n of s.nips) if (!n.got && Math.abs(n.d - s.d) < 6 && Math.abs(n.x - s.x) < 9) { n.got = true; s.gold++; s.grip = Math.min(100, s.grip + 10); s.events.push('gold'); }
  if (s.gt < 0 && s.gusts.length && s.d >= s.gusts[0]) { s.gusts.shift(); s.gt = 0; s.events.push('warn'); }
  if (s.gt >= 0) {
    const was = s.gt; s.gt += dt;
    if (was < RIDE.warn && s.gt >= RIDE.warn) { if (i.brace) s.events.push('held'); else { s.grip -= RIDE.gust; s.events.push('slip'); } }
    if (s.gt > RIDE.warn + RIDE.blow) s.gt = -1;
  }
  if (s.grip <= 0) { s.grip = 0; s.result = 'lost'; s.events.push('lost'); }
  else if (s.d >= RIDE.length) { s.result = 'won'; s.events.push('won'); }
}

// ── 건너뛰기: 손을 대지 않고 이긴 자리로 보낸다. 결말 장면은 이 상태에서 이어진다 ──
type Skippable = { result: Result; events: unknown[] };
const won = <S extends Skippable>(s: S, end: Partial<S>) => { if (s.result) return; Object.assign(s, end, { result: 'won' }); s.events.length = 0; s.events.push('won'); };
export const skipBox = (s: BoxSim) => won(s, { breath: BOX.breaths, fear: Math.min(s.fear, 60) });
export const skipSeek = (s: SeekSim) => won(s, { phase: 'catch', eye: 'away', d: SEEK.near, v: 0, alert: 0, p: 0.5 });
export const skipDuel = (s: DuelSim) => won(s, { foeHp: 0, foe: 'done', ft: 0, charge: 0 });
export const skipDream = (s: DreamSim) => won(s, { phase: 'walk', t: DREAM.walk, round: DREAM.time.length });
export const skipRide = (s: RideSim) => won(s, { phase: 'ride', d: RIDE.length, x: 0, a: 0, v: RIDE.v1, gusts: [], gt: -1 });
/** 수확기가 삼켜지는 순간까지만 보낸다. 다음 걸음에서 이긴다 */
export function skipFlight(s: FlightSim) {
  if (s.result) return;
  for (const c of s.crew) { c.aboard = true; c.p = 1; }
  Object.assign(s, { x: -90, z: 90, alt: 50, speed: 0, vy: 0, worm: 0.001 }); s.events.length = 0;
}
