// 사막 배경: 지형, 하늘, 빛, 소품
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  BOWLS, GRID_HALF, PLANTS, SHELTER, clamp, duneHeight, heightAt, heightGrid, noise2, normalAt, onRock, rockMask,
} from './terrain';

export const SUN_DIR = new THREE.Vector3(-0.62, 0.36, -0.7).normalize();
export const PINK = 0xe85ba4;
const PULSES = 6;

// 노이즈는 미리 구운 텍스처에서 읽는다 (R: 값 노이즈, G: 4옥타브 fbm, 64칸마다 반복)
const GLSL_NOISE = /* glsl */ `
uniform sampler2D uNoise;
float h21(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float vn(vec2 p){ return texture2D(uNoise,p/64.).r; }
float fbm(vec2 p){ return texture2D(uNoise,p/64.).g; }`;

function noiseTexture() {
  const S = 512, P = 64, data = new Uint8Array(S * S * 4);
  const cell = (x: number, y: number, p: number, k: number) => {
    const v = Math.sin((((x % p) + p) % p) * 127.1 + (((y % p) + p) % p) * 311.7 + k * 74.7) * 43758.5453;
    return v - Math.floor(v);
  };
  const vn = (x: number, y: number, p: number, k: number) => {
    const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
    return (cell(xi, yi, p, k) * (1 - u) + cell(xi + 1, yi, p, k) * u) * (1 - v) + (cell(xi, yi + 1, p, k) * (1 - u) + cell(xi + 1, yi + 1, p, k) * u) * v;
  };
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
    const x = (i / S) * P, y = (j / S) * P, o = (j * S + i) * 4;
    data[o] = vn(x, y, P, 0) * 255;
    data[o + 1] = (vn(x, y, P, 1) * 0.5 + vn(x * 2, y * 2, P * 2, 2) * 0.27 + vn(x * 4, y * 4, P * 4, 3) * 0.15 + vn(x * 8, y * 8, P * 8, 4) * 0.08) * 255;
    data[o + 3] = 255;
  }
  const t = new THREE.DataTexture(data, S, S);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}

const skyColor = /* glsl */ `
uniform float uNight,uStorm;
vec3 skyColor(vec3 d, vec3 sun){
  float y=max(d.y,0.); float s=max(dot(d,sun),0.);
  vec3 c=mix(vec3(1.02,.58,.29),vec3(.86,.47,.36),smoothstep(0.,.11,y));
  c=mix(c,vec3(.36,.38,.52),smoothstep(.06,.34,y));
  c=mix(c,vec3(.07,.16,.34),smoothstep(.24,.8,y));
  c+=vec3(1.,.55,.24)*(pow(s,7.)*.42+pow(s,60.)*.5);
  vec3 n=mix(vec3(.13,.21,.32),vec3(.012,.03,.085),smoothstep(0.,.5,y))+vec3(.3,.45,.62)*(pow(s,9.)*.16+pow(s,120.)*.4);
  c=mix(c,n,uNight);
  c=mix(c,mix(vec3(.46,.235,.11),vec3(.10,.05,.035),smoothstep(0.,.55,y)),uStorm);
  return c; }`;

/** 시간대와 날씨. 하늘 셰이더가 함께 쓴다 */
export interface Sky { mesh: THREE.Mesh; uniforms: { uNight: { value: number }; uStorm: { value: number }; uTime: { value: number } } }
export type SandUniforms = World['sand'];

export interface World {
  scene: THREE.Scene;
  sun: THREE.DirectionalLight;
  sand: {
    uTime: { value: number };
    uMound: { value: THREE.Vector4 };
    uMoundDir: { value: THREE.Vector2 };
    uStrike: { value: THREE.Vector4 };
    uPulse: { value: THREE.Vector4[] };
    /** 벌레의 입이 여는 구덩이: x, z, 반지름, 깊이 */
    uPit: { value: THREE.Vector4 };
  };
  night(on: boolean): void;
  /** 밤하늘을 구운 반사광 */
  nightEnv(): THREE.Texture;
  plants: THREE.Group[];
  bowlWater: THREE.Mesh[];
  shelter: THREE.Group;
  pulse(x: number, z: number, strength: number): void;
  update(dt: number, t: number, focus: THREE.Vector3): void;
}

let noiseMap: { value: THREE.Texture } | null = null;
export const sharedNoise = () => (noiseMap ??= { value: noiseTexture() });

