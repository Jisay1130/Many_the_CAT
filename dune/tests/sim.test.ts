import { describe, expect, it } from 'vitest';
import { NO_INPUT, RULES, createSim, step, type Input, type Sim } from '../src/sim';
import { BOWLS, PLANTS, SHELTER, START, duneHeight, heightAt, onRock } from '../src/terrain';

const DT = 1 / 60;
const run = (s: Sim, sec: number, f: (s: Sim) => Partial<Input>) => {
  for (let t = 0; t < sec && s.phase === 'play'; t += DT) step(s, { ...NO_INPUT, ...f(s) }, DT);
};
const toward = (s: Sim, x: number, z: number) => {
  const dx = x - s.cat.x, dz = z - s.cat.z, d = Math.hypot(dx, dz) || 1;
  return { mx: dx / d, mz: dz / d };
};
const onSand = (seed = 1) => { const s = createSim(seed); s.cat.x = -30; s.cat.z = 85; s.worm.x = 40; s.worm.z = 95; return s; };

/** 공격 예고가 가까우면 조용히 비켜나는, 신중한 플레이어 */
function carefulBot(s: Sim): Partial<Input> {
  const w = s.worm, d = Math.hypot(w.x - s.cat.x, w.z - s.cat.z);
  const danger = (w.state === 'telegraph' && d < 9) || (w.state === 'hunt' && Math.hypot(w.tx - s.cat.x, w.tz - s.cat.z) < 9);
  if (danger) return toward(s, s.cat.x * 2 - (w.state === 'hunt' ? w.tx : w.x) + 0.01, s.cat.z * 2 - (w.state === 'hunt' ? w.tz : w.z));
  if (s.catnip >= RULES.goal) return toward(s, SHELTER.x, SHELTER.z);
  const p = s.plants.filter((q) => !q.taken)
    .sort((a, b) => Math.hypot(a.x - s.cat.x, a.z - s.cat.z) - Math.hypot(b.x - s.cat.x, b.z - s.cat.z))[0];
  if (Math.hypot(p.x - s.cat.x, p.z - s.cat.z) < 1.8) return { harvest: true };
  return toward(s, p.x, p.z);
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
    console.log(res.join('\n'));
    expect(res.filter((r) => r.startsWith('won')).length).toBeGreaterThanOrEqual(16);
  });
});
