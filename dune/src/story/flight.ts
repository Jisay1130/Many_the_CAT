// 2장. 잠자리 비행기로 수확기의 동료를 구한다
import * as THREE from 'three';
import { KID, MILK, JJABDAM, actor } from '../cat';
import { SUN_DIR, aimSun, createSky, createSun } from '../world';
import { clamp, lerp, smoothstep } from '../terrain';
import { DuneField, flatDune } from './field';
import { makeMaw } from './giant';
import { FLIGHT, createFlight, stepFlight, skipFlight } from './rules';
import { Thopter, harvester } from './props';
import { Rig, V, freeScene, type Chapter, type Marker, type Phase, type Readout, type Stage, type StoryInput } from './stage';

const MAW = 31, NAMES = ['우유', '꼬마', '짭담이'];
export class FlightChapter implements Chapter {
  scene = new THREE.Scene(); cause = '';
  private sim = createFlight(); private rig: Rig; private field = new DuneField(flatDune(55, 130)); private sky = createSky(); private sun = createSun();
  private craft = new Thopter(); private rig3 = harvester(); private maw = makeMaw(MAW, 1); private crew = [actor(MILK), actor(KID), actor(JJABDAM)]; private mate = V(0, 0, 0); private smoke = 0; private gy: number; private vis = V(0, 0, 0); private bank = 0; private tilt = 0; private swallowed = false; private st = 0; private dir = V(0.92, 0, -0.4).normalize(); private flash: THREE.PointLight; private shaft: THREE.Mesh;
  private dusk = false; private top = V(0, 0, 0);
  private done: Chapter['result'] = '';
  get result() { return this.done; }

  constructor(private s: Stage) {
    const sc = this.scene; this.rig = new Rig(s.cam); s.renderer.toneMappingExposure = 0.84;
    sc.fog = new THREE.FogExp2(0xdc9a68, 0.0019); sc.environment = s.env; sc.environmentIntensity = 0.62;
    this.sun.shadow.camera.left = this.sun.shadow.camera.bottom = -62; this.sun.shadow.camera.right = this.sun.shadow.camera.top = 62; this.sun.shadow.camera.far = 340; this.sun.shadow.normalBias = 0.25; this.sun.shadow.camera.updateProjectionMatrix();
    sc.add(this.sky.mesh, this.sun, this.sun.target, new THREE.HemisphereLight(0x9fb4dc, 0xc98a5a, 0.75), this.field.group);
    this.field.fill(0, FLIGHT.spawn * 0.5);
    this.gy = this.field.height(0, 0);
    this.rig3.position.y = this.gy - 0.2; sc.add(this.rig3);
    this.maw.position.y = this.gy - 90; this.maw.visible = false; sc.add(this.maw);
    this.flash = new THREE.PointLight(0xff7a30, 0, 90, 1.4); sc.add(this.flash);
    // 모래 구덩이의 어두운 벽
    this.shaft = new THREE.Mesh(new THREE.CylinderGeometry(MAW * 1.12, MAW * 0.9, 90, 64, 1, true).translate(0, -45, 0), new THREE.MeshStandardMaterial({ color: 0x4a2a18, roughness: 1, side: THREE.BackSide }));
    this.shaft.add(new THREE.Mesh(new THREE.CircleGeometry(MAW * 1.1, 48).rotateX(-Math.PI / 2).translate(0, -80, 0), new THREE.MeshBasicMaterial({ color: 0x0c0604 }))); this.shaft.visible = false; sc.add(this.shaft);
    this.sim.crew.forEach((c, k) => {
      const q = this.crew[k]; q.setSuit(true, 0); q.setScarf(k === 0); q.wag = 0.35; q.root.visible = true; q.root.scale.setScalar([1.7, 1.42, 1.75][k]); q.root.position.set(c.x, this.field.height(c.x, c.z), c.z); q.root.rotation.set(0, Math.atan2(-c.x, FLIGHT.spawn - c.z), 0); sc.add(q.root);
    });
    const c = s.cat; c.setSuit(true, 1); c.setScarf(false); c.setBlue(0); c.setVisible(true); c.root.scale.setScalar(0.95); c.root.position.set(0, 0, 0); c.root.rotation.set(0, 0, 0);
    this.craft.seat.add(c.root); sc.add(this.craft.group, s.dust.points); s.dust.ground = this.field.height; s.dust.clear();
    s.score.play('arrival'); this.vis.set(this.sim.x, this.field.height(this.sim.x, this.sim.z) + this.sim.alt, this.sim.z);
  }

