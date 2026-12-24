// 이야기 모드의 소품: 잠자리 비행기, 자동 화장실 수확기, 군중, 방어막, 빛줄기
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const metal = (color: number, roughness = 0.6, metalness = 0.55) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
const lamp = (color: number, power = 3) => new THREE.MeshStandardMaterial({ color: 0x111111, emissive: color, emissiveIntensity: power });
const merge = (list: THREE.BufferGeometry[]) => mergeGeometries(list.map((g) => { const n = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(n.attributes)) if (!['position', 'normal'].includes(k)) n.deleteAttribute(k); return n; }))!;
const mesh = (g: THREE.BufferGeometry | THREE.BufferGeometry[], m: THREE.Material, shadow = true) => { const o = new THREE.Mesh(Array.isArray(g) ? merge(g) : g, m); o.castShadow = o.receiveShadow = shadow; return o; };
const box = (w: number, h: number, d: number, x: number, y: number, z: number, r = 0.12) => new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2.1, h / 2.1, d / 2.1)).translate(x, y, z);
const rand = (i: number, k = 0) => { const v = Math.sin(i * 91.7 + k * 37.3) * 43758.5; return v - Math.floor(v); };

/** 잠자리 비행기. 앞은 +Z */
export class Thopter {
  readonly group = new THREE.Group();
  readonly seat = new THREE.Group();
  private wings: { o: THREE.Group; side: number; row: number }[] = [];
  private fold = 0;
  constructor() {
    const hull = metal(0x4a4640, 0.55, 0.5), dark = metal(0x1d1c1c, 0.5, 0.6), g = this.group;
    const body = new THREE.SphereGeometry(1, 36, 24).scale(1.2, 1.12, 2.1).translate(0, 0.02, -1.35);
    const belly = new THREE.SphereGeometry(1, 28, 18).scale(0.92, 0.42, 2.7).translate(0, -0.86, 0.15);
    const boom = new THREE.CylinderGeometry(0.2, 0.62, 5.4, 18).rotateX(-Math.PI / 2).translate(0, 0.12, -5.4);
    const plates = Array.from({ length: 6 }, (_, i) => new THREE.TorusGeometry(1.17 * Math.sqrt(1 - Math.pow((i * 0.56 - 1.5) / 2.15, 2)) * 1.02, 0.045, 6, 40).scale(1.03, 0.97, 1).translate(0, 0.02, -2.85 + i * 0.56));
    g.add(mesh([body, belly, boom], hull), mesh([...plates, box(0.16, 1.5, 1.0, 0, 0.85, -7.7), box(1.9, 0.1, 0.7, 0, 0.25, -7.8), box(1.7, 0.5, 2.6, 0, 1.08, -1.5, 0.2)], dark));
    // 조종석 유리: 매니가 들여다보인다
    const glass = new THREE.Mesh(new THREE.SphereGeometry(1.08, 40, 28).scale(1.05, 1, 1.45), new THREE.MeshPhysicalMaterial({ color: 0xd8c39a, transparent: true, opacity: 0.16, roughness: 0.34, metalness: 0, depthWrite: false, side: THREE.DoubleSide }));
    glass.position.set(0, 0.35, 1.75); glass.renderOrder = 4; g.add(glass);
    const frame = [0, 0.8, -0.8].map((a) => new THREE.TorusGeometry(1.09, 0.035, 6, 48, Math.PI).rotateY(Math.PI / 2).rotateZ(a).scale(1.05, 1, 1.45));
    const cage = mesh(frame, dark); cage.position.copy(glass.position); g.add(cage);
    this.seat.position.set(0, -0.42, 1.55); g.add(this.seat);
    const legs: THREE.BufferGeometry[] = [];
    for (const [x, z] of [[-1, 1.1], [1, 1.1], [-1, -1.9], [1, -1.9]]) {
      legs.push(new THREE.CylinderGeometry(0.07, 0.09, 1.5, 8).rotateZ(x * 0.55).translate(x * 1.15, -1.35, z), box(0.5, 0.1, 0.8, x * 1.55, -2.0, z));
    }
    g.add(mesh(legs, dark));
    // 여덟 장의 날개. 빠른 날갯짓은 잔상으로 보인다
    const shape = new THREE.Shape();
    shape.moveTo(0, -0.12); shape.lineTo(1.2, -0.2); shape.bezierCurveTo(4, -0.62, 7.4, -0.55, 8.6, -0.12); shape.bezierCurveTo(8.7, 0.14, 6, 0.34, 1.2, 0.2); shape.lineTo(0, 0.12);
    const wing = new THREE.ShapeGeometry(shape, 14).rotateX(-Math.PI / 2), veil = new THREE.MeshStandardMaterial({ color: 0x6f5f4a, roughness: 0.85, metalness: 0, transparent: true, opacity: 0.42, side: THREE.DoubleSide, depthWrite: false });
    for (let row = 0; row < 4; row++) for (const side of [-1, 1]) {
      const o = new THREE.Group(); o.position.set(side * 0.95, 0.95 + (row % 2) * 0.12, 0.35 - row * 0.8);
      for (let k = 0; k < 3; k++) { const w = new THREE.Mesh(wing, veil); w.name = 'blade'; w.castShadow = k === 0; o.add(w); }
      if (side < 0) o.scale.x = -1;
      g.add(o); this.wings.push({ o, side, row });
    }
    const lights = mesh([new THREE.SphereGeometry(0.1, 10, 8).translate(0.7, -0.35, 2.6), new THREE.SphereGeometry(0.1, 10, 8).translate(-0.7, -0.35, 2.6)], lamp(0xfff0cc, 6), false);
    g.add(lights);
  }
  update(t: number, power: number, dt: number) {
    this.fold += ((power > 0.05 ? 0 : 1) - this.fold) * (1 - Math.exp(-dt * 2));
    for (const { o, row, side } of this.wings) {
      const yaw = 0.42 - row * 0.3;
      o.rotation.y = side * (-yaw * (1 - this.fold) + -1.35 * this.fold * (side > 0 ? -1 : -1));
      o.children.forEach((c, k) => { c.rotation.z = Math.sin(t * 62 + row * 1.7 + k * 0.55) * (0.34 - k * 0.05) * power - 0.06 * this.fold; });
    }
  }
}

