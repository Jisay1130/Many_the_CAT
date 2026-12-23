// 게임 규칙. 화면, 소리, 입력 장치를 모르는 순수 로직이라 테스트에서 그대로 돌릴 수 있다.
import {
  BOWLS, PLANTS, PLAY_HALF, ROCKS, SHELTER, SHELTER_R, START, clamp, onRock, scatterPlants,
} from './terrain';
import type { Upgrades } from './save';

/** 난이도는 여기 숫자만 바꾸면 된다. */
export const RULES = {
  goal: 5,
  sneakSpeed: 3.4,
  runSpeed: 8.8,
  noiseRun: 32,
  noiseHarvest: 21,
  noiseDecay: 14,
  noiseDecayLoaf: 30,
  rockDamping: 0.15,
  hearAt: 38,
  harvestTime: 2.2,
  waterIdle: 0.3,
  waterSneak: 0.45,
  waterRun: 1.0,
  waterLoaf: 0.1,
  waterPlant: 10,
  waterBowl: 45,
  strikeRadius: 5.5,
  telegraph: 2.3,
  /** 공격 준비 중에도 소리가 나면 이 속도로 발밑을 따라온다 (달리기보다 빠르다) */
  telegraphChase: 11,
  breachTime: 3.8,
  meowRange: 26,
  meowCooldown: 12,
  meowLock: 7,
  wormPace: 0.88,
  /** 쿵쿵이: 꽂고 나서 울리기까지, 울리는 시간 */
  thumperDelay: 2.5,
  thumperTime: 24,
};
export type Rules = typeof RULES;

/** 이야기 3장 '달빛 사막'. 짧고 너그럽다. */
export const storyRules = (up: Upgrades): Rules => ({ ...rulesFor(1, up), goal: 3 });

/** 탐험이 거듭될수록 벌레는 예민하고 빨라지며, 강화한 능력이 이를 상쇄한다. */
export function rulesFor(stage: number, up: Upgrades): Rules {
  const n = Math.min(stage - 1, 9), thirst = (1 + n * 0.05) * (1 - up.suit * 0.13);
  return {
    ...RULES,
    noiseRun: RULES.noiseRun * (1 - up.paws * 0.14),
    noiseHarvest: RULES.noiseHarvest * (1 + n * 0.02),
    hearAt: RULES.hearAt - n * 1.2,
    wormPace: RULES.wormPace + n * 0.05,
    telegraph: RULES.telegraph - n * 0.1,
    harvestTime: RULES.harvestTime * (1 - up.claws * 0.17),
    waterIdle: RULES.waterIdle * thirst, waterSneak: RULES.waterSneak * thirst,
    waterRun: RULES.waterRun * thirst, waterLoaf: RULES.waterLoaf * thirst,
    meowRange: RULES.meowRange + up.voice * 5,
    meowCooldown: RULES.meowCooldown - up.voice * 2,
  };
}

export type Mode = 'idle' | 'sneak' | 'run' | 'loaf' | 'harvest';
export type WormState = 'roam' | 'hunt' | 'telegraph' | 'breach' | 'dive';
export type GameEvent =
  | 'meow' | 'heard' | 'telegraph' | 'breach' | 'swallowed' | 'parched'
  | 'harvested' | 'drink' | 'won' | 'needMore' | 'edge' | 'planted' | 'thump' | 'thumperGone' | 'noThumper';

export interface Input {
  /** 월드 기준 이동 방향 (길이 0~1) */
  mx: number; mz: number;
  run: boolean; loaf: boolean; harvest: boolean; meow: boolean;
  thumper?: boolean;
}

export const NO_INPUT: Input = { mx: 0, mz: 0, run: false, loaf: false, harvest: false, meow: false };

