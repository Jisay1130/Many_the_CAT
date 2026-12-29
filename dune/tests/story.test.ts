import { describe, expect, it } from 'vitest';
import { CHAPTER_TEXT, DREAM_LIES, DREAM_TRUE, chapterOf, type Line } from '../src/story/script';
import { ARENA, BOX, CAVE, DREAM, FLIGHT, RIDE, SEEK, createBox, createDream, createDuel, createFlight, createRide, createSeek, rng, skipBox, skipDream, skipDuel, skipFlight, skipRide, skipSeek, stepBox, stepDream, stepDuel, stepFlight, stepRide, stepSeek, type DuelRules, type FlightInput } from '../src/story/rules';

const DT = 1 / 60;

describe('고통의 상자', () => {
  const play = (hold: (inhale: boolean, t: number) => boolean) => {
    const s = createBox();
    for (let i = 0; i < 60 * 60 && !s.result; i++) stepBox(s, hold(s.inhale, s.t), DT);
    return s;
  };
  it('숨에 맞추면 견딘다', () => expect(play((x) => x).result).toBe('won'));
  it('사람처럼 0.4초 늦어도 견딘다', () => {
    const cycle = BOX.inhale + BOX.exhale;
    expect(play((_, t) => { const c = (((t - 0.4) % cycle) + cycle) % cycle; return c < BOX.inhale; }).result).toBe('won');
  });
  it('아무것도 안 하거나 계속 누르면 진다', () => {
    expect(play(() => false).result).toBe('lost');
    expect(play(() => true).result).toBe('lost');
  });
});

describe('사냥하는 빛', () => {
  /** wait: 눈이 돌아오는 소리를 듣고 멈추기까지 걸리는 시간 */
  const sneak = (seed: number, wait: number, voice = true, grab = (p: number) => p > SEEK.lo + 0.05 && p < SEEK.hi - 0.05) => {
    const s = createSeek(seed);
    for (let i = 0; i < 60 * 120 && !s.result; i++) stepSeek(s, { go: s.eye === 'away' || (s.eye === 'turn' && s.et < wait), voice: voice && s.phase === 'friend' && s.t > 2, grab: s.phase === 'catch' && grab(s.p) }, DT);
    return s;
  };
  const wins = (wait: number) => Array.from({ length: 40 }, (_, i) => sneak(i + 1, wait).result === 'won').filter(Boolean).length / 40;
  it('소리가 나고 0.45초 안에 멈추면 이긴다', () => expect(wins(0.45)).toBe(1));
  it('눈이 보는데도 계속 걸으면 진다', () => { const s = createSeek(3); for (let i = 0; i < 60 * 60 && !s.result; i++) stepSeek(s, { go: true, voice: false, grab: false }, DT); expect(s).toMatchObject({ result: 'lost', cause: '' }); });
  it('우유를 멈추지 않거나 아무 때나 휘두르면 진다', () => { expect(sneak(1, 0.3, false)).toMatchObject({ result: 'lost', cause: 'milk' }); expect(sneak(1, 0.3, true, (p) => p < 0.2)).toMatchObject({ result: 'lost', cause: 'milk' }); });
  it('다가가는 데 1분이 넘지 않는다', () => { for (let i = 1; i < 30; i++) { const s = createSeek(i); let t = 0; for (; t < 90 && s.phase === 'stalk'; t += DT) stepSeek(s, { go: s.eye === 'away', voice: false, grab: false }, DT); expect(t).toBeLessThan(60); } });
});

