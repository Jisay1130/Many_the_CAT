// 매니. 거리장(SDF)으로 몸을 빚고, 뼈대에 자동으로 붙인 뒤, 껍질을 겹쳐 털을 만든다.
import * as THREE from 'three';
import type { Mode } from './sim';
import { PINK } from './world';
import { clamp, lerp, noise2, smoothstep } from './terrain';

type V3 = [number, number, number];
interface Prim { a: V3; b: V3; ra: number; rb: number; bone: number }

const len = (x: number, y: number, z: number) => Math.sqrt(x * x + y * y + z * z);
function capsule(x: number, y: number, z: number, p: Prim): number {
  const bx = p.b[0] - p.a[0], by = p.b[1] - p.a[1], bz = p.b[2] - p.a[2];
  const px = x - p.a[0], py = y - p.a[1], pz = z - p.a[2];
  const l = bx * bx + by * by + bz * bz;
  const t = l < 1e-9 ? 0 : clamp((px * bx + py * by + pz * bz) / l, 0, 1);
  return len(px - bx * t, py - by * t, pz - bz * t) - lerp(p.ra, p.rb, t);
}
const smin = (a: number, b: number, k: number) => {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
};

/** Surface nets: 거리장에서 매끈한 메시를 뽑는다. */
function surfaceNets(f: (x: number, y: number, z: number) => number, min: V3, max: V3, cell: number) {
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

const segDist = (px: number, pz: number, a: number[], b: number[]) => {
  const vx = b[0] - a[0], vz = b[1] - a[1], t = clamp(((px - a[0]) * vx + (pz - a[1]) * vz) / (vx * vx + vz * vz), 0, 1);
  return Math.hypot(px - a[0] - vx * t, pz - a[1] - vz * t);
};
/** 오른쪽 등의 흰 줄. 어깨에서 뒤로 가다가 끝이 바깥으로 꺾인다 (x, z) */
const HOOK = [[-0.05, 0.2], [-0.075, 0.04], [-0.095, -0.12], [-0.165, -0.165]];

/**
 * 사진 속 매니의 무늬: 목과 어깨는 빙 둘러 희고, 어깨 뒤부터 검은 안장이 얹혀 있다.
 * 왼쪽 뒷다리는 엉덩이까지 희고 오른쪽은 허벅지까지 검다. 꼬리는 모두 검다.
 */
function bodyBlack(x: number, y: number, z: number): number {
  if (z < -0.47) return 1;
  const tuft = (noise2(x * 24 + 3, z * 24 + y * 17) - 0.5) * 0.05, slow = (noise2(z * 7 + 4, x * 6 + 2) - 0.5) * 0.07;
  const front = lerp(0.02, 0.13, smoothstep(0.32, 0.66, y)) + slow + tuft;
  const hind = smoothstep(-0.12, -0.24, z);
  const low = lerp(0.36, x > 0 ? 0.47 : 0.29, hind) + slow + tuft;
  let b = (1 - smoothstep(front - 0.012, front + 0.012, z)) * smoothstep(low - 0.012, low + 0.012, y);
  if (y > 0.45) {
    let d = 1;
    for (let i = 0; i < 3; i++) d = Math.min(d, segDist(x, z, HOOK[i], HOOK[i + 1]) + i * 0.006);
    b *= smoothstep(0.022, 0.036, d + tuft * 0.5);
  }
  return b;
}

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

/** [검정 비율, 귀 속살 비율]. 검은 모자는 눈 위에서 끝나고, 바깥쪽만 눈썹처럼 내려온다. */
function headColor(x0: number, y: number, z: number, nz: number): [number, number] {
  const x = Math.abs(x0), w = (noise2(x0 * 34 + 5, y * 22 + z * 18) - 0.5) * 0.034;
  const t = clamp((y - 0.095) / 0.145, 0, 1), cx = 0.122 + t * 0.076;
  if (y > 0.135 && x > 0.06 + (y - 0.135) * 0.2) {
    if (nz > 0.2 && z > -0.045 && Math.abs(x - cx) < 0.084 * (1 - t) + 0.018)
      return [0, smoothstep(0.066 * (1 - t) + 0.004, 0.044 * (1 - t), Math.abs(x - cx))];
    return [1, 0];
  }
  const front = smoothstep(-0.03, 0.06, z);
  const brow = lerp(0.082, 0.034, smoothstep(0.11, 0.165, x)); // 눈썹선
  const low = lerp(-0.075, brow, front) + w;
  const blaze = lerp(0.05, 0, smoothstep(0.055, 0.135, y)) + w * 0.5; // 이마의 짧은 흰 V
  const v = (1 - smoothstep(blaze - 0.008, blaze + 0.008, x)) * front * (y < 0.14 ? 1 : 0);
  return [smoothstep(low - 0.009, low + 0.009, y) * (1 - v), 0];
}

const SHELLS = 14;
function furMaterial(shell: number, height: number, skinCell: number) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, envMapIntensity: 0.9, alphaToCoverage: shell > 0 });
  const k = shell / SHELLS;
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uK = { value: k };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\nattribute float aFur; varying vec3 vRest; varying float vFur; uniform float uK;`)
      .replace('#include <begin_vertex>', `vRest=position; vFur=aFur;
        vec3 comb=normalize(objectNormal+vec3(0.,-.35,-.75)*uK);
        vec3 transformed=position+comb*(uK*aFur*${height.toFixed(4)});`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vRest; varying float vFur; uniform float uK;
        float h31(vec3 p){ p=fract(p*.1031); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        { vec3 q=vRest*${(1 / skinCell).toFixed(1)}; vec3 c=floor(q); float r=h31(c);
          if(uK>0.){ float d=length(fract(q)-.5); float rad=.74-uK*.46; if(vFur<.05||r<uK*.9||d>rad) discard; diffuseColor.a=smoothstep(rad,rad-.22,d); }
          float lum=dot(diffuseColor.rgb,vec3(.33));
          diffuseColor.rgb*=mix(mix(.62,.8,lum),1.08,uK)*(.88+.24*r); }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        { float fr=pow(1.-clamp(dot(normalize(vViewPosition),normalize(vNormal)),0.,1.),3.);
          totalEmissiveRadiance+=(diffuseColor.rgb+.05)*vec3(1.,.72,.5)*fr*.32*uK; }`);
  };
  m.customProgramCacheKey = () => `fur-${height}-${skinCell}`;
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

function eyeTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const x = c.getContext('2d')!;
  x.fillStyle = '#0b0a08'; x.fillRect(0, 0, 256, 256);
  const g = x.createRadialGradient(128, 128, 40, 128, 128, 112);
  g.addColorStop(0, '#c9cf86'); g.addColorStop(0.62, '#a3b06a'); g.addColorStop(0.9, '#5f7040'); g.addColorStop(1, '#14170a');
  x.fillStyle = g; x.beginPath(); x.arc(128, 128, 112, 0, 7); x.fill();
  x.globalAlpha = 0.25;
  for (let i = 0; i < 90; i++) {
    const a = i / 90 * 6.283; x.strokeStyle = i % 2 ? '#f4f3b0' : '#4b5a20'; x.lineWidth = 2;
    x.beginPath(); x.moveTo(128 + Math.cos(a) * 52, 128 + Math.sin(a) * 52); x.lineTo(128 + Math.cos(a) * 104, 128 + Math.sin(a) * 104); x.stroke();
  }
  x.globalAlpha = 1;
  x.fillStyle = '#050406'; x.beginPath(); x.ellipse(128, 128, 82, 84, 0, 0, 7); x.fill();
  x.fillStyle = 'rgba(255,255,255,.96)'; x.beginPath(); x.arc(98, 88, 19, 0, 7); x.fill();
  x.fillStyle = 'rgba(255,255,255,.5)'; x.beginPath(); x.arc(158, 164, 9, 0, 7); x.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export interface CatPose { mode: Mode; speed: number; time: number; dt: number; lookAt?: THREE.Vector3; sleepy?: boolean; flop?: boolean }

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
  private phase = 0;
  private w = { loaf: 0, run: 0, walk: 0, dig: 0, flop: 0 };
  private blink = 2;
  private scarf: { mesh: THREE.Mesh; pts: THREE.Vector3[] };
  private loop!: THREE.Mesh;
  private wearing = false;
  private feet = [false, false, false, false];
  private twitch = 0;

  constructor() {
    this.buildBody();
    this.buildHead();
    this.scarf = this.buildScarf();
  }

  private buildBody() {
    const prims = bodyPrims();
    const torso = prims.slice(0, 4), limbs = prims.slice(4);
    const sdf = (x: number, y: number, z: number) => {
      let d = 9;
      for (const p of torso) d = smin(d, capsule(x, y, z, p), 0.09);
      for (const p of limbs) d = smin(d, capsule(x, y, z, p), 0.045);
      return d;
    };
    const g = surfaceNets(sdf, [-0.36, -0.05, -1.24], [0.36, 0.92, 0.64], 0.0175);
    const paws = [0, 1, 2, 3].map((l) => JOINTS[legBone(l, 2)].p);
    const bean = (x: number, y: number, z: number) => y < 0.012 && paws.some((p) => {
      const dx = x - p[0], dz = z - p[2] - 0.02;
      return Math.hypot(dx, dz) < 0.026 || [-0.03, 0, 0.03].some((o) => Math.hypot(dx - o, dz - 0.05 + Math.abs(o) * 0.4) < 0.013);
    });
    paint(g, (x, y, z) => ({
      c: bean(x, y, z) ? SKIN : WHITE.clone().lerp(BLACK, bodyBlack(x, y, z)),
      fur: bean(x, y, z) ? 0 : y < 0.12 ? 0.3 : lerp(0.45, 1, smoothstep(0.12, 0.4, y)),
    }));
    const p = g.attributes.position, si = new Uint16Array(p.count * 4), sw = new Float32Array(p.count * 4);
    for (let i = 0; i < p.count; i++) {
      const ds = prims.map((q) => ({ d: capsule(p.getX(i), p.getY(i), p.getZ(i), q), b: q.bone })).sort((a, b) => a.d - b.d).slice(0, 4);
      let sum = 0;
      const ws = ds.map((q) => { const v = Math.exp(-(q.d - ds[0].d) / 0.03); sum += v; return v; });
      ds.forEach((q, k) => { si[i * 4 + k] = q.b; sw[i * 4 + k] = ws[k] / sum; });
    }
    g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4));
    g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));

    JOINTS.forEach((j, i) => {
      const b = new THREE.Bone(), v = new THREE.Vector3(...j.p);
      if (j.parent >= 0) v.sub(new THREE.Vector3(...JOINTS[j.parent].p));
      b.position.copy(v);
      this.bones[i] = b; this.rest[i] = v.clone();
      (j.parent < 0 ? this.root : this.bones[j.parent]).add(b);
    });
    this.root.updateMatrixWorld(true);
    const sk = new THREE.Skeleton(this.bones);
    for (let s = 0; s <= SHELLS; s++) {
      const m = new THREE.SkinnedMesh(g, furMaterial(s, 0.036, 0.0046));
      m.bind(sk, new THREE.Matrix4());
      m.frustumCulled = false;
      m.castShadow = s === 0 || s === 5;
      m.receiveShadow = true;
      this.root.add(m);
    }
  }

  private buildHead() {
    const H = this.head;
    this.bones[B.neck].add(H);
    H.position.set(0, 0.2, 0.13);
    const g = surfaceNets(headSdf(), [-0.26, -0.2, -0.24], [0.26, 0.35, 0.27], 0.0085);
    paint(g, (x, y, z, nz) => {
      const [b, pink] = headColor(x, y, z, nz);
      const eye = z > 0.08 ? Math.hypot(Math.abs(x) - 0.083, y - 0.021) : 1;
      const c = WHITE.clone().lerp(BLACK, b).lerp(SKIN, pink * 0.85);
      if (eye < 0.05) c.lerp(new THREE.Color(0x1a1412), 1 - smoothstep(0.034, 0.041, eye));
      const muzzle = smoothstep(0.13, 0.19, z) * smoothstep(0.05, -0.02, y);
      return { c, fur: eye < 0.037 || len(x, y + 0.033, (z - 0.205) * 0.6) < 0.024 ? 0 : pink > 0.3 ? 0.2 : y > 0.15 ? 0.35 : lerp(1, 0.22, Math.max(muzzle, smoothstep(0.1, 0.16, z) * 0.6)) };
    });
    for (let s = 0; s <= SHELLS; s++) {
      const m = new THREE.Mesh(g, furMaterial(s, 0.025, 0.0037));
      m.castShadow = s === 0; m.receiveShadow = true;
      H.add(m);
    }
    const eyeMat = new THREE.MeshPhysicalMaterial({ map: eyeTexture(), roughness: 0.3, clearcoat: 0.25, clearcoatRoughness: 0.2, emissive: 0xffffff, emissiveMap: eyeTexture(), emissiveIntensity: 0.16 });
    const lidGeo = new THREE.SphereGeometry(0.0455, 40, 20, 0, Math.PI * 2, 0, 1.31);
    paint(lidGeo, () => ({ c: WHITE, fur: 0.32 }));
    const lidMats = [0, 3, 6, 9, 12].map((i) => furMaterial(i, 0.025, 0.0037));
    const rimMat = new THREE.MeshStandardMaterial({ color: 0x2a1f1d, roughness: 0.8 });
    for (const s of [1, -1]) {
      const geo = new THREE.SphereGeometry(0.043, 32, 24);
      const p = geo.attributes.position, uv = geo.attributes.uv;
      for (let i = 0; i < p.count; i++) {
        const back = p.getZ(i) < 0 ? 3 : 1;
        uv.setXY(i, 0.5 + p.getX(i) / 0.08 * back, 0.5 + p.getY(i) / 0.08 * back);
      }
      const e = new THREE.Mesh(geo, eyeMat);
      e.position.set(s * 0.081, 0.021, 0.131);
      e.scale.z = 0.72;
      e.rotation.set(-0.05, s * 0.3, 0);
      H.add(e);
      // 윗눈꺼풀. 바깥이 처져서 시무룩해 보인다
      const lid = new THREE.Group();
      for (const m of lidMats) lid.add(new THREE.Mesh(lidGeo, m));
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.0452, 0.0024, 8, 36).rotateX(Math.PI / 2), rimMat);
      rim.position.y = 0.0465 * Math.cos(1.31);
      lid.add(rim);
      const tilt = new THREE.Group();
      tilt.position.copy(e.position); tilt.rotation.set(0, s * 0.3, -s * 0.24, 'YZX'); tilt.scale.z = 0.76;
      tilt.add(lid); H.add(tilt); this.lids.push(lid);
    }
    const noseShape = new THREE.Shape();
    noseShape.moveTo(-0.02, 0.011); noseShape.quadraticCurveTo(0, 0.017, 0.02, 0.011);
    noseShape.quadraticCurveTo(0.017, -0.004, 0, -0.014); noseShape.quadraticCurveTo(-0.017, -0.004, -0.02, 0.011);
    const nose = new THREE.Mesh(new THREE.ExtrudeGeometry(noseShape, { depth: 0.006, bevelSize: 0.005, bevelThickness: 0.006, bevelSegments: 4, curveSegments: 12 }),
      new THREE.MeshPhysicalMaterial({ color: 0xe59a9c, roughness: 0.45, clearcoat: 0.3 }));
    nose.position.set(0, -0.032, 0.206); nose.rotation.x = -0.2;
    H.add(nose);
    const dark = new THREE.MeshStandardMaterial({ color: 0x8a5a55, roughness: 1 });
    const line = (pts: V3[], r: number, mat: THREE.Material) => H.add(new THREE.Mesh(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), 14, r, 5), mat));
    for (const s of [1, -1])
      line([[0, -0.045, 0.216], [0, -0.066, 0.214], [s * 0.017, -0.082, 0.211], [s * 0.042, -0.077, 0.203]], 0.0024, dark);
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
    this.maw.position.set(0, -0.07, 0.205); H.add(this.maw);
    this.tongue = new THREE.Mesh(new THREE.SphereGeometry(0.021, 20, 14).scale(0.85, 1.35, 0.42), pink);
    H.add(this.tongue);
    const wm = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5, emissive: 0x554a40 });
    for (const s of [1, -1]) for (let i = 0; i < 5; i++)
      line([[s * 0.055, -0.052 - i * 0.007, 0.196], [s * 0.15, -0.03 - i * 0.021, 0.22], [s * (0.27 - i * 0.012), -0.02 - i * 0.042, 0.18]], 0.0013, wm);
  }

  private buildScarf() {
    const mat = new THREE.MeshStandardMaterial({ color: PINK, roughness: 0.8, side: THREE.DoubleSide });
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
    loop.castShadow = true;
    this.bones[B.neck].add(loop);
    this.loop = loop;
    const N = 10, g = new THREE.PlaneGeometry(1, 1, 2, N - 1);
    const mesh = new THREE.Mesh(g, mat);
    mesh.castShadow = true; mesh.frustumCulled = false;
    return { mesh, pts: Array.from({ length: N }, () => new THREE.Vector3()) };
  }

  /** 스카프 자락은 월드 좌표로 움직이므로 씬에 직접 넣는다. */
  addTo(scene: THREE.Object3D) { scene.add(this.root, this.scarf.mesh); }

  setVisible(v: boolean) { this.root.visible = v; this.scarf.mesh.visible = v && this.wearing; }
  setScarf(on: boolean) { this.wearing = on; this.loop.visible = on; this.scarf.mesh.visible = on && this.root.visible; }
  meow() { this.meowT = 0; }
  lick() { this.lickT = 0; }

  headWorld(out: THREE.Vector3) { return this.head.getWorldPosition(out); }

  update({ mode, speed, time: t, dt, lookAt, sleepy, flop }: CatPose) {
    const W = this.w, k = (r: number) => 1 - Math.exp(-dt * r);
    W.loaf += ((mode === 'loaf' ? 1 : 0) - W.loaf) * k(7);
    W.dig += ((mode === 'harvest' ? 1 : 0) - W.dig) * k(9);
    W.flop += ((flop ? 1 : 0) - W.flop) * k(5);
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
    b[B.hips].rotation.set(gallop * 0.24 - W.dig * 0.16, Math.sin(ph) * 0.05 * walk * (1 - run), Math.sin(ph) * 0.04 * walk * (1 - run) + W.flop * 2.7);
    b[B.spine].rotation.set(-gallop * 0.34 + loaf * 0.05, -Math.sin(ph) * 0.05 * walk, 0);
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
      b[B.tail + i].rotation.set(x + Math.sin(ph - lag) * run * 0.16, y, 0);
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
    const open = clamp(Math.sin(clamp(this.meowT / 0.75, 0, 1) * Math.PI) * 1.5, 0, 1);
    const lick = this.lickT < 1.3 ? Math.abs(Math.sin((this.lickT / 1.3) * Math.PI * 2)) : 0;
    // 눈꺼풀 각도: 뜬 눈 -0.42, 감은 눈 0.95
    const lid = sleepy || this.blink < 0 ? 0.95 : lerp(-0.42, -0.62, Math.max(open, run)) + loaf * 0.24;
    for (const l of this.lids) l.rotation.x += (lid - l.rotation.x) * k(26);
    this.maw.scale.set(1, Math.max(0.001, open), 1);
    this.maw.visible = open > 0.03;
    this.tongue.visible = lick > 0.05;
    this.tongue.position.set(Math.sin(this.lickT * 9) * 0.014, lerp(-0.088, -0.052, lick), 0.214);
    this.tongue.scale.set(1, lerp(0.4, 1.25, lick), 1);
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
