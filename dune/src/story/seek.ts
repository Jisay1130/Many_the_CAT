// 2장. 모래별에 도착한 날: 목소리 연습, 그리고 침실에 숨어든 사냥 기계
import * as THREE from 'three';
import { MILK, actor, setFurRim } from '../cat';
import { aimSun, createSky, createSun } from '../world';
import { clamp, lerp, smoothstep } from '../terrain';
import { DuneField, flatDune } from './field';
import { SEEK, createSeek, stepSeek, skipSeek } from './rules';
import { Crowd, box, cucumberGeometry, figureGeometry, lamp, lightShaft, mesh, metal } from './props';
import { Rig, V, freeScene, type Chapter, type Phase, type Readout, type Stage, type StoryInput } from './stage';

/** 바늘처럼 가는 사냥 기계. 앞(+Z)에 붉은 눈이 달려 있고, 그 눈이 빨간 점을 쏜다 */
class Seeker {
  readonly group = new THREE.Group(); readonly dot: THREE.Mesh; private beam: THREE.Mesh; private eye: THREE.MeshStandardMaterial; private light = new THREE.PointLight(0xff2a12, 3, 4, 1.8); private wings: THREE.Mesh;
  constructor() {
    const dark = metal(0x23262a, 0.32, 0.85), pale = metal(0x8d939a, 0.3, 0.9);
    this.group.add(mesh([new THREE.CapsuleGeometry(0.034, 0.2, 6, 14).rotateX(Math.PI / 2), new THREE.CylinderGeometry(0.004, 0.022, 0.26, 10).rotateX(-Math.PI / 2).translate(0, 0, -0.25), ...[-0.06, 0, 0.06].map((z) => new THREE.TorusGeometry(0.036, 0.005, 6, 20).translate(0, 0, z))], dark), mesh([0, 2.09, 4.19].map((a) => box(0.006, 0.1, 0.05, 0, 0.07, -0.1, 0.002).rotateZ(a)), pale));
    this.wings = mesh([0.7, 2.44, 3.84, 5.58].map((a) => box(0.13, 0.003, 0.03, 0.09, 0, 0.02, 0.001).rotateZ(a)), new THREE.MeshStandardMaterial({ color: 0xbfc6cc, transparent: true, opacity: 0.35, depthWrite: false }), false);
    this.eye = lamp(0xff2208, 9); const e = mesh(new THREE.SphereGeometry(0.024, 14, 10).translate(0, 0, 0.135), this.eye, false); this.light.position.z = 0.25; this.group.add(this.wings, e, this.light);
    this.dot = new THREE.Mesh(new THREE.CircleGeometry(0.055, 24), new THREE.MeshBasicMaterial({ color: new THREE.Color(6, 0.35, 0.15), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); this.dot.renderOrder = 5;
    this.beam = new THREE.Mesh(new THREE.CylinderGeometry(0.0035, 0.0035, 1, 5, 1, true).rotateX(Math.PI / 2).translate(0, 0, 0.5), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 0.12, 0.05), transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending }));
  }
  addTo(s: THREE.Scene) { s.add(this.group, this.dot, this.beam); }
  /** 눈을 점이 놓인 곳으로 돌린다. wall이면 점을 세워 붙인다 */
  aim(at: THREE.Vector3, face: THREE.Vector3, t: number, power: number, rate: number) {
    const g = this.group, q = g.quaternion.clone(); g.lookAt(at); const want = g.quaternion.clone(); g.quaternion.copy(q).slerp(want, rate); g.updateMatrixWorld();
    this.wings.rotation.z = t * 41; this.eye.emissiveIntensity = 2 + power * 14; this.light.intensity = 0.6 + power * 3.4;
    const on = power > 0.02 && g.visible; this.dot.visible = this.beam.visible = on; if (!on) return;
    this.dot.position.copy(at).addScaledVector(face, 0.012); this.dot.lookAt(this.dot.position.clone().add(face)); this.dot.scale.setScalar(0.85 + 0.2 * Math.sin(t * 27));
    const a = g.localToWorld(V(0, 0, 0.15)); this.beam.position.copy(a); this.beam.lookAt(at); this.beam.scale.z = a.distanceTo(at);
  }
}