describe('깊은 물', () => {
  const sleep = (seed: number, choose: (right: -1 | 0 | 1, n: number) => -1 | 0 | 1 | null) => { const s = createDream(seed); let n = 0; for (let i = 0; i < 60 * 200 && !s.result; i++) { const ask = s.phase === 'ask' && s.t > 3; if (ask) n++; stepDream(s, ask ? choose(s.right, n) : null, DT); } return s; };
  it('진짜를 다섯 번 고르면 깨어난다', () => { const s = sleep(4, (r) => r); expect(s).toMatchObject({ result: 'won', miss: 0, round: DREAM_TRUE.length }); });
  it('두 번까지는 틀려도 된다', () => { expect(sleep(4, (r, n) => (n < 3 ? (r === 0 ? 1 : 0) : r)).result).toBe('won'); expect(sleep(4, (r) => (r === 0 ? 1 : 0))).toMatchObject({ result: 'lost', miss: DREAM.misses }); });
  it('고르지 않으면 진다', () => expect(sleep(4, () => null).result).toBe('lost'));
  it('진짜의 자리는 고르게 섞이고, 한 번에 나온 말은 서로 다르다', () => {
    const at = [0, 0, 0]; for (let i = 1; i < 300; i++) { const s = createDream(i), l = s.lies.filter((q) => q >= 0); at[s.right + 1]++; expect(s.lies[s.right + 1]).toBe(-1); expect(new Set(l).size).toBe(2); for (const q of l) expect(DREAM_LIES[q]).toBeTruthy(); } for (const n of at) expect(n).toBeGreaterThan(70);
  });
  it('세 갈래의 말을 읽을 시간이 있고, 진짜 우유의 말은 앞 장에서 온다', () => {
    const long = DREAM_LIES.map((q) => q.length).sort((a, b) => b - a), before = JSON.stringify(CHAPTER_TEXT.slice(0, chapterOf('deep')));
    DREAM_TRUE.forEach((q, i) => { expect((q.length + long[0] + long[1]) / (DREAM.time[i] - 2)).toBeLessThan(5.5); if (i < 4) expect(before.includes(q.split(/[,?] /).pop()!.replace('.', '')), q).toBe(true); });
    expect(DREAM.time.length).toBe(DREAM_TRUE.length); expect(DREAM.lies).toBe(DREAM_LIES.length);
  });
});

describe('수확기 구조', () => {
  const fly = (skill: (s: ReturnType<typeof createFlight>) => FlightInput) => {
    const s = createFlight();
    for (let i = 0; i < 60 * 130 && !s.result; i++) stepFlight(s, skill(s), DT);
    return s;
  };
  const toward = (s: ReturnType<typeof createFlight>, x: number, z: number, lazy = 1): FlightInput => {
    const d = Math.hypot(x - s.x, z - s.z), a = Math.atan2(x - s.x, z - s.z) - s.yaw, e = Math.atan2(Math.sin(a), Math.cos(a));
    return { turn: Math.max(-1, Math.min(1, e * 2)), fwd: Math.abs(e) > 0.8 ? 0 : d > 45 ? lazy : d > 6 ? 0.22 : 0, lift: d < 45 ? (s.alt > 6 ? -1 : 0) : s.alt < 20 ? 1 : 0 };
  };
  const rescue = (s: ReturnType<typeof createFlight>) => {
    const c = s.crew.find((q) => !q.aboard);
    return c ? toward(s, c.x, c.z, 0.8) : { turn: 0, fwd: 1, lift: 1 };
  };
  it('차례로 태우고 떠나면 시간이 넉넉히 남는다', () => { const s = fly(rescue); expect(s.result).toBe('won'); expect(s.t).toBeLessThan(FLIGHT.wormAt - 15); });
  it('태우지 못하면 진다', () => expect(fly(() => ({ fwd: 0, turn: 0, lift: 0 }))).toMatchObject({ result: 'lost', cause: 'crew' }));
  it('다 태우고도 머뭇거리면 함께 삼켜진다', () =>
    expect(fly((s) => (s.crew.every((c) => c.aboard) ? { fwd: 0, turn: 0, lift: 0 } : rescue(s)))).toMatchObject({ result: 'lost', cause: 'near' }));
});

