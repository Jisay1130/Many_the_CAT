import { describe, expect, it } from 'vitest';
import { NO_INPUT, RULES, createSim, step, type Input, type Sim } from '../src/sim';
import { BOWLS, PLANTS, SHELTER, START, duneHeight, heightAt, onRock } from '../src/terrain';
import { MAX_LEVEL, buy, finishChapter, newSave, parseSave, settle, type Upgrades } from '../src/save';

const DT = 1 / 60;
const run = (s: Sim, sec: number, f: (s: Sim) => Partial<Input>) => {
  for (let t = 0; t < sec && s.phase === 'play'; t += DT) step(s, { ...NO_INPUT, ...f(s) }, DT);
};
const toward = (s: Sim, x: number, z: number) => {
  const dx = x - s.cat.x, dz = z - s.cat.z, d = Math.hypot(dx, dz) || 1;
  return { mx: dx / d, mz: dz / d };
};
const onSand = (seed = 1) => { const s = createSim(seed); s.cat.x = -30; s.cat.z = 85; s.worm.x = 40; s.worm.z = 95; return s; };

function carefulTarget(s: Sim) {
  if (s.catnip >= RULES.goal) return SHELTER;
  const d = (q: { x: number; z: number }) => Math.hypot(q.x - s.cat.x, q.z - s.cat.z);
  const p = s.plants.filter((q) => !q.taken).sort((a, b) => d(a) - d(b))[0];
  return d(p) < 1.8 ? 'dig' : p;
}

/** 공격 예고가 가까우면 조용히 비켜나는, 신중한 플레이어 */
function carefulBot(s: Sim): Partial<Input> {
  const w = s.worm, d = Math.hypot(w.x - s.cat.x, w.z - s.cat.z);
  const danger = (w.state === 'telegraph' && d < 9) || (w.state === 'hunt' && Math.hypot(w.tx - s.cat.x, w.tz - s.cat.z) < 9);
  if (danger) return toward(s, s.cat.x * 2 - (w.state === 'hunt' ? w.tx : w.x) + 0.01, s.cat.z * 2 - (w.state === 'hunt' ? w.tz : w.z));
  const next = carefulTarget(s);
  return next === 'dig' ? { harvest: true } : toward(s, next.x, next.z);
}

describe('지도', () => {
  it('시작점과 물그릇은 바위 위, 캣닢과 은신처는 모래 위에 있다', () => {
    expect(onRock(START.x, START.z)).toBe(true);
    for (const b of BOWLS) expect(onRock(b.x, b.z)).toBe(true);
    for (const p of [...PLANTS, SHELTER]) expect(onRock(p.x, p.z)).toBe(false);
  });
  it('격자점에서 높이가 원래 함수와 같다', () => {
    expect(heightAt(20, 100)).toBeCloseTo(duneHeight(20, 100), 4);
  });
});

describe('소음과 벌레', () => {
  it('살금살금은 소음을 내지 않고 우다다는 벌레를 부른다', () => {
    const a = onSand(); run(a, 3, () => ({ mx: 1 }));
    expect(a.noise).toBe(0); expect(a.worm.state).toBe('roam');
    const b = onSand(); run(b, 2, () => ({ mx: 1, run: true }));
    expect(b.events).toContain('heard');
  });
  it('계속 뛰기만 하면 잡힌다', () => {
    const s = onSand(); let k = 0;
    run(s, 60, () => ({ mx: Math.cos((k += DT) * 0.4), mz: Math.sin(k * 0.4), run: true }));
    expect(s.cause).toBe('worm');
  });
  it('바위 위에서는 뛰어도 들리지 않는다', () => {
    const s = createSim(); let k = 0;
    run(s, 20, () => ({ mx: Math.cos((k += DT) * 3), mz: Math.sin(k * 3), run: true }));
    expect(s.phase).toBe('play'); expect(s.events).not.toContain('heard');
  });
  it('들킨 뒤 조용히 자리를 벗어나면 산다', () => {
    const s = onSand();
    run(s, 1.6, () => ({ mx: 1, run: true }));
    run(s, 12, () => ({ mx: 1 }));
    expect(s.events).toContain('breach'); expect(s.phase).toBe('play');
  });
  it('야옹은 벌레를 다른 곳으로 유인한다', () => {
    const s = onSand(); step(s, { ...NO_INPUT, meow: true }, DT);
    expect(s.worm.state).toBe('hunt');
    expect(Math.hypot(s.worm.tx - s.cat.x, s.worm.tz - s.cat.z)).toBeGreaterThan(15);
    run(s, 15, () => ({}));
    expect(s.events).toContain('breach'); expect(s.phase).toBe('play');
  });
});

