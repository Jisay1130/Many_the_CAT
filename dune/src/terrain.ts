// 지형 높이와 지도 배치. 렌더링에 의존하지 않는 순수 함수만 둔다.

export interface Rock { x: number; z: number; r: number; h: number }
export interface Spot { x: number; z: number }

/** 플레이 가능한 범위의 절반 크기 */
export const PLAY_HALF = 150;
/** 촘촘한 지형 격자의 절반 크기 (격자 간격 1) */
export const GRID_HALF = 176;

export const START: Spot = { x: -92, z: 86 };
export const SHELTER: Spot = { x: 96, z: -92 };
export const SHELTER_R = 5;

export const ROCKS: Rock[] = [
  { x: -92, z: 86, r: 12, h: 2.6 },
  { x: -48, z: 62, r: 9, h: 2.2 },
  { x: -74, z: 18, r: 8, h: 2.4 },
  { x: -8, z: 40, r: 12, h: 3.0 },
  { x: -22, z: -22, r: 9, h: 2.4 },
  { x: 36, z: 6, r: 10, h: 2.8 },
  { x: 20, z: -62, r: 10, h: 2.6 },
  { x: 66, z: -40, r: 9, h: 2.4 },
  { x: 84, z: 30, r: 11, h: 3.0 },
];

export const PLANTS: Spot[] = [
  { x: -64, z: 76 },
  { x: -54, z: 34 },
  { x: -26, z: 14 },
  { x: 14, z: 22 },
  { x: 2, z: -44 },
  { x: 48, z: -20 },
  { x: 62, z: 22 },
  { x: 46, z: -70 },
];

/** 두 번째 탐험부터는 캣닢 자리가 매번 바뀐다. */
export function scatterPlants(rand: () => number, count: number): Spot[] {
  const out: Spot[] = [];
  for (let tries = 0; out.length < count && tries < 4000; tries++) {
    // 출발점과 은신처를 잇는 대각선 띠 안에 고르게 놓는다
    const t = lerp(0.12, 0.88, (out.length + rand()) / count), w = (rand() - 0.5) * 110;
    const x = lerp(START.x, SHELTER.x, t) + w * 0.69, z = lerp(START.z, SHELTER.z, t) + w * 0.72;
    const far = (p: Spot, d: number) => Math.hypot(p.x - x, p.z - z) >= d;
    if (Math.max(Math.abs(x), Math.abs(z)) > PLAY_HALF - 14 || !far(START, 24) || !far(SHELTER, 24)) continue;
    if (!out.every((p) => far(p, 18)) || !ROCKS.every((k) => far(k, k.r + 4))) continue;
    out.push({ x, z });
  }
  return out;
}

/** 바위 위 물그릇 */
export const BOWLS: Spot[] = [
  { x: -6, z: 42 },
  { x: 38, z: 4 },
  { x: -23, z: -24 },
];

const fract = (v: number) => v - Math.floor(v);
const hash = (x: number, z: number) => fract(Math.sin(x * 127.1 + z * 311.7) * 43758.5453);
export const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smoothstep = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

export function noise2(x: number, z: number): number {
  const xi = Math.floor(x), zi = Math.floor(z);
  const xf = x - xi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
  return lerp(
    lerp(hash(xi, zi), hash(xi + 1, zi), u),
    lerp(hash(xi, zi + 1), hash(xi + 1, zi + 1), u), v);
}

/** 바람 쪽은 완만하고 반대쪽은 가파른 사구 단면 */
export function duneProfile(phase: number): number {
  const t = fract(phase);
  return t < 0.68 ? smoothstep(0, 0.72, t) : 1 - smoothstep(0.66, 1, t);
}

export function openDune(x: number, z: number): number {
  const warp = noise2(x * 0.014 + 7, z * 0.014 - 3) * 2.1 + noise2(x * 0.04, z * 0.04) * 0.28;
  const amp = 2.2 + 6.2 * noise2(x * 0.011 - 20, z * 0.011 + 11);
  const main = duneProfile((x * 0.83 + z * 0.56) / 62 + warp) * amp;
  const cross = duneProfile((x * -0.4 + z * 0.92) / 27 + warp * 1.7) * 1.1;
  return main + cross + noise2(x * 0.09, z * 0.09) * 0.5;
}

const shelterY = openDune(SHELTER.x, SHELTER.z);
/** 사구. 은신처 둘레는 평평하게 고른다. */
export function duneHeight(x: number, z: number): number {
  const flat = 1 - smoothstep(9, 24, Math.hypot(x - SHELTER.x, z - SHELTER.z));
  const h = openDune(x, z);
  return flat > 0 ? lerp(h, shelterY, flat) : h;
}

/** 0 = 모래, 1 = 바위 */
export function rockMask(x: number, z: number): number {
  let m = 0;
  for (const k of ROCKS) {
    const dx = x - k.x, dz = z - k.z;
    const d = Math.hypot(dx, dz);
    if (d > k.r * 1.6) continue;
    const a = Math.atan2(dz, dx);
    const edge = k.r * (1 + 0.13 * Math.sin(a * 3 + k.x) + 0.07 * Math.sin(a * 7 + k.z));
    m = Math.max(m, 1 - smoothstep(edge * 0.86, edge * 1.06, d));
  }
  return m;
}

export const onRock = (x: number, z: number) => rockMask(x, z) > 0.45;

export function rawHeight(x: number, z: number): number {
  const dune = duneHeight(x, z);
  const m = rockMask(x, z);
  if (m <= 0) return dune;
  let top = dune;
  for (const k of ROCKS) {
    if (Math.hypot(x - k.x, z - k.z) > k.r * 1.6) continue;
    const base = duneHeight(k.x, k.z);
    const steps = Math.floor(noise2(x * 0.22, z * 0.22) * 3) * 0.28;
    top = Math.max(base, dune) * 0.35 + base * 0.65 + k.h + steps + noise2(x * 0.8, z * 0.8) * 0.16;
  }
  return lerp(dune, top, m);
}

const N = GRID_HALF * 2 + 1;
let grid: Float32Array | null = null;

export function heightGrid(): Float32Array {
  if (grid) return grid;
  grid = new Float32Array(N * N);
  for (let j = 0; j < N; j++)
    for (let i = 0; i < N; i++) grid[j * N + i] = rawHeight(i - GRID_HALF, j - GRID_HALF);
  return grid;
}

/** 화면에 그려지는 삼각형과 정확히 같은 높이 */
export function heightAt(x: number, z: number): number {
  const g = heightGrid();
  const gx = clamp(x + GRID_HALF, 0, N - 1.001), gz = clamp(z + GRID_HALF, 0, N - 1.001);
  const i = Math.floor(gx), j = Math.floor(gz);
  const fx = gx - i, fz = gz - j;
  const a = g[j * N + i], b = g[(j + 1) * N + i], c = g[(j + 1) * N + i + 1], d = g[j * N + i + 1];
  return fx + fz <= 1 ? a + (d - a) * fx + (b - a) * fz : c + (b - c) * (1 - fx) + (d - c) * (1 - fz);
}

export function normalAt(x: number, z: number, e = 0.6): [number, number, number] {
  const dx = heightAt(x + e, z) - heightAt(x - e, z);
  const dz = heightAt(x, z + e) - heightAt(x, z - e);
  const l = Math.hypot(dx, 2 * e, dz);
  return [-dx / l, (2 * e) / l, -dz / l];
}