export interface Sim {
  rules: Rules;
  stage: number;
  phase: 'play' | 'won' | 'lost';
  cause: '' | 'worm' | 'water';
  time: number;
  noise: number;
  water: number;
  catnip: number;
  cat: { x: number; z: number; heading: number; speed: number; mode: Mode; onRock: boolean };
  plants: { x: number; z: number; progress: number; taken: boolean }[];
  bowls: { x: number; z: number; used: boolean }[];
  worm: {
    x: number; z: number; heading: number; speed: number; state: WormState; t: number;
    tx: number; tz: number; lock: number; dirX: number; dirZ: number; caught: boolean;
  };
  meowCd: number;
  /** 남은 쿵쿵이와, 지금 꽂혀 있는 쿵쿵이 */
  thumpers: number;
  thumper: { x: number; z: number; t: number } | null;
  events: GameEvent[];
  rand: () => number;
  wasAtShelter: boolean;
  wasAtEdge: boolean;
}

function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const NO_UPGRADES: Upgrades = { paws: 0, suit: 0, claws: 0, voice: 0 };

export function createSim(seed = 1, stage = 1, up: Upgrades = NO_UPGRADES, rules = rulesFor(stage, up)): Sim {
  const rand = rng(seed), spots = stage > 1 ? scatterPlants(rand, PLANTS.length) : PLANTS;
  return {
    rules, stage,
    phase: 'play', cause: '', time: 0, noise: 0, water: 100, catnip: 0,
    cat: { x: START.x, z: START.z, heading: 2.4, speed: 0, mode: 'idle', onRock: true },
    plants: spots.map((p) => ({ ...p, progress: 0, taken: false })),
    bowls: BOWLS.map((b) => ({ ...b, used: false })),
    worm: {
      x: -10, z: 95, heading: 0, speed: 7, state: 'roam', t: 0,
      tx: -20, tz: 80, lock: 0, dirX: 1, dirZ: 0, caught: false,
    },
    meowCd: 0, thumpers: 1, thumper: null, events: [], rand, wasAtShelter: false, wasAtEdge: false,
  };
}

export function nearestPlant(s: Sim, range = Infinity) {
  let best: Sim['plants'][number] | null = null, bd = range;
  for (const p of s.plants) {
    if (p.taken) continue;
    const d = Math.hypot(p.x - s.cat.x, p.z - s.cat.z);
    if (d < bd) { bd = d; best = p; }
  }
  return best;
}

const turn = (from: number, to: number, max: number) => {
  const d = Math.atan2(Math.sin(to - from), Math.cos(to - from));
  return from + clamp(d, -max, max);
};

const WORM_GAP = 5;

/** 벌레는 바위 속으로 들어갈 수 없으므로 목표를 바위 바깥으로 밀어낸다. */
function outsideRocks(x: number, z: number): [number, number] {
  for (const k of ROCKS) {
    const dx = x - k.x, dz = z - k.z, d = Math.hypot(dx, dz) || 0.001;
    const min = k.r + WORM_GAP;
    if (d < min) { x = k.x + (dx / d) * min; z = k.z + (dz / d) * min; }
  }
  return [x, z];
}

function setTarget(s: Sim, x: number, z: number) {
  [s.worm.tx, s.worm.tz] = outsideRocks(x, z);
}

function pickRoam(s: Sim) {
  const a = s.rand() * Math.PI * 2, r = 46 + s.rand() * 26;
  setTarget(s, clamp(s.cat.x + Math.cos(a) * r, -PLAY_HALF, PLAY_HALF),
    clamp(s.cat.z + Math.sin(a) * r, -PLAY_HALF, PLAY_HALF));
}