/** 사막을 기어 다니는 거대한 자동 화장실. 캣닢을 걸러 낸다 */
export function harvester() {
  const g = new THREE.Group(), shell = metal(0x8a7258, 0.8, 0.25), dark = metal(0x2a2521, 0.7, 0.4), pale = metal(0xb29a78, 0.75, 0.2);
  const body = [box(17, 5.2, 24, 0, 6.2, 0, 1.1), box(13, 2.4, 17, 0, 9.6, -2, 0.8), box(19, 1.1, 20, 0, 4.0, 0, 0.4)];
  const drum = new THREE.SphereGeometry(6.4, 48, 32).scale(1, 0.98, 1).translate(0, 12.4, 2.4);
  const bands = [-0.5, 0, 0.5].map((a) => new THREE.TorusGeometry(6.4 * Math.cos(a), 0.22, 8, 72).translate(0, 0, 6.4 * Math.sin(a)).rotateY(Math.PI / 2).translate(0, 12.4, 2.4));
  g.add(mesh([...body, drum], shell), mesh(bands, dark));
  const mouth = mesh(new THREE.CircleGeometry(3.6, 48), new THREE.MeshStandardMaterial({ color: 0x120c08, roughness: 1 }), false); mouth.position.set(0, 12.4, 8.86);
  const rim = mesh(new THREE.TorusGeometry(3.7, 0.38, 12, 60), pale); rim.position.set(0, 12.4, 8.62);
  g.add(mouth, rim);
  const tracks: THREE.BufferGeometry[] = [], bits: THREE.BufferGeometry[] = [], pipes: THREE.BufferGeometry[] = [];
  for (const x of [-9.4, 9.4]) for (const z of [-7.6, 0, 7.6]) {
    tracks.push(box(3.4, 3.6, 6.6, x, 1.9, z, 1.5));
    for (let i = 0; i < 9; i++) tracks.push(box(3.7, 0.24, 0.42, x, 3.72, z - 2.8 + i * 0.7, 0.05), box(3.7, 0.42, 0.24, x, 0.8 + i * 0.32, z + 3.36, 0.05), box(3.7, 0.42, 0.24, x, 0.8 + i * 0.32, z - 3.36, 0.05));
  }
  for (let i = 0; i < 150; i++) {
    const s = rand(i) < 0.5 ? -1 : 1, w = 0.3 + rand(i, 2) * 1.5;
    if (i % 3) bits.push(box(0.35 + rand(i, 5) * 0.4, 0.25 + rand(i, 3) * 1.3, w, s * 8.55, 4.6 + rand(i, 1) * 3.4, (rand(i, 4) - 0.5) * 22, 0.04));
    else bits.push(box(w, 0.25 + rand(i, 3) * 0.9, w * 0.8, (rand(i, 6) - 0.5) * 12, 10.9, -9.5 + rand(i, 7) * 6, 0.04));
  }
  for (const [x, z, h] of [[-5, -8.5, 6], [-3.4, -9.2, 7.4], [4.6, -8.8, 5.2], [6, -7.2, 4]]) pipes.push(new THREE.CylinderGeometry(0.52, 0.6, h, 18).translate(x, 10.5 + h / 2, z), new THREE.TorusGeometry(0.56, 0.12, 8, 20).rotateX(Math.PI / 2).translate(x, 10.5 + h, z));
  pipes.push(...[-1, 1].map((s) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(s * 7, 8, -11), new THREE.Vector3(s * 9, 10, -6), new THREE.Vector3(s * 7.4, 12, 1), new THREE.Vector3(s * 5.4, 12, 3)]), 30, 0.42, 10)));
  g.add(mesh(tracks, dark), mesh(bits, dark), mesh(pipes, pale));
  const intake = mesh([box(20, 2.4, 4.4, 0, 1.9, 14, 0.7), ...Array.from({ length: 22 }, (_, i) => new THREE.ConeGeometry(0.26, 1.9, 6).rotateX(Math.PI / 2 + 0.7).translate(-9.4 + i * 0.9, 0.9, 16.5))], pale); g.add(intake);
  const win: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 9; i++) win.push(box(0.9, 0.42, 0.1, -5 + i * 1.25, 7.6, 12.02, 0.03));
  for (let i = 0; i < 14; i++) for (const s of [-1, 1]) win.push(box(0.1, 0.34, 0.7, s * 8.54, 7.9, -9 + i * 1.35, 0.03));
  g.add(mesh(win, lamp(0xffc878, 2.6), false));
  const beacons = mesh([new THREE.SphereGeometry(0.36, 12, 10).translate(-6.6, 11.4, 9), new THREE.SphereGeometry(0.36, 12, 10).translate(6.6, 11.4, 9), new THREE.SphereGeometry(0.36, 12, 10).translate(0, 19.2, 2.4)], lamp(0xff3a1c, 6), false);
  beacons.name = 'beacon'; g.add(beacons);
  return g;
}