export function createSky(): Sky {
  const uNoise = sharedNoise();
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { uSun: { value: SUN_DIR }, uTime: { value: 0 }, uNight: { value: 0 }, uStorm: { value: 0 }, uNoise },
    vertexShader: `varying vec3 vD; void main(){ vD=position; gl_Position=projectionMatrix*vec4(mat3(modelViewMatrix)*position,1.); gl_Position.z=gl_Position.w*.99999; }`,
    fragmentShader: `varying vec3 vD; uniform vec3 uSun; uniform float uTime; ${GLSL_NOISE} ${skyColor}
      float moon(vec3 d, vec3 m, float r, out float lit){
        float c=dot(d,m); vec3 q=d-m*c; float e=length(q)/r; if(c<0.||e>1.){lit=0.;return 0.;}
        vec3 n=normalize(q/r-m*sqrt(1.-e*e)); lit=smoothstep(-.1,.7,dot(n,uSun)*.8+.25);
        lit*=.72+.4*fbm(q.xy/r*3.+m.xz*9.); return smoothstep(1.,.96,e); }
      void main(){ vec3 d=normalize(vD); vec3 c=skyColor(d,uSun);
        float disc=smoothstep(.99915,.9994,dot(d,uSun)); c+=mix(vec3(1.,.8,.5)*7.,vec3(.8,.9,1.)*1.6,uNight)*disc*(1.-uStorm);
        float band=fbm(vec2(d.x*6.+d.z*2.5+uTime*.004,d.y*26.));
        c=mix(c,vec3(1.,.71,.5),smoothstep(.48,.8,band)*smoothstep(.02,.1,d.y)*smoothstep(.5,.12,d.y)*.4*(1.-uNight*.85)*(1.-uStorm));
        float l; float m=moon(d,normalize(vec3(.62,.42,-.62)),.085,l); c=mix(c,c*.72+vec3(.98,.82,.7)*l*(.8+uNight*.5),m*.9*(1.-uStorm));
        m=moon(d,normalize(vec3(.84,.5,-.38)),.03,l); c=mix(c,c*.72+vec3(.8,.84,.95)*l*(.8+uNight*.6),m*.9*(1.-uStorm));
        float st=step(.9975,h21(floor(d.xz/(.25+d.y)*210.))); c+=st*(smoothstep(.45,.9,d.y)*.35+uNight*smoothstep(.05,.4,d.y)*.9)*(1.-uStorm);
        gl_FragColor=vec4(c,1.); }`,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(10, 48, 32), skyMat);
  sky.frustumCulled = false;
  sky.renderOrder = -10;

  return { mesh: sky, uniforms: skyMat.uniforms as unknown as Sky['uniforms'] };
}

/** 하늘 빛을 장면 전체의 은은한 반사광으로 굽는다 */
export function bakeSky(renderer: THREE.WebGLRenderer, sky: Sky, groundColor: number): THREE.Texture {
  const home = sky.mesh.parent;
  const envScene = new THREE.Scene();
  envScene.add(sky.mesh);
  const ground = new THREE.Mesh(new THREE.CircleGeometry(9, 32).rotateX(-Math.PI / 2).translate(0, -0.6, 0),
    new THREE.MeshBasicMaterial({ color: groundColor }));
  envScene.add(ground);
  const pm = new THREE.PMREMGenerator(renderer);
  const out = pm.fromScene(envScene, 0.02).texture;
  pm.dispose();
  home?.add(sky.mesh);
  return out;
}

export function createSun() {

  // ── 빛 ──
  const sun = new THREE.DirectionalLight(0xffc68a, 4.1);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const sc = sun.shadow.camera;
  sc.left = sc.bottom = -26; sc.right = sc.top = 26; sc.near = 1; sc.far = 160;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.09;
  sun.shadow.radius = 1.3;
  return sun;
}

/** 그림자 떨림을 막기 위해 텍셀 단위로 맞춘다 */
export function aimSun(sun: THREE.DirectionalLight, focus: THREE.Vector3, dir = SUN_DIR) {
  const q = (sun.shadow.camera.right * 2) / 2048 * 8;
  sun.target.position.set(Math.round(focus.x / q) * q, focus.y, Math.round(focus.z / q) * q);
  sun.position.copy(sun.target.position).addScaledVector(dir, sun.shadow.camera.far * 0.44);
}

