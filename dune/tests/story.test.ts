import { describe, expect, it } from 'vitest';
import { CHAPTER_TEXT, type Line } from '../src/story/script';
import { ARENA, BOX, CAVE, FLIGHT, RIDE, createBox, createDuel, createFlight, createRide, rng, stepBox, stepDuel, stepFlight, stepRide, type DuelRules, type FlightInput } from '../src/story/rules';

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

describe('대본', () => {
  const source = import.meta.glob<string>('../src/story/*.ts', { query: '?raw', import: 'default', eager: true });
  const files = [['box'], ['flight'], ['escape'], ['duel'], ['ride'], ['duel', 'ending']], code = (i: number) => files[i].map((f) => source[`../src/story/${f}.ts`]).join('\n');
  it('여섯 장 모두 도입, 이어 주는 글, 졌을 때의 도움말이 있다', () => { for (const c of CHAPTER_TEXT) { expect(c.intro.length).toBeGreaterThan(3); expect(c.hook).not.toBe(''); expect(Object.keys(c.lost).length).toBeGreaterThan(0); } });
  it('대본의 컷은 모두 카메라 코드에 있다', () => CHAPTER_TEXT.forEach((c, i) => { for (const l of [...c.intro, ...c.outro]) expect(code(i).includes(`'${l.shot!.replace(/\d$/, '')}`), `${i + 1}장 ${l.shot}`).toBe(true); }));
  it('플레이 도중의 말은 규칙의 순간과 짝이 맞는다', () => {
    const keys = (i: number) => Object.keys(CHAPTER_TEXT[i].talk);
    expect(keys(0)).toEqual(Array.from({ length: BOX.breaths - 1 }, (_, i) => String(i + 1)));
    expect(keys(1)).toEqual(expect.arrayContaining([...createFlight().crew.keys()].map(String).concat('sign', 'close', 'full')));
    for (const [i, r] of [[3, CAVE], [5, ARENA]] as const) expect(keys(i)).toEqual(expect.arrayContaining(Array.from({ length: r.foeHp - 1 }, (_, k) => `hit${k + 1}`)));
  });
  it('읽을 시간이 충분하다 (1초에 12자 이하)', () => { for (const c of CHAPTER_TEXT) for (const l of [...c.intro, ...c.outro, ...Object.values(c.talk).flat()] as Line[]) expect(l.text.length / l.sec, l.text).toBeLessThanOrEqual(12); });
  it('앞에서 깔아 둔 말이 뒤에서 돌아온다', () => {
    const all = (i: number) => JSON.stringify(CHAPTER_TEXT[i]);
    for (const [word, chapters] of [['열쇠', [0, 2]], ['급할수록 천천히', [2, 3, 5]], ['식빵', [1, 2, 5]], ['빨간 목도리', [2, 5]], ['목도리', [3]], ['꼬마', [1, 2, 3]], ['강아지', [1, 2, 3]], ['줄', [1]], ['파란 눈', [2]], ['숨', [0, 1, 3, 4, 5]], ['데리러 간다', [2, 5]], ['하나뿐이라는 강아지', [1]], ['강아지는 하나가 아니었다', [3]], ['호빵', [3, 5]], ['내 옆이 제일 따뜻해', [3, 5]]] as const) for (const i of chapters) expect(all(i).includes(word), `${word} ${i + 1}장`).toBe(true);
  });
});
