// 매니. 거리장(SDF)으로 몸을 빚고, 뼈대에 자동으로 붙인 뒤, 껍질을 겹쳐 털을 만든다.
import * as THREE from 'three';
import type { Mode } from './sim';
import { PINK } from './world';
import { clamp, lerp, noise2, smoothstep } from './terrain';

export type V3 = [number, number, number];
interface Prim { a: V3; b: V3; ra: number; rb: number; bone: number }

const len = (x: number, y: number, z: number) => Math.sqrt(x * x + y * y + z * z);
function capsule(x: number, y: number, z: number, p: Prim): number {
  const bx = p.b[0] - p.a[0], by = p.b[1] - p.a[1], bz = p.b[2] - p.a[2];
  const px = x - p.a[0], py = y - p.a[1], pz = z - p.a[2];
  const l = bx * bx + by * by + bz * bz;
  const t = l < 1e-9 ? 0 : clamp((px * bx + py * by + pz * bz) / l, 0, 1);
  return len(px - bx * t, py - by * t, pz - bz * t) - lerp(p.ra, p.rb, t);
}
export const smin = (a: number, b: number, k: number) => {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
};

/** Surface nets: 거리장에서 매끈한 메시를 뽑는다. */
export function surfaceNets(f: (x: number, y: number, z: number) => number, min: V3, max: V3, cell: number) {
  const n = [0, 1, 2].map((i) => Math.ceil((max[i] - min[i]) / cell) + 1);
  const at = (i: number, j: number, k: number) => i + n[0] * (j + n[1] * k);
  const val = new Float32Array(n[0] * n[1] * n[2]);
  for (let k = 0; k < n[2]; k++) for (let j = 0; j < n[1]; j++) for (let i = 0; i < n[0]; i++)
    val[at(i, j, k)] = f(min[0] + i * cell, min[1] + j * cell, min[2] + k * cell);
  const id = new Int32Array(val.length).fill(-1), pos: number[] = [], idx: number[] = [];
  for (let k = 0; k < n[2] - 1; k++) for (let j = 0; j < n[1] - 1; j++) for (let i = 0; i < n[0] - 1; i++) {
    let sx = 0, sy = 0, sz = 0, c = 0;
    const edge = (i0: number, j0: number, k0: number, ax: number) => {
      const a = val[at(i + i0, j + j0, k + k0)];
      const b = val[at(i + i0 + (ax === 0 ? 1 : 0), j + j0 + (ax === 1 ? 1 : 0), k + k0 + (ax === 2 ? 1 : 0))];
      if (a < 0 === b < 0) return;
      const t = a / (a - b);
      sx += i0 + (ax === 0 ? t : 0); sy += j0 + (ax === 1 ? t : 0); sz += k0 + (ax === 2 ? t : 0); c++;
    };
    for (let u = 0; u < 2; u++) for (let v = 0; v < 2; v++) { edge(0, u, v, 0); edge(u, 0, v, 1); edge(u, v, 0, 2); }
    if (!c) continue;
    id[at(i, j, k)] = pos.length / 3;
    pos.push(min[0] + (i + sx / c) * cell, min[1] + (j + sy / c) * cell, min[2] + (k + sz / c) * cell);
  }
  const quad = (a: number, b: number, c: number, d: number, flip: boolean) =>
    flip ? idx.push(a, c, b, a, d, c) : idx.push(a, b, c, a, c, d);
  for (let k = 1; k < n[2] - 1; k++) for (let j = 1; j < n[1] - 1; j++) for (let i = 1; i < n[0] - 1; i++) {
    const s = val[at(i, j, k)] < 0;
    if (s !== val[at(i + 1, j, k)] < 0) quad(id[at(i, j - 1, k - 1)], id[at(i, j, k - 1)], id[at(i, j, k)], id[at(i, j - 1, k)], !s);
    if (s !== val[at(i, j + 1, k)] < 0) quad(id[at(i - 1, j, k - 1)], id[at(i - 1, j, k)], id[at(i, j, k)], id[at(i, j, k - 1)], !s);
    if (s !== val[at(i, j, k + 1)] < 0) quad(id[at(i - 1, j - 1, k)], id[at(i, j - 1, k)], id[at(i, j, k)], id[at(i - 1, j, k)], !s);
  }
  const nor = new Float32Array(pos.length), e = cell * 0.6;
  for (let i = 0; i < pos.length; i += 3) {
    const [x, y, z] = [pos[i], pos[i + 1], pos[i + 2]];
    const a = f(x + e, y, z) - f(x - e, y, z), b = f(x, y + e, z) - f(x, y - e, z), c = f(x, y, z + e) - f(x, y, z - e);
    const l = len(a, b, c) || 1;
    nor[i] = a / l; nor[i + 1] = b / l; nor[i + 2] = c / l;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setIndex(idx);
  return g;
}

// ── 뼈대 (기준 자세의 절대 좌표) ──
const B = { hips: 0, spine: 1, chest: 2, neck: 3, tail: 4, leg: 10 };
const TAIL_N = 6;
const JOINTS: { p: V3; parent: number }[] = [
  { p: [0, 0.5, -0.27], parent: -1 },
  { p: [0, 0.52, -0.02], parent: 0 },
  { p: [0, 0.5, 0.22], parent: 1 },
  { p: [0, 0.6, 0.36], parent: 2 },
];
for (let i = 0; i < TAIL_N; i++)
  JOINTS.push({ p: [0, 0.55 + i * 0.012, -0.44 - i * 0.115], parent: i ? B.tail + i - 1 : B.hips });
// 앞왼, 앞오, 뒤왼, 뒤오 — 각각 위, 아래, 발
for (const [front, sx] of [[1, 1], [1, -1], [0, 1], [0, -1]]) {
  const b = JOINTS.length;
  if (front) JOINTS.push({ p: [sx * 0.125, 0.42, 0.25], parent: B.chest }, { p: [sx * 0.13, 0.22, 0.24], parent: b }, { p: [sx * 0.13, 0.055, 0.265], parent: b + 1 });
  else JOINTS.push({ p: [sx * 0.14, 0.42, -0.28], parent: B.hips }, { p: [sx * 0.155, 0.21, -0.33], parent: b }, { p: [sx * 0.15, 0.055, -0.27], parent: b + 1 });
}
const legBone = (l: number, seg: number) => B.leg + l * 3 + seg;
/** 강아지는 같은 뼈대에 꼬리만 짧다. 움직임을 고양이와 함께 쓴다 */
const DOG_JOINTS = JOINTS.map((j, i) => (i >= B.tail && i < B.tail + TAIL_N ? { ...j, p: [0, 0.58 + (i - B.tail) * 0.008, -0.42 - (i - B.tail) * 0.082] as V3 } : j));
/** 우유는 날씬한 몸에 꼬리가 깃털처럼 부풀고, 호빵이는 짧게 깎은 몸에 다리와 꼬리가 풍성하다 */
function dogPrims(puff: boolean): Prim[] {
  const P: Prim[] = puff ? [
    { a: [0, 0.475, -0.27], b: [0, 0.47, -0.14], ra: 0.172, rb: 0.17, bone: B.hips },
    { a: [0, 0.47, -0.1], b: [0, 0.47, 0.06], ra: 0.17, rb: 0.175, bone: B.spine },
    { a: [0, 0.47, 0.12], b: [0, 0.48, 0.24], ra: 0.18, rb: 0.176, bone: B.chest },
    { a: [0, 0.53, 0.27], b: [0, 0.71, 0.38], ra: 0.155, rb: 0.14, bone: B.neck },
  ] : [
    { a: [0, 0.47, -0.28], b: [0, 0.465, -0.14], ra: 0.178, rb: 0.186, bone: B.hips },
    { a: [0, 0.46, -0.1], b: [0, 0.46, 0.06], ra: 0.19, rb: 0.198, bone: B.spine },
    { a: [0, 0.465, 0.12], b: [0, 0.48, 0.24], ra: 0.203, rb: 0.19, bone: B.chest },
    { a: [0, 0.53, 0.27], b: [0, 0.71, 0.38], ra: 0.17, rb: 0.145, bone: B.neck },
  ];
  const tail = puff ? [0.045, 0.062, 0.08, 0.09, 0.09, 0.075, 0.045] : [0.036, 0.036, 0.06, 0.092, 0.106, 0.1, 0.058];
  for (let i = 0; i < TAIL_N; i++) { const a = DOG_JOINTS[B.tail + i].p; P.push({ a, b: [0, a[1] + 0.008, a[2] - 0.082], ra: tail[i], rb: tail[i + 1], bone: B.tail + i }); }
  const [thigh, arm, shin, foot] = puff ? [0.138, 0.094, 0.096, 0.093] : [0.112, 0.08, 0.064, 0.066];
  for (let l = 0; l < 4; l++) {
    const [u, m, f] = [0, 1, 2].map((s) => JOINTS[legBone(l, s)].p), front = l < 2;
    P.push({ a: u, b: m, ra: front ? arm : thigh, rb: front ? shin : shin * 1.06, bone: legBone(l, 0) }, { a: m, b: f, ra: shin, rb: foot, bone: legBone(l, 1) }, { a: [f[0], foot - 0.006, f[2]], b: [f[0], foot - 0.012, f[2] + 0.05], ra: foot, rb: foot * 0.95, bone: legBone(l, 2) });
  }
  return P;
}

function bodyPrims(): Prim[] {
  const P: Prim[] = [
    { a: [0, 0.455, -0.29], b: [0, 0.455, -0.14], ra: 0.235, rb: 0.248, bone: B.hips },
    { a: [0, 0.45, -0.1], b: [0, 0.45, 0.06], ra: 0.25, rb: 0.24, bone: B.spine },
    { a: [0, 0.455, 0.12], b: [0, 0.47, 0.25], ra: 0.232, rb: 0.205, bone: B.chest },
    { a: [0, 0.52, 0.27], b: [0, 0.68, 0.4], ra: 0.195, rb: 0.155, bone: B.neck },
  ];
  for (let i = 0; i < TAIL_N; i++) {
    const a = JOINTS[B.tail + i].p;
    P.push({ a, b: [0, a[1] + 0.012, a[2] - 0.115], ra: 0.055 - i * 0.001, rb: 0.054 - i * 0.001, bone: B.tail + i });
  }
  for (let l = 0; l < 4; l++) {
    const [u, m, f] = [0, 1, 2].map((s) => JOINTS[legBone(l, s)].p), front = l < 2;
    P.push({ a: u, b: m, ra: front ? 0.088 : 0.125, rb: front ? 0.064 : 0.07, bone: legBone(l, 0) });
    P.push({ a: m, b: f, ra: 0.061, rb: 0.055, bone: legBone(l, 1) });
    P.push({ a: [f[0], 0.05, f[2]], b: [f[0], 0.045, f[2] + 0.06], ra: 0.062, rb: 0.06, bone: legBone(l, 2) });
  }
  return P;
}

const BLACK = new THREE.Color(0x17141a), WHITE = new THREE.Color(0xf6efe6), SKIN = new THREE.Color(0xeab4ab);

/** 오른쪽 등의 흰 줄. 어깨에서 뒤로 넓게 이어지다가 끝이 바깥으로 꺾인다 (x, z, 반너비) */
const HOOK = [[-0.1, 0.16, 0.062], [-0.088, 0.02, 0.05], [-0.1, -0.11, 0.04], [-0.185, -0.185, 0.03]];

/**
 * 사진 속 매니의 무늬: 목과 어깨는 빙 둘러 희고, 어깨 뒤부터 검은 안장이 얹혀 있다.
 * 옆구리의 흰 털은 아래로 갈수록 뒤까지 번진다. 왼쪽 뒷다리는 엉덩이까지 희고 오른쪽은 허벅지까지 검다. 꼬리는 모두 검다.
 */
function bodyBlack(x: number, y: number, z: number): number {
  if (z < -0.47) return 1;
  const tuft = (noise2(x * 24 + 3, z * 24 + y * 17) - 0.5) * 0.05, slow = (noise2(z * 7 + 4, x * 6 + 2) - 0.5) * 0.07;
  const right = smoothstep(-0.07, -0.15, x), up = smoothstep(lerp(0.34, 0.28, right), lerp(0.68, 0.6, right), y);
  const front = lerp(lerp(-0.2, -0.17, right), lerp(0.13, 0.03, right), up) + slow * 0.7 + tuft;
  const hind = smoothstep(-0.12, -0.24, z);
  const low = lerp(lerp(0.42, 0.3, right), x > 0 ? 0.47 : 0.23, hind) + slow + tuft;
  let b = (1 - smoothstep(front - 0.012, front + 0.012, z)) * smoothstep(low - 0.012, low + 0.012, y);
  if (y > 0.45) {
    let d = 1;
    for (let i = 0; i < 3; i++) {
      const [p, q] = [HOOK[i], HOOK[i + 1]], vx = q[0] - p[0], vz = q[1] - p[1], t = clamp(((x - p[0]) * vx + (z - p[1]) * vz) / (vx * vx + vz * vz), 0, 1);
      d = Math.min(d, Math.hypot(x - p[0] - vx * t, z - p[1] - vz * t) - lerp(p[2], q[2], t));
    }
    b *= smoothstep(-0.008, 0.008, d + tuft * 0.6);
  }
  return b;
}

/** 고양이마다 다른 털. 몸의 골격은 모두 같다. */
export interface Coat {
  body(x: number, y: number, z: number): THREE.Color;
  head(x: number, y: number, z: number, nz: number): { c: THREE.Color; pink: number };
  /** 털 길이 배율. 0이면 털이 없다 */
  fur: number;
  lid: THREE.Color; eye: Iris; suit?: number;
  /** 털 껍질 수. 조연은 적게 그린다 */
  shells?: number;
  /** 눈을 가늘게 뜬 정도와 볼의 너비 */
  squint?: number; jowl?: number;
  /** 눈가의 색, 눈 크기 */
  rim?: THREE.Color; eyes?: number;
  /** 몸통이 옆으로 불어난 정도 */
  girth?: number;
  /** 수컷 얼굴: 눈 아래 중안부가 길어진 정도와 볼살 */
  tom?: [number, number];
  /** 밝은 데서처럼 가는 눈동자 */
  slit?: boolean;
  /** 강아지의 몸과 얼굴을 쓴다 */
  dog?: boolean;
  /** 강아지 가운데 비숑. 옷 대신 하네스를 매고 머리가 공처럼 둥글다 */
  bichon?: boolean;
  /** 강아지 몸의 자리마다 다른 털 길이 */
  trim?(x: number, y: number, z: number): number;
  /** 털이 뭉쳐 곱슬거리는 정도 0~1과 그 촘촘함 */
  curl?: [number, number];
}
type Iris = [string, string, string];
const GREEN: Iris = ['#b9bf9e', '#8b977a', '#4b5646'], BLUE: Iris = ['#7fd8ff', '#1f8cff', '#0b3fd0'];
const C = (h: number) => new THREE.Color(h);
const inEar = (x: number, y: number) => clamp((y - 0.13) / 0.05, 0, 1) * clamp((x - 0.06) / 0.03, 0, 1);

export const MANY: Coat = {
  body: (x, y, z) => WHITE.clone().lerp(BLACK, bodyBlack(x, y, z)),
  head: (x, y, z, nz) => { const [b, pink] = headColor(x, y, z, nz); return { c: WHITE.clone().lerp(BLACK, b), pink }; },
  fur: 1, lid: WHITE, eye: GREEN, rim: C(0x4b3a35), girth: 0.13,
};
/** 대모: 크림색 몸에 얼굴과 발끝이 짙은 샴 */
export const SIAMESE: Coat = {
  body: (_x, y, z) => C(0xdccbb0).lerp(C(0x2c1d18), Math.max(1 - smoothstep(0.1, 0.3, y), smoothstep(-0.42, -0.56, z))),
  head: (x0, y, z, nz) => { const x = Math.abs(x0), pink = headColor(x0, y, z, nz)[1] * 0.4; return { c: C(0xd8c6aa).lerp(C(0x261915), Math.max(smoothstep(0.02, 0.14, z) * smoothstep(0.17, 0.09, x), inEar(x, y))), pink }; },
  fur: 0.75, lid: C(0x261915), eye: ['#bfe6ff', '#6fb2e6', '#2f5f96'],
};
/** 동굴의 결투 상대: 회색 고등어 줄무늬 */
export const TABBY: Coat = {
  body: (x, y, z) => { const w = noise2(x * 9 + 3, z * 9 + y * 6) * 2.4, s = smoothstep(0.1, 0.55, Math.sin(z * 46 + w) * smoothstep(0.16, 0.34, y)); return C(0xe6dfd3).lerp(C(0x8d8a86), smoothstep(0.2, 0.36, y + w * 0.02)).lerp(C(0x2c2a2b), s * 0.85); },
  head: (x0, y, z, nz) => { const x = Math.abs(x0), s = smoothstep(0.2, 0.7, Math.sin(x * 95 + noise2(x0 * 12, y * 12) * 2) * smoothstep(0.05, 0.1, y)); return { c: C(0x8d8a86).lerp(C(0xf0eae0), smoothstep(0.1, 0.17, z) * smoothstep(-0.005, -0.04, y)).lerp(C(0x2c2a2b), s * 0.8), pink: headColor(x0, y, z, nz)[1] }; },
  fur: 1, lid: C(0x8d8a86), eye: BLUE, suit: 0.1,
};
/** 투기장의 상대: 털 없는 스핑크스 */
export const SPHYNX: Coat = {
  body: (x, y, z) => C(0xd9c3ba).multiplyScalar(0.8 + 0.24 * smoothstep(0.25, 0.6, noise2(x * 8, y * 60 + z * 26))),
  head: (x0, y, z, nz) => ({ c: C(0xdcc6bd).multiplyScalar(0.8 + 0.24 * smoothstep(0.2, 0.6, noise2(x0 * 9, y * 80))), pink: headColor(x0, y, z, nz)[1] * 0.5 }),
  fur: 0, lid: C(0xc9b0a6), eye: ['#e8eef2', '#aab6c0', '#59656f'], suit: 1,
};

/** 우유: 사진 속 모습 그대로, 눈처럼 흰 곱슬털에 큰 솜방울 귀가 턱까지 내려오고, 민트색에 갈색 줄이 든 옷을 입은 강아지 */
export const MILK: Coat = {
  body: (x, y, z) => C(0xfffdf9).lerp(C(0xf1e8da), 0.45 * noise2(x * 13 + 2, z * 13 + y * 9) * smoothstep(0.5, 0.1, y)).lerp(C(0xd9c4a4), 0.5 * smoothstep(0.1, 0.02, y)),
  head: (x, y, z) => ({ c: C(0xfffefb).lerp(C(0xd2ad7a), 0.6 * smoothstep(0.17, 0.23, z) * smoothstep(-0.06, -0.085, y) * smoothstep(0.3, 0.7, noise2(x * 46 + 3, y * 30) + 0.25 * smoothstep(0.05, 0.02, Math.abs(x)))).lerp(C(0xf5ecdd), 0.5 * smoothstep(0.12, 0.2, z) * smoothstep(0.03, -0.04, y)), pink: 0 }),
  trim: (_x, y, z) => (z < -0.44 ? lerp(0.4, 1.5, smoothstep(-0.5, -0.66, z)) : lerp(0.5, 0.62, smoothstep(0.3, 0.45, y))),
  fur: 1, lid: C(0xfaf5ec), eye: ['#2c1a11', '#170e09', '#0a0604'], shells: 12, dog: true, curl: [1, 96], squint: 0.05,
};
/** 꼬마: 수확기에서 일하던 어린 모래고양이. 캣닢 위에 살아 눈이 파랗다 */
export const KID: Coat = {
  body: (x, y, z) => C(0xe2c08d).lerp(C(0xf5e6cb), smoothstep(0.36, 0.24, y)).lerp(C(0x7a5432), Math.max(smoothstep(-0.95, -1.0, z), 0.55 * smoothstep(0.35, 0.8, Math.sin(z * 30 + noise2(x * 9, y * 9) * 2)) * smoothstep(0.2, 0.3, y) * smoothstep(-0.1, 0.1, Math.abs(z + 0.5) - 0.3))),
  head: (x0, y, z, nz) => { const x = Math.abs(x0); return { c: C(0xe4c594).lerp(C(0xf9eed9), smoothstep(0.08, 0.17, z) * smoothstep(0.02, -0.04, y)).lerp(C(0x8a5f39), 0.7 * smoothstep(0.012, 0.004, Math.abs(y + 0.03 - (x - 0.1) * -0.5)) * smoothstep(0.1, 0.13, x)), pink: headColor(x0, y, z, nz)[1] }; },
  fur: 1, lid: C(0xe4c594), eye: BLUE, shells: 9, suit: 0.1,
};
/** 호빵이의 몸에서 짧게 깎은 자리. 등과 어깨는 짧아서 속살이 회색으로 비치고, 다리와 엉덩이는 풍성하다 */
const clipped = (x: number, y: number, z: number) => smoothstep(0.37, 0.45, y + 0.02 * Math.sin(z * 17)) * smoothstep(-0.44, -0.38, z) * (1 - smoothstep(0.1, 0.15, Math.abs(x)) * smoothstep(-0.14, -0.24, z) * smoothstep(0.56, 0.48, y));
/** 호빵이: 사진 속 모습 그대로, 머리가 몸통보다 큰 솜사탕 같고 눈이 동그란 비숑. 자주색 하네스에 분홍 체크 턱받이를 했다 */
export const HOPPANG: Coat = {
  body: (x, y, z) => C(0xfdfbf7).lerp(C(0xefe3d3), 0.45 * noise2(x * 12 + 5, z * 12 + y * 8) * smoothstep(0.45, 0.08, y)).lerp(C(0xaaa5a3), clipped(x, y, z) * lerp(0.62, 0.95, noise2(x * 19 + 2, z * 19 + y * 14)) * lerp(1, 0.45, smoothstep(0.24, 0.38, z))),
  head: (x, y, z) => ({ c: C(0xfffdf9).lerp(C(0xcfc6c0), 0.4 * smoothstep(0.14, 0.19, z) * smoothstep(0.075, 0.03, Math.abs(x)) * smoothstep(0.0, 0.035, y) * smoothstep(0.12, 0.06, y)).lerp(C(0xecdcc8), 0.35 * smoothstep(0.2, 0.26, z) * smoothstep(-0.03, -0.07, y)), pink: 0 }),
  trim: (x, y, z) => (z < -0.46 ? lerp(0.9, 1.9, smoothstep(-0.48, -0.62, z)) : lerp(lerp(0.75, 1.05, smoothstep(0.03, 0.2, y)), 0.26, clipped(x, y, z))),
  fur: 1.3, lid: C(0xf8f2e8), eye: ['#38241a', '#1d120d', '#0b0706'], shells: 12, squint: 0.08, dog: true, bichon: true, curl: [0.3, 74],
};
/** 짭담이: 사진 속 모습 그대로, 등은 연한 치즈색이고 얼굴 가운데와 가슴, 배, 다리는 흰 수고양이. 중안부가 길고 볼이 빵빵하다 */
const CHEESE = C(0xecc292), CHEESE_DARK = C(0xd09c68);
export const JJABDAM: Coat = {
  body: (x, y, z) => {
    const n = (noise2(x * 22 + 7, z * 22 + y * 15) - 0.5) * 0.06, w = noise2(x * 8 + 1, z * 8 + y * 5) * 2.2;
    if (z < -0.46) { // 꼬리: 밑동은 등과 같은 색, 끝으로 갈수록 고리가 또렷하고, 끝은 희다
      const ring = smoothstep(0.0, 0.7, Math.sin(z * 66 + w)), far = smoothstep(-0.55, -0.9, z);
      return CHEESE.clone().lerp(WHITE, (1 - ring) * 0.5 * far).lerp(CHEESE_DARK, ring * lerp(0.45, 0.85, far)).lerp(WHITE, smoothstep(-1.01, -1.04, z + n * 0.4));
    }
    // 등을 덮은 치즈색의 아래 끝. 뒷다리 앞에서 흰 물결이 뒤쪽 위로 비스듬히 올라온다
    const wave = Math.exp(-(((z + 0.1 + (y - 0.4) * 0.55) / 0.055) ** 2));
    const low = 0.39 + 0.19 * wave + 0.06 * smoothstep(0.06, 0.2, z) - 0.07 * smoothstep(-0.2, -0.34, z) + n;
    const nape = smoothstep(0.02, -0.02, z - 0.23 - (y - 0.55) * 0.62 + n);
    const stripe = smoothstep(0.0, 0.9, Math.sin(z * 74 + y * 7 + w * 0.8)) * lerp(0.62, 0.22, smoothstep(0.5, 0.66, y)) + 0.35 * smoothstep(0.05, 0.02, Math.abs(x)) * smoothstep(0.6, 0.66, y);
    return WHITE.clone().lerp(CHEESE.clone().lerp(CHEESE_DARK, stripe), smoothstep(low - 0.014, low + 0.014, y) * nape);
  },
  head: (x0, y, z, nz) => {
    const x = Math.abs(x0), n = (noise2(x0 * 32 + 9, y * 24 + z * 16) - 0.5) * 0.03, pink = headColor(x0, y, z, nz)[1], front = smoothstep(0.0, 0.05, z);
    const blaze = lerp(0.07, 0.004, smoothstep(0.0, 0.15, y)) + n * 0.7; // 코에서 이마로 좁아지는 흰 세모
    const chin = lerp(0.0, -0.07, smoothstep(0.075, 0.165, x)) + n;
    const white = Math.max((1 - smoothstep(blaze - 0.007, blaze + 0.007, x)) * front * (y < 0.16 ? 1 : 0), 1 - smoothstep(chin - 0.01, chin + 0.01, y));
    const stripe = smoothstep(0.3, 0.85, Math.sin(x * 88 + noise2(x0 * 12, y * 12) * 2)) * smoothstep(0.06, 0.11, y) * 0.5 + smoothstep(0.55, 0.95, Math.sin((y - x * 0.35) * 105)) * smoothstep(0.12, 0.15, x) * 0.4;
    return { c: CHEESE.clone().lerp(CHEESE_DARK, clamp(stripe, 0, 1)).lerp(WHITE, white), pink };
  },
  fur: 1, lid: C(0xe6b985), eye: ['#cfd3b0', '#98a283', '#535c46'], shells: 9, squint: 0.3, slit: true,
  rim: C(0xa98464), eyes: 0.9, girth: 0.09, tom: [0.032, 0.22],
};

/** 사막복이 덮는 부위: 몸통과 다리 윗부분 */
const SUIT = /* glsl */ `
float suitMask(vec3 p){ float e=.012*sin(p.x*40.);
  float torso=step(.24,p.y)*step(-.43,p.z)*step(p.z,.36)*step(p.y+(p.z-.2)*.55,.70);
  float legs=step(.135+e*.2,p.y)*step(p.y,.4)*step(-.43,p.z); return max(torso,legs); }`;

/** 우유의 옷이 덮는 부위. 목은 둥글게 파이고, 앞다리는 소매 없이 드러나고, 배 쪽 단은 엉덩이로 갈수록 올라간다 */
const KNIT = /* glsl */ `
float neckGap(vec3 p){ return .655-p.y-.6*(p.z-.15); }
float armGap(vec3 p){ float leg=max(length(vec2(abs(p.x)-.13,p.z-.255))-.098,p.y-.285); return min((length(vec3((abs(p.x)-.185)/.12,(p.y-.285)/.13,(p.z-.255)/.112))-1.)*.115,leg); }
float hemGap(vec3 p){ return min(p.z+.355,p.y-.2-.24*smoothstep(-.08,-.34,p.z)-.003*sin(p.x*60.)); }
float knitGap(vec3 p){ return min(min(neckGap(p),armGap(p)),hemGap(p)); }
float suitMask(vec3 p){ return step(0.,knitGap(p)); }`;

/** 호빵이의 하네스: 목과 가슴을 두르는 띠, 등의 이음 띠, 목 앞의 턱받이 */
const HARNESS = /* glsl */ `
float neckLine(vec3 p){ return p.y+.37*(p.z-.42)-.535; }
vec2 bibUv(vec3 p){ return vec2(atan(p.x,p.z-.22)/2.3+.5,1.+(neckLine(p)+.012)/.175); }
float strapMask(vec3 p){ return max(max(step(abs(neckLine(p)),.021),step(abs(p.z-.055),.02)),step(abs(p.x),.02)*step(.5,p.y)*step(.05,p.z)*step(neckLine(p),0.)*step(p.z,.24)); }
float bibMask(vec3 p){ vec2 b=bibUv(p); return step(.24,p.z)*step(b.y,1.)*step(length(vec2((b.x-.5)*2.08,(1.-b.y)*1.04)),1.); }
float suitMask(vec3 p){ return max(strapMask(p),bibMask(p)); }`;
/** 후드를 쓰면 귀와 뒤통수를 그리지 않는다. 후드 밖으로 비집고 나오기 때문이다 */
const HOODED = /* glsl */ `float suitMask(vec3 p){ return max(step(p.z,0.),step(.2,abs(p.x))); }`;
type Build = 'cat' | 'dog' | 'bichon';
const MASK: Record<Build, string> = { cat: SUIT, dog: KNIT, bichon: HARNESS };

const rim = { value: 1 };
/** 어두운 장면에서는 털의 노을빛 테두리를 줄인다 */
export const setFurRim = (v: number) => { rim.value = v; };

function headSdf() {
  const S = (x: number, y: number, z: number, cx: number, cy: number, cz: number, rx: number, ry: number, rz: number) => {
    const a = (x - cx) / rx, b = (y - cy) / ry, c = (z - cz) / rz;
    const k = len(a, b, c);
    return (k - 1) * Math.min(rx, ry, rz);
  };
  return (x0: number, y: number, z: number) => {
    const x = Math.abs(x0);
    let d = S(x, y, z, 0, 0.005, -0.015, 0.205, 0.163, 0.178);
    d = smin(d, S(x, y, z, 0.1, -0.06, 0.055, 0.113, 0.1, 0.105), 0.07);
    d = smin(d, S(x, y, z, 0.034, -0.062, 0.168, 0.05, 0.042, 0.046), 0.035);
    d = smin(d, S(x, y, z, 0, -0.1, 0.14, 0.05, 0.036, 0.045), 0.03);
    d = smin(d, S(x, y, z, 0, 0.0, 0.15, 0.036, 0.06, 0.055), 0.05);
    // 눈이 들어갈 자리
    d = -smin(-d, S(x, y, z, 0.083, 0.02, 0.19, 0.036, 0.031, 0.05), 0.016);
    // 귀: 납작한 원뿔을 앞쪽에서 파낸다
    const ear = (r0: number, r1: number, dz: number, up: number) => {
      const ax = 0.122, ay = 0.095, bx = 0.198, by = 0.238 + up;
      const vx = bx - ax, vy = by - ay, t = clamp(((x - ax) * vx + (y - ay) * vy) / (vx * vx + vy * vy), 0, 1);
      return len(x - ax - vx * t, y - ay - vy * t, (z + 0.02 - dz) * 1.9) - lerp(r0, r1, t);
    };
    const e = Math.max(ear(0.09, 0.019, 0, 0), -ear(0.069, 0.007, 0.036, -0.018));
    return smin(d, e, 0.022);
  };
}

/** 강아지 얼굴의 자리: 눈, 눈 크기, 코 크기, 코와 입을 앞으로 내민 정도 */
interface Face { eye: V3; es: number; nose: number; dz: number }
const MILK_FACE: Face = { eye: [0.083, 0.02, 0.156], es: 0.64, nose: 1.36, dz: 0.008 }, HOP_FACE: Face = { eye: [0.08, 0.02, 0.196], es: 0.72, nose: 1.14, dz: 0.012 };
const ball = (x: number, y: number, z: number, cx: number, cy: number, cz: number, rx: number, ry: number, rz: number) => (len((x - cx) / rx, (y - cy) / ry, (z - cz) / rz) - 1) * Math.min(rx, ry, rz);
/** 우유의 머리: 둥글게 부푼 정수리, 눈 위에서 턱까지 내려오는 큰 솜방울 귀, 수염이 덥수룩한 주둥이 */
function dogHeadSdf() {
  const S = ball, [ex, ey] = MILK_FACE.eye;
  return (x0: number, y: number, z: number) => {
    const x = Math.abs(x0);
    let d = S(x, y, z, 0, 0.08, -0.02, 0.205, 0.198, 0.178);
    d = smin(d, S(x, y, z, 0.08, -0.05, 0.045, 0.105, 0.095, 0.11), 0.08);
    d = smin(d, S(x, y, z, 0.04, -0.07, 0.172, 0.074, 0.058, 0.082), 0.045);
    d = smin(d, S(x, y, z, 0, -0.018, 0.182, 0.05, 0.045, 0.074), 0.04);
    d = smin(d, S(x, y, z, 0, -0.115, 0.14, 0.072, 0.05, 0.078), 0.04);
    d = -smin(-d, S(x, y, z, ex, ey, 0.195, 0.031, 0.028, 0.042), 0.02);
    // 귀: 정수리 옆에서 갈라져 턱까지 내려오며 넓게 부푼다
    d = smin(d, S(x, y, z, 0.195, 0.055, -0.035, 0.075, 0.075, 0.08), 0.03);
    d = smin(d, S(x, y, z, 0.264, -0.045, -0.025, 0.114, 0.14, 0.11), 0.03);
    return d - 0.007 * Math.sin(x0 * 58 + y * 20) * Math.sin(y * 54 + 1) * Math.sin(z * 56 + x0 * 18) * smoothstep(0.2, 0.1, z);
  };
}

/** 비숑의 머리: 귀까지 한 덩어리로 다듬은 솜사탕 */
function bichonHeadSdf() {
  const S = ball, [ex, ey] = HOP_FACE.eye;
  return (x0: number, y: number, z: number) => {
    const x = Math.abs(x0);
    let d = S(x, y, z, 0, 0.062, -0.03, 0.29, 0.262, 0.236);
    d = smin(d, S(x, y, z, 0.15, -0.035, -0.005, 0.145, 0.145, 0.15), 0.1);
    d = smin(d, S(x, y, z, 0, -0.09, 0.075, 0.16, 0.1, 0.135), 0.08);
    d = smin(d, S(x, y, z, 0, -0.048, 0.2, 0.066, 0.052, 0.08), 0.04);
    d = -smin(-d, S(x, y, z, ex, ey, 0.232, 0.032, 0.03, 0.04), 0.022);
    return d - 0.005 * Math.sin(x0 * 48 + y * 18) * Math.sin(y * 46 + 1) * Math.sin(z * 50 + x0 * 16) * smoothstep(0.2, 0.08, z);
  };
}

/** [검정 비율, 귀 속살 비율]. 검은 모자는 눈 위에서 끝나고, 바깥쪽만 눈썹처럼 내려온다. */
function headColor(x0: number, y: number, z: number, nz: number): [number, number] {
  const x = Math.abs(x0), w = (noise2(x0 * 34 + 5, y * 22 + z * 18) - 0.5) * 0.034;
  const t = clamp((y - 0.095) / 0.145, 0, 1), cx = 0.122 + t * 0.076;
  if (y > 0.135 && x > 0.06 + (y - 0.135) * 0.2) {
    if (nz > 0.2 && z > -0.045 && Math.abs(x - cx) < 0.084 * (1 - t) + 0.018)
      return [0, smoothstep(0.066 * (1 - t) + 0.004, 0.044 * (1 - t), Math.abs(x - cx))];
    return [1 - smoothstep(0.5, 0.74, t + (x - cx) * 3 + w * 4), 0]; // 귀 끝과 바깥 가장자리는 희다
  }
  const front = smoothstep(-0.03, 0.06, z);
  const brow = lerp(0.074, 0.03, smoothstep(0.11, 0.165, x)); // 눈썹선
  const low = lerp(-0.075, brow, front) + w;
  const blaze = lerp(0.05, 0, smoothstep(0.055, 0.135, y)) + w * 0.5; // 이마의 짧은 흰 V
  const v = (1 - smoothstep(blaze - 0.008, blaze + 0.008, x)) * front * (y < 0.14 ? 1 : 0);
  return [smoothstep(low - 0.009, low + 0.009, y) * (1 - v), 0];
}

const SHELLS = 14;
function furMaterial(shell: number, height: number, skinCell: number, uSuit = { value: 0 }, of = SHELLS, build: Build = 'cat', [clump, fine]: [number, number] = [0, 100], head = false) {
  const curl = build !== 'cat';
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, envMapIntensity: 0.9, alphaToCoverage: shell > 0 });
  const k = shell / of;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uK: { value: k }, uRim: rim, uSuit });
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\nattribute float aFur; varying vec3 vRest; varying float vFur; uniform float uK;`)
      .replace('#include <begin_vertex>', `vRest=position; vFur=aFur;
        vec3 comb=normalize(normal+vec3(0.,${build === 'dog' ? '-.2,0.' : curl ? '-.35,-.1' : '-.35,-.75'})*uK);
        vec3 transformed=position+comb*(uK*aFur*${height.toFixed(4)});`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vRest; varying float vFur; uniform float uK,uRim,uSuit; ${head ? HOODED : MASK[build]}
        float curls(vec3 p){ p+=.013*vec3(sin(p.y*41.),sin(p.z*37.),sin(p.x*43.)); vec3 q=p*${fine.toFixed(1)}; return clamp(.5+.36*dot(sin(q),cos(q.zxy)),0.,1.); }
        float h31(vec3 p){ p=fract(p*.1031); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        { vec3 q=(vRest${curl ? `+uK*${build === 'dog' ? '.019' : '.011'}*vec3(sin(vRest.y*105.+vRest.z*40.),sin(vRest.z*115.+vRest.x*50.),sin(vRest.x*110.+vRest.y*45.))` : ''})*${(1 / skinCell).toFixed(1)}; vec3 c=floor(q); float r=h31(c);
          if(uSuit>.5&&${head ? '' : 'uK>0.&&'}suitMask(vRest)>.5${build === 'dog' && !head ? '&&suitMask(vRest+vec3(0.,.026,0.))>.5' : ''}) discard;
          float lock=${clump ? `mix(1.,curls(vRest),${clump.toFixed(2)})` : '1.'}, k=uK/mix(.5,1.,lock);
          if(uK>0.){ float d=length(fract(q)-.5); float rad=.74-k*.46; if(vFur<.05||r<k*.9||d>rad) discard; diffuseColor.a=smoothstep(rad,rad-.22,d); }
          float lum=dot(diffuseColor.rgb,vec3(.33));
          diffuseColor.rgb*=mix(mix(.62,.8,lum),1.08,uK)*(.88+.24*r)${clump ? `*mix(vec3(${build === 'dog' ? '.85,.835,.82' : '.78,.745,.70'}),vec3(1.05),lock)` : ''}; }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        { float fr=pow(1.-clamp(dot(normalize(vViewPosition),normalize(vNormal)),0.,1.),3.);
          totalEmissiveRadiance+=(diffuseColor.rgb+.05)*vec3(1.,.72,.5)*fr*.32*uK*uRim; }`);
  };
  m.customProgramCacheKey = () => `fur-${height}-${skinCell}-${build}-${clump}-${fine}-${head}`;
  return m;
}