export function createSand() {
  const uNoise = sharedNoise();
  const sand: World['sand'] = {
    uTime: { value: 0 },
    uMound: { value: new THREE.Vector4(0, 0, 0, 6) },
    uMoundDir: { value: new THREE.Vector2(0, 1) },
    uStrike: { value: new THREE.Vector4(0, 0, 0, 0) },
    uPulse: { value: Array.from({ length: PULSES }, () => new THREE.Vector4(0, 0, 0, 0)) },
    uPit: { value: new THREE.Vector4(0, 0, 1, 0) },
  };
  const sandMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.93, metalness: 0, envMapIntensity: 0.8 });
  sandMat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, sand, { uNoise });
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
        attribute float aRock; varying float vRock; varying vec3 vW; varying float vMound;
        uniform vec4 uMound; uniform vec2 uMoundDir; uniform vec4 uStrike; uniform vec4 uPit; uniform float uTime;
        float moundAt(vec2 p){
          vec2 r=(p-uMound.xy)/max(uMound.w,1.); float al=dot(r,uMoundDir), ac=dot(r,vec2(-uMoundDir.y,uMoundDir.x));
          float tail=al>0.?exp(-al*al/18.):exp(-al*al/340.);
          float m=exp(-ac*ac/9.)*tail*uMound.z;
          float d=length(p-uStrike.xy);
          m+=uStrike.w*(exp(-d*d/16.)*1.2+sin(d*2.6-uTime*24.)*.13*smoothstep(uStrike.z*1.5,0.,d));
          float pd=length(p-uPit.xy)/uPit.z; m+=uPit.w*(exp(-pow((pd-1.35)*3.2,2.))*.16-smoothstep(1.3,.55,pd));
          return m; }`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
        float mh=moundAt(position.xz)*(1.-aRock);
        vec2 mg=vec2(moundAt(position.xz+vec2(.5,0.))-moundAt(position.xz-vec2(.5,0.)),moundAt(position.xz+vec2(0.,.5))-moundAt(position.xz-vec2(0.,.5)));
        objectNormal=normalize(objectNormal-vec3(mg.x,0.,mg.y)*(1.-aRock)*objectNormal.y);`)
      .replace('#include <begin_vertex>', `vec3 transformed=position; transformed.y+=mh; vMound=mh; vRock=aRock; vW=transformed;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        varying float vRock; varying vec3 vW; varying float vMound;
        uniform float uTime; uniform vec4 uStrike; uniform vec4 uPit; uniform vec4 uPulse[${PULSES}]; ${GLSL_NOISE}
        float rippleH(vec2 p){
          float w=fbm(p*.12)*7.; float a=dot(p,vec2(.86,.5))*13.+w*1.6+vn(p*.9)*2.2;
          return (sin(a)*.5+.5)*(sin(a)*.5+.5)*(.45+.75*vn(p*.22+9.)); }`)
      .replace('#include <color_fragment>', `
        if(uPit.w>0.&&length(vW.xz-uPit.xy)<uPit.z*.8) discard;
        float dist=length(vViewPosition);
        float rockE=smoothstep(.12,.38,vRock+(fbm(vW.xz*1.4)-.5)*.42);
        float big=fbm(vW.xz*.035);
        vec3 sandC=mix(vec3(.80,.46,.235),vec3(.93,.63,.36),big*1.1);
        sandC*=.93+.14*vn(vW.xz*31.)*smoothstep(40.,4.,dist)+.05*vn(vW.xz*2.);
        sandC=mix(sandC,sandC*vec3(.80,.72,.68),clamp(vMound*.35,0.,.6));
        float strata=fbm(vec2(vW.y*2.6+fbm(vW.xz*.5)*1.4,3.));
        vec3 rockC=mix(vec3(.36,.20,.15),vec3(.63,.39,.27),strata)*(.86+.3*fbm(vW.xz*1.3))*(.94+.12*vn(vW.xz*17.));
        diffuseColor.rgb=mix(sandC,rockC,rockE);`)
      .replace('#include <normal_fragment_maps>', `
        { vec2 p=vW.xz; float near=smoothstep(48.,5.,dist);
          float e=.02; float r0=rippleH(p);
          vec2 g=vec2(rippleH(p+vec2(e,0.))-r0,rippleH(p+vec2(0.,e))-r0)/e*.034*(1.-rockE)*(1.-clamp(vMound,0.,1.));
          float f=.05; float q0=fbm(p*2.3);
          g+=vec2(fbm((p+vec2(f,0.))*2.3)-q0,fbm((p+vec2(0.,f))*2.3)-q0)/f*mix(.035,.1,rockE);
          normal=normalize(normal-(viewMatrix*vec4(g.x,0.,g.y,0.)).xyz*near); }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        { vec2 cell=floor(vW.xz*85.); float rnd=h21(cell); float dotr=smoothstep(.5,.15,length(fract(vW.xz*85.)-.5));
          float tw=fract(rnd*61.+dot(normalize(vViewPosition),vec3(3.1,5.3,2.7))*2.4);
          totalEmissiveRadiance+=vec3(1.,.78,.5)*dotr*step(.99,rnd)*smoothstep(.86,1.,tw)*smoothstep(14.,2.,dist)*(1.-rockE)*.9;
          for(int i=0;i<${PULSES};i++){ vec4 u=uPulse[i]; if(u.w<=0.) continue;
            float d=length(vW.xz-u.xy); float ring=exp(-pow((d-u.z)*1.7,2.));
            totalEmissiveRadiance+=vec3(1.,.72,.42)*ring*u.w*(1.-rockE)*.55; }
          float sd=length(vW.xz-uStrike.xy);
          float edge=exp(-pow((sd-uStrike.z)*1.3,2.))+.34*smoothstep(uStrike.z,0.,sd);
          totalEmissiveRadiance+=vec3(1.,.16,.06)*edge*1.7*uStrike.w*(.6+.4*sin(uTime*18.))*(1.-rockE); }`);
  };

  return { mat: sandMat, uniforms: sand };
}

