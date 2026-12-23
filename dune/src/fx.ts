// 모래 먼지와 발자국
import * as THREE from 'three';
import { heightAt, normalAt } from './terrain';

const MAX = 2600;
interface Emit { x: number; y: number; z: number; vx?: number; vy?: number; vz?: number; size: number; life: number; alpha: number; color?: number; g?: number; grow?: number; glow?: number }

export class Particles {
  readonly points: THREE.Points;
  private p = new Float32Array(MAX * 3);
  private c = new Float32Array(MAX * 4);
  private s = new Float32Array(MAX * 2);
  private d = Array.from({ length: MAX }, () => ({ vx: 0, vy: 0, vz: 0, t: 1, life: 0, size: 0, alpha: 0, g: 0, grow: 0 }));
  private next = 0;
  private col = new THREE.Color();
  /** 먼지가 일어나는 바닥 높이. 장면마다 지형이 다르다 */
  ground: (x: number, z: number) => number = heightAt;
  readonly uniforms = { uH: { value: 800 }, uTint: { value: new THREE.Color(1, 1, 1) } };

  constructor() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.p, 3));
    g.setAttribute('aC', new THREE.BufferAttribute(this.c, 4));
    g.setAttribute('aS', new THREE.BufferAttribute(this.s, 2));
    this.points = new THREE.Points(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: this.uniforms,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: `attribute vec4 aC; attribute vec2 aS; varying vec4 vC; varying float vG; uniform float uH; uniform vec3 uTint;
        void main(){ vC=aC; vG=aS.y; vC.rgb*=mix(uTint,vec3(1.),vG); vec4 m=modelViewMatrix*vec4(position,1.); vC.a*=smoothstep(.3,1.6,-m.z);
          gl_PointSize=min(aS.x*uH/max(-m.z,.1),420.); gl_Position=projectionMatrix*m; }`,
      fragmentShader: `varying vec4 vC; varying float vG; void main(){ vec2 q=gl_PointCoord*2.-1.; float r=dot(q,q); if(r>1.) discard;
          float a=vC.a*pow(1.-r,1.6); float l=.84-.3*q.y; gl_FragColor=vec4(vC.rgb*mix(l,1.,vG)*a,a*(1.-vG)); }`,
    }));
    this.points.frustumCulled = false;
    this.points.renderOrder = 5;
  }

  emit(e: Emit) {
    const i = this.next; this.next = (i + 1) % MAX;
    this.p.set([e.x, e.y, e.z], i * 3);
    Object.assign(this.d[i], { vx: e.vx ?? 0, vy: e.vy ?? 0, vz: e.vz ?? 0, t: 0, life: e.life, size: e.size, alpha: e.alpha, g: e.g ?? 0, grow: e.grow ?? 1 });
    this.col.set(e.color ?? 0xd99a63);
    this.c.set([this.col.r, this.col.g, this.col.b, 0], i * 4);
    this.s[i * 2 + 1] = e.glow ?? 0;
  }

  puff(x: number, z: number, n: number, power: number) {
    const y = this.ground(x, z);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.28, v = Math.random() * power;
      this.emit({ x: x + Math.cos(a) * 0.1, y: y + 0.05, z: z + Math.sin(a) * 0.1, vx: Math.cos(a) * v, vy: 0.3 + Math.random() * power, vz: Math.sin(a) * v,
        size: 0.14 + Math.random() * 0.2 * power, life: 0.5 + Math.random() * 0.6, alpha: 0.32, g: -1.2, grow: 2 });
    }
  }

  burst(x: number, z: number, scale = 1) {
    const y = this.ground(x, z);
    for (let i = 0; i < 420; i++) {
      const a = Math.random() * 6.28, r = (1.5 + Math.random() * 2.6) * scale, heavy = i % 3 > 0;
      const v = (3 + Math.random() * 9) * scale;
      this.emit({ x: x + Math.cos(a) * r, y: y + Math.random(), z: z + Math.sin(a) * r,
        vx: Math.cos(a) * v * 0.7, vy: (heavy ? 7 + Math.random() * 17 : 1 + Math.random() * 5) * scale, vz: Math.sin(a) * v * 0.7,
        size: (heavy ? 0.4 + Math.random() * 0.9 : 2.4 + Math.random() * 3) * scale, life: heavy ? 1.4 + Math.random() * 1.4 : 2 + Math.random() * 2.4,
        alpha: heavy ? 0.7 : 0.26, g: heavy ? -17 : -0.8, grow: heavy ? 1.3 : 2.4, color: heavy ? 0xc98650 : 0xdca271 });
    }
  }

  clear() { for (const q of this.d) q.t = q.life; }

  update(dt: number) {
    for (let i = 0; i < MAX; i++) {
      const q = this.d[i];
      if (q.t >= q.life) { this.c[i * 4 + 3] = 0; continue; }
      q.t += dt;
      const k = Math.min(1, q.t / q.life), drag = Math.exp(-dt * 0.9);
      q.vy += q.g * dt; q.vx *= drag; q.vz *= drag;
      this.p[i * 3] += q.vx * dt; this.p[i * 3 + 1] += q.vy * dt; this.p[i * 3 + 2] += q.vz * dt;
      this.c[i * 4 + 3] = q.alpha * Math.min(1, k * 9) * (1 - k) * (1 - k * 0.3);
      this.s[i * 2] = q.size * (1 + (q.grow - 1) * k);
    }
    const a = this.points.geometry.attributes;
    a.position.needsUpdate = a.aC.needsUpdate = a.aS.needsUpdate = true;
  }
}

export class Footprints {
  readonly mesh: THREE.InstancedMesh;
  private n = 0;
  private o = new THREE.Object3D();
  constructor(private max = 420) {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const x = c.getContext('2d')!;
    x.filter = 'blur(1.6px)'; x.fillStyle = '#fff';
    const e = (a: number, b: number, r: number, s: number) => { x.beginPath(); x.ellipse(a, b, r, s, 0, 0, 7); x.fill(); };
    e(32, 41, 13, 10); e(15, 27, 5.5, 7); e(26, 16, 5.5, 7.5); e(39, 16, 5.5, 7.5); e(50, 27, 5.5, 7);
    this.mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.19, 0.19).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0x5a2c16, alphaMap: new THREE.CanvasTexture(c), transparent: true, opacity: 0.5, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }), max);
    this.mesh.count = 0;
    this.mesh.frustumCulled = false;
  }
  add(x: number, z: number, heading: number) {
    const [nx, ny, nz] = normalAt(x, z, 0.3), o = this.o;
    o.position.set(x + nx * 0.012, heightAt(x, z) + 0.012, z + nz * 0.012);
    o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(nx, ny, nz))
      .multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), heading + Math.PI));
    o.updateMatrix();
    this.mesh.setMatrixAt(this.n % this.max, o.matrix);
    this.n++;
    this.mesh.count = Math.min(this.n, this.max);
    this.mesh.instanceMatrix.needsUpdate = true;
  }
  clear() { this.n = 0; this.mesh.count = 0; }
}