function stepCat(s: Sim, i: Input, dt: number) {
  const c = s.cat, R = s.rules;
  const len = Math.hypot(i.mx, i.mz);
  const plant = i.harvest ? nearestPlant(s, 2.4) : null;
  if (plant) c.mode = 'harvest';
  else if (i.loaf) c.mode = 'loaf';
  else if (len > 0.1) c.mode = i.run ? 'run' : 'sneak';
  else c.mode = 'idle';

  const want = c.mode === 'run' ? R.runSpeed : c.mode === 'sneak' ? R.sneakSpeed : 0;
  c.speed += (want - c.speed) * Math.min(1, dt * (want > c.speed ? 7 : 11));
  if (c.speed < 0.02) c.speed = 0;
  if (len > 0.1 && want > 0) c.heading = turn(c.heading, Math.atan2(i.mx, i.mz), dt * 9);
  if (plant) c.heading = turn(c.heading, Math.atan2(plant.x - c.x, plant.z - c.z), dt * 6);

  const nx = c.x + Math.sin(c.heading) * c.speed * dt, nz = c.z + Math.cos(c.heading) * c.speed * dt;
  c.x = clamp(nx, -PLAY_HALF, PLAY_HALF);
  c.z = clamp(nz, -PLAY_HALF, PLAY_HALF);
  const edge = c.x !== nx || c.z !== nz;
  if (edge && !s.wasAtEdge) s.events.push('edge');
  s.wasAtEdge = edge;
  c.onRock = onRock(c.x, c.z);

  const damp = c.onRock ? R.rockDamping : 1;
  if (c.mode === 'run') s.noise += R.noiseRun * damp * dt;
  else if (c.mode === 'harvest') s.noise += R.noiseHarvest * damp * dt;
  if (c.mode !== 'harvest' && (c.mode !== 'run' || c.onRock))
    s.noise -= (c.mode === 'loaf' ? R.noiseDecayLoaf : R.noiseDecay) * dt;
  s.noise = clamp(s.noise, 0, 100);

  const thirst = { idle: R.waterIdle, sneak: R.waterSneak, run: R.waterRun, loaf: R.waterLoaf, harvest: R.waterSneak };
  s.water = Math.max(0, s.water - thirst[c.mode] * dt);

  for (const p of s.plants) {
    if (p === plant) {
      p.progress += dt / R.harvestTime;
      if (p.progress >= 1) {
        p.taken = true;
        s.catnip++;
        s.water = Math.min(100, s.water + R.waterPlant);
        s.events.push('harvested');
      }
    } else if (!p.taken) p.progress = Math.max(0, p.progress - dt * 0.4);
  }
  for (const b of s.bowls)
    if (!b.used && Math.hypot(b.x - c.x, b.z - c.z) < 1.5) {
      b.used = true;
      s.water = Math.min(100, s.water + R.waterBowl);
      s.events.push('drink');
    }

  s.meowCd = Math.max(0, s.meowCd - dt);
  if (i.meow && s.meowCd <= 0) {
    s.meowCd = R.meowCooldown;
    s.events.push('meow');
    if (s.worm.state === 'roam' || s.worm.state === 'hunt') {
      setTarget(s, c.x + Math.sin(c.heading) * R.meowRange, c.z + Math.cos(c.heading) * R.meowRange);
      s.worm.state = 'hunt'; s.worm.t = 0; s.worm.lock = R.meowLock;
    }
  }
}

/** 쿵쿵이가 울리는 동안 벌레는 고양이 소리를 듣지 못하고 그쪽으로만 간다. */
function stepThumper(s: Sim, i: Input, dt: number) {
  const c = s.cat, w = s.worm, R = s.rules;
  if (i.thumper && !s.thumper) {
    if (s.thumpers <= 0 || c.onRock) s.events.push('noThumper');
    else { s.thumpers--; s.thumper = { x: c.x + Math.sin(c.heading) * 0.9, z: c.z + Math.cos(c.heading) * 0.9, t: 0 }; s.events.push('planted'); }
  }
  const q = s.thumper;
  if (!q) return;
  const before = q.t - R.thumperDelay;
  q.t += dt;
  const now = q.t - R.thumperDelay;
  if (now < 0) return;
  if (before < 0 || Math.floor(before / 1.1) !== Math.floor(now / 1.1)) s.events.push('thump');
  const eaten = w.state === 'breach' && Math.hypot(w.x - q.x, w.z - q.z) < 12;
  if (eaten || now > R.thumperTime) { s.thumper = null; s.events.push('thumperGone'); return; }
  if (w.state === 'roam' || w.state === 'hunt') { setTarget(s, q.x, q.z); if (w.state === 'roam') { w.state = 'hunt'; w.t = 0; } }
  w.lock = Math.max(w.lock, 0.5);
}