export function createWorld(renderer: THREE.WebGLRenderer): World {
  const scene = new THREE.Scene();
  const fog = (scene.fog = new THREE.FogExp2(0xdc9160, 0.0046));
  const sky = createSky(), day = bakeSky(renderer, sky, 0xb87a4c);
  let dark: THREE.Texture | null = null;
  scene.environment = day;
  scene.environmentIntensity = 0.62;
  scene.add(sky.mesh);
  const sun = createSun(), hemi = new THREE.HemisphereLight(0x9fb4dc, 0xc98a5a, 0.75);
  scene.add(sun, sun.target, hemi);
  const { mat: sandMat, uniforms: sand } = createSand();

  const N = GRID_HALF * 2 + 1;
  scene.add(gridMesh(N, 1, GRID_HALF, (i, j) => heightGrid()[j * N + i], sandMat));
  // 먼 사구: 안쪽을 비운 성긴 격자
  const F = 121, S = 8, H = 480;
  const far = gridMesh(F, S, H, (i, j) => {
    const x = i * S - H, z = j * S - H;
    const e = Math.max(Math.abs(x), Math.abs(z));
    return duneHeight(x, z) * (1 + clamp((e - 200) / 200, 0, 1) * 1.6) - (e < GRID_HALF ? 1.4 : 0);
  }, sandMat, (x, z) => Math.max(Math.abs(x + S / 2), Math.abs(z + S / 2)) < GRID_HALF - S);
  far.children.forEach((c) => { c.receiveShadow = false; });
  scene.add(far);

  // ── 바위와 돌멩이 ──
  scatterStones(scene);
  landmarks(scene);

  const plants = PLANTS.map((p, i) => {
    const g = catnipPlant(i);
    g.position.set(p.x, heightAt(p.x, p.z) - 0.05, p.z);
    scene.add(g);
    return g;
  });
  const bowlWater: THREE.Mesh[] = [];
  for (const b of BOWLS) scene.add(waterBowl(b.x, b.z, bowlWater));
  const shelter = bagShelter();
  scene.add(shelter);

  let next = 0;
  const nightEnv = () => { const was = sky.uniforms.uNight.value; sky.uniforms.uNight.value = 1; dark ??= bakeSky(renderer, sky, 0x26303f); sky.uniforms.uNight.value = was; return dark; };
  return {
    scene, sun, sand, plants, bowlWater, shelter, nightEnv,
    night(on) {
      sky.uniforms.uNight.value = on ? 1 : 0;
      scene.environment = on ? nightEnv() : day;
      scene.environmentIntensity = on ? 1.1 : 0.62;
      sun.color.set(on ? 0x7fb0ff : 0xffc68a); sun.intensity = on ? 1.45 : 4.1;
      hemi.color.set(on ? 0x3f6cc0 : 0x9fb4dc); hemi.groundColor.set(on ? 0x1b2a48 : 0xc98a5a); hemi.intensity = on ? 0.7 : 0.75;
      fog.color.set(on ? 0x1c3352 : 0xdc9160); fog.density = on ? 0.0062 : 0.0046;
    },
    pulse(x, z, strength) {
      sand.uPulse.value[next].set(x, z, 0.3, strength);
      next = (next + 1) % PULSES;
    },
    update(dt, t, focus) {
      sand.uTime.value = t;
      sky.uniforms.uTime.value = t;
      for (const u of sand.uPulse.value) { u.z += dt * 9; u.w = Math.max(0, u.w - dt * 0.75); }
      aimSun(sun, focus);
      plants.forEach((g, i) => {
        g.rotation.z = Math.sin(t * 1.7 + i) * 0.05;
        g.rotation.x = Math.cos(t * 1.3 + i * 2) * 0.05;
      });
    },
  };
}

