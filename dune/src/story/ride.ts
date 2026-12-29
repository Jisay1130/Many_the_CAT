// 5장. 벌레 타기
import * as THREE from 'three';
import { JJABDAM, TABBY, actor } from '../cat';
import { SUN_DIR, aimSun, catnipPlant, createSky, createSun, rockGeo } from '../world';
import { clamp, lerp, smoothstep } from '../terrain';
import { DuneField } from './field';
import { Giant } from './giant';
import { RIDE, createRide, stepRide, skipRide } from './rules';
import { Crowd, Thumper, figureGeometry, box, merge, mesh, metal } from './props';
import { Rig, V, freeScene, type Chapter, type Phase, type Readout, type Stage, type StoryInput } from './stage';

const R = 6.4, LEN = 185, LEAD = RIDE.lead, SIDE = R + 3.2;
/** 벌레 머리가 지나온 길. 몸통은 이 길을 따라온다 */
class Trail {
  private p: { x: number; y: number; z: number; l: number }[] = [];
  push(x: number, y: number, z: number) {
    const e = this.p[this.p.length - 1]; if (!e) { this.p.push({ x, y, z, l: 0 }); return; }
    const d = Math.hypot(x - e.x, z - e.z); if (d < 0.8) return;
    if (d > 60) { this.p = [{ x, y, z, l: 0 }]; return; }
    this.p.push({ x, y, z, l: e.l + d }); if (this.p.length > 600) this.p.splice(0, 200);
  }
  at(head: THREE.Vector3, s: number, out: THREE.Vector3) {
    const p = this.p, e = p[p.length - 1], lead = Math.hypot(head.x - e.x, head.z - e.z);
    if (s <= lead) { const k = lead ? s / lead : 0; return out.set(lerp(head.x, e.x, k), lerp(head.y, e.y, k), lerp(head.z, e.z, k)); }
    const l = e.l - (s - lead); let lo = 0, hi = p.length - 1;
    if (l <= p[0].l) return out.set(p[0].x, p[0].y, p[0].z + (p[0].l - l));
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (p[m].l < l) lo = m; else hi = m; }
    const a = p[lo], b = p[hi], k = (l - a.l) / (b.l - a.l); return out.set(lerp(a.x, b.x, k), lerp(a.y, b.y, k), lerp(a.z, b.z, k));
  }
}

export class RideChapter implements Chapter {
  scene = new THREE.Scene(); cause = '';
  private sim = createRide((Math.random() * 1e9) | 0); private rig: Rig; private field = new DuneField(); private sky = createSky(); private sun = createSun(); private hemi = new THREE.HemisphereLight(0x9fb4dc, 0xc98a5a, 0.75);
  private worm = new Giant(R, LEN); private trail = new Trail(); private head = V(0, 0, 0); private base = 0; private mate: { g: Giant; tr: Trail; h: THREE.Vector3; x: number; lag: number; crew: Crowd }[] = [];
  private pals = [actor(TABBY), actor(JJABDAM)]; private rocks: THREE.Mesh[] = []; private nips: THREE.Group[] = []; private thumper = new Thumper(); private beat = 0; private jump = 0; private from = V(0, 0, 0); private bolt = 0; private boltAt = 4; private seg = V(0, 0, 0); private seg2 = V(0, 0, 0); private hooks: THREE.Group; private ate = false; private after = 0; private fall = 0; private slip = 0; private wall: THREE.Mesh[] = []; private wallZ = 0; private light = new THREE.DirectionalLight(0xffc9a0, 1.1);
  private zap = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ fog: false, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  get result() { return this.sim.result; }