describe('결투', () => {
  const fight = (r: DuelRules, seed: number, miss: number, charge = (r.lo + r.hi) / 2) => {
    const s = createDuel(r, seed), rand = rng(seed + 99);
    let plan: { at: number; side: -1 | 0 | 1 } | null = null;
    for (let i = 0; i < 60 * 240 && !s.result; i++) {
      for (const e of s.events.splice(0)) if (e === 'wind' || e === 'feint') {
        const right = (s.side === 0 ? 0 : -s.side) as -1 | 0 | 1;
        plan = { at: r.wind - 0.12 - rand() * 0.25, side: rand() < miss ? s.side || 1 : right };
      }
      const go = plan && s.foe === 'wind' && s.ft >= plan.at ? plan.side : null;
      if (go !== null) plan = null;
      stepDuel(s, { dodge: go, hold: s.foe === 'open' && s.ft > 0.35 && s.charge < charge, voice: false }, DT);
    }
    return s;
  };
  const rate = (r: DuelRules, miss: number) => Array.from({ length: 60 }, (_, i) => fight(r, i + 1, miss).result === 'won').filter(Boolean).length / 60;
  it('잘 피하고 천천히 뻗으면 이긴다', () => { expect(fight(CAVE, 3, 0).result).toBe('won'); expect(fight(ARENA, 3, 0).result).toBe('won'); });
  it('빠르게만 찌르면 상대가 다치지 않는다', () => { const s = fight(CAVE, 5, 0, 0.2); expect(s.foeHp).toBe(CAVE.foeHp); expect(s.result).toBe(''); });
  it('네 번에 한 번 실수해도 동굴 결투는 대체로 이긴다', () => expect(rate(CAVE, 0.25)).toBeGreaterThan(0.75));
  it('투기장은 더 어렵지만 이길 만하다', () => { const a = rate(ARENA, 0.2); expect(a).toBeLessThan(rate(CAVE, 0.2)); expect(a).toBeGreaterThan(0.4); });
  it('가만히 있으면 진다', () => { const s = createDuel(ARENA, 2); for (let i = 0; i < 60 * 60 && !s.result; i++) stepDuel(s, { dodge: null, hold: false, voice: false }, DT); expect(s.result).toBe('lost'); });
  it('목소리는 상대를 멈추고 횟수가 정해져 있다', () => {
    const s = createDuel(CAVE, 1); stepDuel(s, { dodge: null, hold: false, voice: true }, DT);
    expect(s.foe).toBe('open'); expect(s.voices).toBe(0);
  });
});

describe('벌레 타기', () => {
  const ride = (seed: number, look: number, brace: boolean, jumpAt = 0.6) => {
    const s = createRide(seed);
    for (let i = 0; i < 60 * 120 && !s.result; i++) {
      const next = s.rocks.find((k) => k.d > s.d - 4 && k.d - s.d < look && Math.abs(k.x - s.x) < k.r + 9);
      const steer = next ? (Math.abs(next.x) > 30 ? -Math.sign(next.x) : Math.sign(s.x - next.x || 1)) : Math.max(-1, Math.min(1, -s.x / 30 - s.a));
      stepRide(s, { steer: look ? steer : 0, brace: brace && s.gt >= 0.6 && s.gt < RIDE.warn + 0.2, jump: s.phase === 'mount' && s.t / RIDE.window >= jumpAt }, DT);
    }
    return s;
  };
  const wins = (look: number, brace: boolean) => Array.from({ length: 40 }, (_, i) => ride(i + 1, look, brace).result === 'won').filter(Boolean).length / 40;
  it('바위를 피하고 돌풍을 버티면 대체로 완주한다', () => expect(wins(60, true)).toBeGreaterThan(0.85));
  it('돌풍을 무시하면 훨씬 어렵다', () => expect(wins(60, false)).toBeLessThan(0.5));
  it('조종하지 않으면 떨어진다', () => expect(wins(0, false)).toBeLessThan(0.1));
  it('뛰어오르는 때를 세 번 놓치면 진다', () => expect(ride(1, 60, true, 0.2)).toMatchObject({ result: 'lost', tries: 3 }));
});

describe('건너뛰기', () => {
  it('어느 장이든 이긴 상태가 되고, 이긴 신호는 한 번만 난다', () => {
    const all = [[createBox(), skipBox], [createSeek(3), skipSeek], [createDuel(CAVE, 3), skipDuel], [createDuel(ARENA, 3), skipDuel], [createDream(3), skipDream], [createRide(3), skipRide]] as [{ result: string; events: string[] }, (s: never) => void][];
    for (const [s, skip] of all) { skip(s as never); expect(s.result).toBe('won'); skip(s as never); expect(s.events).toEqual(['won']); }
  });
  it('수확기는 모두 태우고 안전한 자리에서 삼켜진다', () => {
    const s = createFlight(); skipFlight(s); stepFlight(s, { fwd: 0, turn: 0, lift: 0 }, DT);
    expect(s).toMatchObject({ result: 'won', cause: '', events: ['swallow'] });
  });
  it('이미 진 판은 뒤집지 않는다', () => { const s = createBox(); s.result = 'lost'; skipBox(s); expect(s.result).toBe('lost'); });
});

