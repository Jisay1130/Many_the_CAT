// 6장. 남쪽 큰 굴의 물가, 푸른 물이 보여 주는 꿈, 그리고 모두 앞에서의 대답
import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { HOPPANG, JJABDAM, KID, MILK, TABBY, actor, setFurRim } from '../cat';
import { clamp, lerp, noise2, smoothstep } from '../terrain';
import { flatDune } from './field';
import { NightDesert } from './night';
import { DREAM, createDream, stepDream, type Side, skipDream } from './rules';
import { Crowd, cageMesh, figureGeometry, lamp, lightShaft, merge, mesh, metal } from './props';
import { DREAM_LIES, DREAM_TRUE } from './script';
import { Rig, V, freeScene, type Chapter, type Phase, type Readout, type Stage, type StoryInput } from './stage';

const EDGE = -12.6;
/** 모래고양이 수천이 둘러앉은 지하의 물 */
class Hall {
  readonly scene = new THREE.Scene(); readonly water: Reflector; private crowd: Crowd; readonly bowl = new THREE.Group(); private glow = new THREE.PointLight(0x3f9bff, 0, 6, 1.6); cheer = 0; private tick = 0;
  constructor(s: Stage) {
    const sc = this.scene; sc.background = new THREE.Color(0x050403); sc.fog = new THREE.FogExp2(0x1a120c, 0.0135); sc.environment = s.env; sc.environmentIntensity = 0.13;
    const rock = new THREE.MeshStandardMaterial({ color: 0x8a5f43, roughness: 0.95, side: THREE.DoubleSide }), dome = new THREE.IcosahedronGeometry(1, 36), p = dome.attributes.position, v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const n = noise2(v.x * 5 + 9, v.z * 5 + v.y * 4) * 0.5 + noise2(v.x * 14, v.y * 16 + v.z * 12) * 0.16; v.multiplyScalar(44 * (0.84 + n * 0.3 + Math.sin(v.y * 40 + n * 6) * 0.012)); p.setXYZ(i, v.x, v.y * 0.72 + 2, v.z); } dome.computeVertexNormals();
    // 물가의 바닥과, 뒤로 갈수록 높아지는 바위 턱
    const prof: [number, number][] = [[12, -1.4], [12.05, -0.12], [12.3, 0], [15.2, 0]]; for (let k = 0; k < 9; k++) prof.push([15.4 + k * 2.6, 0.9 + k * 1.05], [17.8 + k * 2.6, 0.95 + k * 1.05]); const step = new THREE.LatheGeometry(prof.map(([x, y]) => new THREE.Vector2(x, y)), 150), q = step.attributes.position;
    for (let i = 0; i < q.count; i++) { const x = q.getX(i), z = q.getZ(i), r = Math.hypot(x, z), a = Math.atan2(x, z), k = 1 + (noise2(Math.cos(a) * 9 + r, Math.sin(a) * 9) - 0.5) * 0.05 * smoothstep(11.8, 15, r); q.setXYZ(i, x * k, q.getY(i) + (r > 15.3 ? (noise2(x * 0.7, z * 0.7) - 0.5) * 0.3 : 0), z * k); } step.computeVertexNormals();
    sc.add(new THREE.Mesh(dome, rock), mesh(step, rock));
    this.water = new Reflector(new THREE.CircleGeometry(12.2, 90), { textureWidth: 1024, textureHeight: 1024, clipBias: 0.003, shader: { name: 'pool', uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null }, uT: { value: 0 } },
      vertexShader: 'uniform mat4 textureMatrix; varying vec4 u; varying vec2 p; void main(){ p=position.xy; u=textureMatrix*vec4(position,1.); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `uniform sampler2D tDiffuse; uniform float uT; varying vec4 u; varying vec2 p;
        void main(){ float r=length(p-vec2(1.6,-2.)); vec2 w=vec2(sin(p.y*3.1+uT*.7),cos(p.x*2.7-uT*.6))*.0016+normalize(p+1e-4)*sin(r*7.-uT*2.2)*.0024*exp(-r*.3);
          vec3 c=texture2D(tDiffuse,u.xy/u.w+w).rgb; gl_FragColor=vec4(c*vec3(.62,.76,.86)+vec3(.004,.012,.017),1.); }` } }); this.water.rotation.x = -Math.PI / 2; this.water.position.y = -0.3; sc.add(this.water);
    const list: ConstructorParameters<typeof Crowd>[0] = []; for (let k = 0; k < 9; k++) { const r = 16.7 + k * 2.6, n = Math.floor(r * 4.3); for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2 + k * 0.21; if (k < 2 && Math.abs(Math.atan2(Math.sin(a - Math.PI), Math.cos(a - Math.PI))) < 0.3) continue; list.push({ x: Math.sin(a) * (r + Math.sin(i * 7) * 0.5), y: 0.9 + k * 1.05, z: Math.cos(a) * (r + Math.sin(i * 7) * 0.5), face: a + Math.PI, s: 1.5 + Math.sin(i * 13 + k) * 0.18 }); } }
    this.crowd = new Crowd(list, figureGeometry(), new THREE.MeshStandardMaterial({ color: 0x6a4a35, roughness: 0.95 }), 0x2f8fff, false); sc.add(this.crowd.group);
    const key = new THREE.SpotLight(0xffdcae, 500, 80, 0.36, 0.8, 1.6); key.position.set(-5, 30, -4); key.target.position.set(0, 0, -8); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.bias = -0.0004; key.shadow.normalBias = 0.04; const cool = new THREE.PointLight(0x6fb4e4, 420, 70, 1.4); cool.position.set(10, 7, 14); const warm = new THREE.PointLight(0xff9a4a, 210, 60, 1.5); warm.position.set(-14, 6, -16); const face = new THREE.PointLight(0xffd2a4, 2.4, 9, 1.6); face.position.set(1.4, 2.1, -9.6);
    sc.add(key, key.target, cool, warm, face, new THREE.HemisphereLight(0x9a8a78, 0x5a3822, 1.0)); const shaft = lightShaft(1.6, 7.6, 31, 0xffd9a4, 0.07); shaft.position.set(0, -0.3, -5.5); shaft.rotation.z = 0.12; sc.add(shaft);
    // 푸른 물이 담긴 그릇
    this.bowl.add(mesh(new THREE.LatheGeometry([[0, 0], [0.12, 0], [0.21, 0.09], [0.22, 0.15], [0.2, 0.15], [0.18, 0.09], [0, 0.04]].map(([x, y]) => new THREE.Vector2(x, y)), 40), metal(0x8d7a5c, 0.4, 0.8)), mesh(new THREE.CircleGeometry(0.195, 36).rotateX(-Math.PI / 2).translate(0, 0.125, 0), lamp(0x2a86ff, 1.7), false)); this.glow.position.set(0, 0.42, 0); this.bowl.add(this.glow); this.bowl.position.set(0, 0, EDGE + 0.86); sc.add(this.bowl);
  }
  update(dt: number, t: number, blue: number) { (this.water.material as THREE.ShaderMaterial).uniforms.uT.value = t; this.glow.intensity = blue * (1.1 + Math.sin(t * 3) * 0.4); this.bowl.visible = blue > 0; if (++this.tick % 2 === 0) this.crowd.update(t, this.cheer); this.cheer = Math.max(0.03, this.cheer - dt * 0.25); }
  /** 털 겹의 대부분을 끈다. 멀리 있거나 물에 비친 털은 겹이 적어도 같아 보인다. 배우는 다른 장과 함께 쓰므로 나갈 때 꼭 되돌린다 */
  thin(on: boolean) { if (on === this.thinned) return; this.thinned = on; for (const o of this.furs) o.visible = !on; }
  private furs: THREE.Object3D[] = []; private thinned = false;
  /** 물에 비칠 때만 털 겹을 줄인다 */
  mirror(cast: THREE.Object3D[]) {
    this.furs = []; for (const c of cast) c.traverse((o) => { if ((o.userData.shell ?? 0) % 5) this.furs.push(o); });
    const draw = this.water.onBeforeRender; this.water.onBeforeRender = (...a) => { const was = this.thinned; this.thin(true); draw.apply(this.water, a); this.thin(was); };
  }
  dispose(keep: THREE.Object3D[]) { this.thin(false); this.water.dispose(); freeScene(this.scene, keep); }
}

/** 모래바람 속의 강아지 그림자. 앞은 +Z, 발은 0 */
const shadowGeometry = () => merge([new THREE.SphereGeometry(0.3, 20, 14).scale(0.86, 0.88, 1.35).translate(0, 0.42, -0.1), ...[[-0.14, 0.2], [0.14, 0.2], [-0.15, -0.36], [0.15, -0.36]].map(([x, z]) => new THREE.CapsuleGeometry(0.075, 0.26, 4, 10).translate(x, 0.18, z)), new THREE.SphereGeometry(0.235, 20, 16).translate(0, 0.84, 0.28), new THREE.SphereGeometry(0.12, 14, 10).scale(1, 0.8, 1).translate(0, 0.77, 0.48), ...[-1, 1].map((s) => new THREE.SphereGeometry(0.12, 12, 10).scale(0.62, 1.35, 0.8).translate(s * 0.22, 0.79, 0.24)), ...Array.from({ length: 5 }, (_, i) => new THREE.SphereGeometry(0.085, 10, 8).translate(0, 0.62 + i * 0.075, -0.5 - Math.sin(i * 0.5) * 0.07))]);

const SIDES: Side[] = [-1, 0, 1], KEYS = ['A', 'S', 'D'];
export class DeepChapter implements Chapter {
  scene: THREE.Scene; cause = ''; private hall: Hall; private n: NightDesert; private rig: Rig; private sim = createDream((Math.random() * 1e9) | 0); private milk = actor(MILK); private kid = actor(KID); private chief = actor(TABBY); private hop = actor(HOPPANG); private jjab = actor(JJABDAM);
  private fakes: THREE.Group[] = []; private legion: Crowd; private base = V(0, 0, 0); private goal = V(0, 0, 0); private pos = V(0, 0, 0); private H: (x: number, z: number) => number; private at = ''; private cage = new THREE.Group(); private sun = new THREE.Group(); private tick = 0; private inside = false; private spice = 0; private seen = 0;
  get result() { return this.sim.result; }

  constructor(private s: Stage) {
    this.rig = new Rig(s.cam); this.hall = new Hall(s); this.hall.mirror([s.cat.root, ...this.cast().map((q) => q.root)]); const flat = flatDune(110, 230); this.H = (x, z) => flat(x, z) + noise2(x * 0.05 + 7, z * 0.05) * 1.9; this.n = new NightDesert(s, this.H, 0.011); this.scene = this.hall.scene; const D = this.n.scene;
    const body = shadowGeometry(), band = new THREE.TorusGeometry(0.17, 0.06, 10, 28).rotateX(Math.PI / 2 - 0.5).translate(0, 0.66, 0.2);
    for (const k of SIDES) { const g = new THREE.Group(); g.add(mesh(body.clone(), new THREE.MeshStandardMaterial({ color: 0x3a2a26, roughness: 0.9 })), mesh(band.clone(), new THREE.MeshStandardMaterial({ color: 0xc2241c, emissive: 0x7a0f0a, emissiveIntensity: 0.9, roughness: 0.8 }))); g.scale.setScalar(1.75); g.name = String(k); D.add(g); this.fakes.push(g); }
    this.legion = new Crowd(Array.from({ length: 460 }, (_, i) => { const sd = i % 2 ? 1 : -1, x = sd * (11 + Math.pow(Math.sin(i * 91.7) * 0.5 + 0.5, 1.5) * 30), z = 26 - (i / 460) * 190; return { x, y: this.H(x, z), z, face: -sd * 1.45, s: 1.9 + Math.sin(i * 13) * 0.25 }; }), figureGeometry(), new THREE.MeshStandardMaterial({ color: 0x2a2018, roughness: 0.95 }), 0x3f9bff, false); this.legion.group.visible = false; D.add(this.legion.group);
    this.cage.add(cageMesh()); this.cage.visible = false; D.add(this.cage);
    // 꿈속의 검은 태양
    const cor = new THREE.Mesh(new THREE.CircleGeometry(46, 80), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: 'varying vec2 p; void main(){ p=position.xy/46.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'varying vec2 p; void main(){ float r=length(p); gl_FragColor=vec4(vec3(1.,.93,.82)*exp(-max(r-.36,0.)*9.)*smoothstep(1.,.7,r)*1.7,1.); }' })), disc = new THREE.Mesh(new THREE.CircleGeometry(16.6, 80), new THREE.MeshBasicMaterial({ color: 0x000000, fog: false })); disc.position.z = 0.5; this.sun.add(cor, disc); this.sun.visible = false; D.add(this.sun);
    const c = s.cat; c.setSuit(true, 0); c.setScarf(true, true); c.setBlue(0.35); c.setVisible(true);
    this.kid.setSuit(true, 0); this.chief.setSuit(true, 1); this.jjab.setSuit(true, 0); this.hop.setSuit(false); for (const q of [this.kid, this.chief, this.jjab, this.hop]) { q.setScarf(false); q.root.visible = true; }
    this.enterHall(); s.score.play('desert');
  }
  private cast() { return [this.kid, this.chief, this.jjab, this.hop]; }
  private enterHall() {
    const { cat, dust, renderer, grade } = this.s, sc = this.hall.scene; this.inside = false; this.scene = sc; sc.add(cat.root, cat.tail, dust.points, ...this.cast().map((q) => q.root)); dust.ground = () => -5; dust.clear(); dust.uniforms.uTint.value.setRGB(1, 1, 1); grade.uNight.value = grade.uMono.value = 0; renderer.toneMappingExposure = 0.95; setFurRim(0.5);
    cat.root.scale.setScalar(1.3); this.kid.root.scale.setScalar(1.1); this.chief.root.scale.setScalar(1.38); this.jjab.root.scale.setScalar(1.3); this.hop.root.scale.set(1.62, 1.5, 1.55);
    const put = (q: { root: THREE.Group }, x: number, z: number, f: number) => { q.root.position.set(x, 0, z); q.root.rotation.set(0, f, 0); }; put(cat, 0, EDGE, 0); put(this.kid, 0.95, EDGE - 0.1, -0.35); put(this.chief, 2.5, EDGE - 0.7, -0.75); put(this.hop, -1.45, EDGE - 0.2, 0.55); put(this.jjab, -2.95, EDGE - 0.9, 0.7);
  }
  private enterDream() {
    const { cat, dust, renderer } = this.s; this.inside = true; this.hall.thin(false); this.scene = this.n.scene; this.n.enter(); renderer.toneMappingExposure = 1.0; dust.uniforms.uTint.value.setRGB(0.95, 0.66, 0.4); this.s.grade.uNight.value = 0.15; this.n.sky.uniforms.uNight.value = 0.62; this.n.sun.color.set(0xffb26a); this.n.sun.intensity = 2.1; this.n.hemi.color.set(0x9a6a86); this.n.hemi.groundColor.set(0x5a2c1c); this.n.hemi.intensity = 1.0; (this.n.scene.fog as THREE.FogExp2).color.set(0x6a3a30); this.n.scene.add(cat.root, cat.tail, this.milk.root); cat.root.scale.setScalar(1.6); cat.root.rotation.set(0, Math.PI, 0); this.milk.setSuit(true, 0); this.milk.setScarf(false); this.milk.root.scale.setScalar(1.8); this.milk.root.visible = false; setFurRim(1.2);
    this.base.set(0, 0, 0); this.pos.copy(this.base);
  }

  win() { skipDream(this.sim); }
  update(dt: number, t: number, i: StoryInput, phase: Phase, _pt: number, shot: string, st: number): Readout {
    const dream = phase === 'play' || (phase === 'outro' && shot === 'vision'), key = dream ? phase : phase + shot, first = key !== this.at; this.at = key;
    if (dream !== this.inside) { if (dream) this.enterDream(); else { this.s.grade.uWarp.value = 1; this.enterHall(); } }
    this.s.grade.uSpice.value += (this.spice - this.s.grade.uSpice.value) * (1 - Math.exp(-dt * 2.4));
    return dream ? this.dream(dt, t, i, phase, st, first) : this.cave(dt, t, phase, shot, st, first);
  }

  private cave(dt: number, t: number, phase: Phase, shot: string, st: number, first: boolean): Readout {
    const { cat, dust, sound, score } = this.s, r = this.rig, h = this.hall, me = cat.headWorld(V(0, 0, 0)), late = phase === 'outro'; r.shot(phase + shot); this.spice = shot === 'drink' && !late ? smoothstep(1.5, 5, st) * 0.7 : 0;
    h.thin(shot === 'hall' || shot === 'roar'); h.water.visible = ['hall', 'pool', 'hall2', 'speech', 'roar'].includes(shot);
    if (late && shot !== 'wake') score.play('crown'); if (late && first) cat.setBlue(0.7);
    if (first && shot === 'hall2') { sound.whisper(); setTimeout(() => sound.whisper(), 900); } if (first && shot === 'roar') { h.cheer = 1; sound.breach(); r.shake = 0.5; } if (shot === 'roar') h.cheer = 1; else if (shot === 'tabby' && late && st > 1) h.cheer = Math.max(h.cheer, 0.5); if (shot === 'hall2') h.cheer = Math.max(h.cheer, 0.18);
    h.update(dt, t, late ? 0 : ['tabby', 'hop', 'drink'].includes(shot) ? 1 : 0);
    if (Math.random() < dt * 26) dust.emit({ x: (Math.random() - 0.5) * 16, y: Math.random() * 7, z: -14 + Math.random() * 16, vx: 0.05, vy: -0.06, size: 0.03, life: 6, alpha: 0.5, color: 0xffd9a0, glow: 1 });
    const sip = shot === 'drink' && !late ? smoothstep(3.2, 4.4, st) : 0; cat.root.rotation.x = 0; cat.root.position.set(0, 0, EDGE); if (first && shot === 'drink') cat.lick(); if (sip > 0 && Math.random() < dt * 1.6) { cat.lick(); sound.drink(); }
    const down = late && shot === 'wake' && st < 1.1; this.chief.arch = late && shot === 'tabby' ? 0.5 : 0; if (first && shot === 'tabby') this.chief.meow();
    cat.update({ mode: down ? 'loaf' : 'idle', speed: 0, time: t, dt, sleepy: down, lookAt: sip > 0.1 ? this.hall.bowl.position.clone().add(V(0, 0.1, 0)) : shot === 'pool' ? V(0.3, -0.4, EDGE + 4) : shot === 'drink' ? V(2.4, 1, EDGE) : late && shot === 'face' ? V(-0.9, 1.3, EDGE + 6) : V(0, 2.6, 6) });
    this.kid.update({ mode: 'idle', speed: 0, time: t + 2, dt, lookAt: shot === 'pool' ? (st % 5 < 2.6 ? me : V(0.6, -0.4, EDGE + 4)) : me }); this.chief.update({ mode: 'idle', speed: 0, time: t + 4, dt, lookAt: late && shot === 'tabby' ? V(0, 5, 10) : me }); this.hop.update({ mode: 'loaf', speed: 0, time: t + 6, dt, lookAt: me }); const near = late && shot === 'wake', go = near ? clamp((st - 0.6) / 2.6, 0, 1) : 0, j = this.jjab; j.hail = near ? 1 : 0; // 깨어난 매니에게 꼬리를 세우고 다가온다
    if (near) { j.root.position.set(lerp(1.0, 0.62, go), 0, lerp(EDGE - 3.9, EDGE - 1.3, go)); j.root.rotation.y = -0.15; this.kid.root.position.x = 1.36; } else if (late && first) { j.root.position.set(-2.95, 0, EDGE - 0.9); j.root.rotation.y = 0.7; this.kid.root.position.x = 0.95; }
    j.update({ mode: 'idle', speed: go > 0 && go < 1 ? 0.9 : 0, time: t + 8, dt, lookAt: me }); cat.updateScarf(dt, t);
    const cut = (a: THREE.Vector3, b: THREE.Vector3, f: number) => r.aim(a, b, f, dt, 99, t);
    if (shot === 'hall') cut(V(-15 + st * 0.35, 8.6 - st * 0.12, -19.5 + st * 0.3), V(3, 1.4, 4), 50);
    else if (shot === 'pool') cut(V(1.9 - st * 0.05, 0.62, -8.2), V(0.35, 0.42, EDGE), 36);
    else if (shot === 'hall2') cut(V(0.9, 1.35 + st * 0.03, EDGE - 2.7 + st * 0.05), V(0, 2.3, 4), 46);
    else if (shot === 'tabby') { const a = late ? 0.35 : 0; cut(V(0.95 + a, 1.05 - a * 0.7, EDGE + 1.75 - st * 0.02), V(2.42, 0.98 + a * 0.3, EDGE - 0.62), late ? 40 : 33); }
    else if (shot === 'hop') cut(V(-0.35, 1.0, EDGE + 3.0 - st * 0.03), V(-1.05, 0.84, EDGE), 39);
    else if (shot === 'drink') cut(V(-0.75 + st * 0.05, 0.8, EDGE + 3.0), V(0.12, 0.6, EDGE + 0.2), 36);
    else if (shot === 'wake') cut(V(0.5, 1.0, EDGE + 3.3), V(-0.5, 0.74, EDGE), 34);
    else if (shot === 'speech') { const k = smoothstep(0, 7, st); cut(V(1.5 - k * 1.1, 1.5 + k * 0.9, EDGE - 2.7 - k * 1.1), V(0, 2.4 + k * 0.6, 6), 50); }
    else if (shot === 'face') cut(V(-0.7, 1.05, EDGE + 2.9 - st * 0.03), V(0.02, 0.85, EDGE + 0.1), 31);
    else { const k = st / 5.4; cut(V(7.5 - k * 9, 2.4 + k * 4.4, -6 + k * 2.2), V(0, 2.2 - k * 0.6, EDGE - 6), 54); }
    return {};
  }

  private dream(dt: number, t: number, i: StoryInput, phase: Phase, st: number, first: boolean): Readout {
    const { cat, dust, sound, score, grade } = this.s, d = this.sim, r = this.rig, m = this.milk, H = this.H, gy = (v: THREE.Vector3) => { v.y = H(v.x, v.z); return v; }, play = phase === 'play'; score.play('dream'); r.shot(phase);
    this.n.update(dt, t, this.pos); this.n.field.update(this.pos.x, this.pos.z, 2); if (++this.tick % 2 === 0 && this.legion.group.visible) this.legion.update(t * 0.4, 0);
    for (let k = 0; k < 3; k++) if (Math.random() < dt * 45) dust.emit({ x: this.pos.x + (Math.random() - 0.5) * 36, y: this.pos.y + Math.random() * 5, z: this.pos.z - 18 + Math.random() * 26, vx: 3.4, vy: 0.2, vz: 0.6, size: 0.05 + Math.random() * 0.07, life: 3, alpha: 0.9, color: 0xffb648, glow: 1 });
    sound.scene(0, 0.2);
    if (!play) { // 쇠창살 안의 우유와 검은 태양
      if (first) { this.fakes.forEach((f) => (f.visible = false)); this.pos.z -= 6; const x = this.pos.x, z = this.pos.z - 11; this.cage.visible = this.sun.visible = m.root.visible = true; this.cage.position.set(x, H(x, z), z); this.cage.scale.setScalar(1.2); m.root.position.copy(this.cage.position); m.root.rotation.set(0, 0.25, 0); m.wag = 0; m.setSuit(true, 0); cat.setVisible(true); cat.root.position.copy(gy(this.pos)); sound.boom(1, 34, 3); }
      const c = this.cage.position, z = c.z + 9.6 - st * 0.32; this.sun.position.set(c.x + 22, c.y + 46, c.z - 150); this.sun.lookAt(this.s.cam.position); this.spice = 0.2; grade.uMono.value = Math.min(0.88, grade.uMono.value + dt * 0.8); m.update({ mode: 'idle', speed: 0, time: t, dt, lookAt: this.s.cam.position }); cat.root.position.set(c.x - 1.6, H(c.x - 1.6, c.z + 5), c.z + 5); cat.root.rotation.set(0, Math.PI - 0.3, 0); cat.update({ mode: 'idle', speed: 0, time: t, dt, lookAt: m.headWorld(V(0, 0, 0)) }); cat.updateScarf(dt, t);
      if (st > 4 && st - dt <= 4) sound.bark(1, 1); r.aim(V(c.x - 0.4 + st * 0.05, c.y + 1.5, z), V(c.x + 0.9, c.y + 3.1, c.z), 46, dt, 99, t); return {};
    }
    this.spice = 0.42 + d.miss * 0.1 + (d.phase === 'fall' ? 0.25 : 0); const spot = (k: Side) => gy(V(this.base.x + k * 4.7, 0, this.base.z - (k ? 9 : 11)));
    if (first) sound.boom(1, 40, 3);
    stepDream(d, i.side ?? (i.ay > 0 ? 0 : null), dt);
    for (const e of d.events.splice(0)) {
      if (e === 'ask') { this.base.copy(this.pos); this.fakes.forEach((f, k) => { f.visible = true; f.position.copy(spot(SIDES[k])); f.rotation.y = -SIDES[k] * 0.46; f.userData.gone = 0; for (let q = 0; q < 14; q++) dust.emit({ x: f.position.x + (Math.random() - 0.5), y: f.position.y + 0.2, z: f.position.z, vx: 1, vy: 1 + Math.random() * 2, vz: 0, size: 0.8, life: 1.6, alpha: 0.2, grow: 1.6 }); }); sound.whisper(); this.legion.group.visible = d.round > 0; }
      if (e === 'right' || e === 'wrong') { this.goal.copy(spot(d.picked!)); this.goal.z += 1.9; this.goal.x -= 0.95 * (d.picked || 1); }
      if (e === 'right') { sound.harvest(); this.seen = d.round + 1; }
      if (e === 'wrong') sound.swipe(); if (e === 'late') { this.goal.copy(this.base); this.crumble(0, 1, 2); this.s.talk.say('wrong', false); sound.breach(); r.shake = 0.5; }
      if (e === 'won') sound.win(); if (e === 'lost') sound.lose();
    }
    // 고른 쪽으로 걸어간다
    let sp = 0; const pick = d.picked; m.root.visible = false;
    if (d.phase === 'walk' && pick !== null) {
      const f = spot(pick), k = smoothstep(0, 1.1, d.t), n = smoothstep(1.7, DREAM.walk, d.t), on = V(this.base.x * 0.4 + this.goal.x * 0.25, 0, this.goal.z - 5); this.pos.lerpVectors(this.base, this.goal, k).lerp(on, n); sp = d.t < 1.1 ? 3 : d.t > 1.7 ? 2.2 : 0; const idx = pick + 1;
      if (d.t > 0.7 && !this.fakes[idx].userData.gone) { this.fakes[idx].userData.gone = 1; this.fakes[idx].visible = false; sound.bark(0, 2); this.crumble(...[0, 1, 2].filter((q) => q !== idx)); for (let q = 0; q < 50; q++) dust.emit({ x: f.x + (Math.random() - 0.5) * 1.4, y: f.y + Math.random() * 1.8, z: f.z, vx: (Math.random() - 0.5) * 3, vy: 1 + Math.random() * 3, vz: (Math.random() - 0.5) * 3, size: 0.07, life: 1.3, alpha: 1, color: 0xffc04a, glow: 1, g: -2 }); this.s.talk.say(`ok${this.seen}`); }
      if (d.t > 0.7) { const go = smoothstep(1.7, 3.3, d.t), z = f.z - go * 17; m.root.visible = go < 0.97; m.root.position.set(lerp(f.x, this.base.x * 0.4, go), H(f.x, z), z); m.root.rotation.set(0, go > 0.02 ? Math.PI : -pick * 0.46, 0); m.wag = 1; m.update({ mode: go > 0.02 ? 'run' : 'idle', speed: go > 0.02 ? 9 : 0, time: t, dt, lookAt: go > 0.02 ? undefined : cat.headWorld(V(0, 0, 0)) }); }
    } else if (d.phase === 'fall') {
      const k = pick === null ? 0 : smoothstep(0, 1.0, d.t) * (1 - smoothstep(1.7, DREAM.fall, d.t)); this.pos.lerpVectors(this.base, this.goal, k); sp = pick !== null && d.t < 1 ? 3 : 0;
      if (pick !== null && d.t > 0.8 && !this.fakes[pick + 1].userData.gone) { this.crumble(0, 1, 2); this.s.talk.say('wrong', false); sound.breach(); sound.hiss(); r.shake = 0.6; }
    } else this.pos.copy(this.base);
    gy(this.pos); cat.root.position.copy(this.pos); const to = pick !== null && d.phase !== 'ask' && d.t < 1.4 ? Math.atan2(this.goal.x - this.base.x, this.goal.z - this.base.z) : Math.PI, a = Math.atan2(Math.sin(to - cat.root.rotation.y), Math.cos(to - cat.root.rotation.y)); cat.root.rotation.y += a * (1 - Math.exp(-dt * 7));
    cat.update({ mode: sp ? 'sneak' : 'idle', speed: sp, flop: d.result === 'lost', time: t, dt, lookAt: m.root.visible ? m.headWorld(V(0, 0, 0)) : undefined }); cat.updateScarf(dt, t);
    this.fakes.forEach((f, k) => { const g = f.userData.gone as number, u = d.phase === 'ask' ? smoothstep(k * 0.12, 0.7 + k * 0.12, d.t) : 1; if (g) { f.userData.gone = g + dt * 2.2; f.scale.set(1.75 * (1 + (g - 1) * 0.5), 1.75 * Math.max(0.01, 2 - g), 1.75 * (1 + (g - 1) * 0.5)); if (g > 2) f.visible = false; } else f.scale.set(1.75, 1.75 * u, 1.75); f.children[0].rotation.y = Math.sin(t * 0.8 + k * 2) * 0.05; });
    const p = this.pos; r.aim(V(p.x * 0.8 + 1.7, p.y + 2.7, p.z + 5.6), V(p.x * 0.8 + 0.15, p.y + 2.45, p.z - 7), 52, dt, 3.6, t);
    score.tension(d.phase === 'ask' ? clamp((d.t / DREAM.time[d.round] - 0.35) * 1.5, 0, 1) : 0);
    const ask = d.phase === 'ask' && d.t > DREAM.ready * 0.8;
    return { goal: `진짜 우유 찾기 ${Math.min(d.round + 1, DREAM.time.length)} / ${DREAM.time.length}`, cue: ask ? '우유가 할 말은 어느 쪽일까요?' : '',
      marks: ask ? SIDES.map((k, q) => ({ at: spot(k).add(V(0, k ? 2.2 : 3.2, 0)), label: `${KEYS[q]}  ${d.lies[q] < 0 ? DREAM_TRUE[d.round] : DREAM_LIES[d.lies[q]]}`, say: true })) : [],
      gauges: [{ label: '남은 시간', value: d.phase === 'ask' ? 1 - d.t / DREAM.time[d.round] : 1, hot: d.phase === 'ask' && d.t / DREAM.time[d.round] > 0.65 }, { label: '길을 잃음', value: d.miss / DREAM.misses, hot: d.miss > 1 }] };
  }
  /** 그림자가 모래로 무너진다 */
  private crumble(...list: number[]) { for (const k of list) { const f = this.fakes[k]; if (f.userData.gone) continue; f.userData.gone = 1; const p = f.position; for (let q = 0; q < 26; q++) this.s.dust.emit({ x: p.x + (Math.random() - 0.5) * 0.9, y: p.y + Math.random() * 1.7, z: p.z + (Math.random() - 0.5) * 0.9, vx: 1 + Math.random() * 1.6, vy: -0.4, vz: 0, size: 0.5 + Math.random() * 0.5, life: 1.6, alpha: 0.4, g: -2.4, grow: 1.5 }); } }

  dispose() {
    const c = this.s.cat, keep = [c.root, c.tail, this.milk.root, ...this.cast().map((q) => q.root), this.s.dust.points]; this.n.dispose(); this.hall.dispose(keep); freeScene(this.n.scene, keep); setFurRim(1); this.chief.arch = 0; this.jjab.hail = 0; c.root.rotation.set(0, 0, 0); this.s.grade.uSpice.value = this.s.grade.uMono.value = 0; this.s.sound.scene(0, 0); this.milk.root.visible = true;
  }
}