function paint(g: THREE.BufferGeometry, f: (x: number, y: number, z: number, nz: number) => { c: THREE.Color; fur: number }) {
  const p = g.attributes.position, n = g.attributes.normal;
  const col = new Float32Array(p.count * 3), fur = new Float32Array(p.count);
  for (let i = 0; i < p.count; i++) {
    const r = f(p.getX(i), p.getY(i), p.getZ(i), n.getZ(i));
    r.c.toArray(col, i * 3); fur[i] = r.fur;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('aFur', new THREE.BufferAttribute(fur, 1));
}

/** 사막복: 몸을 따라 부풀린 껍질에 누비와 관을 새긴다 */
function suitMaterial(tone: number) {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.62, metalness: 0.12 });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRest;')
      .replace('#include <begin_vertex>', `vRest=position; vec3 transformed=position+normal*${(0.017).toFixed(3)};`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vRest; ${SUIT}
        float quilt(vec3 p){ float r=abs(sin(p.z*34.+sin(p.x*9.)*.7)); float q=smoothstep(0.,.32,r);
          float side=smoothstep(.0,.022,abs(abs(p.x)-.105)); float v=smoothstep(.0,.018,abs(p.y-.44-sin(p.z*7.)*.05)); return q*.6+.4*min(side,v); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        if(suitMask(vRest)<.5) discard;
        { float q=quilt(vRest); vec3 a=mix(vec3(.115,.10,.09),vec3(.03,.03,.034),${tone.toFixed(1)}); diffuseColor.rgb=a*(.35+.85*q);
          float tube=smoothstep(.013,.008,abs(length(vec2(abs(vRest.x)-.15,(vRest.y-.52+.12*sin(vRest.z*5.+1.))*.8))-.02)); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.20,.17,.14)*${(1 - tone * 0.7).toFixed(2)},tube);
          float trim=1.-step(.5,suitMask(vRest+vec3(0.,0.,.022))*suitMask(vRest-vec3(0.,.0,.022))*suitMask(vRest-vec3(0.,.02,0.))); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.34,.25,.17)*${(1 - tone * 0.8).toFixed(2)},trim); }`)
      .replace('#include <normal_fragment_maps>', `
        { float e=.004; float q0=quilt(vRest); vec3 g=vec3(quilt(vRest+vec3(e,0.,0.))-q0,quilt(vRest+vec3(0.,e,0.))-q0,quilt(vRest+vec3(0.,0.,e))-q0)/e;
          normal=normalize(normal-(viewMatrix*vec4(g,0.)).xyz*.011); }`);
  };
  m.customProgramCacheKey = () => `suit-${tone}`;
  return m;
}

/** 우유의 옷: 민트와 갈색 줄무늬의 보송한 뜨개. 겹(k)을 쌓아 가장자리까지 보풀이 일게 한다 */
const KNIT_SHELLS = 5;
function knitMaterial(k = 0) {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, alphaToCoverage: k > 0 });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uK = { value: k };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRest; uniform float uK;').replace('#include <begin_vertex>', 'vRest=position; vec3 transformed=position+normal*(.022+uK*.02)-vec3(0.,.005,0.)*uK;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vRest; uniform float uK; ${KNIT}
        float kh(vec3 p){ p=fract(p*.1031); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); }
        float kn(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(mix(kh(i),kh(i+vec3(1,0,0)),f.x),mix(kh(i+vec3(0,1,0)),kh(i+vec3(1,1,0)),f.x),f.y),mix(mix(kh(i+vec3(0,0,1)),kh(i+vec3(1,0,1)),f.x),mix(kh(i+vec3(0,1,1)),kh(i+vec3(1,1,1)),f.x),f.y),f.z); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        { float wob=(kn(vRest*70.)-.5)*.009+(kn(vRest*24.)-.5)*.008, gap=knitGap(vRest)+wob*uK; if(gap<0.) discard;
          vec3 q=vRest*240., c=floor(q); float r=kh(c);
          if(uK>0.){ float d=length(fract(q)-.5), rad=.78-uK*.42; if(r<uK*.75||d>rad) discard; diffuseColor.a=smoothstep(rad,rad-.22,d); }
          // 줄은 목둘레와 나란히 시작해 등과 배를 돌며 조금씩 곧게 선다
          float w=.5+.5*sin(atan(vRest.z+.55,1.075-vRest.y)*92.+wob*90.+1.2);
          float brown=smoothstep(.66,.8,w);
          float line=min(neckGap(vRest),min(armGap(vRest),hemGap(vRest)))+wob*.7; brown*=smoothstep(.05,.056,line); // 단마다 민트색 테와 갈색 줄을 두른다
          brown=mix(brown,smoothstep(.021,.025,line),1.-smoothstep(.034,.038,line));
          vec3 col=mix(vec3(.58,.85,.87),vec3(.27,.155,.085),brown);
          diffuseColor.rgb=col*mix(.72,1.12,uK)*(.86+.28*r); }`);
  };
  m.customProgramCacheKey = () => 'knit';
  return m;
}
/** 호빵이의 턱받이: 분홍 체크에 하얀 레이스, 이름을 수놓았다 */
function bibTexture() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 400; const x = c.getContext('2d')!;
  const edge = (grow: number, wave: number) => { x.beginPath(); x.moveTo(512 - 470 - grow, 0); for (let i = 0; i <= 240; i++) { const a = Math.PI * (1 - i / 240), w = wave * Math.abs(Math.sin(i / 240 * Math.PI * 13)); x.lineTo(512 + Math.cos(a) * (462 + grow + w), Math.sin(a) * (350 + grow + w)); } x.closePath(); };
  x.fillStyle = '#fffaf4'; edge(0, 34); x.fill(); x.save(); edge(-14, 0); x.clip(); x.fillStyle = '#fbeee8'; x.fillRect(0, 0, 1024, 400);
  x.fillStyle = 'rgba(222,92,88,.46)'; for (let i = 0; i < 1024; i += 64) { x.fillRect(i, 0, 32, 400); x.fillRect(0, i, 1024, 32); }
  x.restore(); x.font = '700 124px "IBM Plex Sans KR", "Apple SD Gothic Neo", "Malgun Gothic", sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round';
  x.strokeStyle = '#c9474c'; x.lineWidth = 16; x.strokeText('호빵', 512, 196); x.fillStyle = '#fffdf8'; x.fillText('호빵', 512, 196);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