describe('대본', () => {
  const source = import.meta.glob<string>('../src/story/*.ts', { query: '?raw', import: 'default', eager: true });
  const FILES = { box: ['box', 'space'], seek: ['seek'], flight: ['flight'], desert: ['escape', 'villain'], cave: ['duel', 'villain'], deep: ['deep'], ride: ['ride'], arena: ['duel', 'ending'] }, code = (i: number) => FILES[CHAPTER_TEXT[i].id].map((f) => source[`../src/story/${f}.ts`]).join('\n');
  it('여덟 장 모두 도입, 이어 주는 글, 졌을 때의 도움말이 있다', () => { for (const c of CHAPTER_TEXT) { expect(c.intro.length).toBeGreaterThan(3); expect(c.hook).not.toBe(''); expect(Object.keys(c.lost).length).toBeGreaterThan(0); } });
  it('대본의 컷은 모두 카메라 코드에 있다', () => CHAPTER_TEXT.forEach((c, i) => { for (const l of [...c.intro, ...c.outro]) expect(code(i).includes(`'${l.shot!.replace(/\d$/, '')}`), `${i + 1}장 ${l.shot}`).toBe(true); }));
  it('플레이 도중의 말은 규칙의 순간과 짝이 맞는다', () => {
    const keys = (id: Parameters<typeof chapterOf>[0]) => Object.keys(CHAPTER_TEXT[chapterOf(id)].talk);
    expect(keys('box')).toEqual(Array.from({ length: BOX.breaths - 1 }, (_, i) => String(i + 1)));
    expect(keys('seek')).toEqual(expect.arrayContaining(['seen', 'half', 'milk', 'stay'])); expect(keys('deep')).toEqual(expect.arrayContaining([...DREAM.time.slice(1).map((_, i) => `ok${i + 1}`), 'wrong']));
    expect(keys('flight')).toEqual(expect.arrayContaining([...createFlight().crew.keys()].map(String).concat('sign', 'close', 'full')));
    for (const [id, r] of [['cave', CAVE], ['arena', ARENA]] as const) expect(keys(id)).toEqual(expect.arrayContaining(Array.from({ length: r.foeHp - 1 }, (_, k) => `hit${k + 1}`)));
  });
  it('읽을 시간이 충분하다 (1초에 12자 이하)', () => { for (const c of CHAPTER_TEXT) for (const l of [...c.intro, ...c.outro, ...Object.values(c.talk).flat()] as Line[]) expect(l.text.length / l.sec, l.text).toBeLessThanOrEqual(12); });
  it('앞에서 깔아 둔 말이 뒤에서 돌아온다', () => {
    const all = (n: number) => JSON.stringify(CHAPTER_TEXT[n - 1]);
    for (const [word, chapters] of [['열쇠', [1, 2, 4]], ['급할수록 천천히', [4, 5, 8]], ['식빵', [3, 4, 8]], ['빨간 목도리', [4, 8]], ['목도리', [5]], ['꼬마', [3, 4, 5]], ['강아지', [2, 4, 5]], ['줄', [3]], ['파란 눈', [4]], ['숨', [1, 2, 3, 5, 6, 7, 8]], ['데리러 간다', [4, 8]], ['데리러 온다', [6]],
      ['하나뿐이라는 강아지', [2]], ['강아지는 하나가 아니었다', [5]], ['호빵', [5, 6, 8]], ['내 옆이 제일 따뜻해', [5, 8]], ['목소리', [2, 5, 8]], ['기다려', [2]], ['문은 내가 지킬게', [2]], ['문은 누가 지키고', [4]], ['캣닢 한 송이', [4, 8]], ['쉿', [5, 8]], ['네가 그 고양이냐', [1, 6]], ['엎드릴 거', [8]], ['내 시험', [8]]] as const) for (const n of chapters) expect(all(n).includes(word), `${word} ${n}장`).toBe(true);
  });
});