describe('승패', () => {
  it('가만히 있으면 결국 물이 떨어진다', () => {
    const s = createSim(); run(s, 400, () => ({}));
    expect(s.cause).toBe('water');
  });
  it('캣닢이 모자라면 은신처에 가도 끝나지 않는다', () => {
    const s = createSim(); s.cat.x = SHELTER.x; s.cat.z = SHELTER.z; run(s, 1, () => ({}));
    expect(s.phase).toBe('play'); expect(s.events).toContain('needMore');
  });
  it('신중하게 하면 여러 시드에서 깰 수 있다', () => {
    const res = Array.from({ length: 20 }, (_, i) => {
      const s = createSim(i + 1); run(s, 400, carefulBot);
      return `${s.phase}${s.cause && ':' + s.cause} ${s.time.toFixed(0)}s 물${s.water.toFixed(0)}`;
    });
    expect(res.filter((r) => r.startsWith('won')).length).toBeGreaterThanOrEqual(16);
  });
});

const FULL: Upgrades = { paws: 3, suit: 3, claws: 3, voice: 3 };

describe('탐험 단계', () => {
  it('어떤 시드에서도 캣닢 8개가 모래 위에 놓인다', () => {
    for (let i = 1; i <= 60; i++) {
      const s = createSim(i, 3);
      expect(s.plants.length).toBe(PLANTS.length);
      for (const p of s.plants) expect(onRock(p.x, p.z)).toBe(false);
    }
  });
  it('강화하면 진동과 물 소모가 줄고 더 빨리 캔다', () => {
    const go = (up?: Upgrades) => { const s = createSim(1, 1, up); s.cat.x = -30; s.cat.z = 85; run(s, 1, () => ({ mx: 1, run: true })); return s; };
    const a = go(), b = go(FULL);
    expect(b.noise).toBeLessThan(a.noise * 0.7);
    expect(100 - b.water).toBeLessThan((100 - a.water) * 0.7);
    expect(b.rules.harvestTime).toBeLessThan(a.rules.harvestTime * 0.6);
  });
  it('조심스러운 플레이어는 어느 단계든 깰 수 있다', () => {
    const wins = (stage: number, up?: Upgrades) => Array.from({ length: 20 }, (_, i) => {
      const s = createSim(i + 1, stage, up); run(s, 500, carefulBot); return s.phase === 'won';
    }).filter(Boolean).length;
    expect(wins(2)).toBeGreaterThanOrEqual(16); expect(wins(10, FULL)).toBeGreaterThanOrEqual(16);
  });

  /** 틈만 나면 뛰고, 위험을 늦게 알아채는 플레이어 */
  function hastyWins(stage: number, up?: Upgrades, n = 40) {
    let won = 0;
    for (let seed = 1; seed <= n; seed++) {
      const s = createSim(seed, stage, up), react = 0.7; let near = 0, alert = 0, rest = false;
      run(s, 500, () => {
        const w = s.worm, hunting = w.state === 'hunt', on = hunting || w.state === 'telegraph';
        const ax = hunting ? w.tx : w.x, az = hunting ? w.tz : w.z;
        near = on && Math.hypot(ax - s.cat.x, az - s.cat.z) < 9 ? near + DT : 0;
        alert = on ? alert + DT : 0;
        if (s.noise > s.rules.hearAt * 0.95) rest = true;
        if (s.noise < 4) rest = false;
        if (near > react) return toward(s, s.cat.x * 2 - ax + 0.01, s.cat.z * 2 - az);
        const next = carefulTarget(s);
        return next === 'dig' ? { harvest: true } : { ...toward(s, next.x, next.z), run: !rest && alert < react };
      });
      if (s.phase === 'won') won++;
    }
    return won / n;
  }
  it('성급한 플레이어도 1단계는 대체로 깨고, 10단계는 강화가 있어야 할 만하다', () => {
    const r = { s1: hastyWins(1), s5: hastyWins(5), s10: hastyWins(10), s10full: hastyWins(10, FULL) };
    console.log('성급한 플레이어 승률', r);
    expect(r.s1).toBeGreaterThan(0.75); expect(r.s10).toBeLessThan(r.s1 - 0.2); expect(r.s10full).toBeGreaterThan(r.s10 + 0.2);
  }, 30_000);
});