  win() { const f = this.sim; if (this.swallowed) return; skipFlight(f); this.vis.set(f.x, this.field.height(f.x, f.z) + f.alt, f.z); }
  update(dt: number, t: number, i: StoryInput, phase: Phase, pt: number, shot: string, st: number): Readout {
    if (phase === 'outro' && (shot === 'dusk' || shot === 'bake')) return this.sunset(dt, t, shot, st);
    const talkTo = phase === 'intro' && shot.startsWith('crew') ? Number(shot[4]) : -1;
    const f = this.sim, { cat, dust, sound, score } = this.s, H = this.field.height;
    if (phase === 'play' && !f.result) {
      score.play('flight'); score.tension(clamp((42 - f.worm) / 26, 0, 1));
      stepFlight(f, { fwd: i.ay, turn: -i.ax, lift: (i.space ? 1 : 0) - (i.down ? 1 : 0) }, dt);
      for (const e of f.events.splice(0)) {
        if (e === 'full') this.s.talk.say('full'); if (e === 'sign' || e === 'close') this.s.talk.say(e);
        if (e === 'aboard' || e === 'full') { sound.harvest(); this.rig.shake = 0.05; }
        if (e === 'sign' || e === 'close') { sound.alert(); this.rig.shake = 0.3; }
        if (e === 'swallow') { this.swallowed = true; this.st = 0; }
      }
    }
    this.cause = f.cause;
    // 삼키는 장면은 이겼든 졌든 끝까지 보여 준다
    if (this.swallowed) this.st += dt;
    if (this.swallowed && !this.done && (f.result === 'won' ? this.st > 0.3 : this.st > 6)) { this.done = f.result; if (f.result === 'won') sound.win(); else sound.lose(); }

    // 비행기
    const gone = this.swallowed && f.cause === 'near';
    if (this.swallowed && !gone) { f.x += Math.sin(f.yaw) * 14 * dt; f.z += Math.cos(f.yaw) * 14 * dt; f.alt = Math.min(90, f.alt + 5 * dt); }
    const wantY = gone ? this.gy + lerp(f.alt, -40, smoothstep(1.4, 4.5, this.st)) : H(f.x, f.z) + f.alt;
    this.vis.x = gone ? lerp(this.vis.x, 0, dt * 1.2) : f.x; this.vis.z = gone ? lerp(this.vis.z, 0, dt * 1.2) : f.z; this.vis.y += (wantY - this.vis.y) * (1 - Math.exp(-dt * 5));
    this.bank += ((phase === 'play' ? i.ax * 0.55 : 0) * clamp(Math.abs(f.speed) / 18, 0.25, 1) - this.bank) * (1 - Math.exp(-dt * 4)); this.tilt += (f.speed * 0.011 - this.tilt) * (1 - Math.exp(-dt * 3));
    const g = this.craft.group; g.position.copy(this.vis); g.position.y += Math.sin(t * 2.3) * 0.12; g.rotation.set(this.tilt + (gone ? this.st * 0.5 : 0), f.yaw, this.bank + (gone ? this.st * 0.9 : 0), 'YXZ');
    this.craft.update(t, 1, dt);
    cat.update({ mode: 'idle', speed: 0, time: t, dt, lookAt: phase === 'outro' && shot === 'back' ? this.s.cam.position.clone().add(this.craft.seat.localToWorld(V(1.2, 0, 0)).sub(this.craft.seat.localToWorld(V(0, 0, 0)))) : f.worm < 50 ? V(0, this.gy + 8, 0) : undefined });
    if (f.alt < 13 && !gone) for (let k = 0; k < 2; k++) if (Math.random() < dt * 60) { const a = Math.random() * 6.28, r = 2 + Math.random() * 6; dust.emit({ x: f.x + Math.cos(a) * r, y: H(f.x, f.z) + 0.3, z: f.z + Math.sin(a) * r, vx: Math.cos(a) * 9, vy: 0.8, vz: Math.sin(a) * 9, size: 1.2 + Math.random() * 1.5, life: 1.1, alpha: 0.16 * (1 - f.alt / 15), grow: 2.4 }); }

    // 수확기: 굴뚝 연기, 떨림, 경고등
    const hv = this.rig3, sink = smoothstep(1.6, 5.6, this.st);
    hv.position.set(Math.sin(t * 31) * 0.02, this.gy - 0.2 - sink * 46 + Math.sin(t * 23) * 0.02, 0); hv.rotation.set(-sink * 0.5, 0, sink * 0.34 + (this.st > 0 ? Math.sin(t * 9) * 0.02 * clamp(this.st, 0, 1) : 0)); hv.visible = this.st < 6.4;
    const be = hv.getObjectByName('beacon') as THREE.Mesh; (be.material as THREE.MeshStandardMaterial).emissiveIntensity = f.worm < 58 ? (Math.sin(t * 9) > 0 ? 14 : 0.5) : 3;
    if ((this.smoke -= dt) < 0 && this.st < 3) {
      this.smoke = 0.05;
      for (const [x, z, y] of [[-5, -8.5, 17], [4.6, -8.8, 16]]) dust.emit({ x, y: this.gy + y, z, vx: 3.2, vy: 4, vz: 1, size: 2, life: 4.2, alpha: 0.2, grow: 4.5, color: 0xc88a55, g: -0.2 });
      dust.emit({ x: (Math.random() - 0.5) * 20, y: this.gy + 0.6, z: 16 + Math.random() * 2, vx: (Math.random() - 0.5) * 4, vy: 2, vz: 3, size: 1.4, life: 1.6, alpha: 0.24, grow: 2.6 });
    }
    f.crew.forEach((c, k) => {
      const q = this.crew[k];
      if (c.aboard) { // 올라탄 친구는 매니 뒤에 끼어 앉는다
        if (q.root.parent !== this.craft.seat) { this.craft.seat.add(q.root); q.root.scale.setScalar([0.8, 0.6, 0.78][k]); q.wag = 1; q.hail = 0; q.root.position.set([0.48, 0.34, -0.14][k], [0, 0.44, 0.24][k], [-0.3, -0.85, -1.15][k]); q.root.rotation.set(0, 0, 0); cat.root.position.x = -0.24; this.s.talk.say(k); }
        q.update({ mode: 'idle', speed: 0, time: t + k * 2, dt, lookAt: shot === 'back' && phase === 'outro' ? this.s.cam.position : undefined }); return;
      }
      q.root.visible = this.st < 2.4; if (!q.root.visible) return;
      let pace = 0;
      if (k === 2 && phase === 'play') { // 짭담이는 매니를 알아보면 꼬리를 곧게 세우고 마중 나온다
        const dx = f.x - c.x, dz = f.z - c.z, d = Math.hypot(dx, dz), r = q.root; q.hail = d < 62 && !this.st ? 1 : 0;
        const to = q.hail ? Math.min(5, d * 0.5) : 0, gx = c.x + (dx / (d || 1)) * to - r.position.x, gz = c.z + (dz / (d || 1)) * to - r.position.z, gap = Math.hypot(gx, gz);
        if (gap > 0.3) { pace = 2.2; const s = Math.min(gap, pace * dt) / gap; r.position.x += gx * s; r.position.z += gz * s; r.position.y = H(r.position.x, r.position.z); }
        if (q.hail || pace) { const a = (pace ? Math.atan2(gx, gz) : Math.atan2(dx, dz)) - r.rotation.y; r.rotation.y += Math.atan2(Math.sin(a), Math.cos(a)) * (1 - Math.exp(-dt * 4)); }
      }
      q.update({ mode: 'idle', speed: pace, time: t + k * 3, dt, lookAt: phase === 'intro' && talkTo >= 0 ? undefined : g.position });
      if (Math.random() < dt * 17) dust.emit({ x: c.x + 1.6, y: H(c.x, c.z) + 0.4, z: c.z, vx: 1.6 + Math.random(), vy: 3.6 + Math.random() * 1.6, vz: 0.5, size: 1, life: 3.8, alpha: 0.42, grow: 5, color: 0xe8629a, g: 0.1 });
    });

    // 벌레: 멀리서 모래를 밀고 오다가, 수확기 아래에서 입을 연다
    const far = phase === 'intro' ? (shot === 'worm' ? 330 - st * 12 : 700 - pt * 4) : Math.max(0, f.worm * 7.2), wx = this.dir.x * far, wz = this.dir.z * far, S = this.field.sand;
    S.uMound.value.set(wx, wz, this.st > 0 ? 0 : (shot === 'worm' && phase === 'intro' ? 12 : 5.2) * smoothstep(0, 60, far), shot === 'worm' && phase === 'intro' ? 7 : 4.2); S.uMoundDir.value.set(-this.dir.x, -this.dir.z);
    if (far > 6 && far < 660 && !this.st) for (let k = 0; k < 3; k++) if (Math.random() < dt * 34) { const o = (Math.random() - 0.5) * 22, x = wx - this.dir.z * o, z = wz + this.dir.x * o; dust.emit({ x, y: H(x, z) + 3, z, vx: -this.dir.x * 6, vy: 5 + Math.random() * 5, vz: -this.dir.z * 6, size: (4 + Math.random() * 5) * (shot === 'worm' && phase === 'intro' ? 2.2 : 1), life: 2.6, alpha: 0.24, g: -1.6, grow: 2.6 }); }
    const open = smoothstep(0, 2.6, this.st), shut = smoothstep(7.4, 10.5, this.st);
    S.uPit.value.set(0, 0, (8 + open * (MAW * 1.06 - 8)) * (1 - shut * 0.96), this.st > 0 ? open * 13 * (1 - shut) : 0);
    this.maw.visible = this.st > 0.5; this.maw.position.y = this.gy + lerp(-62, -2.5, smoothstep(0.6, 4.8, this.st)) - shut * 60; this.maw.rotation.y = this.st * 0.05;
    this.flash.position.set(0, this.gy - 12, 0); this.flash.intensity = this.maw.visible ? 900 * (1 - shut) : 0;
    this.shaft.visible = this.st > 0; this.shaft.position.y = this.gy - 9 * open; this.shaft.scale.setScalar(Math.max(0.2, open)); this.shaft.scale.y = 1;
    if (this.st > 0) {
      if (this.st - dt <= 0) { sound.breach(); sound.boom(1.2, 40, 3); score.play('none'); this.rig.shake = 0.8; }
      if (this.st > 1.6 && this.st - dt <= 1.6) { sound.breach(); sound.boom(1.2, 34, 3); this.rig.shake = 1; }
      if (this.st > 5.4 && this.st - dt <= 5.4) { sound.boom(1.3, 30, 4); dust.burst(0, 0, 3.2); this.rig.shake = 1.1; }
      const n = this.st < 7 ? 5 : 1;
      for (let k = 0; k < n; k++) { const a = Math.random() * 6.28, r = MAW * (0.7 + open * 0.55) + Math.random() * 7, sp = -5 - Math.random() * 6; dust.emit({ x: Math.cos(a) * r, y: this.gy + 0.5, z: Math.sin(a) * r, vx: Math.cos(a) * sp - Math.sin(a) * 8, vy: 1.5 + Math.random() * 5, vz: Math.sin(a) * sp + Math.cos(a) * 8, size: 2.5 + Math.random() * 3.5, life: 2.2, alpha: 0.26, g: -2.5, grow: 2 }); }
    }

    this.field.update(phase === 'intro' ? 0 : f.x, phase === 'intro' ? 200 : f.z, 2); this.field.step(dt, t); this.sky.uniforms.uTime.value = t;
    aimSun(this.sun, phase === 'play' && !this.st && Math.hypot(f.x, f.z) > 90 ? this.vis : V(0, this.gy, 0));
    const wormNear = clamp(1 - far / 260, 0, 1);
    sound.scene(phase === 'intro' ? (shot === 'cock' ? 0.8 : 0.35) : gone ? 0 : 0.8, 0.12); sound.update(this.st > 0 ? clamp(1.4 - this.st / 9, 0, 1) : wormNear * 0.8, 0, false);
    if (wormNear > 0.4 && phase === 'play') this.rig.shake = Math.max(this.rig.shake, wormNear * 0.12);

    // 카메라
    const r = this.rig; r.shot(phase === 'intro' ? shot : phase === 'outro' && shot === 'back' ? 'back' : this.st > 0 ? 'maw' : 'p');
    if (phase === 'intro') {
      if (shot === 'wide') r.aim(V(-34 + st * 1.6, this.gy + 5, 46 - st), V(0, this.gy + 10, 0), 44, dt, 99, t);
      else if (shot === 'worm') r.aim(V(-52, this.gy + 24 + st * 0.6, 30), V(wx * 0.6, this.gy + 7, wz * 0.6), 27, dt, 99, t);
      else if (talkTo >= 0) { // 무전하는 친구. 뒤로 수확기가 보인다
        const q = this.crew[talkTo].root, a = q.rotation.y + (talkTo ? -0.5 : 0.5), p = q.position; this.mate.set(p.x + Math.sin(a) * 3.6, p.y + 1.7, p.z + Math.cos(a) * 3.6); r.aim(this.mate, V(p.x, p.y + 1.25, p.z), 38, dt, 99, t);
      } else r.aim(this.craft.group.localToWorld(V(0.72, 0.66, 3.05)), this.craft.group.localToWorld(V(-0.03, 0.34, 1.7)), 42, dt, 99, t);
    } else if (phase === 'outro' && shot === 'back') { // 좁은 조종석의 넷
      const g2 = this.craft.group; r.aim(g2.localToWorld(V(-0.06 + st * 0.01, 0.74, 3.2)), g2.localToWorld(V(0.06, 0.38, 1.4)), 58, dt, 99, t);
    } else if (this.st > 0) {
      const a = 0.62 + this.st * 0.035, d = 92 - this.st * 1.5;
      r.aim(V(Math.sin(a) * d, this.gy + 34 + this.st * 1.6, Math.cos(a) * d), V(0, this.gy + 4 - sink * 6, 0), 46, dt, 5, t);
    } else {
      const back = 12 + Math.abs(f.speed) * 0.1, s = Math.sin(f.yaw), c = Math.cos(f.yaw), low = clamp(1 - f.alt / 24, 0, 1);
      const p = V(this.vis.x - s * back, this.vis.y + 4.8 + low * 1.4, this.vis.z - c * back); p.y = Math.max(p.y, H(p.x, p.z) + 1.2);
      r.aim(p, V(this.vis.x + s * 13, this.vis.y - 0.6 - low * 2.4, this.vis.z + c * 13), 56 + Math.abs(f.speed) * 0.2, dt, 6, t);
    }
    if (phase !== 'play' || this.st > 0) return {};
    const left = f.crew.filter((c) => !c.aboard), full = !left.length;
    const away = Math.hypot(f.x, f.z) > 170, marks: Marker[] = full ? [] : away ? [{ at: V(0, this.gy + 21, 0), label: '수확기' }] : f.crew.flatMap((c, k) => (c.aboard ? [] : [{ at: V(c.x, H(c.x, c.z) + 3.4, c.z), label: NAMES[k] }]));
    if (f.worm < 58) marks.push({ at: V(wx, H(wx, wz) + 8, wz), label: '벌레', hot: true });
    const near = f.crew.map((c) => (c.aboard ? 99 : Math.hypot(c.x - f.x, c.z - f.z))), n = near.indexOf(Math.min(...near)), c = f.crew[n];
    const cue = full ? '모두 태웠습니다! <kbd>W</kbd>+<kbd>Space</kbd>로 멀리 달아나세요' : c.p > 0 ? `${NAMES[n]} 태우는 중 ${Math.floor(c.p * 100)}%` : near[n] < FLIGHT.pickR ? (f.alt > FLIGHT.pickAlt ? '<kbd>Shift</kbd>로 더 낮게' : '속도를 줄이세요') : near[n] < 60 && f.alt > 20 ? '<kbd>Shift</kbd>로 내려가세요' : '';
    return { goal: full ? '탈출' : `동료 ${3 - left.length} / 3`, cue, hot: full, marks, gauges: [{ label: '벌레 도착까지', value: clamp(f.worm / FLIGHT.wormAt, 0, 1), hot: f.worm < 30 }, { label: `고도 ${Math.round(f.alt)}m`, value: f.alt / 95 }] };
  }
  /** 사구 꼭대기의 둘. 해를 마주 보고 앉아 식빵 굽는 법을 배운다 */
  private sunset(dt: number, t: number, shot: string, st: number): Readout {
    const { cat, dust, sound } = this.s, m = this.crew[0], H = this.field.height, sc = this.scene, fog = sc.fog as THREE.FogExp2;
    if (!this.dusk) { // 둘레에서 가장 높은 등성이를 찾는다
      this.dusk = true; let best = -1e9; for (let x = -420; x <= 420; x += 7) for (let z = -420; z <= 420; z += 7) if (Math.hypot(x, z) > 180 && H(x, z) > best) { best = H(x, z); this.top.set(x, 0, z); }
      for (const o of [this.craft.group, this.rig3, this.maw, this.shaft, ...this.crew.slice(1).map((q) => q.root)]) o.visible = false; this.flash.intensity = 0; this.field.sand.uPit.value.set(0, 0, 1, 0); this.field.sand.uMound.value.z = 0; this.field.fill(this.top.x, this.top.z); sc.add(cat.root, m.root, m.tail); dust.clear(); this.s.score.play('desert'); this.s.score.tension(0);
      fog.color.set(0xe0803f); fog.density = 0.0026; this.sun.color.set(0xff9a4e); cat.root.scale.setScalar(1.3); m.root.scale.setScalar(1.5); m.setScarf(true); m.wag = 0.6;
    }
    const p = this.top, to = Math.atan2(SUN_DIR.x, SUN_DIR.z), s = Math.sin(to), c = Math.cos(to), at = (f: number, r: number, y: number) => { const x = p.x + s * f - c * r, z = p.z + c * f + s * r; return V(x, this.field.drawn(x, z) + y, z); }, bake = shot === 'bake', tuck = bake ? smoothstep(2.2, 3.4, st) * (1 - smoothstep(6.6, 7.0, st)) : 0;
    cat.root.position.copy(at(0, -0.62, 0)); m.root.position.copy(at(0, 0.66, 0)); cat.root.rotation.set(0, to - 0.12, 0); m.root.rotation.set(0, to + 0.12, 0); m.reach = bake ? smoothstep(6.6, 7.0, st) * (0.5 + 0.2 * Math.sin(t * 3)) : 0;
    const far = p.clone().addScaledVector(SUN_DIR, 200); cat.update({ mode: bake ? 'loaf' : 'idle', speed: 0, time: t, dt, lookAt: bake || (st > 6.5 && st < 9) ? m.headWorld(V(0, 0, 0)) : far }); m.update({ mode: bake && tuck > 0.3 ? 'loaf' : bake && st > 6.6 ? 'loaf' : 'idle', speed: 0, time: t + 2, dt, lookAt: bake ? cat.headWorld(V(0, 0, 0)) : far }); m.updateScarf(dt, t);
    if (Math.random() < dt * 30) { const q = at((Math.random() - 0.3) * 30, (Math.random() - 0.5) * 40, 0.2); dust.emit({ x: q.x, y: q.y, z: q.z, vx: 4, vy: 0.4, vz: 1, size: 0.7 + Math.random(), life: 2.4, alpha: 0.09, grow: 2 }); }
    sound.scene(0, 0.16); sound.update(0, 0, bake); this.field.step(dt, t); this.sky.uniforms.uTime.value = t; aimSun(this.sun, V(p.x, H(p.x, p.z), p.z)); this.rig.shot(shot);
    if (bake) this.rig.aim(at(0, 0, 1.15).addScaledVector(V(s, 0, c), 3.7 - st * 0.03), at(0, -0.2, 0.78), 42, dt, 99, t); else this.rig.aim(at(-4.6 - st * 0.12, 0.5 - st * 0.05, 1.05), at(6, 0.95, 3.7), 56, dt, 99, t);
    return {};
  }
  dispose() { const m = this.crew[0]; m.reach = 0; m.setScarf(false); this.crew[2].hail = 0; m.tail.removeFromParent(); this.s.sound.scene(0, 0); this.field.dispose(); freeScene(this.scene, [this.s.cat.root, ...this.crew.map((q) => q.root), this.s.dust.points]); }
}
