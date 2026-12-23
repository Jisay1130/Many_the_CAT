// 거대한 벌레: 마디진 몸통과 수염 같은 솔이 빽빽한 입
import * as THREE from 'three';
import { sharedNoise } from '../world';

const SKIN = 0x857769;
const skinMaterial = () => {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.86, side: THREE.DoubleSide });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uNoise = sharedNoise();
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aS; varying vec2 vS;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvS=aS;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec2 vS; uniform sampler2D uNoise;
        float nz(vec2 p){ return texture2D(uNoise,p/64.).g; }
        float hide(vec2 p){ float a=abs(nz(p*vec2(1.6,.55))-.5)*2., b=abs(nz(p*vec2(.5,2.4)+7.)-.5)*2.; return min(smoothstep(0.,.16,a),smoothstep(0.,.12,b))*.7+nz(p*5.)*.5; }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float vd=length(vViewPosition), hd=mix(hide(vS),.62,smoothstep(18.,120.,vd)); diffuseColor.rgb*=.62+.5*hd;
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.74,.50,.31),smoothstep(.45,.85,nz(vS*.9+3.))*.5);`)
      .replace('#include <normal_fragment_maps>', `
        { vec3 q0=dFdx(-vViewPosition), q1=dFdy(-vViewPosition); vec2 a=dFdx(vS), b=dFdy(vS);
          vec3 T=normalize(q0*b.y-q1*a.y+1e-7), B=normalize(q1*a.x-q0*b.x+1e-7); float sg=sign(a.x*b.y-a.y*b.x), e=.09, h0=hide(vS);
          vec2 g=vec2(hide(vS+vec2(e,0.))-h0,hide(vS+vec2(0.,e))-h0)/e*.2*smoothstep(70.,6.,vd);
          normal=normalize(normal-(T*g.x+B*g.y)*sg); }`);
  };
  m.customProgramCacheKey = () => 'giant-skin';
  return m;
};

/** 위(+Y)를 향해 벌린 입. R은 입술의 반지름 */
export function makeMaw(R: number, glow = 1): THREE.Group {
  const g = new THREE.Group(), v = (l: number[][]) => l.map(([x, y]) => new THREE.Vector2(x * R, y * R));
  const outer = new THREE.LatheGeometry(v([[0.94, -1.5], [1.0, -1.1], [0.96, -1.05], [1.04, -0.6], [1.0, -0.55], [1.08, -0.1], [1.06, 0.08], [0.98, 0.14], [0.9, 0.06]]), 96);
  const col = new Float32Array(outer.attributes.position.count * 3), c = new THREE.Color(SKIN);
  for (let i = 0; i < col.length; i += 3) c.toArray(col, i);
  outer.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const uv = outer.attributes.uv, s = new Float32Array(uv.count * 2);
  for (let i = 0; i < uv.count; i++) { s[i * 2] = uv.getY(i) * R * 1.6; s[i * 2 + 1] = uv.getX(i) * 64; }
  outer.setAttribute('aS', new THREE.BufferAttribute(s, 2));
  const shell = new THREE.Mesh(outer, skinMaterial());
  shell.castShadow = true;
  const throat = new THREE.Mesh(new THREE.LatheGeometry(v([[0.92, 0.05], [0.84, -0.15], [0.7, -0.5], [0.48, -0.9], [0.2, -1.35], [0, -1.5]]), 72),
    new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { uG: { value: glow } },
      vertexShader: 'varying vec2 vU; void main(){ vU=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `varying vec2 vU; uniform float uG; void main(){ float r=.5+.5*sin(vU.y*70.); vec3 c=mix(vec3(.10,.045,.028),vec3(.02,.007,.005),smoothstep(0.,.8,vU.y))*(.6+.5*r);
        c+=vec3(1.,.28,.05)*smoothstep(.55,1.,vU.y)*.9*uG; gl_FragColor=vec4(c,1.); }` }));
  g.add(shell, throat);
  // 고래수염처럼 촘촘한 솔. 안쪽 깊이까지 다섯 겹
  const rows = 5, per = 150, cone = new THREE.ConeGeometry(0.0125 * R, 1, 5).translate(0, 0.5, 0);
  const hair = new THREE.InstancedMesh(cone, new THREE.MeshStandardMaterial({ color: 0xe6cfa8, roughness: 0.6 }), rows * per), o = new THREE.Object3D(), up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < rows * per; i++) {
    const k = i % rows, a = (i / (rows * per)) * Math.PI * 2 * 1.0001 + k * 0.4, r = (0.9 - k * 0.1) * R, w = Math.sin(i * 91.7) * 0.5 + 0.5;
    o.position.set(Math.cos(a) * r, (0.02 - k * 0.2) * R, Math.sin(a) * r);
    o.quaternion.setFromUnitVectors(up, new THREE.Vector3(-Math.cos(a + (w - 0.5) * 0.3) * (1.1 + k * 0.1), 0.62 - k * 0.1, -Math.sin(a + (w - 0.5) * 0.3) * (1.1 + k * 0.1)).normalize());
    o.scale.set(1, (0.36 + w * 0.2) * R * (1 - k * 0.09), 1);
    o.updateMatrix(); hair.setMatrixAt(i, o.matrix);
  }
  g.add(hair);
  return g;
}

/** 길게 뻗은 몸통. 매 프레임 중심선을 따라 다시 그린다. */
export class Giant {
  readonly group = new THREE.Group();
  readonly maw: THREE.Group;
  private mesh: THREE.Mesh;
  private rings: number;
  constructor(readonly R: number, readonly length: number, private sides = 30, private detail = 5) {
    const ribs = Math.round(length / (R * 0.42));
    this.rings = ribs * detail + 1;
    const n = this.rings * (sides + 1), g = new THREE.BufferGeometry(), col = new Float32Array(n * 3), s = new Float32Array(n * 2), idx: number[] = [], a = new THREE.Color(SKIN), b = new THREE.Color(0x2b2019), c = new THREE.Color();
    for (let i = 0; i < this.rings; i++) for (let j = 0; j <= sides; j++) {
      const k = i * (sides + 1) + j;
      c.lerpColors(b, a, Math.min(1, 0.12 + this.rib(i) * 1.3)).toArray(col, k * 3);
      s[k * 2] = (i / this.rings) * length * 0.9; s[k * 2 + 1] = (j / sides) * 64;
      if (i < this.rings - 1 && j < sides) idx.push(k, k + sides + 1, k + 1, k + 1, k + sides + 1, k + sides + 2);
    }
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setAttribute('aS', new THREE.BufferAttribute(s, 2));
    g.setIndex(idx);
    this.mesh = new THREE.Mesh(g, skinMaterial());
    this.mesh.frustumCulled = false; this.mesh.castShadow = this.mesh.receiveShadow = true;
    this.maw = makeMaw(R * 0.98);
    this.group.add(this.mesh, this.maw);
  }
  /** 마디의 볼록한 정도 0~1. 앞 마디가 뒤 마디를 덮는 모양 */
  private rib(i: number) { const u = (i % this.detail) / this.detail; return u === 0 ? 0 : 1 - Math.pow(u - 0.2, 2) * 0.9; }

  /** at(s): 머리에서 s만큼 뒤의 중심점 */
  pose(at: (s: number, out: THREE.Vector3) => void) {
    const P = this.mesh.geometry.attributes.position, N = this.mesh.geometry.attributes.normal, { R, sides } = this;
    const p = new THREE.Vector3(), q = new THREE.Vector3(), t = new THREE.Vector3(), x = new THREE.Vector3(), y = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), ds = this.length / (this.rings - 1);
    for (let i = 0; i < this.rings; i++) {
      const s = i * ds;
      at(s, p); at(s + 1.5, q); t.subVectors(p, q).normalize(); x.crossVectors(UP, t).normalize(); y.crossVectors(t, x);
      if (i === 0) { this.maw.position.copy(p).addScaledVector(t, R * 1.35); this.maw.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, t, new THREE.Vector3().crossVectors(x, t))); }
      const k = this.rib(i), f = s / this.length, r = R * (0.9 + 0.11 * k) * (1 - 0.5 * f * f * f), slope = (k - this.rib(i + 1)) * 0.9;
      for (let j = 0; j <= sides; j++) {
        const a = (j / sides) * Math.PI * 2, c = Math.cos(a), z = Math.sin(a), o = i * (sides + 1) + j;
        const nx = x.x * c + y.x * z, ny = x.y * c + y.y * z, nz = x.z * c + y.z * z, l = Math.hypot(1, slope);
        P.setXYZ(o, p.x + nx * r, p.y + ny * r, p.z + nz * r);
        N.setXYZ(o, (nx - t.x * slope) / l, (ny - t.y * slope) / l, (nz - t.z * slope) / l);
      }
    }
    P.needsUpdate = N.needsUpdate = true;
  }
}