/** 두건을 쓴 고양이의 실루엣 (군중, 승무원). 앞은 +Z, 키는 약 1 */
export function figureGeometry(ears = true) {
  const robe = new THREE.LatheGeometry([[0, 0.98], [0.09, 0.95], [0.16, 0.86], [0.17, 0.74], [0.13, 0.66], [0.22, 0.52], [0.29, 0.25], [0.36, 0]].map(([x, y]) => new THREE.Vector2(x, y)).reverse(), 14);
  const parts: THREE.BufferGeometry[] = [robe];
  if (ears) for (const s of [-1, 1]) parts.push(new THREE.ConeGeometry(0.065, 0.17, 5).rotateZ(-s * 0.28).translate(s * 0.115, 1.0, 0));
  return merge(parts);
}
const eyesGeometry = () => merge([-1, 1].map((s) => new THREE.SphereGeometry(0.02, 6, 5).translate(s * 0.055, 0.815, 0.158)));

export class Crowd {
  readonly group = new THREE.Group();
  private body: THREE.InstancedMesh; private eyes?: THREE.InstancedMesh;
  private o = new THREE.Object3D();
  constructor(private list: { x: number; y: number; z: number; face: number; s: number }[], geo: THREE.BufferGeometry, mat: THREE.Material, eye?: number, shadow = true) {
    this.body = new THREE.InstancedMesh(geo, mat, list.length); this.body.castShadow = this.body.receiveShadow = shadow; this.body.frustumCulled = false;
    const c = new THREE.Color(); list.forEach((_, i) => this.body.setColorAt(i, c.setScalar(0.55 + rand(i, 3) * 0.8)));
    this.group.add(this.body);
    if (eye) { this.eyes = new THREE.InstancedMesh(eyesGeometry(), lamp(eye, 3.2), list.length); this.eyes.frustumCulled = false; this.group.add(this.eyes); }
    this.update(0, 0);
  }
  /** cheer: 들썩이는 정도 0~1 */
  update(t: number, cheer: number) {
    this.list.forEach((p, i) => {
      const o = this.o, hop = Math.max(0, Math.sin(t * (7 + rand(i, 5) * 3) + i)) * cheer * 0.22;
      o.position.set(p.x, p.y + hop, p.z); o.rotation.set(0, p.face + Math.sin(t * 0.6 + i) * 0.06, Math.sin(t * (1 + cheer * 3) + i * 1.3) * (0.02 + cheer * 0.07)); o.scale.setScalar(p.s);
      o.updateMatrix(); this.body.setMatrixAt(i, o.matrix); this.eyes?.setMatrixAt(i, o.matrix);
    });
    this.body.instanceMatrix.needsUpdate = true; if (this.eyes) this.eyes.instanceMatrix.needsUpdate = true;
  }
}