/** 착륙한 배와 마중 나온 고양이들 */
class Landing {
  readonly scene = new THREE.Scene(); private field = new DuneField(flatDune(70, 170)); private sky = createSky(); private sun = createSun(); private crowd: Crowd; private y: number; private flags: THREE.Mesh[] = []; private front = new THREE.DirectionalLight(0xffd8b4, 1.5);
  constructor(private s: Stage) {
    const sc = this.scene, y = (this.y = this.field.height(0, 0)); sc.fog = new THREE.FogExp2(0xdc9a68, 0.0042); sc.environment = s.env; sc.environmentIntensity = 0.62;
    const q = this.sun.shadow.camera; q.left = q.bottom = -34; q.right = q.top = 34; q.far = 240; q.updateProjectionMatrix(); this.sun.shadow.normalBias = 0.14;
    sc.add(this.sky.mesh, this.sun, this.sun.target, new THREE.HemisphereLight(0x9fb4dc, 0xc98a5a, 0.75), this.field.group, this.front); this.front.position.set(6, 7, 14); this.field.fill(0, 0);
    // 창 없는 커다란 배. 배 아래로 경사로가 내려온다
    const hull = metal(0x8a817a, 0.75, 0.25), dark = metal(0x2c2a2a, 0.7, 0.4), pink = metal(0xd9608f, 0.6, 0.1), ship = new THREE.Group(); ship.position.set(0, y, -40); sc.add(ship);
    ship.add(mesh([new THREE.CapsuleGeometry(15, 46, 12, 48).rotateZ(Math.PI / 2).scale(1, 0.72, 1).translate(0, 17, -6), ...Array.from({ length: 15 }, (_, i) => box(0.7, 22, 31.4, -28 + i * 4, 17, -6, 0.2)), ...[-20, 20].map((x) => box(7, 9, 12, x, 3.5, -6, 0.6))], hull), mesh([box(15, 8, 3, 0, 7.4, 8.4, 0.3)], dark), mesh([-32, 32].map((x) => new THREE.TorusGeometry(14, 0.8, 10, 60).scale(1, 0.72, 1).rotateY(Math.PI / 2).translate(x, 17, -6)), pink));
    ship.add(mesh([box(11, 0.5, 22, 0, 0, 0, 0.1).rotateX(0.2).translate(0, 2.0, 17.6), ...[-5.4, 5.4].map((x) => box(0.4, 0.9, 22, x, 0.3, 0, 0.1).rotateX(0.2).translate(0, 2.0, 17.6))], dark), mesh([-3, 0, 3].map((x) => box(1.8, 0.2, 0.2, x, 10.6, 10, 0.05)), lamp(0xffe2b0, 5), false));
    for (let i = 0; i < 6; i++) { const x = i % 2 ? 1 : -1, z = 4 + Math.floor(i / 2) * 11, b = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 6.4, 6, 14).translate(0, -3.2, 0), new THREE.MeshStandardMaterial({ color: 0xc94f86, roughness: 0.85, side: THREE.DoubleSide })); b.position.set(x * 7.6, y + 9, z - 22); sc.add(b, mesh(new THREE.CylinderGeometry(0.07, 0.09, 9.4, 8).translate(x * 7.6, y + 4.6, z - 22.05), dark)); this.flags.push(b); }
    const r = (i: number, k: number) => { const v = Math.sin(i * 91.7 + k * 37.3) * 43758.5; return v - Math.floor(v); };
    this.crowd = new Crowd(Array.from({ length: 520 }, (_, i) => { const sd = i % 2 ? 1 : -1, x = sd * (4.2 + Math.pow(r(i, 1), 1.4) * 26), z = -26 + r(i, 2) * 44; return { x, y, z, face: -sd * 1.35 + (r(i, 3) - 0.5) * 0.5, s: 1.5 + r(i, 4) * 0.4 }; }), figureGeometry(), new THREE.MeshStandardMaterial({ color: 0x7c5c44, roughness: 0.95 }), 0x2f8fff); sc.add(this.crowd.group);
  }
  enter(milk: ReturnType<typeof actor>) { const c = this.s.cat; this.scene.add(c.root, milk.root, milk.tail, this.s.dust.points); this.s.dust.ground = this.field.height; this.s.dust.clear(); this.s.renderer.toneMappingExposure = 0.84; setFurRim(1); }
  update(dt: number, t: number, st: number, rig: Rig, milk: ReturnType<typeof actor>) {
    const { cat, dust, sound } = this.s, y = this.y, z = -22 + st * 1.5, ramp = (q: number) => y + clamp((-11.6 - q) * 0.2, 0, 4.4);
    cat.root.position.set(-0.75, ramp(z), z); milk.root.position.set(0.8, ramp(z - 0.6), z - 0.6); cat.root.rotation.set(0, 0, 0); milk.root.rotation.set(0, 0, 0);
    cat.update({ mode: 'idle', speed: 1.5, time: t, dt, lookAt: V(st < 5 ? 0 : 6, y + 1.6, z + 6) }); milk.update({ mode: 'idle', speed: 1.5, time: t + 1, dt, lookAt: V(-7, y + 1.4, z + 5) }); milk.updateScarf(dt, t);
    this.crowd.update(t, 0.12); this.flags.forEach((f, i) => { const p = f.geometry.attributes.position; for (let k = 0; k < p.count; k++) p.setZ(k, Math.sin(p.getY(k) * 0.9 + t * 3.4 + i) * -p.getY(k) * 0.09); p.needsUpdate = true; f.geometry.computeVertexNormals(); });
    for (let k = 0; k < 2; k++) if (Math.random() < dt * 40) dust.emit({ x: (Math.random() - 0.5) * 50 - 20, y: y + Math.random() * 3, z: (Math.random() - 0.5) * 50, vx: 9, vy: 0.4, vz: 1, size: 1.6 + Math.random() * 2, life: 2.6, alpha: 0.09, grow: 2 });
    sound.scene(0, 0.35); this.sky.uniforms.uTime.value = t; this.field.step(dt, t); aimSun(this.sun, V(0, y, -10));
    rig.aim(V(2.6 - st * 0.1, y + 1.3 + st * 0.05, -3.2 + st * 0.95), V(-0.2, y + 5.2 - st * 0.2, -30), 50, dt, 99, t);
  }
  dispose(keep: THREE.Object3D[]) { this.s.sound.scene(0, 0); this.field.dispose(); freeScene(this.scene, keep); }
}