function gridMesh(n: number, size: number, half: number, h: (i: number, j: number) => number,
  mat: THREE.Material, skip?: (x: number, z: number) => boolean) {
  const pos = new Float32Array(n * n * 3), rock = new Float32Array(n * n), idx: number[] = [];
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const k = j * n + i, x = i * size - half, z = j * size - half;
    pos[k * 3] = x; pos[k * 3 + 1] = h(i, j); pos[k * 3 + 2] = z;
    rock[k] = size === 1 ? rockMask(x, z) : 0;
    if (i < n - 1 && j < n - 1 && !skip?.(x, z)) idx.push(k, k + n, k + 1, k + n, k + n + 1, k + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aRock', new THREE.BufferAttribute(rock, 1));
  g.setIndex(idx);
  g.computeVertexNormals();
  if (size !== 1) return new THREE.Group().add(new THREE.Mesh(g, mat));
  // 화면 밖을 건너뛸 수 있게 조각으로 나눈다. 정점은 모두 함께 쓴다.
  const C = 44, out = new THREE.Group();
  for (let cz = 0; cz < n - 1; cz += C) for (let cx = 0; cx < n - 1; cx += C) {
    const part: number[] = [];
    let lo = Infinity, hi = -Infinity;
    for (let j = cz; j < cz + C; j++) for (let i = cx; i < cx + C; i++) {
      const k = j * n + i;
      part.push(k, k + n, k + 1, k + n, k + n + 1, k + 1);
      lo = Math.min(lo, pos[k * 3 + 1]); hi = Math.max(hi, pos[k * 3 + 1]);
    }
    const p = new THREE.BufferGeometry();
    for (const name of ['position', 'normal', 'aRock']) p.setAttribute(name, g.getAttribute(name));
    p.setIndex(part);
    p.boundingSphere = new THREE.Sphere(new THREE.Vector3(cx + C / 2 - half, (lo + hi) / 2, cz + C / 2 - half), Math.hypot(C / 2, C / 2, (hi - lo) / 2) + 3);
    const m = new THREE.Mesh(p, mat);
    m.castShadow = m.receiveShadow = true;
    out.add(m);
  }
  return out;
}

const rand = (i: number, k = 0) => { const v = Math.sin(i * 91.7 + k * 37.3) * 43758.5; return v - Math.floor(v); };

export function rockGeo(seed: number, detail = 2) {
  const g = new THREE.IcosahedronGeometry(1, detail);
  const p = g.attributes.position as THREE.BufferAttribute, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const n = noise2(v.x * 1.7 + seed * 9, v.z * 1.7 + v.y * 2.3) * 0.7 + noise2(v.y * 4 + seed, v.x * 3 - v.z * 3) * 0.24;
    v.multiplyScalar(0.62 + n * 0.62);
    v.y = Math.round(v.y * 5) / 5 * 0.45 + v.y * 0.4;
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}

function scatterStones(scene: THREE.Scene) {
  const mat = new THREE.MeshStandardMaterial({ color: 0xb27a56, roughness: 0.95, flatShading: true });
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), e = new THREE.Euler();
  for (let kind = 0; kind < 3; kind++) {
    const list: THREE.Matrix4[] = [];
    for (let i = 0; i < 1500; i++) {
      const x = (rand(i, kind) - 0.5) * 300, z = (rand(i, kind + 5) - 0.5) * 300;
      const m = rockMask(x, z), edge = m > 0.03 && m < 0.3;
      if (m >= 0.3 && m < 0.97) continue;
      if (!edge && rand(i, 9) > (m > 0.5 ? 0.16 : 0.05)) continue;
      if (Math.hypot(x - SHELTER.x, z - SHELTER.z) < 9) continue;
      const k = edge ? 0.5 + rand(i, 3) * 1.5 : 0.12 + rand(i, 3) * 0.35;
      e.set(rand(i, 4) * 0.5, rand(i, 6) * 6.3, rand(i, 7) * 0.5);
      m4.compose(new THREE.Vector3(x, heightAt(x, z) - k * 0.12, z), q.setFromEuler(e), s.set(k, k * (0.7 + rand(i, 8) * 0.6), k));
      list.push(m4.clone());
    }
    const im = new THREE.InstancedMesh(rockGeo(kind + 1), mat, list.length);
    list.forEach((m, i) => im.setMatrixAt(i, m));
    im.castShadow = im.receiveShadow = true;
    scene.add(im);
  }
}