/** 오이 관중. 고양이가 무서워하는 것이 수천 개 */
export const cucumberGeometry = () => {
  const g = new THREE.CapsuleGeometry(0.2, 0.75, 5, 12).translate(0, 0.55, 0), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(z, x), k = 1 + 0.05 * Math.sin(a * 6); p.setXYZ(i, x * k + 0.06 * Math.sin(y * 2.6), y, z * k); }
  g.computeVertexNormals(); return g;
};

/** 몸을 감싸는 방어막. 빠른 공격은 파랗게, 뚫리면 붉게 번쩍인다 */
export class Shield {
  readonly mesh: THREE.Mesh;
  private u = { uT: { value: 0 }, uHit: { value: 0 }, uRed: { value: 0 }, uOn: { value: 0.16 } };
  constructor() {
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32).scale(0.46, 0.62, 0.86), new THREE.ShaderMaterial({
      uniforms: this.u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: 'varying vec3 vN,vV,vP; void main(){ vP=position; vec4 m=modelViewMatrix*vec4(position,1.); vN=normalMatrix*normal; vV=-m.xyz; gl_Position=projectionMatrix*m; }',
      fragmentShader: `varying vec3 vN,vV,vP; uniform float uT,uHit,uRed,uOn;
        float h(vec2 p){ return fract(sin(dot(p,vec2(12.99,78.23)))*43758.5); }
        void main(){ float f=pow(1.-abs(dot(normalize(vN),normalize(vV))),2.4); vec2 q=vec2(atan(vP.x,vP.z)*9.,vP.y*17.);
          float b=h(floor(q)+floor(uT*22.)); float line=smoothstep(.86,1.,abs(fract(q.y+uT*1.7)*2.-1.));
          vec3 c=mix(vec3(.18,.46,1.),vec3(1.,.13,.05),uRed); float a=f*uOn*.55+uHit*(f*1.1+step(.62,b)*.55+line*.35); gl_FragColor=vec4(c*a*1.5,1.); }` }));
    this.mesh.position.set(0, 0.5, 0.04); this.mesh.renderOrder = 6;
  }
  flash(red: boolean) { this.u.uHit.value = 1; this.u.uRed.value = red ? 1 : 0; }
  update(dt: number, t: number, on = true) { this.mesh.visible = on; this.u.uT.value = t % 50; this.u.uHit.value *= Math.exp(-dt * 4.5); if (this.u.uHit.value < 0.03) this.u.uRed.value = 0; }
}