/** 호빵이의 하네스: 자주색 띠와 파랑, 노랑 버클, 턱받이 */
function harnessMaterial() {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.82 }), bib = { value: bibTexture() };
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uBib = bib;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRest;').replace('#include <begin_vertex>', 'vRest=position; vec3 transformed=position+normal*.027;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vRest; uniform sampler2D uBib; ${HARNESS}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        { float strap=strapMask(vRest); vec2 b=bibUv(vRest); vec4 cloth=texture2D(uBib,b);
          if(strap<.5&&(bibMask(vRest)<.5||cloth.a<.5)) discard;
          float n=neckLine(vRest), a=atan(vRest.x,vRest.z-.22), weave=.9+.1*sin((vRest.x+vRest.y+vRest.z)*900.);
          vec3 s=vec3(.21,.012,.035)*weave*(abs(n)<.021?mix(1.,.6,smoothstep(.013,.019,abs(n))):1.);
          if(abs(n)<.021&&a<-.62&&a>-1.12) s=a<-.86?vec3(.95,.62,.03):vec3(.02,.16,.62);
          diffuseColor.rgb=strap>.5?s:cloth.rgb; }`);
  };
  m.customProgramCacheKey = () => 'harness';
  return m;
}
/** 우유의 빨간 체크 목도리 */
let plaid: THREE.CanvasTexture | null = null;
function plaidTexture() {
  if (plaid) return plaid;
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d')!;
  x.fillStyle = '#a5121f'; x.fillRect(0, 0, 128, 128);
  for (const [at, w, col] of [[14, 26, 'rgba(24,40,30,.62)'], [74, 10, 'rgba(24,40,30,.5)'], [54, 3, 'rgba(238,214,150,.8)'], [100, 3, 'rgba(245,240,232,.75)']] as const) { x.fillStyle = col; x.fillRect(at, 0, w, 128); x.fillRect(0, at, 128, w); }
  x.fillStyle = 'rgba(255,250,244,.92)'; for (const [a, b] of [[62, 24], [112, 66], [66, 92], [24, 112], [92, 8]]) { x.beginPath(); x.arc(a, b, 4, 0, 7); x.fill(); }
  plaid = new THREE.CanvasTexture(c); plaid.colorSpace = THREE.SRGBColorSpace; plaid.wrapS = plaid.wrapT = THREE.RepeatWrapping; plaid.repeat.set(8, 2); plaid.anisotropy = 8; return plaid;
}

function eyeTexture([a, b, d]: Iris, slit = false) {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const x = c.getContext('2d')!;
  x.fillStyle = '#0b0a08'; x.fillRect(0, 0, 256, 256);
  const g = x.createRadialGradient(128, 128, 40, 128, 128, 112);
  g.addColorStop(0, a); g.addColorStop(0.62, b); g.addColorStop(0.9, d); g.addColorStop(1, '#14170a');
  x.fillStyle = g; x.beginPath(); x.arc(128, 128, 112, 0, 7); x.fill();
  x.globalAlpha = 0.25;
  for (let i = 0; i < 90; i++) {
    const a = i / 90 * 6.283; x.strokeStyle = i % 2 ? '#ffffd8' : d; x.lineWidth = 2;
    x.beginPath(); x.moveTo(128 + Math.cos(a) * 52, 128 + Math.sin(a) * 52); x.lineTo(128 + Math.cos(a) * 104, 128 + Math.sin(a) * 104); x.stroke();
  }
  x.globalAlpha = 1;
  x.fillStyle = '#050406'; x.beginPath(); x.ellipse(128, 128, slit ? 40 : 82, 84, 0, 0, 7); x.fill();
  x.fillStyle = 'rgba(255,255,255,.96)'; x.beginPath(); x.arc(98, 88, 19, 0, 7); x.fill();
  x.fillStyle = 'rgba(255,255,255,.5)'; x.beginPath(); x.arc(158, 164, 9, 0, 7); x.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export interface CatPose { mode: Mode; speed: number; time: number; dt: number; lookAt?: THREE.Vector3; sleepy?: boolean; flop?: boolean }

/** 몸과 머리의 모양은 한 번만 빚어 모든 고양이가 나눠 쓴다 */
const shapes: Record<Build, { body?: THREE.BufferGeometry; head?: THREE.BufferGeometry }> = { cat: {}, dog: {}, bichon: {} };
const copy = (g: THREE.BufferGeometry) => { const o = new THREE.BufferGeometry(); for (const k of Object.keys(g.attributes)) o.setAttribute(k, g.attributes[k]); o.setIndex(g.index); return o; };

/** 나눠 쓰는 모양은 두고 이 고양이의 꼭짓점만 옮긴다 */
function warp(g: THREE.BufferGeometry, f: (v: THREE.Vector3) => void) {
  const p = g.attributes.position.clone() as THREE.BufferAttribute, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { f(v.fromBufferAttribute(p, i)); p.setXYZ(i, v.x, v.y, v.z); }
  g.setAttribute('position', p);
}

const cast = new Map<Coat, Cat>();
/** 이야기의 등장 고양이. 장을 다시 할 때 새로 빚지 않도록 한 번만 만든다 */
export const actor = (coat: Coat): Cat => { let c = cast.get(coat); if (!c) { cast.set(coat, (c = new Cat(coat))); c.setSuit(false); c.setScarf(false); } return c; };

export class Cat {
  readonly root = new THREE.Group();
  /** 발이 땅에 닿는 순간 (발자국, 소리) */
  onStep: ((side: number, front: boolean) => void) | null = null;
  private bones: THREE.Bone[] = [];
  private rest: THREE.Vector3[] = [];
  private head = new THREE.Group();
  private lids: THREE.Group[] = [];
  private maw = new THREE.Group();
  private tongue!: THREE.Mesh;
  private meowT = 9;
  private lickT = 9;
  private slurp = 5;
  private phase = 0;
  private w = { loaf: 0, run: 0, walk: 0, dig: 0, flop: 0, hail: 0 };
  private blink = 2;
  private scarf: { mesh: THREE.Mesh; pts: THREE.Vector3[] };
  private loop!: THREE.Mesh;
  wearing = false;
  private feet = [false, false, false, false];
  private twitch = 0;
  private uSuit = { value: 0 };
  private uHood = { value: 0 };
  private wrapped: THREE.Object3D[] = [];
  private suit!: THREE.SkinnedMesh;
  private hose = new THREE.Group();
  private collar!: THREE.Mesh;
  private collared = false;
  private build: Build;
  private eyeMat!: THREE.MeshPhysicalMaterial;
  private blue = 0;
  /** 앞발을 뻗은 정도 0~1. 결투와 상자에서 직접 정한다 */
  reach = 0;
  /** 옆으로 몸을 기울이는 정도 -1~1 */
  lean = 0;
  /** 등을 곧추세워 위협하는 정도 0~1 */
  arch = 0;
  /** 꼬리를 곧게 세워 반기는 정도 0~1. 짭담이가 아는 얼굴을 보았을 때 */
  hail = 0;
  /** 강아지가 꼬리를 흔드는 정도 0~1 */
  wag = 0.35;
  private red!: THREE.Material;
  private pinkCloth!: THREE.Material;

  constructor(private coat: Coat = MANY) {
    this.build = coat.bichon ? 'bichon' : coat.dog ? 'dog' : 'cat';
    this.buildBody();
    this.buildHead();
    this.scarf = this.buildScarf();
  }

  private buildBody() {
    const dog = !!this.coat.dog, build = this.build, shape = shapes[build], joints = dog ? DOG_JOINTS : JOINTS, prims = dog ? dogPrims(build === 'bichon') : bodyPrims();
    const torso = prims.slice(0, 4), limbs = prims.slice(4);
    const sdf = (x: number, y: number, z: number) => {
      let d = 9;
      for (const p of torso) d = smin(d, capsule(x, y, z, p), 0.09);
      for (const p of limbs) d = smin(d, capsule(x, y, z, p), 0.045);
      return d;
    };
    const first = !shape.body, g = copy(shape.body ??= surfaceNets(sdf, [-0.36, -0.05, -1.24], [0.36, 0.92, 0.64], 0.0175)), len0 = this.coat.fur;
    const paws = [0, 1, 2, 3].map((l) => JOINTS[legBone(l, 2)].p);
    const bean = (x: number, y: number, z: number) => y < 0.012 && paws.some((p) => {
      const dx = x - p[0], dz = z - p[2] - 0.02;
      return Math.hypot(dx, dz) < 0.026 || [-0.03, 0, 0.03].some((o) => Math.hypot(dx - o, dz - 0.05 + Math.abs(o) * 0.4) < 0.013);
    });
    paint(g, (x, y, z) => ({
      c: bean(x, y, z) ? SKIN : this.coat.body(x, y, z),
      fur: bean(x, y, z) ? 0 : (this.coat.trim ? this.coat.trim(x, y, z) : y < 0.12 ? 0.3 : lerp(0.45, 1, smoothstep(0.12, 0.4, y))) * len0,
    }));
    const fat = this.coat.girth;
    if (first) {
    const p = g.attributes.position, si = new Uint16Array(p.count * 4), sw = new Float32Array(p.count * 4);
    for (let i = 0; i < p.count; i++) {
      const ds = prims.map((q) => ({ d: capsule(p.getX(i), p.getY(i), p.getZ(i), q), b: q.bone })).sort((a, b) => a.d - b.d).slice(0, 4);
      let sum = 0;
      const ws = ds.map((q) => { const v = Math.exp(-(q.d - ds[0].d) / 0.03); sum += v; return v; });
      ds.forEach((q, k) => { si[i * 4 + k] = q.b; sw[i * 4 + k] = ws[k] / sum; });
    }
    for (const o of [g, shape.body]) { o.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); o.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4)); }
    }
    if (fat) warp(g, (v) => { // 옆구리는 벌어지고 배는 처진다. 목 테가 닿는 곳과 다리는 그대로 둔다
      const w = smoothstep(0.2, 0.36, v.y) * smoothstep(0.7, 0.55, v.y) * smoothstep(-0.5, -0.36, v.z);
      v.y -= fat * 0.3 * smoothstep(0.42, 0.26, v.y) * smoothstep(0.16, 0.08, Math.abs(v.x)) * smoothstep(-0.4, -0.2, v.z) * smoothstep(0.42, 0.25, v.z) * smoothstep(0.12, 0.2, v.y); v.x *= 1 + fat * w;
    });

    joints.forEach((j, i) => {
      const b = new THREE.Bone(), v = new THREE.Vector3(...j.p);
      if (j.parent >= 0) v.sub(new THREE.Vector3(...joints[j.parent].p));
      b.position.copy(v);
      this.bones[i] = b; this.rest[i] = v.clone();
      (j.parent < 0 ? this.root : this.bones[j.parent]).add(b);
    });
    this.root.updateMatrixWorld(true);
    const sk = new THREE.Skeleton(this.bones);
    const all = this.coat.shells ?? SHELLS, shells = this.coat.fur ? all : 0;
    for (let s = 0; s <= shells; s++) {
      const m = new THREE.SkinnedMesh(g, furMaterial(s, dog ? 0.044 : 0.036, 0.0046, this.uSuit, all, build, this.coat.curl));
      m.bind(sk, new THREE.Matrix4());
      m.frustumCulled = false;
      m.castShadow = s === 0 || s === 5; m.userData.shell = s;
      m.receiveShadow = true;
      this.root.add(m);
    }
    this.suit = new THREE.SkinnedMesh(g, build === 'bichon' ? harnessMaterial() : dog ? knitMaterial() : suitMaterial(this.coat.suit ?? 0));
    this.suit.bind(sk, new THREE.Matrix4());
    this.suit.frustumCulled = false; this.suit.visible = false; this.suit.castShadow = this.suit.receiveShadow = true;
    if (build === 'dog') for (let i = 1; i <= KNIT_SHELLS; i++) { const m = new THREE.SkinnedMesh(g, knitMaterial(i / KNIT_SHELLS)); m.bind(sk, new THREE.Matrix4()); m.frustumCulled = false; m.receiveShadow = true; m.userData.shell = i; this.suit.add(m); }
    this.root.add(this.suit);
  }

  private buildHead() {
    const H = this.head;
    this.bones[B.neck].add(H);
    H.position.set(0, 0.2, 0.13); H.scale.x = this.coat.jowl ?? 1;
    const dog = !!this.coat.dog, puff = !!this.coat.bichon, shape = shapes[this.build], { eye: [ex, ey, ez], es, nose: big, dz }: Face = puff ? HOP_FACE : dog ? MILK_FACE : { eye: [0.081, 0.021, 0.131], es: this.coat.eyes ?? 1, nose: 1, dz: 0 };
    // 코, 입, 수염은 한 덩어리로 묶어 중안부 길이만큼 내린다
    const [mid, cheek] = this.coat.tom ?? [0, 0], face = new THREE.Group(), edge = this.coat.rim ?? C(0x1a1412); face.position.y = -mid; H.add(face);
    const g = copy(shape.head ??= dog ? surfaceNets(puff ? bichonHeadSdf() : dogHeadSdf(), [-0.42, -0.26, -0.3], [0.42, 0.36, 0.34], 0.0088) : surfaceNets(headSdf(), [-0.26, -0.2, -0.24], [0.26, 0.35, 0.27], 0.0085)), len0 = this.coat.fur;
    paint(g, (x, y, z, nz) => {
      const { c: base, pink } = this.coat.head(x, y, z, nz);
      const eye = z > 0.08 ? Math.hypot(Math.abs(x) - (dog ? ex : 0.083), y - ey) / es : 1;
      const c = base.lerp(SKIN, pink * 0.85);
      if (eye < 0.05) c.lerp(edge, 1 - smoothstep(0.034, 0.041, eye));
      if (dog) return { c, fur: eye < 0.04 || len(x, y + 0.03, (z - 0.25 - dz) * 0.8) < (puff ? 0.034 : 0.03) * big ? 0 : (puff ? 0 : 0.42 * smoothstep(0.1, 0.18, z) * smoothstep(-0.03, -0.075, y + 0.5 * Math.max(0, 0.045 - Math.abs(x)))) + lerp(puff ? 1.4 : 1.15, puff ? 0.3 : 0.5, Math.max(smoothstep(0.12, 0.2, z) * (puff ? smoothstep(0.17, 0.1, Math.abs(x)) * smoothstep(0.14, 0.07, y) : 1), 0.8 * smoothstep(0.085, 0.045, eye * es))) };
      const muzzle = smoothstep(0.13, 0.19, z) * smoothstep(0.05, -0.02, y);
      return { c, fur: len0 * (eye < 0.037 || len(x, y + 0.033, (z - 0.205) * 0.6) < 0.024 ? 0 : pink > 0.3 ? 0.2 : y > 0.15 ? 0.35 : lerp(1, 0.22, Math.max(muzzle, smoothstep(0.1, 0.16, z) * 0.6))) };
    });
    if (mid || cheek) warp(g, (v) => {
      const side = Math.exp(-(((v.y + 0.075) / 0.07) ** 2)) * smoothstep(-0.16, -0.02, v.z), snout = smoothstep(0.09, 0.03, Math.abs(v.x)) * smoothstep(0.12, 0.17, v.z) * smoothstep(0.03, -0.04, v.y);
      v.x *= 1 + cheek * side * smoothstep(0.03, 0.12, Math.abs(v.x)) + 0.12 * snout; v.z += cheek * 0.1 * side * smoothstep(0.05, 0.11, Math.abs(v.x)); v.y -= mid * smoothstep(0.0, -0.03, v.y);
    });
    const all = this.coat.shells ?? SHELLS;
    for (let s = 0; s <= (len0 ? all : 0); s++) {
      const m = new THREE.Mesh(g, furMaterial(s, dog ? 0.05 : 0.025, dog ? 0.0043 : 0.0037, this.uHood, all, this.build, this.coat.curl, true));
      m.castShadow = s === 0; m.receiveShadow = true; m.userData.shell = s;
      H.add(m);
    }
    const iris = eyeTexture(this.coat.eye, this.coat.slit);
    const eyeMat = (this.eyeMat = new THREE.MeshPhysicalMaterial({ map: iris, roughness: 0.3, clearcoat: 0.25, clearcoatRoughness: 0.2, emissive: 0xffffff, emissiveMap: iris, emissiveIntensity: 0.16 }));
    const lidGeo = new THREE.SphereGeometry(0.0455, 40, 20, 0, Math.PI * 2, 0, 1.31);
    paint(lidGeo, () => ({ c: this.coat.lid, fur: 0.32 * len0 }));
    const lidMats = (len0 ? [0, 3, 6, 9, 12] : [0]).map((i) => furMaterial(i, 0.025, 0.0037));
    const rimMat = new THREE.MeshStandardMaterial({ color: this.coat.rim ?? 0x2a1f1d, roughness: 0.8 });
    for (const s of [1, -1]) {
      const geo = new THREE.SphereGeometry(0.043, 32, 24);
      const p = geo.attributes.position, uv = geo.attributes.uv;
      for (let i = 0; i < p.count; i++) {
        const back = p.getZ(i) < 0 ? 3 : 1;
        uv.setXY(i, 0.5 + p.getX(i) / 0.08 * back, 0.5 + p.getY(i) / 0.08 * back);
      }
      const e = new THREE.Mesh(geo, eyeMat);
      e.position.set(s * ex, ey, ez);
      e.scale.set(es, es, 0.72 * es);
      e.rotation.set(-0.05, s * 0.3, 0);
      H.add(e);
      // 윗눈꺼풀. 바깥이 처져서 시무룩해 보인다
      const lid = new THREE.Group();
      for (const m of lidMats) lid.add(new THREE.Mesh(lidGeo, m));
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.0452, 0.0024, 8, 36).rotateX(Math.PI / 2), rimMat);
      rim.position.y = 0.0465 * Math.cos(1.31);
      lid.add(rim);
      const tilt = new THREE.Group();
      tilt.position.copy(e.position); tilt.rotation.set(0, s * 0.3, puff ? -s * 0.06 : dog ? -s * 0.16 : -s * 0.24, 'YZX'); tilt.scale.set(es, es, 0.76 * es);
      tilt.add(lid); H.add(tilt); this.lids.push(lid);
    }
    const noseShape = new THREE.Shape();
    noseShape.moveTo(-0.02, 0.011); noseShape.quadraticCurveTo(0, 0.017, 0.02, 0.011);
    noseShape.quadraticCurveTo(0.017, -0.004, 0, -0.014); noseShape.quadraticCurveTo(-0.017, -0.004, -0.02, 0.011);
    const nose = new THREE.Mesh(new THREE.ExtrudeGeometry(noseShape, { depth: 0.006, bevelSize: 0.005, bevelThickness: 0.006, bevelSegments: 4, curveSegments: 12 }),
      new THREE.MeshPhysicalMaterial({ color: 0xe59a9c, roughness: 0.45, clearcoat: 0.3 }));
    nose.position.set(0, -0.032, 0.206); nose.rotation.x = -0.2;
    face.add(dog ? new THREE.Mesh(new THREE.SphereGeometry(0.031, 28, 20).scale(1.08 * big, 0.82 * big, 0.72 * big).translate(0, -0.024, 0.262 + dz), new THREE.MeshPhysicalMaterial({ color: puff ? 0x100e10 : 0x241c1f, roughness: puff ? 0.42 : 0.55, clearcoat: puff ? 0.6 : 0.3, clearcoatRoughness: puff ? 0.3 : 0.45 })) : nose);
    if (dog && !puff) {
      warp((face.children[face.children.length - 1] as THREE.Mesh).geometry, (v) => { // 아래로 좁아지고 앞이 납작하다
        const y = v.y + 0.024; v.x *= 1 + 7 * clamp(y, -0.03, 0.012); v.z = Math.min(v.z, 0.262 + dz + 0.0235 + y * 0.12) - 0.003 * Math.exp(-((v.x / 0.004) ** 2)) * smoothstep(0.012, -0.006, y);
      });
      const hole = new THREE.MeshStandardMaterial({ color: 0x050405, roughness: 1 });
      for (const s of [1, -1]) { const h = new THREE.Mesh(new THREE.SphereGeometry(0.0085, 14, 10).scale(1, 0.78, 0.5), hole); h.position.set(s * 0.0165, -0.03, 0.262 + dz + 0.0205); h.rotation.set(0.15, s * 0.5, s * 0.5); face.add(h); }
    }
    const dark = new THREE.MeshStandardMaterial({ color: 0x8a5a55, roughness: 1 });
    const line = (pts: V3[], r: number, mat: THREE.Material) => face.add(new THREE.Mesh(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), 14, r, 5), mat));
    for (const s of [1, -1])
      if (puff) line([[0, -0.046, 0.268 + dz], [0, -0.07, 0.262 + dz], [s * 0.018, -0.084, 0.25 + dz], [s * 0.046, -0.076, 0.228 + dz]], 0.0032, rimMat);
      else if (dog) line([[0, -0.046, 0.274 + dz], [0, -0.066, 0.272 + dz], [s * 0.014, -0.079, 0.268 + dz], [s * 0.032, -0.081, 0.256 + dz]], 0.0032, rimMat); // 수염에 묻히지 않게 조금 앞에 그린다
      else line([[0, -0.045, 0.216], [0, -0.066, 0.214], [s * 0.017, -0.082, 0.211], [s * 0.042, -0.077, 0.203]], 0.0024, dark);
    const inside = new THREE.Mesh(new THREE.SphereGeometry(0.03, 20, 14).scale(1, 1.05, 0.5), new THREE.MeshStandardMaterial({ color: 0x4a1218, roughness: 0.6 }));
    const pink = new THREE.MeshStandardMaterial({ color: 0xe0707a, roughness: 0.45 });
    const lower = new THREE.Mesh(new THREE.SphereGeometry(0.02, 16, 10).scale(1, 0.7, 0.5), pink);
    inside.position.y = -0.026; lower.position.set(0, -0.043, 0.008);
    this.maw.add(inside, lower);
    const fang = new THREE.MeshStandardMaterial({ color: 0xfff8ec, roughness: 0.35 });
    for (const s of [1, -1]) {
      const f = new THREE.Mesh(new THREE.ConeGeometry(0.0042, 0.016, 8).rotateX(Math.PI), fang);
      f.position.set(s * 0.016, -0.012, 0.014); this.maw.add(f);
    }
    this.maw.position.set(0, dog ? -0.082 : -0.07, dog ? 0.234 + dz : 0.205); face.add(this.maw);
    this.tongue = new THREE.Mesh(new THREE.SphereGeometry(0.021, 20, 14).scale(0.85, 1.35, 0.42), pink);
    face.add(this.tongue);
    // 사막복의 코 호스: 코에서 뺨을 지나 목으로 이어진다
    const hoseMat = new THREE.MeshStandardMaterial({ color: 0x1d1a18, roughness: 0.45, metalness: 0.2 });
    for (const s of [1, -1]) {
      const pts: V3[] = [[s * 0.008, -0.036, 0.222], [s * 0.045, -0.05, 0.226], [s * 0.115, -0.075, 0.176], [s * 0.2, -0.085, 0.09], [s * 0.19, -0.13, -0.02]];
      this.hose.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), 30, 0.0062, 8), hoseMat));
    }
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.172, 0.036, 18, 60), hoseMat);
    collar.position.set(0, -0.15, -0.07); collar.rotation.x = -0.95; collar.scale.z = 1.25; collar.castShadow = true;
    this.collar = collar; collar.visible = false; H.add(collar); this.hose.visible = false; face.add(this.hose);
    const wm = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5, emissive: 0x554a40 });
    if (!dog) for (const s of [1, -1]) for (let i = 0; i < 5; i++)
      line([[s * 0.055, -0.052 - i * 0.007, 0.196], [s * 0.15, -0.036 - i * 0.022, 0.22], [s * (0.262 - i * 0.017), -0.058 - i * 0.043, 0.18]], 0.0013, wm);
  }

  private buildScarf() {
    const mat = (this.pinkCloth = new THREE.MeshStandardMaterial({ color: PINK, roughness: 0.8, side: THREE.DoubleSide }));
    this.red = new THREE.MeshStandardMaterial({ map: plaidTexture(), roughness: 0.95, side: THREE.DoubleSide });
    const ring = new THREE.TorusGeometry(0.172, 0.034, 28, 120);
    const p = ring.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const a = Math.atan2(p.getY(i), p.getX(i));
      const rr = Math.hypot(p.getX(i), p.getY(i)), th = Math.atan2(p.getZ(i), rr - 0.172);
      const f = 1 + 0.17 * Math.sin(th * 5 + a * 2.5) + 0.1 * Math.sin(a * 9 + th * 2), q = 0.172 + (rr - 0.172) * f * 0.75;
      p.setXYZ(i, Math.cos(a) * q, Math.sin(a) * q, p.getZ(i) * f * 1.45 + Math.sin(a * 3) * 0.008);
    }
    ring.computeVertexNormals();
    const loop = new THREE.Mesh(ring, mat);
    loop.position.set(0, 0.035, 0.035); loop.rotation.x = -0.85;
    loop.castShadow = true; if (this.coat.dog) { loop.scale.set(1.2, 1.2, 1.35); loop.position.set(0, 0.03, 0.03); }
    this.bones[B.neck].add(loop);
    this.loop = loop;
    const N = 10, g = new THREE.PlaneGeometry(1, 1, 2, N - 1), uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getY(i) * 0.62, uv.getX(i) * 0.3); // 체크무늬의 크기를 고리와 맞춘다
    const mesh = new THREE.Mesh(g, mat);
    mesh.castShadow = true; mesh.frustumCulled = false;
    return { mesh, pts: Array.from({ length: N }, () => new THREE.Vector3()) };
  }

  /** 스카프 자락은 월드 좌표로 움직이므로 씬에 직접 넣는다. */
  addTo(scene: THREE.Object3D) { scene.add(this.root, this.scarf.mesh); }
  /** 스카프 자락. 매니를 다른 물체에 태울 때 따로 옮긴다 */
  get tail() { return this.scarf.mesh; }

  setVisible(v: boolean) { this.root.visible = v; this.scarf.mesh.visible = v && this.wearing; }
  /** red: 우유의 빨간 체크 목도리. 아니면 분홍 스카프 */
  setScarf(on: boolean, red = !!this.coat.dog) { this.loop.material = this.scarf.mesh.material = red ? this.red : this.pinkCloth; this.wearing = on; this.loop.visible = on; this.collar.visible = this.collared && !on; this.scarf.mesh.visible = on && this.root.visible; }
  /** gear: 0 옷만, 1 목 테까지, 2 코 호스까지 */
  setSuit(on: boolean, gear = on ? 2 : 0) { if (this.coat.dog) { on = true; gear = 0; } // 우유는 언제나 제 옷을, 호빵이는 제 하네스를 입는다
    this.uSuit.value = on ? 1 : 0; this.suit.visible = on; this.hose.visible = gear > 1; this.collared = gear > 0; this.collar.visible = this.collared && !this.wearing; }
  /** 후드 담요를 씌운다. 후드는 머리를, 자락은 몸을 따라간다. 비우면 벗긴다 */
  wrap(hood?: THREE.Object3D, cape?: THREE.Object3D) {
    for (const o of this.wrapped) o.removeFromParent();
    this.wrapped = []; this.uHood.value = hood ? 1 : 0;
    if (hood) { this.head.add(hood); this.wrapped.push(hood); }
    if (cape) { this.root.add(cape); this.wrapped.push(cape); }
  }
  /** 캣닢을 많이 먹을수록 눈이 파래진다 (0~1) */
  setBlue(k: number) {
    k = Math.round(clamp(k, 0, 1) * 6) / 6;
    if (k === this.blue) return;
    this.blue = k;
    const mix = this.coat.eye.map((c, i) => `#${new THREE.Color(c).lerp(new THREE.Color(BLUE[i]), k).getHexString()}`) as Iris;
    this.eyeMat.map?.dispose();
    this.eyeMat.map = this.eyeMat.emissiveMap = eyeTexture(mix, this.coat.slit);
    this.eyeMat.emissiveIntensity = 0.16 + k * 0.75;
  }
  meow() { this.meowT = 0; }
  lick() { this.lickT = 0; }

  headWorld(out: THREE.Vector3) { return this.head.getWorldPosition(out); }

  update({ mode, speed, time: t, dt, lookAt, sleepy, flop }: CatPose) {
    const W = this.w, k = (r: number) => 1 - Math.exp(-dt * r);
    W.loaf += ((mode === 'loaf' ? 1 : 0) - W.loaf) * k(7);
    W.dig += ((mode === 'harvest' ? 1 : 0) - W.dig) * k(9);
    W.flop += ((flop ? 1 : 0) - W.flop) * k(5);
    W.hail += (this.hail * (1 - W.loaf) - W.hail) * k(4.5);
    W.run += (clamp((speed - 4) / 4, 0, 1) - W.run) * k(8);
    W.walk += (clamp(speed / 2.4, 0, 1) - W.walk) * k(10);
    const run = W.run, walk = W.walk, loaf = W.loaf, up = 1 - loaf;
    this.phase += speed * dt * lerp(7.2, 3.5, run);
    const ph = this.phase, b = this.bones, R = this.rest;
    const breath = Math.sin(t * 2.2) * 0.008;

    // 몸통: 살금살금 걸을 때는 낮게, 달릴 때는 등을 접었다 편다
    const crouch = walk * (1 - run) * 0.055;
    const gallop = Math.sin(ph) * run;
    b[B.hips].position.y = R[B.hips].y - crouch - loaf * 0.225 - W.flop * 0.2 + Math.abs(Math.sin(ph)) * run * 0.09 + Math.sin(ph * 2) * 0.008 * walk + breath * 0.5;
    b[B.hips].rotation.set(gallop * 0.24 - W.dig * 0.16, Math.sin(ph) * 0.05 * walk * (1 - run), Math.sin(ph) * 0.04 * walk * (1 - run) + W.flop * 2.7 + this.lean * 0.42);
    b[B.hips].position.x = R[B.hips].x + this.lean * -0.1;
    b[B.hips].position.y += this.arch * 0.07;
    b[B.spine].rotation.set(-gallop * 0.34 + loaf * 0.05 + this.arch * 0.3, -Math.sin(ph) * 0.05 * walk, 0);
    b[B.spine].scale.setScalar(1 + breath * 1.6);
    b[B.chest].rotation.set(gallop * 0.22 + W.dig * 0.2, -Math.sin(ph) * 0.06 * walk, 0);
    const down = walk * (1 - run) * 0.16 + W.dig * 0.32;
    b[B.neck].rotation.set(down - gallop * 0.12 - loaf * 0.1, 0, 0);

    // 다리
    const off = [0, Math.PI, Math.PI * 1.5, Math.PI * 0.5], gal = [0, 0.5, Math.PI, Math.PI + 0.5];
    for (let l = 0; l < 4; l++) {
      const front = l < 2, p = ph + lerp(off[l], gal[l], run > 0.5 ? 1 : 0);
      const amp = walk * lerp(0.42, 0.95, run), sw = Math.sin(p), lift = Math.max(0, Math.cos(p));
      const punch = l === 0 ? W.dig * Math.pow(Math.max(0, Math.sin(t * 11)), 0.6) : 0; // 왼발 냥펀치
      const bend = lift * walk * lerp(0.75, 1.15, run) + crouch * 5;
      const s = lerp(1, front ? 0.62 : 0.3, loaf);
      const [u, m, f] = [0, 1, 2].map((q) => b[legBone(l, q)]);
      u.rotation.set(-sw * amp * up - W.dig * (front ? 0.3 : 0) - punch * 1.25 - W.flop * (front ? 0.9 : -0.5) * (1 + Math.sin(t * 2 + l) * 0.2) + (front ? 0.35 : 0) * loaf + (front ? 0.3 : -0.4) * bend * up, 0, 0);
      m.rotation.set((front ? -0.85 : 0.9) * bend * up + punch * 0.5 + (front ? -1.75 : 0.5) * loaf, 0, 0);
      f.rotation.set(sw * amp * 0.5 * up + (front ? 0.45 : -0.5) * bend * up + loaf * (front ? 1.4 : 0), 0, (front ? (l ? 0.5 : -0.5) : 0) * loaf);
      if (l === 0 && this.reach > 0) { u.rotation.x -= this.reach * 1.45; m.rotation.x += this.reach * 0.35; f.rotation.x += this.reach * 0.5; }
      u.scale.setScalar(s);
      const planted = lift <= 0.02 && walk > 0.25;
      if (planted && !this.feet[l]) this.onStep?.(front === (l === 0) ? 1 : -1, front);
      this.feet[l] = planted;
    }

    // 꼬리
    for (let i = 0; i < TAIL_N; i++) {
      const lag = i * 0.55;
      const lift = lerp(lerp(0.2, 0.07, walk), 0.04, run);
      const x = lerp(i < 2 ? lift * 1.4 : lift, i === 0 ? -0.55 : 0.12, loaf);
      const y = Math.sin(t * lerp(1.5, 3, walk) - lag) * lerp(0.17, 0.07, run) * (1 - loaf * 0.8) + loaf * 0.42;
      if (this.coat.dog) { b[B.tail + i].rotation.set((i ? 0.4 : 0.95) * (1 - loaf * 0.35), (Math.sin(t * lerp(3, 15, this.wag) - i * 0.3) * lerp(0.05, 0.3, this.wag)) * (i < 3 ? 1 : 0.35) + loaf * 0.12, 0); continue; }
      const h = W.hail; // 반길 때는 밑동에서 곧장 서고 끝만 살짝 굽어 떨린다
      b[B.tail + i].rotation.set(lerp(x + Math.sin(ph - lag) * run * 0.16, [1.02, 0.36, 0.06, 0, -0.04, -0.16][i], h), lerp(y, Math.sin(t * 2.1 - lag) * 0.035 + Math.sin(t * 27) * 0.012, h), 0);
    }

    // 머리와 눈
    const H = this.head;
    let yaw = Math.sin(t * 0.43) * 0.25 * (1 - walk), pitch = Math.sin(t * 0.31) * 0.06;
    if (lookAt) {
      const v = b[B.neck].worldToLocal(lookAt.clone()).sub(H.position);
      yaw = clamp(Math.atan2(v.x, v.z), -1.0, 1.0);
      pitch = clamp(-Math.atan2(v.y, Math.hypot(v.x, v.z)), -0.6, 0.45);
    }
    this.twitch = Math.max(0, this.twitch - dt * 4);
    H.rotation.y += (yaw - H.rotation.y) * k(6);
    H.rotation.x += (pitch - down * 0.75 - H.rotation.x) * k(6);
    H.rotation.z += (Math.sin(t * 0.27) * 0.07 * (1 - walk) - H.rotation.z) * k(4);
    this.blink -= dt;
    if (this.blink < -0.16) this.blink = 1.6 + Math.random() * 4;
    this.meowT += dt; this.lickT += dt;
    if (this.coat.dog && !sleepy && this.wag > 0.25 && speed < 0.1 && this.meowT > 1.5 && (this.slurp -= dt) < 0) { this.slurp = 7 + Math.random() * 8; this.lick(); } // 강아지는 가끔 코를 핥는다
    const open = clamp(Math.sin(clamp(this.meowT / 0.75, 0, 1) * Math.PI) * 1.5, 0, 1);
    const lick = this.lickT < 1.3 ? Math.abs(Math.sin((this.lickT / 1.3) * Math.PI * 2)) : 0;
    // 눈꺼풀 각도: 뜬 눈 -0.42, 감은 눈 0.95
    const lid = sleepy || this.blink < 0 ? 0.95 : this.coat.dog ? -0.85 + (this.coat.squint ?? 0) : lerp(-0.42, -0.62, Math.max(open, run)) + loaf * 0.24 + (this.coat.squint ?? 0) * (1 - open);
    for (const l of this.lids) l.rotation.x += (lid - l.rotation.x) * k(26);
    this.maw.scale.set(1, Math.max(0.001, open), 1);
    this.maw.visible = open > 0.03;
    this.tongue.visible = lick > 0.05;
    this.tongue.position.set(Math.sin(this.lickT * 9) * 0.014, lerp(-0.088, -0.052, lick), this.coat.dog ? 0.262 : 0.214);
    this.tongue.scale.set(1, lerp(0.4, 1.25, lick), 1);
    if (this.coat.dog) { // 강아지는 입가에서 코까지 크게 말아 올린다
      const side = this.lickT < 0.65 ? -1 : 1;
      this.tongue.position.set(side * lerp(0.012, 0.03, lick), lerp(-0.088, -0.04, lick), lerp(0.25, 0.284, lick)); this.tongue.rotation.set(-0.25 * lick, side * 0.5 * lick, -side * 0.55 * lick); this.tongue.scale.set(1.15, lerp(0.5, 1.6, lick), 1.2);
    }
  }

  /** 루트 위치를 정한 뒤 호출: 스카프 자락 물리 */
  updateScarf(dt: number, t: number) {
    const { mesh, pts } = this.scarf;
    this.root.updateMatrixWorld(true);
    const s = this.root.scale.x;
    const anchor = this.bones[B.neck].localToWorld(new THREE.Vector3(0.12, 0.09, -0.12));
    if (pts[0].distanceTo(anchor) > 2) pts.forEach((p, i) => p.copy(anchor).add(new THREE.Vector3(i * 0.05, 0, -i * 0.03)));
    pts[0].copy(anchor);
    const seg = 0.066 * s, side = new THREE.Vector3(1, 0, 0).applyQuaternion(this.root.quaternion);
    for (let i = 1; i < pts.length; i++) {
      const p = pts[i];
      p.x += dt * (1.5 + Math.sin(t * 5.3 - i * 0.7) * 0.9);
      p.z += dt * (0.7 + Math.cos(t * 4.1 - i * 0.9) * 0.9);
      p.y += dt * (Math.sin(t * 6.7 - i * 0.8) * 0.9 - 0.55);
      p.sub(pts[i - 1]).setLength(seg).add(pts[i - 1]);
    }
    const a = mesh.geometry.attributes.position, d = new THREE.Vector3(), w = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
    for (let i = 0; i < pts.length; i++) {
      d.subVectors(pts[Math.min(i + 1, pts.length - 1)], pts[Math.max(i - 1, 0)]).normalize();
      w.copy(UP).multiplyScalar(0.7).addScaledVector(side, 0.7); w.addScaledVector(d, -w.dot(d)).normalize().multiplyScalar((0.03 + i * 0.0022) * s);
      for (let c = 0; c < 3; c++) a.setXYZ(i * 3 + c, pts[i].x + w.x * (c - 1), pts[i].y + w.y * (c - 1), pts[i].z + w.z * (c - 1));
    }
    a.needsUpdate = true;
    mesh.geometry.computeVertexNormals();
  }
}