/** 이 행성이 '모래화장실'임을 알려 주는 거대한 물건들 */
function landmarks(scene: THREE.Scene) {
  const place = (o: THREE.Object3D, x: number, z: number, sink: number) => {
    o.position.set(x, heightAt(x, z) - sink, z);
    o.traverse((c) => { c.castShadow = c.receiveShadow = true; });
    scene.add(o);
  };
  // 거대한 생선 뼈
  const bone = new THREE.MeshStandardMaterial({ color: 0xead9bd, roughness: 0.75 });
  const parts: THREE.BufferGeometry[] = [];
  const spine = new THREE.CatmullRomCurve3(Array.from({ length: 9 }, (_, i) =>
    new THREE.Vector3(Math.sin(i * 0.5) * 0.9, 2.6 + Math.sin(i / 8 * Math.PI) * 1.8 - i * 0.12, i * 3 - 12)));
  parts.push(new THREE.TubeGeometry(spine, 60, 0.34, 10));
  for (let i = 1; i < 12; i++) {
    const c = spine.getPoint(i / 13), len = Math.sin((i / 13) * Math.PI) * 4.2 + 1;
    for (const sx of [-1, 1]) {
      const rib = new THREE.CatmullRomCurve3([c, c.clone().add(new THREE.Vector3(sx * len * 0.62, len * 0.12, 0.3)),
        c.clone().add(new THREE.Vector3(sx * len * 0.86, -len * 0.42, 0.7)), c.clone().add(new THREE.Vector3(sx * len * 0.62, -len * 1.05, 1))]);
      parts.push(new THREE.TubeGeometry(rib, 18, 0.15, 7));
    }
  }
  const tail = spine.getPoint(1);
  for (const a of [-0.7, -0.25, 0.25, 0.7])
    parts.push(new THREE.ConeGeometry(0.34, 5, 7).rotateX(Math.PI / 2).rotateX(-a).translate(tail.x, tail.y + a * 2.4, tail.z + 2.1));
  const skull = new THREE.SphereGeometry(1, 28, 20).scale(1.35, 1.75, 2.5);
  parts.push(skull.translate(0, 2.5, -13.4));
  const fish = new THREE.Group();
  fish.add(new THREE.Mesh(mergeGeometries(parts.map((g) => g.toNonIndexed()))!, bone));
  const socket = new THREE.MeshStandardMaterial({ color: 0x2a1812, roughness: 1 });
  for (const sx of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.5, 18, 14), socket);
    eye.position.set(sx * 1.02, 3.1, -14.2);
    fish.add(eye);
  }
  fish.rotation.set(0.05, 1.0, 0.16);
  place(fish, -34, 40, -0.6);

  // 반쯤 묻힌 털실 공
  const yarnMat = new THREE.MeshStandardMaterial({ color: 0x3f7f86, roughness: 0.9 });
  const yarn = new THREE.Group();
  yarn.add(new THREE.Mesh(new THREE.SphereGeometry(4.3, 40, 30), yarnMat));
  const loops: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 46; i++) {
    const g = new THREE.TorusGeometry(4.3 * Math.cos((rand(i, 2) - 0.5) * 0.9), 0.17, 7, 72);
    g.translate(0, 0, 4.3 * Math.sin((rand(i, 2) - 0.5) * 0.9));
    const b = Math.floor(i / 9);
    g.rotateY(b * 1.13 + rand(i, 3) * 0.1).rotateX(b * 0.9);
    loops.push(g);
  }
  yarn.add(new THREE.Mesh(mergeGeometries(loops)!, yarnMat));
  place(yarn, 30, 40, -1.6);

  // 화장실 삽
  const plastic = new THREE.MeshStandardMaterial({ color: 0xd9c23f, roughness: 0.42 });
  const scoop = new THREE.Group();
  const handle = new THREE.Mesh(new THREE.CapsuleGeometry(0.85, 13, 8, 20), plastic);
  handle.position.y = 2;
  const plate = new THREE.Shape();
  plate.moveTo(-4, 5); plate.lineTo(4, 5); plate.lineTo(4.4, -5); plate.lineTo(-4.4, -5); plate.closePath();
  for (let i = -3; i <= 3; i++) {
    const h = new THREE.Path();
    h.moveTo(i * 1.15 - 0.32, -4); h.lineTo(i * 1.15 + 0.32, -4); h.lineTo(i * 1.15 + 0.32, 3.4); h.lineTo(i * 1.15 - 0.32, 3.4); h.closePath();
    plate.holes.push(h);
  }
  const blade = new THREE.Mesh(new THREE.ExtrudeGeometry(plate, { depth: 0.4, bevelSize: 0.14, bevelThickness: 0.14, bevelSegments: 3 }), plastic);
  blade.position.set(0, 14.6, -0.2);
  scoop.add(handle, blade);
  scoop.rotation.set(0.24, 0.7, -0.3);
  place(scoop, 64, -8, 0);
}