/** 둥근 쇠창살 우리 */
export const cageMesh = () => mesh([...Array.from({ length: 16 }, (_, i) => { const a = ((i + 0.5) / 16) * Math.PI * 2; return new THREE.CylinderGeometry(0.035, 0.035, 2.7, 8).translate(Math.sin(a) * 1.35, 1.35, Math.cos(a) * 1.35); }), ...[0.06, 2.7].map((y) => new THREE.TorusGeometry(1.35, 0.075, 8, 48).rotateX(Math.PI / 2).translate(0, y, 0))], new THREE.MeshStandardMaterial({ color: 0x1b1b1e, roughness: 0.4, metalness: 0.6 }));

/** 공기 속 먼지에 걸린 빛줄기 */
export function lightShaft(top: number, bottom: number, height: number, color: number, power: number) {
  return new THREE.Mesh(new THREE.CylinderGeometry(top, bottom, height, 40, 1, true).translate(0, height / 2, 0), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uC: { value: new THREE.Color(color).multiplyScalar(power) } },
    vertexShader: 'varying vec2 vU; varying vec3 vN,vV; void main(){ vU=uv; vec4 m=modelViewMatrix*vec4(position,1.); vN=normalMatrix*normal; vV=-m.xyz; gl_Position=projectionMatrix*m; }',
    fragmentShader: 'varying vec2 vU; varying vec3 vN,vV; uniform vec3 uC; void main(){ float f=pow(abs(dot(normalize(vN),normalize(vV))),2.4); gl_FragColor=vec4(uC*f*(.25+.75*vU.y)*smoothstep(0.,.12,vU.y),1.); }' }));
}

/** 모래에 꽂는 쿵쿵이. 위의 추가 오르내린다 */
export class Thumper {
  readonly group = new THREE.Group();
  private bob: THREE.Mesh;
  private kick = 0;
  constructor() {
    const m = metal(0x5d5348, 0.5, 0.6), pink = metal(0xd9608f, 0.5, 0.1);
    this.group.add(mesh([new THREE.CylinderGeometry(0.045, 0.03, 1.5, 10).translate(0, 0.35, 0), new THREE.CylinderGeometry(0.14, 0.16, 0.12, 18).translate(0, 0.52, 0), ...[0, 2.09, 4.19].map((a) => new THREE.CylinderGeometry(0.018, 0.018, 0.75, 6).rotateZ(0.6).translate(0.24, 0.2, 0).rotateY(a))], m));
    this.bob = mesh([new THREE.CylinderGeometry(0.115, 0.115, 0.3, 20), new THREE.TorusGeometry(0.117, 0.018, 8, 28).rotateX(Math.PI / 2)], pink);
    this.group.add(this.bob);
  }
  thump() { this.kick = 1; }
  update(dt: number) { this.kick = Math.max(0, this.kick - dt * 1.6); this.bob.position.y = 0.76 + 0.3 * Math.sin(Math.min(1, (1 - this.kick) * 1.02) * Math.PI) * (this.kick > 0 ? 1 : 0); }
}
export { mesh, merge, metal, lamp, box };
