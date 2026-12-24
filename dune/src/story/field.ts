// 비행과 벌레 타기를 위한 끝없는 사구. 보는 곳 둘레의 조각만 만들어 이어 붙인다.
import * as THREE from 'three';
import { createSand, type SandUniforms } from '../world';
import { clamp, duneProfile, noise2, openDune, smoothstep } from '../terrain';

/** 큰 사구 위에 작은 사구를 얹는다 */
export function bigDune(x: number, z: number): number {
  const w = noise2(x * 0.006 + 40, z * 0.006 - 9) * 1.7;
  return duneProfile((x * 0.62 + z * 0.78) / 230 + w) * (7 + 15 * noise2(x * 0.004 - 3, z * 0.004 + 8)) + openDune(x, z);
}
/** 원점 둘레를 평평하게 고른 사구 */
export const flatDune = (inner: number, outer: number) => {
  const base = bigDune(0, 0);
  return (x: number, z: number) => { const f = smoothstep(inner, outer, Math.hypot(x, z)); return f >= 1 ? bigDune(x, z) : base + (bigDune(x, z) - base) * f; };
};

interface Tile { mesh: THREE.Mesh; key: string }
class Layer {
  private tiles = new Map<string, Tile>();
  private pool: THREE.Mesh[] = [];
  private index: THREE.BufferAttribute;
  constructor(private parent: THREE.Object3D, private mat: THREE.Material, private height: (x: number, z: number) => number,
    private size: number, private n: number, private reach: number, private drop: number) {
    const idx: number[] = [], w = n + 1;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const k = j * w + i; idx.push(k, k + w, k + 1, k + w, k + w + 1, k + 1); }
    this.index = new THREE.Uint16BufferAttribute(idx, 1);
  }
  private build(cx: number, cz: number, key: string) {
    const { n, size } = this, w = n + 1, s = size / n, x0 = cx * size, z0 = cz * size;
    let mesh = this.pool.pop();
    if (!mesh) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(w * w * 3), 3));
      g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(w * w * 3), 3));
      g.setAttribute('aRock', new THREE.BufferAttribute(new Float32Array(w * w), 1));
      g.setIndex(this.index);
      mesh = new THREE.Mesh(g, this.mat);
      mesh.receiveShadow = this.drop === 0;
    }
    const b = w + 2, h = new Float32Array(b * b);
    for (let j = 0; j < b; j++) for (let i = 0; i < b; i++) h[j * b + i] = this.height(x0 + (i - 1) * s, z0 + (j - 1) * s);
    const P = mesh.geometry.attributes.position, N = mesh.geometry.attributes.normal;
    let lo = Infinity, hi = -Infinity;
    for (let j = 0; j < w; j++) for (let i = 0; i < w; i++) {
      const k = j * w + i, o = (j + 1) * b + i + 1, y = h[o], dx = (h[o + 1] - h[o - 1]) / (2 * s), dz = (h[o + b] - h[o - b]) / (2 * s), l = Math.hypot(dx, 1, dz);
      P.setXYZ(k, x0 + i * s, y - this.drop, z0 + j * s); N.setXYZ(k, -dx / l, 1 / l, -dz / l);
      lo = Math.min(lo, y); hi = Math.max(hi, y);
    }
    P.needsUpdate = N.needsUpdate = true;
    mesh.geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(x0 + size / 2, (lo + hi) / 2, z0 + size / 2), Math.hypot(size / 2, size / 2, (hi - lo) / 2) + 14);
    this.parent.add(mesh);
    this.tiles.set(key, { mesh, key });
  }
  /** 가까운 조각부터 최대 limit개를 만든다 */
  update(x: number, z: number, limit: number) {
    const cx = Math.floor(x / this.size), cz = Math.floor(z / this.size), R = this.reach, want: [number, number, string, number][] = [], keep = new Set<string>();
    for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) {
      const key = `${cx + i},${cz + j}`; keep.add(key);
      if (!this.tiles.has(key)) want.push([cx + i, cz + j, key, i * i + j * j]);
    }
    for (const [key, t] of this.tiles) if (!keep.has(key)) { this.parent.remove(t.mesh); this.pool.push(t.mesh); this.tiles.delete(key); }
    want.sort((a, b) => a[3] - b[3]).slice(0, limit).forEach(([i, j, key]) => this.build(i, j, key));
    return { x0: (cx - R) * this.size, z0: (cz - R) * this.size, x1: (cx + R + 1) * this.size, z1: (cz + R + 1) * this.size, ready: want.length <= limit };
  }
  dispose() { for (const t of [...this.tiles.values()].map((q) => q.mesh).concat(this.pool)) t.geometry.dispose(); }
}

export class DuneField {
  readonly group = new THREE.Group();
  readonly sand: SandUniforms;
  private near: Layer; private far: Layer;
  private box = { value: new THREE.Vector4() };
  private mats: THREE.Material[];
  constructor(readonly height: (x: number, z: number) => number = bigDune) {
    const a = createSand(), b = createSand();
    this.sand = a.uniforms;
    // 먼 층도 같은 유니폼을 보게 하고, 가까운 층이 덮는 곳은 비운다
    const compile = b.mat.onBeforeCompile;
    b.mat.onBeforeCompile = (sh, r) => {
      compile.call(b.mat, sh, r); Object.assign(sh.uniforms, a.uniforms, { uBox: this.box });
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec4 uBox;')
        .replace('float dist=length(vViewPosition);', 'if(vW.x>uBox.x&&vW.z>uBox.y&&vW.x<uBox.z&&vW.z<uBox.w) discard;\nfloat dist=length(vViewPosition);');
    };
    b.mat.customProgramCacheKey = () => 'sand-far';
    this.mats = [a.mat, b.mat];
    this.near = new Layer(this.group, a.mat, height, 64, 32, 4, 0);
    this.far = new Layer(this.group, b.mat, height, 256, 32, 4, 0.5);
  }
  update(x: number, z: number, limit = 2) {
    const n = this.near.update(x, z, limit), pad = 3;
    this.far.update(x, z, Math.max(1, limit >> 1));
    if (n.ready) this.box.value.set(n.x0 + pad, n.z0 + pad, n.x1 - pad, n.z1 - pad);
  }
  fill(x: number, z: number) { this.update(x, z, 999); }
  /** 화면에 그려진 가까운 땅의 높이. 등성이처럼 뾰족한 곳에서는 2m 간격의 삼각형이 실제 높이보다 낮다 */
  drawn(x: number, z: number) {
    const i = Math.floor(x / 2), j = Math.floor(z / 2), u = x / 2 - i, v = z / 2 - j, h = (a: number, b: number) => this.height((i + a) * 2, (j + b) * 2);
    return u + v < 1 ? h(0, 0) * (1 - u - v) + h(1, 0) * u + h(0, 1) * v : h(1, 1) * (u + v - 1) + h(0, 1) * (1 - u) + h(1, 0) * (1 - v);
  }
  normal(x: number, z: number, e = 1.2): THREE.Vector3 {
    const h = this.height;
    return new THREE.Vector3(h(x - e, z) - h(x + e, z), 2 * e, h(x, z - e) - h(x, z + e)).normalize();
  }
  step(dt: number, t: number) {
    this.sand.uTime.value = t;
    for (const u of this.sand.uPulse.value) { u.z += dt * 9; u.w = Math.max(0, u.w - dt * 0.75); }
  }
  dispose() { this.near.dispose(); this.far.dispose(); this.mats.forEach((m) => m.dispose()); }
}
export { clamp };