export function catnipPlant(seed: number) {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({
    color: 0xf2b632, emissive: 0xe8860c, emissiveIntensity: 0.55, roughness: 0.5, side: THREE.DoubleSide,
  });
  const leaf = (len: number, w: number) => {
    const p = new THREE.PlaneGeometry(1, 1, 4, 7);
    const a = p.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < a.count; i++) {
      const u = a.getX(i) * 2, v = a.getY(i) + 0.5;
      const wd = w * Math.pow(Math.sin(Math.PI * Math.min(1, v * 0.86 + 0.09)), 0.8) * (1 + 0.12 * Math.cos(v * 40));
      a.setXYZ(i, u * wd, v * len * (1 - v * 0.22), v * v * len * 0.55 + Math.abs(u) * w * 0.35);
    }
    return p;
  };
  const parts: THREE.BufferGeometry[] = [], buds: THREE.BufferGeometry[] = [];
  const stems = 6;
  for (let s = 0; s < stems; s++) {
    const a = (s / stems) * 6.28 + seed, h = 0.75 + rand(seed * 7 + s) * 0.5, lean = s === 0 ? 0.05 : 0.38;
    const top = new THREE.Vector3(Math.cos(a) * lean, h, Math.sin(a) * lean);
    const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(), new THREE.Vector3(top.x * 0.3, h * 0.6, top.z * 0.3), top);
    parts.push(new THREE.TubeGeometry(curve, 8, 0.016, 5).toNonIndexed());
    for (let k = 0; k < 5; k++) {
      const pt = curve.getPoint(0.18 + k * 0.17);
      for (const o of [0, Math.PI]) {
        const l = leaf(0.3 - k * 0.035, 0.085 - k * 0.008).rotateX(0.75).rotateY(k * 1.57 + o + s);
        parts.push(l.translate(pt.x, pt.y, pt.z).toNonIndexed());
      }
    }
    for (let k = 0; k < 7; k++)
      buds.push(new THREE.IcosahedronGeometry(0.036 - k * 0.003, 1).translate(top.x + Math.cos(k * 2.4) * 0.022, top.y + k * 0.036, top.z + Math.sin(k * 2.4) * 0.022));
  }
  const m = new THREE.Mesh(mergeGeometries(parts)!, mat);
  m.castShadow = true;
  g.add(m, new THREE.Mesh(mergeGeometries(buds)!, new THREE.MeshStandardMaterial({ color: 0xb58cf0, emissive: 0x7a3fe0, emissiveIntensity: 1.1 })));
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: 0xffb040, transparent: true, opacity: 0.38, blending: THREE.AdditiveBlending, depthWrite: false }));
  halo.scale.setScalar(3.4);
  halo.position.y = 0.6;
  g.add(halo);
  g.scale.setScalar(1.25);
  return g;
}

let glow: THREE.Texture | null = null;
export function glowTexture() {
  if (glow) return glow;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const x = c.getContext('2d')!, r = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.3, 'rgba(255,255,255,.35)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = r; x.fillRect(0, 0, 128, 128);
  return (glow = new THREE.CanvasTexture(c));
}

function waterBowl(x: number, z: number, waters: THREE.Mesh[]) {
  const g = new THREE.Group();
  const prof = [[0, 0.03], [0.62, 0.03], [0.8, 0], [0.86, 0.04], [0.7, 0.34], [0.66, 0.37], [0.62, 0.34], [0.5, 0.09], [0, 0.08]]
    .map(([a, b]) => new THREE.Vector2(a, b));
  const bowl = new THREE.Mesh(new THREE.LatheGeometry(prof, 48), new THREE.MeshStandardMaterial({ color: 0xc9ccd2, metalness: 1, roughness: 0.24 }));
  bowl.castShadow = bowl.receiveShadow = true;
  const water = new THREE.Mesh(new THREE.CircleGeometry(0.6, 40).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: 0x2f8fae, emissive: 0x0f4a63, emissiveIntensity: 0.6, roughness: 0.04, metalness: 0.1 }));
  water.position.y = 0.28;
  waters.push(water);
  g.add(bowl, water);
  g.position.set(x, heightAt(x, z) + 0.02, z);
  const [nx, ny, nz] = normalAt(x, z, 1);
  g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(nx, ny, nz));
  return g;
}