describe('저장과 강화', () => {
  it('캣닢을 내고 최대 단계까지만 강화한다', () => {
    const s = newSave(); expect(buy(s, 'paws')).toBe(false);
    s.nip = 20; for (let i = 0; i < 5; i++) buy(s, 'paws');
    expect(s.up.paws).toBe(MAX_LEVEL); expect(s.nip).toBe(4);
  });
  it('성공하면 전부, 실패하면 절반을 가방에 넣는다', () => {
    const s = newSave();
    expect(settle(s, true, 6, 100.2)).toBe(6); expect(s).toMatchObject({ nip: 6, stage: 2, best: 101 });
    expect(settle(s, false, 3, 20)).toBe(1); expect(s).toMatchObject({ nip: 7, stage: 2, best: 101, runs: 2 });
  });
  it('저장을 그대로 되살리고, 망가진 저장은 새로 시작한다', () => {
    const s = newSave(); s.nip = 7; s.up.suit = 2; s.stage = 4;
    expect(parseSave(JSON.stringify(s))).toEqual(s);
    for (const bad of [null, '', '{', 'null', '{"v":9}']) expect(parseSave(bad)).toEqual(newSave());
    expect(parseSave('{"v":1,"nip":-5,"up":{"paws":99},"stage":"x"}')).toMatchObject({ nip: 0, stage: 1, up: { paws: 3 } });
  });
});

describe('쿵쿵이', () => {
  const plant = (after: Partial<Input>) => {
    const s = createSim(4);
    s.cat.x = -50; s.cat.z = 100; s.worm.x = -10; s.worm.z = 60;
    step(s, { ...NO_INPUT, thumper: true }, 1 / 60);
    const seen = new Set<string>();
    for (let i = 0; i < 60 * 30 && s.phase === 'play' && !seen.has('thumperGone'); i++) { step(s, { ...NO_INPUT, ...after }, 1 / 60); s.events.splice(0).forEach((e) => seen.add(e)); }
    return { s, seen };
  };
  it('꽂고 뛰어서 달아나면 벌레가 쿵쿵이를 삼킨다', () => {
    const { s, seen } = plant({ mx: -0.6, mz: 0.8, run: true });
    expect(seen.has('thump')).toBe(true); expect(seen.has('thumperGone')).toBe(true); expect(s.thumpers).toBe(0);
    expect(seen.has('swallowed')).toBe(false);
  });
  it('옆에 서 있으면 함께 삼켜진다', () => expect(plant({}).s.cause).toBe('worm'));
  it('바위 위에는 꽂을 수 없고 하나뿐이다', () => {
    const s = createSim(1); step(s, { ...NO_INPUT, thumper: true }, 1 / 60);
    expect(s.thumpers).toBe(1); expect(s.events).toContain('noThumper');
  });
});

describe('이야기 진행 저장', () => {
  it('처음 끝낸 장만 보상하고, 예전 저장도 읽는다', () => {
    const s = parseSave('{"v":1,"nip":2,"up":{"paws":1},"stage":3,"runs":4,"best":90}');
    expect(s.story).toBe(0); expect(finishChapter(s, 0)).toBe(3); expect(finishChapter(s, 0)).toBe(0); expect(s).toMatchObject({ story: 1, nip: 5, stage: 3 });
  });
  it('여섯 장이던 때의 기록을 새 번호로 옮기고, 새로 생긴 장에도 캣닢을 준다', () => {
    const old = (story: number) => parseSave(JSON.stringify({ v: 1, nip: 4, up: {}, stage: 2, runs: 1, best: 9, story }));
    expect([0, 1, 2, 3, 4, 5, 6].map((n) => old(n).story)).toEqual([0, 1, 3, 4, 5, 7, 8]); expect(old(1).fresh).toEqual([]); expect(old(2).fresh).toEqual([1]); expect(old(6).fresh).toEqual([1, 5]);
    const s = old(6); expect(finishChapter(s, 5)).toBe(3); expect(finishChapter(s, 5)).toBe(0); expect(s).toMatchObject({ story: 8, fresh: [1], nip: 7 }); expect(parseSave(JSON.stringify(s))).toEqual(s); expect(finishChapter(s, 0)).toBe(0);
  });
});
