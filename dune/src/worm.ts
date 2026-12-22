// 청소기 벌레: 주름 호스 몸통에 흡입구 머리
import * as THREE from 'three';
import { RULES } from './sim';
import { heightAt } from './terrain';

const RINGS = 260, SIDES = 36, LENGTH = 34, PEAK = 17, REACH = 22, RADIUS = 2.5;
const U0 = -0.4, U1 = 1.75;

export class Worm {
  readonly group = new THREE.Group();
  readonly head = new THREE.Group();
  private body: THREE.Mesh;
  private rotor = new THREE.Group();
  private lut: { s: number; u: number }[] = [];
  private sStart = 0;
  private lamp: THREE.PointLight;

  constructor() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(RINGS * (SIDES + 1) * 3), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(RINGS * (SIDES + 1) * 3), 3));
    const col = new Float32Array(RINGS * (SIDES + 1) * 3), idx: number[] = [];
    const a = new THREE.Color(0x8b8c90), b = new THREE.Color(0x303036), c = new THREE.Color();
    for (let i = 0; i < RINGS; i++) for (let j = 0; j <= SIDES; j++) {
      const k = i * (SIDES + 1) + j;
      c.lerpColors(b, a, this.rib(i)).toArray(col, k * 3);
      if (i < RINGS - 1 && j < SIDES) idx.push(k, k + 1, k + SIDES + 1, k + 1, k + SIDES + 2, k + SIDES + 1);
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setIndex(idx);
    this.body = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.15, side: THREE.DoubleSide }));
    this.body.castShadow = true; this.body.receiveShadow = true; this.body.frustumCulled = false;
    this.group.add(this.body, this.head);
    this.buildHead();
    this.lamp = new THREE.PointLight(0xff7a2a, 0, 26, 1.6);
    this.head.add(this.lamp);
    this.lamp.position.y = 3;

    let s = 0, px = 0, py = 0;
    for (let i = 0; i <= 600; i++) {
      const u = U0 + (U1 - U0) * (i / 600), x = REACH * u, y = 4 * PEAK * u * (1 - u);
      if (i) s += Math.hypot(x - px, y - py);
      if (u <= 0) this.sStart = s;
      this.lut.push({ s, u }); px = x; py = y;
    }
    this.group.visible = false;
  }

  private rib(i: number) { return Math.pow(Math.sin((i / RINGS) * Math.PI * 46) * 0.5 + 0.5, 0.7); }

  /** 머리는 +Y를 향한다 */
  private buildHead() {
    const red = new THREE.MeshPhysicalMaterial({ color: 0xe9e6e1, roughness: 0.3, clearcoat: 0.7, clearcoatRoughness: 0.25, side: THREE.DoubleSide });
    const chrome = new THREE.MeshStandardMaterial({ color: 0x8d9095, metalness: 0.75, roughness: 0.34 });
    const v = (l: number[][]) => l.map(([x, y]) => new THREE.Vector2(x, y));
    const add = (geo: THREE.BufferGeometry, mat: THREE.Material, to: THREE.Object3D = this.head) => {
      const m = new THREE.Mesh(geo, mat); m.castShadow = true; to.add(m); return m;
    };
    add(new THREE.LatheGeometry(v([[2.4, -1.6], [2.85, -1.1], [3.0, -0.2], [3.05, 1.0], [3.35, 2.1], [3.75, 2.9], [3.8, 3.2], [3.5, 3.35]]), 64), red);
    const ring = add(new THREE.TorusGeometry(3.02, 0.17, 14, 80).rotateX(Math.PI / 2), chrome);
    ring.position.y = 0.3;
    const lip = add(new THREE.TorusGeometry(3.6, 0.24, 14, 80).rotateX(Math.PI / 2), chrome);
    lip.position.y = 3.25;
    add(new THREE.LatheGeometry(v([[3.5, 3.3], [2.9, 1.8], [2.0, 0.2], [0.9, -1.2], [0, -1.5]]), 64),
      new THREE.MeshStandardMaterial({ color: 0x140a0a, roughness: 0.75, side: THREE.DoubleSide }));
    // 이빨 대신 솔
    const teeth = new THREE.InstancedMesh(new THREE.ConeGeometry(0.13, 1.5, 7).translate(0, 0.75, 0),
      new THREE.MeshStandardMaterial({ color: 0xf0dfc2, roughness: 0.55 }), 108);
    const o = new THREE.Object3D();
    for (let i = 0; i < 108; i++) {
      const row = i % 3, a = (i / 108) * Math.PI * 2, r = 3.42 - row * 0.42;
      o.position.set(Math.cos(a) * r, 3.15 - row * 0.75, Math.sin(a) * r);
      o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(-Math.cos(a) * 1.15, 0.75, -Math.sin(a) * 1.15).normalize());
      o.scale.setScalar(1 - row * 0.12);
      o.updateMatrix(); teeth.setMatrixAt(i, o.matrix);
    }
    this.head.add(teeth);
    const blade = new THREE.MeshStandardMaterial({ color: 0x7a2a10, emissive: 0xff5a14, emissiveIntensity: 1.3, roughness: 0.5, side: THREE.DoubleSide });
    for (let i = 0; i < 7; i++) {
      const m = add(new THREE.PlaneGeometry(1.5, 0.75).rotateX(0.75).translate(0.95, 0, 0), blade, this.rotor);
      m.rotation.y = (i / 7) * Math.PI * 2;
    }
    this.rotor.position.y = 0.35;
    this.head.add(this.rotor);
    const lamp = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffd58a, emissiveIntensity: 5 });
    for (const a of [-0.5, 0.5]) {
      const h = add(new THREE.CylinderGeometry(0.5, 0.42, 0.5, 28).rotateX(Math.PI / 2), chrome);
      h.position.set(Math.sin(a) * 3.05, 1.0, Math.cos(a) * 3.05); h.rotation.y = a;
      const l = add(new THREE.SphereGeometry(0.4, 24, 16).scale(1, 1, 0.45), lamp);
      l.position.set(Math.sin(a) * 3.3, 1.0, Math.cos(a) * 3.3); l.rotation.y = a;
    }
  }

  private uAt(s: number) {
    const L = this.lut;
    if (s <= 0) return U0 + s / 100;
    let lo = 0, hi = L.length - 1;
    if (s >= L[hi].s) return U1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (L[m].s < s) lo = m; else hi = m; }
    return L[lo].u + (L[hi].u - L[lo].u) * ((s - L[lo].s) / (L[hi].s - L[lo].s));
  }

  /** t: 돌진 시작 후 경과 시간(초). 사냥에 성공하면 같은 궤적으로 삼키고 넘어간다. */
  pose(x: number, z: number, dx: number, dz: number, t: number, time: number, scale = 1) {
    const k = t / RULES.breachTime;
    if (k < 0 || k >= 1) { this.group.visible = false; this.lamp.intensity = 0; return; }
    this.group.visible = true;
    const gy = heightAt(x, z) - 1, sHead = this.sStart - 5 + (k * 0.82 + 0.18 * Math.sin(k * Math.PI / 2)) * (LENGTH + 52);
    const sx = dz, sz = -dx; // 진행 방향의 옆
    const at = (s: number) => {
      const u = this.uAt(s), ty = 4 * PEAK * (1 - 2 * u), l = Math.hypot(REACH, ty);
      return { h: REACH * u * scale, y: gy + 4 * PEAK * u * (1 - u) * scale, th: REACH / l, ty: ty / l };
    };
    const P = this.body.geometry.attributes.position, N = this.body.geometry.attributes.normal;
    for (let i = 0; i < RINGS; i++) {
      const f = i / (RINGS - 1), q = at(sHead - f * LENGTH);
      const r = RADIUS * scale * (1 - 0.55 * f * f) * (0.93 + 0.12 * this.rib(i)) * (1 + 0.05 * Math.sin(f * 16 - time * 9));
      const slope = Math.cos((i / RINGS) * Math.PI * 46) * 0.55;
      for (let j = 0; j <= SIDES; j++) {
        const a = (j / SIDES) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
        // 옆(sx,sz)과 위쪽 법선(-ty·d, th)으로 단면을 그린다
        const nx = c * sx - s * q.ty * dx, ny = s * q.th, nz = c * sz - s * q.ty * dz;
        const o = i * (SIDES + 1) + j;
        P.setXYZ(o, x + dx * q.h + nx * r, q.y + ny * r, z + dz * q.h + nz * r);
        const tx = q.th * dx, tz = q.th * dz, l = Math.sqrt(1 + slope * slope);
        N.setXYZ(o, (nx + tx * slope) / l, (ny + q.ty * slope) / l, (nz + tz * slope) / l);
      }
    }
    P.needsUpdate = N.needsUpdate = true;
    const h = at(sHead);
    this.head.position.set(x + dx * h.h, h.y, z + dz * h.h);
    const Y = new THREE.Vector3(dx * h.th, h.ty, dz * h.th), X = new THREE.Vector3(sx, 0, sz), Z = new THREE.Vector3().crossVectors(X, Y);
    this.head.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Y, Z));
    this.head.scale.setScalar(scale);
    this.rotor.rotation.y = time * 17;
    this.lamp.intensity = 260;
  }

  mouth(out: THREE.Vector3) { return this.head.localToWorld(out.set(0, 2, 0)); }
}