const FAR = SEEK.far;
export class SeekChapter implements Chapter {
  private room = new THREE.Scene(); scene = this.room; private sim = createSeek((Math.random() * 1e9) | 0); private rig: Rig; private milk = actor(MILK); private land: Landing | null = null; private seeker = new Seeker();
  private carton = new THREE.Group(); private table = new THREE.Group(); private bowl = new THREE.Group(); private slab: THREE.Mesh; private hole: THREE.Mesh; private spy = new THREE.Group(); private day: THREE.SpotLight; private moon: THREE.SpotLight; private door = new THREE.PointLight(0xffb27a, 0, 12, 1.5); private leaf: THREE.Mesh; private hemi = new THREE.HemisphereLight(0x8fa0c0, 0x3a2a20, 0.6); private slits: THREE.MeshStandardMaterial; private shafts: THREE.Mesh[] = [];
  private at = ''; private look = V(0, 0, 1); private pull = 0; private crushed = 0; private bt = 0; private jab = 0; private milkZ = 0;
  get result() { return this.sim.result; } get cause() { return this.sim.cause; }

  constructor(private s: Stage) {
    const sc = this.room; this.rig = new Rig(s.cam); sc.background = new THREE.Color(0x060505); sc.fog = new THREE.FogExp2(0x0c0a0c, 0.028); sc.environment = s.env; sc.environmentIntensity = 0.16;
    const stone = new THREE.MeshStandardMaterial({ color: 0x8a7462, roughness: 0.86 }), trim = new THREE.MeshStandardMaterial({ color: 0x5d4b3f, roughness: 0.8 }), dark = new THREE.MeshStandardMaterial({ color: 0x2a221e, roughness: 0.7 });
    sc.add(mesh(new THREE.PlaneGeometry(40, 40).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x6d5a4b, roughness: 0.5, metalness: 0.08 })));
    // 두꺼운 돌벽. 벽마다 모래 물결을 새겼다
    const wall: THREE.BufferGeometry[] = [box(16, 9, 0.8, 0, 4.5, 8.6, 0.05), box(16, 9, 0.8, 0, 4.5, -5.4, 0.05), box(0.8, 9, 5.6, -5.6, 4.5, 6.2, 0.05), box(0.8, 9, 6.4, -5.6, 4.5, -2.6, 0.05), box(0.8, 5.6, 2.8, -5.6, 6.2, 2.0, 0.05), box(0.8, 9, 15, 5.6, 4.5, 1.6, 0.05), box(12, 0.6, 15, 0, 8.6, 1.6, 0.05)], cut: THREE.BufferGeometry[] = [];
    for (let k = 0; k < 9; k++) { const pts = Array.from({ length: 13 }, (_, i) => V(-5.2 + i * 0.87, 5.0 + k * 0.33 + Math.sin(i * 0.8 + k * 0.55) * 0.24, 8.17)); cut.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 60, 0.045, 6)); }
    for (const x of [-5.15, 5.15]) for (let i = 0; i < 5; i++) if (x > 0 || Math.abs(-3.6 + i * 2.8 - 2) > 1.3) cut.push(box(0.35, 8.6, 0.5, x, 4.3, -3.6 + i * 2.8, 0.04));
    sc.add(mesh(wall, stone), mesh(cut, trim));
    this.slits = lamp(0xffd9a0, 5); sc.add(mesh([0, 1, 2, 3].map((i) => box(0.06, 0.3, 1.7, 5.17, 5.6 - i * 0.62, 1.4, 0.02)), this.slits, false));
    // 침대: 머리맡 돌판 한가운데의 틈에서 사냥 기계가 나온다
    const cloth = new THREE.MeshStandardMaterial({ color: 0xb9718f, roughness: 0.95 }), sheet = new THREE.MeshStandardMaterial({ color: 0xd9cbb8, roughness: 0.95 });
    sc.add(mesh([box(3.6, 0.45, 2.4, 0, 0.23, 7.0, 0.08), box(4.4, 2.7, 0.35, 0, 1.35, 8.1, 0.06)], dark), mesh([box(3.3, 0.36, 2.2, 0, 0.6, 7.0, 0.16)], sheet), mesh([box(3.36, 0.2, 1.3, 0, 0.74, 6.55, 0.1)], cloth), mesh([-0.8, 0.8].map((x) => box(1.1, 0.26, 0.5, x, 0.88, 7.75, 0.12)), sheet));
    for (let i = 0; i < 5; i++) sc.add(mesh(new THREE.TorusGeometry(0.34 + i * 0.13, 0.02, 6, 48, Math.PI).translate(0, 1.5, 7.92), trim));
    const hole = this.hole = mesh(box(0.62, 0.62, 0.05, 0, 0, 0, 0.02), new THREE.MeshBasicMaterial({ color: 0x020202 }), false); this.slab = mesh(box(0.62, 0.62, 0.08, 0, 1.75, 7.9, 0.03), trim); hole.position.set(0, 1.75, 7.94); sc.add(hole, this.slab);
    this.spy.add(mesh(cucumberGeometry(), new THREE.MeshStandardMaterial({ color: 0x4f8f3e, roughness: 0.5 })), mesh([-1, 1].map((k) => new THREE.SphereGeometry(0.026, 10, 8).translate(k * 0.07, 0.82, -0.19)), lamp(0xffe08a, 3), false)); this.spy.position.set(0, 1.02, 7.8); this.spy.scale.setScalar(0.92); this.spy.visible = false; sc.add(this.spy);
    // 상자. 고양이는 침대를 두고 여기서 잔다
    const card = new THREE.MeshStandardMaterial({ color: 0xb98a56, roughness: 0.95, side: THREE.DoubleSide }), c = this.carton; c.add(mesh([box(1.15, 0.03, 1.5, 0, 0.02, 0, 0.01), box(1.15, 0.36, 0.03, 0, 0.18, 0.75, 0.01), box(1.15, 0.36, 0.03, 0, 0.18, -0.75, 0.01), box(0.03, 0.36, 1.5, -0.57, 0.18, 0, 0.01), box(0.03, 0.36, 1.5, 0.57, 0.18, 0, 0.01), box(0.03, 0.4, 1.4, 0, 0, 0, 0.01).rotateZ(1.1).translate(-0.74, 0.3, 0), box(0.03, 0.4, 1.4, 0, 0, 0, 0.01).rotateZ(-1.1).translate(0.74, 0.3, 0)], card)); sc.add(c);
    // 아침 식탁
    const wood = new THREE.MeshStandardMaterial({ color: 0x4a3224, roughness: 0.5 }), T = this.table; T.add(mesh([box(1.9, 0.1, 1.0, 0, 0.5, 0, 0.04), ...[-0.8, 0.8].flatMap((x) => [-0.36, 0.36].map((z) => box(0.1, 0.5, 0.1, x, 0.25, z, 0.02)))], wood), mesh([-0.62, 0.62].map((x) => new THREE.CylinderGeometry(0.17, 0.13, 0.04, 28).translate(x, 0.57, 0.2)), metal(0xd8d2c8, 0.4, 0.3)));
    this.bowl.add(mesh(new THREE.LatheGeometry([[0, 0], [0.1, 0], [0.17, 0.07], [0.18, 0.12], [0.165, 0.12], [0.15, 0.07], [0, 0.03]].map(([x, y]) => new THREE.Vector2(x, y)), 36), metal(0xc9ccd2, 0.25, 0.9)), mesh(new THREE.CircleGeometry(0.16, 32).rotateX(-Math.PI / 2).translate(0, 0.1, 0), new THREE.MeshStandardMaterial({ color: 0x2f4f60, roughness: 0.04, metalness: 0.4 }), false)); T.add(this.bowl); sc.add(T);
    // 문: 우유가 들어오면 복도의 빛이 쏟아진다
    this.leaf = mesh(box(0.2, 3.5, 2.8, 0, 1.75, 0, 0.04), dark); this.leaf.position.set(-5.4, 0, 2.0); this.door.position.set(-6.6, 1.9, 2.0); sc.add(this.leaf, this.door);
    this.day = new THREE.SpotLight(0xffd2a0, 760, 30, 0.5, 0.7, 1.7); this.day.position.set(8, 7.6, 1.4); this.day.target.position.set(-0.6, 0, 1.0); this.moon = new THREE.SpotLight(0x9dbcff, 230, 30, 0.55, 0.8, 1.7); this.moon.position.set(4.6, 7.8, -2.6); this.moon.target.position.set(-0.4, 0, 2.8);
    for (const l of [this.day, this.moon]) { l.castShadow = true; l.shadow.mapSize.set(2048, 2048); l.shadow.bias = -0.0005; l.shadow.normalBias = 0.02; sc.add(l, l.target); }
    sc.add(this.hemi); for (const [x, z] of [[2.4, 1.0], [2.0, 2.2]]) { const f = lightShaft(0.25, 0.9, 7, 0xffd2a0, 0.05); f.position.set(x - 2.6, 0, z); f.rotation.z = -0.72; sc.add(f); this.shafts.push(f); }
    this.seeker.addTo(sc); this.seeker.group.scale.setScalar(1.25);
    const m = s.cat; m.setSuit(false); m.setScarf(false); m.setBlue(0); m.setVisible(true); m.root.scale.setScalar(1.3); const h = this.milk; h.setSuit(true, 0); h.setScarf(true); h.wag = 0.4; h.root.visible = true; h.root.scale.setScalar(1.5);
    this.enterRoom();
  }
  private enterRoom() { const { cat, dust, renderer } = this.s; this.scene = this.room; this.room.add(cat.root, this.milk.root, this.milk.tail, dust.points); dust.ground = () => 0; dust.clear(); renderer.toneMappingExposure = 0.95; setFurRim(0.4); this.s.sound.scene(0, 0); }

  win() { skipSeek(this.sim); this.milkZ = 1; }
  update(dt: number, t: number, i: StoryInput, phase: Phase, _pt: number, shot: string, st: number): Readout {
    const { cat, dust, sound, score, grade } = this.s, q = this.sim, h = this.milk, r = this.rig, key = phase === 'play' ? (q.phase === 'catch' ? 'grab' : 'play') : phase + shot, first = key !== this.at; this.at = key; r.shot(key);
    if (phase === 'intro' && shot === 'arrive') { if (first) { this.land ??= new Landing(this.s); this.land.enter(h); this.scene = this.land.scene; score.play('arrival'); } this.land!.update(dt, t, st, r, h); return {}; }
    if (this.scene !== this.room) this.enterRoom();
    const night = phase !== 'intro' || ['box', 'slit', 'dot'].includes(shot); score.play(night ? 'hush' : 'desert');
    this.day.visible = !night; this.moon.visible = night; this.hemi.intensity = night ? 0.42 : 2.2; this.slits.emissive.set(night ? 0x86a8ff : 0xffd9a0); this.slits.emissiveIntensity = night ? 1.4 : 6; this.table.visible = !night; this.carton.visible = night; for (const f of this.shafts) f.visible = !night;
    if (Math.random() < dt * 9) dust.emit({ x: (Math.random() - 0.5) * 5, y: Math.random() * 3.4, z: Math.random() * 6 - 1, vx: 0.03, vy: -0.03, size: 0.013, life: 5, alpha: 0.5, color: night ? 0xaec4e8 : 0xffd9a0, glow: 1 });
    if (!night) return this.breakfast(dt, t, shot, st, first);

    if (phase === 'play') {
      stepSeek(q, { go: i.ay > 0, voice: i.voice, grab: i.hold }, dt);
      for (const e of q.events.splice(0)) {
        if (e === 'turn') sound.tone(1240, 0.12, 0.22, 0, 'triangle'); if (e === 'stare') { sound.hit('bandpass', 2600, 8, 0.2, 0.01, 0.3); this.look.set((Math.random() - 0.5) * 0.6, 0, 0); }
        if (e === 'seen') { this.s.talk.say('seen'); sound.alert(); r.shake = 0.08; } if (e === 'half') this.s.talk.say('half');
        if (e === 'milk') { this.s.talk.say('milk'); sound.hit('lowpass', 420, 1, 0.5, 0.05, 0.6); sound.alert(); this.milkZ = 0; }
        if (e === 'stay') { this.s.talk.clear(); this.s.talk.say('stay'); sound.voice(); cat.meow(); grade.uWarp.value = 1; r.shake = 0.3; }
        if (e === 'slip') { sound.swipe(); this.jab = 1; r.shake = 0.1; } if (e === 'won') { this.jab = 1; this.crushed = 0.001; sound.swipe(); sound.boom(0.8, 70, 0.4); sound.win(); r.shake = 0.3; for (let k = 0; k < 40; k++) dust.emit({ x: this.seeker.group.position.x, y: 0.75, z: this.seeker.group.position.z, vx: (Math.random() - 0.5) * 4, vy: Math.random() * 3, vz: (Math.random() - 0.5) * 4, size: 0.03, life: 0.8, alpha: 1, color: 0xff8a3a, glow: 1, g: -7 }); }
        if (e === 'lost') { sound.hiss(); sound.lose(); }
      }
      if (q.phase === 'stalk') score.tension(q.alert / 100); if ((this.bt -= dt) < 0) { this.bt = lerp(1.1, 0.45, q.alert / 100); sound.boom(0.14 + q.alert / 300, 44, 0.24); }
    }
    grade.uDanger.value += ((phase === 'play' ? clamp(q.alert / 90, 0, 1) : 0) - grade.uDanger.value) * (1 - Math.exp(-dt * 6));
    this.jab = Math.max(0, this.jab - dt * 2.6); if (this.crushed) this.crushed += dt;

    // 사냥 기계가 있는 자리와 보는 곳
    const cz = phase === 'intro' ? -0.35 : FAR - q.d, g = this.seeker.group, out = phase === 'intro' ? (shot === 'slit' ? smoothstep(0.9, 3.0, st) : shot === 'dot' ? 1 : 0) : 1, me = V(0, 0, cz), k = 1 - Math.exp(-dt * 7);
    this.slab.position.x = phase === 'intro' && shot === 'box' ? 0 : phase === 'intro' && shot === 'slit' ? -0.7 * smoothstep(0.2, 1.4, st) : -0.7; this.slab.position.z = 7.9 + (this.slab.position.x < -0.02 ? 0.02 : 0);
    const hover = V(Math.sin(t * 0.7) * 0.18, 1.18 + Math.sin(t * 1.9) * 0.05, FAR + Math.sin(t * 0.5) * 0.1), goal = V(0, 0, 0), up = V(0, 1, 0); let power = 0.8, rate = k;
    if (phase === 'intro') { g.position.lerpVectors(V(0, 1.75, 8.1), shot === 'dot' ? V(0, 1.2, FAR) : V(0.1, 1.55, 6.6), out); const w = shot === 'dot' ? smoothstep(0.2, 2.4, st) : 0; if (shot === 'dot' && w > 0.45) { goal.set(Math.sin(t * 1.7) * 0.36, 0.2 + Math.sin(t * 2.9) * 0.1, 0.31); up.set(0, 0, 1); } else goal.set(Math.sin(t * 1.7) * lerp(1.4, 0.5, w), 0, lerp(3.6, 0.6, w)); rate = 1; power = out; }
    else if (phase === 'play' && !q.result) {
      if (q.phase === 'stalk') {
        g.position.lerp(hover, k); const dance = V(0.85 + this.look.x + Math.sin(t * 2.9) * 0.36 + Math.sin(t * 7.3) * 0.08, 0, Math.min(5.5, cz + 1.7 + Math.sin(t * 2.1) * 0.25)), side = V(3.4 * Math.sin(t * 0.9 + 1), 0.02, FAR - 0.6 + Math.cos(t * 0.9) * 1.2), w = q.eye === 'stare' ? 1 : q.eye === 'turn' ? smoothstep(0, SEEK.warn, q.et) : 1 - smoothstep(0, 0.5, q.et);
        goal.lerpVectors(side, dance, w); rate = 1 - Math.exp(-dt * 14); power = 0.35 + 0.65 * w;
      } else if (q.phase === 'friend') { g.position.lerp(V(-0.35, 1.15, FAR - 0.25), k * 0.6); goal.copy(h.root.position).add(V(0.5, 0.85, 0)); up.set(1, 0.3, 0).normalize(); power = 1; }
      else { g.position.lerp(V(lerp(-0.85, 0.85, q.p), 0.98, cz + 0.98), 1 - Math.exp(-dt * 16)); goal.set(lerp(-2.6, 2.4, q.p), 0, FAR + 0.3); power = 0.7; }
    }
    if (q.result === 'won') { g.position.lerp(V(0.14, 0.075, cz + 0.62), 1 - Math.exp(-dt * 12)); power = Math.max(0, 1 - this.crushed * 1.4) * (Math.sin(t * 40) > 0 ? 1 : 0.2); goal.set(0.5, 0.02, cz + 1.4); }
    if (q.result === 'lost') { const v = q.cause === 'milk' ? h.root.position.clone().add(V(0.4, 0.8, 0)) : V(0, 0.75, cz + 0.45); g.position.lerp(v, 1 - Math.exp(-dt * 9)); goal.copy(v).add(V(0, -0.3, -0.4)); power = 1; }
    g.visible = out > 0.01 && !(phase === 'outro' && shot !== 'caught'); this.seeker.aim(goal, up, t, power, rate); if (g.visible && phase !== 'outro') sound.update(0, 0, false);

    // 우유: 문을 열고 들어오다가, 목소리를 듣고 그 자리에 멈춘다
    const came = phase === 'outro' || (phase === 'play' && q.phase !== 'stalk'), walkIn = phase === 'play' && q.phase === 'friend' && !q.result; if (walkIn) this.milkZ = Math.min(1, this.milkZ + dt / 6.5);
    h.root.visible = came; h.setScarf(came); this.leaf.position.z = 2.0 + (came ? 2.7 : 0); this.door.intensity += ((came ? 17 : 0) - this.door.intensity) * k;
    if (came) {
      const still = phase === 'play' && q.phase === 'catch' && !q.result;
      if (phase === 'outro' && shot === 'guard') { h.root.position.set(-4.4, 0, 2.3); h.root.rotation.set(0, 1.02, 0); }
      else if (phase === 'outro') { h.root.position.set(-1.75, 0, 4.75); h.root.rotation.set(0, 1.95, 0); }
      else { h.root.position.set(lerp(-5.6, -2.1, smoothstep(0, 1, this.milkZ)), 0, lerp(2.0, 3.6, this.milkZ)); h.root.rotation.set(0, Math.PI / 2 - 0.4 * this.milkZ, 0); }
      h.wag = still ? 0 : phase === 'outro' && shot === 'guard' ? 0.7 : 0.35;
      h.update({ mode: 'idle', speed: walkIn ? 1.1 : 0, time: still ? 3.1 : t, dt, lookAt: still ? V(3, 0.9, 5) : phase === 'outro' && shot === 'wall' ? V(0, 1.6, 8) : cat.headWorld(V(0, 0, 0)) }); h.updateScarf(dt, t);
    } else h.tail.visible = false;

    // 매니: 상자에서 나와, 붉은 점을 참으며 다가간다. 참는 동안 엉덩이가 들썩인다
    const itch = phase === 'play' && q.phase === 'stalk' && q.eye === 'stare' ? 1 : 0; this.pull += (itch - this.pull) * k;
    if (phase === 'outro' && shot === 'guard') { cat.root.position.set(-2.35, 0, 3.58); cat.root.rotation.set(0, -2.12, 0); } else { cat.root.position.copy(me); cat.root.position.x = Math.sin(t * 21) * 0.012 * this.pull; cat.root.rotation.set(0, Math.sin(t * 21) * 0.02 * this.pull, 0); }
    this.carton.position.set(0, 0, -0.45); cat.arch = 0.35 * this.pull; const pin = q.result === 'won' ? smoothstep(0, 0.25, this.crushed) : Math.sin(Math.min(1, this.jab) * Math.PI); cat.reach = phase === 'outro' && shot !== 'caught' ? 0 : pin * (q.result === 'won' ? 0.55 : 1); 
    const eyes = phase === 'outro' ? (shot === 'guard' || shot === 'caught' ? h.headWorld(V(0, 0, 0)) : V(0, 1.6, 8)) : phase === 'intro' && shot !== 'dot' ? undefined : q.phase === 'friend' ? h.headWorld(V(0, 0, 0)) : q.phase === 'catch' ? g.position : this.seeker.dot.position;
    cat.update({ mode: phase === 'intro' && !(shot === 'dot' && st > 1) ? 'loaf' : phase === 'play' && q.v > 0.05 ? 'sneak' : 'idle', speed: q.v * 1.8 * (phase === 'play' ? 1 : 0), flop: q.result === 'lost' && q.cause === '', time: t, dt, lookAt: eyes, sleepy: phase === 'intro' && (shot === 'box' || shot === 'slit') });
    this.spy.visible = phase === 'outro'; if (this.spy.visible) { this.hole.scale.y = 2.3; this.hole.position.y = 1.6; this.slab.visible = false; this.spy.rotation.z = Math.sin(t * 2.1) * 0.04; }

    // 카메라
    if (phase === 'intro') {
      if (shot === 'box') r.aim(V(2.3 - st * 0.05, 1.5, 1.9), V(-0.1, 0.35, -0.5), 38, dt, 99, t);
      else if (shot === 'slit') r.aim(V(-0.75, 0.75 + st * 0.02, -1.5), V(0.05, 1.45, 7.5), 30 - st * 0.6, dt, 99, t);
      else r.aim(V(1.25, 0.85, 3.2 - st * 0.03), V(0.02, 0.68, -0.1), 39, dt, 99, t);
    } else if (phase === 'play') {
      const f = q.phase === 'stalk' ? 0 : 1; if (q.phase === 'catch') r.aim(V(0.95, 1.3, cz + 3.0), V(-0.42, 0.98, cz), 44, dt, 5, t); else r.aim(V(lerp(0.55, 1.3, f), lerp(1.85, 1.5, f), cz - lerp(2.4, 2.0, f)), q.phase === 'friend' ? V(-1.3, 0.8, FAR - 0.6) : V(0.3 - 0.42 * f, 0.72, cz + 2.0), q.phase === 'friend' ? 50 : 44, dt, 5, t);
    } else if (shot === 'caught') r.aim(V(3.0 - st * 0.03, 1.4, cz + 1.7), V(-0.75, 0.62, cz - 0.1), 42, dt, 99, t);
    else if (shot === 'wall') r.aim(V(0.8 - st * 0.03, 1.75, 4.3 + st * 0.08), V(0, 1.6, 8), 33, dt, 99, t);
    else r.aim(V(-1.3, 1.15, -0.4 + st * 0.02), V(-3.35, 0.72, 2.95), 40, dt, 99, t);
    if (phase !== 'play') return {};
    if (q.phase === 'friend') return { goal: '우유가 위험합니다', cue: '<kbd>Q</kbd> 목소리로 우유 멈추기', hot: true, gauges: [{ label: '붉은 눈', value: q.t / SEEK.voice, hot: true }] };
    if (q.phase === 'catch') return { goal: '붉은 눈 붙잡기', cue: q.p > SEEK.lo && q.p < SEEK.hi ? '<kbd>E</kbd> 지금!' : '앞에 올 때 <kbd>E</kbd>', hot: q.p > SEEK.lo && q.p < SEEK.hi, gauges: [{ label: '붉은 눈', value: q.p, zone: [SEEK.lo, SEEK.hi], wide: true }] };
    return { goal: `붉은 눈까지 ${Math.max(0, q.d - SEEK.near).toFixed(1)}m`, cue: q.eye === 'away' ? '<kbd>W</kbd> 다가가기' : '멈추기!', hot: q.eye !== 'away', gauges: [{ label: '들킴', value: q.alert / 100, hot: q.alert > 50 }] };
  }

  /** 아침 식탁의 목소리 연습 */
  private breakfast(dt: number, t: number, shot: string, st: number, first: boolean): Readout {
    const { cat, sound, grade } = this.s, h = this.milk, v = shot === 'voice', r = this.rig; if (v) this.pull = 1; const done = this.pull;
    if (first) { this.seeker.group.visible = this.seeker.dot.visible = false; this.seeker.aim(V(0, 0, 0), V(0, 1, 0), t, 0, 1); this.spy.visible = false; this.table.position.set(0, 0, 1.5); }
    if (v && first) { sound.voice(); cat.meow(); grade.uWarp.value = 1; r.shake = 0.12; }
    const push = v ? smoothstep(0.5, 1.6, st) : done; this.bowl.position.set(lerp(0.52, -0.5, push), 0.56, 0.02);
    h.root.visible = true; h.setScarf(true); h.root.position.set(1.42, 0, 1.5); h.root.rotation.set(0, -Math.PI / 2, 0); cat.root.position.set(-1.42, 0, 1.5); cat.root.rotation.set(0, Math.PI / 2, 0);
    h.reach = v ? smoothstep(0.35, 0.9, st) * (1 - smoothstep(1.8, 2.6, st)) : 0; h.wag = v ? 0 : 0.5; cat.reach = 0;
    cat.update({ mode: 'idle', speed: 0, time: t, dt, lookAt: h.headWorld(V(0, 0, 0)) }); h.update({ mode: 'idle', speed: 0, time: t + 2, dt, lookAt: v && st > 1.4 ? this.bowl.getWorldPosition(V(0, 0, 0)) : cat.headWorld(V(0, 0, 0)) }); h.updateScarf(dt, t);
    if (v) r.aim(V(-0.5, 1.2, 4.1 - st * 0.03), V(0.5, 0.95, 1.5), 41, dt, 99, t); else if (shot === 'table') r.aim(V(0.25 - st * 0.03, 1.4, 5.0), V(0.02, 0.84, 1.4), 40, dt, 99, t);
    return {};
  }
  dispose() { setFurRim(1); const c = this.s.cat, keep = [c.root, this.milk.root, this.milk.tail, this.s.dust.points]; c.reach = c.arch = 0; this.milk.reach = 0; this.s.grade.uDanger.value = this.s.grade.uWarp.value = 0; this.land?.dispose(keep); freeScene(this.room, keep); this.milk.setScarf(false); }
}