  constructor(private s: Stage) {
    const sc = this.scene, H = this.field.height; this.rig = new Rig(s.cam); s.renderer.toneMappingExposure = 0.86;
    sc.fog = new THREE.FogExp2(0xdc9a68, 0.0036); sc.environment = s.env; sc.environmentIntensity = 0.62;
    const q = this.sun.shadow.camera; q.left = q.bottom = -46; q.right = q.top = 46; q.far = 240; q.updateProjectionMatrix(); this.sun.shadow.normalBias = 0.18;
    sc.add(this.sky.mesh, this.sun, this.sun.target, this.hemi, this.light, this.light.target, this.field.group, this.worm.group, this.zap);
    this.zap.visible = false; this.zap.frustumCulled = false;
    this.field.fill(0, 0);
    // 진행 방향은 -z (해를 마주 본다). 규칙의 (d, x)는 세계의 (x, -d - base)
    const rockMat = new THREE.MeshStandardMaterial({ color: 0x86664e, roughness: 0.96, flatShading: true, envMapIntensity: 0.5 }), geos = [0, 1, 2].map((k) => rockGeo(k + 3, 9));
    this.base = LEAD;
    this.sim.rocks.forEach((k, n) => { const m = new THREE.Mesh(geos[n % 3], rockMat); m.scale.set(k.r * 1.25, k.r * 2.6, k.r * 1.25); m.rotation.y = n * 2.1; m.castShadow = m.receiveShadow = true; sc.add(m); this.rocks.push(m); });
    this.sim.nips.forEach((_, n) => { const p = catnipPlant(n); p.scale.setScalar(4.6); sc.add(p); this.nips.push(p); });
    this.layout();
    this.thumper.group.position.set(-1.5, H(-1.5, 46) + 0.1, 46); this.thumper.group.scale.setScalar(1.5); sc.add(this.thumper.group);
    for (const [x, lag] of [[-72, 34], [80, 4]]) { const g = new Giant(R * 0.94, 130, 22, 4); g.group.visible = false; sc.add(g.group); const crew = new Crowd((lag > 10 ? [0] : [-0.6, 0.6]).map((o) => ({ x: o, y: 0, z: o, face: Math.PI, s: 1.9 })), figureGeometry(), new THREE.MeshStandardMaterial({ color: 0x5a3f2e, roughness: 0.9 }), 0x2f8fff); sc.add(crew.group); crew.group.visible = false; this.mate.push({ g, tr: new Trail(), h: V(x, 0, 0), x, lag, crew }); }
    // 투기장을 둘러싼 성벽. 결말에서 벌레들이 부수고 넘는다
    const slab = new THREE.MeshStandardMaterial({ color: 0x3a3230, roughness: 0.9 });
    for (let i = -18; i <= 18; i++) { const w = mesh([box(15.6, 30, 9, 0, 6, 0, 0.3), box(3, 34, 12, -7.6, 7, 0, 0.3), box(15.6, 3, 12, 0, 20.5, 0, 0.3)], slab); w.position.x = i * 15.4; w.visible = false; sc.add(w); this.wall.push(w); }
    this.hooks = this.buildHooks(); this.hooks.visible = false; sc.add(this.hooks);
    const c = s.cat; c.setSuit(true, 0); c.setScarf(true, true); c.setBlue(0.7); c.setVisible(true); c.root.scale.setScalar(1.45); c.root.rotation.set(0, 0, 0);
    this.pals.forEach((q, k) => { const x = SIDE + 9 + k * 1.5, z = -1 + k * 0.7; q.setSuit(true, 1 - k); q.setScarf(false); q.root.visible = true; q.root.scale.setScalar(1.5 - k * 0.1); q.root.position.set(x, H(x, z), z); q.root.rotation.set(0, -1.1, 0); sc.add(q.root); });
    sc.add(c.root, c.tail, s.dust.points); s.dust.ground = H; s.dust.clear(); s.score.play('summon');
    this.wormPath(0, 0);
  }
  private layout() { const H = this.field.height; this.sim.rocks.forEach((k, n) => { const z = -k.d - this.base; this.rocks[n].position.set(k.x, H(k.x, z) + k.r * 0.5, z); }); this.sim.nips.forEach((k, n) => { const z = -k.d - this.base; this.nips[n].position.set(k.x, H(k.x, z), z); }); }
  /** 등에 거는 갈고리 두 개와 줄 */
  private buildHooks() {
    const g = new THREE.Group(), m = metal(0x3a342d, 0.4, 0.8), rope = new THREE.MeshStandardMaterial({ color: 0xc9a878, roughness: 0.9 });
    for (const x of [-1, 1]) {
      g.add(mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(x * 0.22, 0.62, 0.5), V(x * 0.7, 0.72, 1.7), V(x * 1.25, 0.3, 3.0)]), 20, 0.022, 6), rope));
      g.add(mesh([new THREE.CylinderGeometry(0.035, 0.035, 1.3, 8).rotateX(1.1).translate(x * 1.25, 0.42, 3.2), new THREE.TorusGeometry(0.26, 0.04, 8, 20, Math.PI * 1.2).rotateY(Math.PI / 2).translate(x * 1.25, 0.0, 3.75)], m));
    }
    return g;
  }
  /** 성벽을 앞에 세우고, 벌레 머리가 닿으면 가운데를 무너뜨린다 */
  private breakWall(D: number, shot: string, st: number, dt: number) {
    const { sound, dust, cat } = this.s, H = this.field.height;
    if (!this.wallZ) { this.wallZ = -D - 105; for (const w of this.wall) { w.visible = true; w.position.set(w.position.x + this.head.x, H(this.head.x, this.wallZ), this.wallZ); } }
    if (this.wall[18].visible && -D < this.wallZ + 14) {
      this.wall.forEach((w, i) => { if (Math.abs(i - 18) > 7) return; w.visible = false; for (let k = 0; k < 26; k++) dust.emit({ x: w.position.x + (Math.random() - 0.5) * 16, y: w.position.y + Math.random() * 22, z: this.wallZ, vx: (Math.random() - 0.5) * 16, vy: 4 + Math.random() * 16, vz: -14 - Math.random() * 20, size: 2 + Math.random() * 6, life: 2.4 + Math.random(), alpha: 0.5, g: -9, grow: 2.2, color: k % 3 ? 0x8a6a52 : 0x4a3c36 }); });
      sound.breach(); sound.boom(1.3, 36, 3); this.rig.shake = 1.3;
    }
    if (shot === 'call' && st < 0.05) { cat.meow(); sound.meow(); }
    if (shot === 'call' && st >= 2.2 && st - dt < 2.2) sound.bark(1); // 성벽 너머의 대답
  }
  /** 번개 한 줄기를 새로 그린다 */
  private fork() {
    const pts: THREE.Vector3[] = [], a = (Math.random() - 0.5) * 1.5, c = this.s.cat.root.position, x0 = c.x + Math.sin(a) * 230, z0 = c.z - Math.cos(a) * 230; let x = 0;
    for (let k = 0; k <= 14; k++) { pts.push(V(x0 + x, 150 - k * 11.5, z0)); x += (Math.random() - 0.5) * 17; }
    const limb = pts.slice(5, 11).map((p, k) => p.clone().add(V(k * 6 * (a > 0 ? 1 : -1), k * -1, 0)));
    this.zap.geometry.dispose(); this.zap.geometry = merge([[pts, 0.85], [limb, 0.4]].map(([p, r]) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p as THREE.Vector3[], false, 'catmullrom', 0), 40, r as number, 4)));
  }
  private strike(_dt: number) { this.zap.visible = this.bolt > 0.06; (this.zap.material as THREE.MeshBasicMaterial).color.setScalar(this.bolt * 9); }
  /** 머리 위치를 정하고 길을 기록한다. D는 출발점에서 나아간 거리 */
  private wormPath(D: number, x: number) {
    const H = this.field.height, z = -D, rise = this.sim.phase === 'ride' ? 1 : smoothstep(-105, -48, D);
    const avg = (H(x, z) + H(x, z - 7) + H(x, z + 7) + H(x - 5, z) + H(x + 5, z)) / 5, y = avg - 1.6 - (1 - rise) * 15 + Math.sin(D * 0.045) * 0.7;
    if (this.head.lengthSq() === 0) this.head.set(x, y, z); else this.head.set(x, this.head.y + (y - this.head.y) * 0.09, z);
    this.trail.push(this.head.x, this.head.y, this.head.z);
  }

  /** 벌레가 있던 자리에서 그대로 성벽 앞에 다다른 것으로 친다 */
  win() {
    const m = this.sim, on = m.phase === 'ride'; if (m.result) return; skipRide(m);
    // 아직 오르지 못했으면 벌레 몸이 놓일 길을 먼저 깐다
    if (!on) for (let D = Math.max(-this.head.z, -LEN), end = D + LEN + 60; D < end; D += 0.9) this.wormPath(D, 0);
    this.base = -this.head.z - m.d; this.after = 3; this.jump = 0; this.ate = true; this.thumper.group.visible = false;
    this.layout(); for (const o of [...this.rocks, ...this.nips]) o.visible = false;
    this.field.fill(0, this.head.z + LEAD - 60);
  }
  update(dt: number, t: number, i: StoryInput, phase: Phase, pt: number, shot: string, st: number): Readout {
    const m = this.sim, { cat, dust, sound, score } = this.s, H = this.field.height, was = m.phase;
    if (phase === 'play') stepRide(m, { steer: i.ax, brace: i.space, jump: i.tap }, dt);
    else if (phase === 'outro') { m.d += m.v * dt; m.x *= 1 - dt * 0.4; }
    for (const e of m.events.splice(0)) {
      if (e === 'mount') { this.s.talk.say('mount'); this.jump = 0.001; this.from.copy(cat.root.position); sound.meow(); sound.boom(1, 60, 1); score.play('ride'); }
      if (e === 'miss') { sound.swipe(); this.rig.shake = 0.2; }
      if (e === 'crash') { sound.breach(); this.rig.shake = 0.9; m.rocks.forEach((k, n) => { if (k.broken && this.rocks[n].visible) { this.rocks[n].visible = false; dust.burst(this.rocks[n].position.x, this.rocks[n].position.z, 1.5); } }); }
      if (e === 'gold') { sound.harvest(); m.nips.forEach((k, n) => { if (k.got && this.nips[n].visible) { this.nips[n].visible = false; const p = this.nips[n].position; for (let q = 0; q < 60; q++) dust.emit({ x: p.x + (Math.random() - 0.5) * 6, y: p.y + Math.random() * 6, z: p.z, vx: (Math.random() - 0.5) * 8, vy: 5 + Math.random() * 8, vz: -20 + Math.random() * 6, size: 0.25 + Math.random() * 0.3, life: 1.8, alpha: 1, color: 0xffb52e, glow: 1, g: -4 }); } }); this.s.grade.uSpice.value = 0.7; }
      if (e === 'warn') sound.alert(); if (e === 'held') sound.boom(0.7, 50, 0.6);
      if (e === 'slip') { this.slip = 1; this.rig.shake = 0.7; sound.hiss(); }
      if (e === 'won') sound.win(); if (e === 'lost') { sound.lose(); this.fall = 0.001; }
    }
    if (phase === 'play' && m.phase === 'ride') for (const [d, key] of [[620, 'mate'], [900, 'half'], [1190, 'all'], [1590, 'near']] as const) if (m.d > d && m.d < d + 60) this.s.talk.say(key);
    // 벌레가 다가와 옆을 지나고, 뛰어오른 다음에는 조종에 따라 달린다
    if (m.phase === 'wait') { const far = phase === 'intro' && shot === 'far', D = far ? -300 + st * 14 : LEAD - 1.15 * RIDE.v0 + (m.t - RIDE.wait) * RIDE.v0 * 1.5; this.wormPath(phase === 'intro' && !far ? -330 + pt : D, 0); this.after = 0; }
    else if (m.phase === 'mount') { if (was === 'wait') this.after = 0; this.after += dt; this.wormPath(LEAD + (this.after - 1.15) * RIDE.v0, 0); }
    else { if (was !== 'ride') { this.base = -this.head.z; this.layout(); this.after = 0; } this.after += dt; this.wormPath(this.base + m.d, m.x); }
    const D = -this.head.z;
    // 멀리서 모래를 넘실거리며 온다
    const surf = phase === 'intro' && shot === 'far'; this.worm.group.visible = D > -150 || surf;
    if (this.worm.group.visible) this.worm.pose((s, o) => { this.trail.at(this.head, s, o); o.y += surf ? 11.5 + Math.sin(s * 0.075 - t * 1.5) * 4.5 : Math.sin(s * 0.09 - t * 2.4) * 0.34; });
    const S = this.field.sand; S.uMound.value.set(this.head.x, this.head.z + (D < -100 ? 0 : 6), D < -60 ? 5 : 2.6, 2.9); S.uMoundDir.value.set(Math.sin(m.phase === 'ride' ? m.a : 0), -1).normalize();

    // 모래 물보라
    const riding = m.phase === 'ride', sp = riding ? 1 : 0.8;
    if (D > -330 && Math.random() < dt * 60) for (const sd of [-1, 1]) for (let k = 0; k < 2; k++) {
      const s = Math.random() * (riding ? 55 : 26); this.trail.at(this.head, s, this.seg); const x = this.seg.x + sd * (R * 0.92 + Math.random()), z = this.seg.z;
      dust.emit({ x, y: H(x, z) + 0.6, z, vx: sd * (4 + Math.random() * 7), vy: 3 + Math.random() * 7 * sp, vz: -8 * sp, size: 1.3 + Math.random() * 2.4, life: 1.5 + Math.random(), alpha: 0.24, g: -7, grow: 2.8 });
    }
    // 쿵쿵이
    if (!this.ate) {
      if ((this.beat -= dt) < 0) { this.beat = 1.15; this.thumper.thump(); sound.thump(); S.uPulse.value[(t | 0) % 6].set(-1.5, 46, 0.3, 1.5); dust.puff(-1.5, 46, 8, 1.4); }
      if (m.phase !== 'ride' && D > -58) { this.ate = true; this.thumper.group.visible = false; sound.breach(); dust.burst(0, 50, 2.6); this.rig.shake = 1; }
    }
    this.thumper.update(dt);

    // 매니
    const seat = () => { this.trail.at(this.head, LEAD, this.seg); this.trail.at(this.head, LEAD - 2.5, this.seg2); const f = this.seg2.clone().sub(this.seg).normalize(), wob = Math.sin(LEAD * 0.09 - t * 2.4) * 0.34; return { p: this.seg.clone().add(V(0, R * 0.99 + wob, 0)), yaw: Math.atan2(f.x, f.z), pitch: -Math.asin(clamp(f.y, -1, 1)) }; };
    this.slip = Math.max(0, this.slip - dt * 0.9);
    if (!riding) {
      const y = H(SIDE, 0); cat.root.position.set(SIDE, y, 0); cat.root.rotation.set(0, m.phase === 'mount' ? -0.7 : lerp(0.2, -0.3, clamp(m.t / 9, 0, 1)), 0);
      cat.update({ mode: 'idle', speed: 0, time: t, dt, lookAt: D > -200 ? V(0, H(0, -D) + 6, clamp(-D, -20, 90)) : V(-1.5, 1, 46) });
    } else {
      const q = seat(), k = this.jump > 0 ? clamp(this.jump / 0.75, 0, 1) : 1; if (this.jump > 0) this.jump += dt;
      const e = k * k * (3 - 2 * k), p = cat.root.position; p.copy(q.p);
      if (k < 1) { p.lerpVectors(this.from, q.p, e); p.y += Math.sin(k * Math.PI) * 3.2; }
      p.x += Math.sin(t * 31) * this.slip * 0.3; cat.root.rotation.set(q.pitch, q.yaw, clamp(-m.a * 0.5, -0.4, 0.4) + this.slip * 0.5 * Math.sin(t * 9), 'YXZ');
      if (this.fall > 0) { this.fall += dt; p.x += this.fall * 9; p.y += this.fall * 5 - this.fall * this.fall * 9; cat.root.rotateX(this.fall * 6); }
      cat.lean = clamp(m.a * 1.1, -0.7, 0.7);
      cat.update({ mode: i.space && phase === 'play' ? 'loaf' : 'idle', speed: 0, time: t, dt, lookAt: this.head.clone().add(V(0, 12, -30)) });
      this.hooks.visible = k >= 1 && !this.fall; this.hooks.position.copy(p); this.hooks.quaternion.copy(cat.root.quaternion);
    }
    cat.updateScarf(dt, t);
    this.pals.forEach((q, k) => { q.root.visible = !riding; if (!riding) q.update({ mode: 'idle', speed: 0, time: t + k * 4, dt, lookAt: phase === 'intro' && shot === 'foe' ? this.s.cam.position.clone().add(V(-1.2, 0.1, 0)) : D > -200 ? this.head : cat.headWorld(V(0, 0, 0)) }); });
    if (phase === 'outro') score.play('triumph');
    if (phase === 'outro') this.breakWall(D, shot, st, dt);
    // 함께 달리는 벌레들
    this.mate.forEach((w, n) => {
      const on = riding && m.d > 430 + n * 150; w.g.group.visible = w.crew.group.visible = on; if (!on) return;
      const up = smoothstep(430 + n * 150, 580 + n * 150, m.d), z = -(this.base + m.d - w.lag), x = w.x + Math.sin(m.d * 0.008 + n) * 9 + m.x * 0.3, y = H(x, z) - 1.8 - (1 - up) * 16; w.h.set(x, w.h.y ? w.h.y + (y - w.h.y) * 0.08 : y, z); w.tr.push(w.h.x, w.h.y, w.h.z);
      w.g.pose((s, o) => { w.tr.at(w.h, s, o); o.y += Math.sin(s * 0.09 - t * 2.4 + n) * 0.4; });
      w.tr.at(w.h, 30, this.seg); w.crew.group.position.set(this.seg.x, this.seg.y + R * 0.92, this.seg.z);
      if (Math.random() < dt * 40) { const sd = Math.random() < 0.5 ? -1 : 1, s = Math.random() * 40; w.tr.at(w.h, s, this.seg); dust.emit({ x: this.seg.x + sd * R, y: H(this.seg.x, this.seg.z) + 1, z: this.seg.z, vx: sd * 7, vy: 6, vz: -8, size: 3, life: 2, alpha: 0.24, g: -5, grow: 2.6 }); }
    });

    // 폭풍 속으로
    const storm = riding ? smoothstep(RIDE.length * 0.4, RIDE.length * 0.9, m.d) : 0, gust = m.gt >= 0 ? smoothstep(0.2, RIDE.warn, m.gt) * (1 - smoothstep(RIDE.warn + 0.5, RIDE.warn + RIDE.blow, m.gt)) : 0;
    if ((this.boltAt -= dt) < 0 && storm > 0.3) { this.boltAt = 1.6 + Math.random() * 3; this.bolt = 1; sound.thunder(); this.fork(); }
    this.bolt *= Math.exp(-dt * 7); const flick = this.bolt * (0.6 + 0.4 * Math.sin(t * 70));
    this.sky.uniforms.uStorm.value = storm * 0.9; const fog = this.scene.fog as THREE.FogExp2; fog.density = 0.0036 + storm * 0.0045 + gust * 0.011; fog.color.setRGB(lerp(0.72, 0.15, storm) + flick * 0.5, lerp(0.325, 0.066, storm) + flick * 0.5, lerp(0.138, 0.03, storm) + flick * 0.55);
    this.sun.intensity = lerp(4.1, 0.55, storm); this.scene.environmentIntensity = lerp(0.62, 0.3, storm);
    this.strike(dt); this.hemi.intensity = lerp(0.75, 0.6, storm) + flick * 5;
    if (riding && Math.random() < 0.9) for (let k = 0; k < 2 + gust * 9 + storm * 3; k++) { const c = this.s.cam.position; dust.emit({ x: c.x + (Math.random() - 0.5) * 34 - gust * 14, y: c.y + (Math.random() - 0.6) * 11, z: c.z - 8 - Math.random() * 40, vx: 6 + gust * 42, vy: 0, vz: 24 + gust * 14, size: 0.5 + Math.random() * 1.6, life: 0.9, alpha: 0.05 + gust * 0.13 + storm * 0.05, grow: 2.2, color: 0xe0a26c }); }
    sound.scene(0, clamp(0.12 + storm * 0.5 + gust * 0.9, 0, 1.2)); sound.update(D > -260 ? clamp(1.05 - Math.max(0, -D) / 260, 0, 0.95) : 0, 0, false);
    this.s.grade.uSpice.value *= Math.exp(-dt * 1.6);
    if (m.phase === 'wait' && D > -220) this.rig.shake = Math.max(this.rig.shake, clamp(1 + D / 220, 0, 1) * 0.12); if (riding) this.rig.shake = Math.max(this.rig.shake, 0.045 + gust * 0.2);

    const c = cat.root.position; this.field.update(c.x, c.z - 60, 2); this.field.step(dt, t); this.sky.uniforms.uTime.value = t; aimSun(this.sun, c, SUN_DIR);
    this.light.position.copy(this.s.cam.position).add(V(0, 5, 0)); this.light.target.position.copy(c);

    // 카메라
    const r = this.rig; r.shot(phase === 'intro' ? shot : phase === 'outro' ? shot + (st > 3.7) : riding ? 'r' : 'w');
    if (phase === 'intro') {
      const y = H(SIDE, 0);
      if (shot === 'thump') r.aim(V(-6 + st * 0.2, H(-6, 50) + 0.7, 50), V(2, H(-1.5, 46) + 1.6, 34), 40, dt, 99, t);
      else if (shot === 'foe') { const g = H(SIDE + 9.6, -0.6); const a = this.pals[0].headWorld(V(0, 0, 0)), b = this.pals[1].headWorld(V(0, 0, 0)); r.aim(V(SIDE + 6.2, Math.max(g + 1.3, (a.y + b.y) / 2), 2.3 - st * 0.03), a.add(b).multiplyScalar(0.5).add(V(0, -0.15, 0)), 38, dt, 99, t); }
      else if (shot === 'many') r.aim(V(SIDE - 1.9, y + 1.0, 2.4), V(SIDE, y + 0.95, 0.2), 32, dt, 99, t);
      else r.aim(V(SIDE + 3.6, y + 3.2, -13), V(1.5, y + 3.2, 120), 23, dt, 99, t);
    } else if (phase === 'outro' && shot === 'call') r.aim(V(c.x + 1.7, c.y + 1.35, c.z - 2.7), V(c.x - 0.1, c.y + 1.0, c.z - 0.4), 40, dt, 99, t);
    else if (phase === 'outro' && shot === 'wall' && st <= 3.7) r.aim(V(c.x + 11, c.y + 6.5, c.z + 17), V(c.x - 1, c.y + 5, c.z - 60), 56, dt, 5, t);
    else if (phase === 'outro') r.aim(V(c.x + 12 + st * 1.6, c.y + 2 + st * 1.5, c.z - 22 - st), V(c.x - 4, c.y + 1, c.z + 10), 54, dt, 4, t);
    else if (!riding) {
      const y = H(SIDE, 0), k = smoothstep(-40, 30, D);
      r.aim(V(SIDE + lerp(2.4, 6.4, k), y + lerp(2.0, 2.7, k), lerp(-5.4, 5.2, k)), V(lerp(-1, 3, k), y + lerp(3.4, 3.6, k), lerp(34, -7, k)), lerp(46, 58, k), dt, 3.4, t);
    } else {
      const j = clamp(this.after / 2.2, 0, 1), y = seat().p;
      r.aim(V(y.x - Math.sin(m.a) * 7 + (1 - j) * 5, y.y + lerp(2.2, 3.5, j), y.z + lerp(4.5, 7.6, j)), V(y.x + Math.sin(m.a) * 15, y.y + 0.4, y.z - 16), lerp(58, 64, j) + gust * 6, dt, 4.5, t);
    }
    if (phase !== 'play') return {};
    if (!riding) {
      const u = m.phase === 'mount' ? m.t / RIDE.window : 0;
      return { goal: '벌레를 기다리기', cue: m.phase === 'mount' ? (u > RIDE.lo - 0.04 && u < RIDE.hi ? '<kbd>Space</kbd> 지금 뛰어오르기!' : '준비…') : D > -200 ? '벌레가 옆을 지날 때 <kbd>Space</kbd>' : '쿵쿵이 소리를 듣고 벌레가 옵니다', hot: m.phase === 'mount',
        gauges: m.phase === 'mount' ? [{ label: '뛰어오를 때', value: clamp(u, 0, 1), zone: [RIDE.lo, RIDE.hi], wide: true }] : [{ label: '벌레와의 거리', value: clamp(-D / 260, 0, 1) }] };
    }
    const next = m.gt >= 0 && m.gt < RIDE.warn + 0.2;
    return { goal: `성벽까지 ${Math.max(0, Math.round((RIDE.length - m.d) / 10) * 10)}m`, cue: next ? '돌풍! <kbd>Space</kbd> 누르고 버티기' : m.d < 130 ? '<kbd>A</kbd> <kbd>D</kbd>로 벌레를 몰아 바위를 피하세요' : '', hot: next, gauges: [{ label: '발톱 힘', value: m.grip / 100, hot: m.grip < 40 }] };
  }
  dispose() { const c = this.s.cat; c.lean = 0; this.s.sound.scene(0, 0); this.s.grade.uSpice.value = 0; this.field.dispose(); freeScene(this.scene, [c.root, c.tail, ...this.pals.map((q) => q.root), this.s.dust.points]); }
}