function stepWorm(s: Sim, dt: number) {
  const w = s.worm, c = s.cat, R = s.rules;
  w.t += dt;
  w.lock = Math.max(0, w.lock - dt);

  if (w.state === 'roam' || w.state === 'hunt') {
    // 마지막으로 '들은' 위치만 안다. 조용해지면 옛 위치로 간다.
    if (s.noise >= R.hearAt && w.lock <= 0 && !c.onRock) {
      if (w.state === 'roam') { w.state = 'hunt'; w.t = 0; s.events.push('heard'); }
      setTarget(s, c.x, c.z);
    }
    const dx = w.tx - w.x, dz = w.tz - w.z, d = Math.hypot(dx, dz);
    const want = (w.state === 'hunt' ? 12 + s.noise * 0.09 : 6.5) * R.wormPace;
    w.speed += (want - w.speed) * Math.min(1, dt * 1.6);
    w.heading = turn(w.heading, Math.atan2(dx, dz), dt * (d < 16 ? 5 : 2.2));
    const v = Math.min(w.speed, d / Math.max(dt, 1e-4));
    w.x += Math.sin(w.heading) * v * dt;
    w.z += Math.cos(w.heading) * v * dt;
    [w.x, w.z] = outsideRocks(w.x, w.z);
    if (d < 2.5 || w.t > 22) {
      if (w.state === 'hunt' && d < 6) {
        w.state = 'telegraph'; w.t = 0; w.x = w.tx; w.z = w.tz;
        s.events.push('telegraph');
      } else { w.state = 'roam'; w.t = 0; pickRoam(s); }
    }
  } else if (w.state === 'telegraph') {
    if (s.noise >= R.hearAt && w.lock <= 0 && !c.onRock) {
      const dx = c.x - w.x, dz = c.z - w.z, d = Math.hypot(dx, dz) || 1;
      const m = Math.min(d, R.telegraphChase * dt);
      [w.x, w.z] = outsideRocks(w.x + (dx / d) * m, w.z + (dz / d) * m);
    }
    if (w.t >= R.telegraph) {
      const dx = w.x - c.x, dz = w.z - c.z, d = Math.hypot(dx, dz);
      // 빗나가면 고양이 반대쪽으로 넘어가므로 착지에 깔리지 않는다.
      w.dirX = d > 0.5 ? dx / d : Math.sin(w.heading);
      w.dirZ = d > 0.5 ? dz / d : Math.cos(w.heading);
      w.state = 'breach'; w.t = 0;
      s.events.push('breach');
      if (d < R.strikeRadius && !c.onRock) {
        w.caught = true; s.phase = 'lost'; s.cause = 'worm';
        s.events.push('swallowed');
      }
    }
  } else if (w.state === 'breach') {
    if (w.t >= R.breachTime) {
      w.state = 'dive'; w.t = 0;
      [w.x, w.z] = outsideRocks(w.x + w.dirX * 22, w.z + w.dirZ * 22);
      w.speed = 5;
    }
  } else if (w.t > 3) { w.state = 'roam'; w.t = 0; pickRoam(s); }
}

export function step(s: Sim, i: Input, dt: number) {
  if (s.phase !== 'play') {
    // 끝난 뒤에도 벌레의 돌진 연출은 끝까지 진행한다.
    if (s.worm.state === 'breach') s.worm.t = Math.min(RULES.breachTime, s.worm.t + dt);
    return;
  }
  s.time += dt;
  stepCat(s, i, dt);
  stepThumper(s, i, dt);
  stepWorm(s, dt);
  if (s.phase !== 'play') return;

  if (s.water <= 0) { s.phase = 'lost'; s.cause = 'water'; s.events.push('parched'); return; }
  const home = Math.hypot(s.cat.x - SHELTER.x, s.cat.z - SHELTER.z) < SHELTER_R;
  if (home && s.catnip >= s.rules.goal) { s.phase = 'won'; s.events.push('won'); }
  else if (home && !s.wasAtShelter) s.events.push('needMore');
  s.wasAtShelter = home;
}