/** 매니가 좋아하는 분홍 가방 */
export function bagShelter() {
  const g = new THREE.Group();
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const x = c.getContext('2d')!;
  x.fillStyle = '#fff'; x.fillRect(0, 0, 64, 64);
  x.fillStyle = 'rgba(120,20,60,.30)';
  for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) { x.beginPath(); x.arc(i * 8 + (j % 2) * 4, j * 8 + 4, 1.9, 0, 7); x.fill(); }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(14, 6); tex.anisotropy = 8; tex.colorSpace = THREE.SRGBColorSpace;
  const cloth = new THREE.MeshStandardMaterial({ color: PINK, map: tex, roughness: 0.82, side: THREE.DoubleSide });

  // 옆으로 누운 가방: 입구(+z)는 벌어지고 뒤는 닫힌다
  const U = 96, V = 40, pos: number[] = [], uv: number[] = [], idx: number[] = [];
  for (let j = 0; j <= V; j++) for (let i = 0; i <= U; i++) {
    const v = j / V, a = (i / U) * Math.PI * 2;
    const close = Math.sqrt(Math.max(0, 1 - Math.pow(1 - Math.min(1, v * 2.4), 2.6)));
    const lip = 1 + 0.17 * Math.pow(v, 5) + 0.06 * Math.pow(v, 4) * Math.sin(a * 5 + 1);
    const fold = 1 + (noise2(Math.cos(a) * 2.6 + 9, Math.sin(a) * 2.6 + v * 3.4) - 0.5) * 0.24 * (0.4 + v);
    const sag = 1 - 0.12 * Math.max(0, Math.sin(a)) * Math.sin(v * Math.PI);
    pos.push(Math.cos(a) * 3.7 * close * lip * fold, Math.sin(a) * 2.85 * close * lip * fold * sag, v * 7.4 - 4.4);
    uv.push(i / U, v);
    if (i < U && j < V) { const k = j * (U + 1) + i; idx.push(k, k + 1, k + U + 1, k + 1, k + U + 2, k + U + 1); }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const bag = new THREE.Mesh(geo, cloth);
  const strapMat = new THREE.MeshStandardMaterial({ color: 0xc94f7f, roughness: 0.8 });
  const strap = (s: number) => {
    const m = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([
      new THREE.Vector3(-1.7, s * 2.4, 2.6), new THREE.Vector3(-1.5, s * 3.1, 4.4), new THREE.Vector3(-0.2, s * 2.7, 5.6),
      new THREE.Vector3(1.4, s * 3.1, 4.6), new THREE.Vector3(1.7, s * 2.4, 2.6)]), 40, 0.17, 8), strapMat);
    m.scale.z = 1;
    return m;
  };
  g.add(bag, strap(1));
  const lamp = new THREE.PointLight(0xffa0b8, 13, 14, 1.6);
  lamp.position.set(0, 1.5, 0.4);
  g.add(lamp);
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 2.6, 90, 32, 1, true).translate(0, 45, 0), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false,
    vertexShader: `varying vec2 vU; varying vec3 vN,vV; void main(){ vU=uv; vec4 m=modelViewMatrix*vec4(position,1.); vN=normalMatrix*normal; vV=-m.xyz; gl_Position=projectionMatrix*m; }`,
    fragmentShader: `varying vec2 vU; varying vec3 vN,vV; void main(){ float f=pow(abs(dot(normalize(vN),normalize(vV))),2.); gl_FragColor=vec4(vec3(1.,.45,.66)*f*pow(1.-vU.y,1.6)*.38,1.); }`,
  }));
  beam.name = 'beam';
  g.add(beam);
  g.traverse((o) => { if (o !== beam) o.castShadow = o.receiveShadow = true; });
  g.position.set(SHELTER.x, heightAt(SHELTER.x, SHELTER.z) + 1.55, SHELTER.z);
  g.rotation.y = Math.atan2(-1, 1); // 출발점 쪽을 바라본다
  return g;
}

export { onRock };
