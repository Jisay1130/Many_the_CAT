// 3장의 도입. 오이 가문이 돌아온 밤, 우유가 문을 막고 매니는 폭풍 속으로 달아난다. 본편은 탐험 화면에서 이어진다.
import * as THREE from 'three';
import { MILK, actor } from '../cat';
import { clamp, smoothstep } from '../terrain';
import { flatDune } from './field';
import { NightDesert } from './night';
import { Crowd, Thopter, box, cucumberGeometry, lamp, mesh } from './props';
import { Lair } from './villain';
import { Rig, V, freeScene, type Chapter, type Phase, type Readout, type Stage, type StoryInput } from './stage';

/** 궁전 안 통로가 놓인 자리. 바깥 풍경과 떨어뜨려 둔다 */
const Z = 190;
export class EscapeChapter implements Chapter {
  scene: THREE.Scene; result: Chapter['result'] = ''; cause = '';
  private n: NightDesert; private rig: Rig; private milk = actor(MILK); private craft = new Thopter(); private army: Crowd; private mob: Crowd; private gy: number;
  private fires: { p: THREE.Vector3; l: THREE.PointLight; k: number }[] = []; private glow = new THREE.PointLight(0xff7a30, 260, 40, 1.5); private boomAt = 0.6; private flash = 0; private at = ''; private tick = 0;

  constructor(private s: Stage) {
    const near = flatDune(120, 200), flat = near(0, 0), H = (x: number, z: number) => { const k = smoothstep(70, 30, Math.hypot(x, z - Z)); return near(x, z) * (1 - k) + flat * k; };
    this.n = new NightDesert(s, H, 0.0052); this.scene = this.n.scene; this.rig = new Rig(s.cam); this.gy = flat; this.n.enter();
    const sc = this.scene, g = (this.palace = new THREE.Group()); g.position.y = this.gy; sc.add(g);
    // 궁전: 창 없는 거대한 벽이 계단처럼 물러난다
    const stone = new THREE.MeshStandardMaterial({ color: 0x8b8078, roughness: 0.9 }), dark = new THREE.MeshStandardMaterial({ color: 0x2b2a2e, roughness: 0.8 });
    const wall = [box(120, 13, 6, 0, 6.5, -44, 0.3), box(86, 26, 34, 0, 13, -72, 0.4), box(58, 40, 26, -6, 20, -84, 0.4), box(26, 58, 20, 16, 29, -92, 0.4), box(14, 34, 14, -46, 17, -66, 0.3), box(14, 28, 14, 50, 14, -64, 0.3)];
    const ribs = [...Array.from({ length: 15 }, (_, i) => box(2.2, 14.5, 3, -56 + i * 8, 7.2, -41.2, 0.2)), ...Array.from({ length: 9 }, (_, i) => box(1.4, 24, 1.6, -34 + i * 8.5, 14, -54.6, 0.15))];
    g.add(mesh([...wall, ...ribs], stone), mesh([box(9, 9, 2, 0, 4.5, -40.4, 0.2), box(12, 1.4, 4, 0, 9.6, -40.6, 0.2)], dark));
    g.add(mesh(Array.from({ length: 46 }, (_, i) => { const r = Math.sin(i * 91.7) * 0.5 + 0.5, q = Math.sin(i * 47.3) * 0.5 + 0.5; return i % 2 ? box(0.5, 1.1, 0.2, -30 + r * 48, 22 + q * 15, -70.9, 0.03) : box(0.5, 1.1, 0.2, -38 + r * 76, 9 + q * 14, -54.9, 0.03); }), lamp(0xffc27a, 2.6), false));
    // 분홍 가문의 깃발
    for (const x of [-20, 20]) { const b = new THREE.Mesh(new THREE.PlaneGeometry(5, 15, 6, 14), new THREE.MeshStandardMaterial({ color: 0xc94f86, roughness: 0.85, side: THREE.DoubleSide })); b.position.set(x, 16, -54); g.add(b); }
    for (const [x, y, z, k] of [[-24, 14, -46, 1], [12, 27, -60, 0.8], [38, 3, -38, 1.1], [-8, 41, -74, 0.7]]) { const l = new THREE.PointLight(0xff7428, 900, 90, 1.5); l.position.set(x, y + 3, z + 4); g.add(l); this.fires.push({ p: V(x, this.gy + y, z), l, k }); }
    // 성벽으로 몰려드는 오이들
    const skin = new THREE.MeshStandardMaterial({ color: 0x4f8f3e, roughness: 0.5 }), list = Array.from({ length: 620 }, (_, i) => { const x = Math.sin(i * 12.9) * 43758.5, z = Math.sin(i * 78.2) * 12543.1, a = x - Math.floor(x), b = z - Math.floor(z); return { x: (a - 0.5) * 78, y: 0, z: -36 + b * 60, face: 0, s: 1.5 + a * 0.5 }; });
    this.army = new Crowd(list, cucumberGeometry(), skin); g.add(this.army.group);

    // 통로와 좁은 문
    const hall = new THREE.Group(); hall.position.set(0, this.gy, Z); sc.add(hall);
    const wallMat = new THREE.MeshStandardMaterial({ color: 0x6d655f, roughness: 0.85 });
    hall.add(mesh([box(9, 0.3, 16, 0, -0.13, -7.4, 0.02), box(0.6, 6, 16, -3.4, 3, -7.4, 0.05), box(0.6, 6, 16, 3.4, 3, -7.4, 0.05), box(8, 0.6, 16, 0, 5.8, -7.4, 0.05), box(3, 6, 0.9, -2.22, 3, 0, 0.08), box(3, 6, 0.9, 2.22, 3, 0, 0.08), box(3, 4.1, 0.9, 0, 3.95, 0, 0.08), box(9, 6, 0.6, 0, 3, -15.4, 0.05), ...[-3, -6, -9, -12].flatMap((z) => [box(0.4, 5.4, 0.5, -2.95, 2.7, z, 0.04), box(0.4, 5.4, 0.5, 2.95, 2.7, z, 0.04)])], wallMat));
    hall.add(mesh([-4.5, -10.5].map((z) => box(0.08, 0.16, 1.6, -3.08, 2.6, z, 0.02)), lamp(0x9fc0ff, 2.2), false));
    this.glow.position.set(0, 2.6, 4.2); hall.add(this.glow);
    const cool = new THREE.PointLight(0x86a8ff, 16, 14, 1.6); cool.position.set(-2.2, 2.4, -5.2); hall.add(cool); const face = new THREE.PointLight(0xffc9a0, 5, 7, 1.6); face.position.set(1.6, 1.8, -4.4); hall.add(face);
    this.mob = new Crowd(Array.from({ length: 70 }, (_, i) => ({ x: ((i * 7) % 10 - 4.5) * 0.85 + Math.sin(i * 9) * 0.3, y: 0, z: 2.6 + Math.floor(i / 10) * 1.15 + Math.sin(i * 5) * 0.3, face: 0, s: 1.4 + Math.sin(i * 3) * 0.2 })), cucumberGeometry(), skin); hall.add(this.mob.group);
    const h = this.milk; h.setSuit(true, 1); h.setScarf(false); h.root.visible = true; h.wag = 0; h.root.scale.setScalar(1.5); hall.add(h.root);
    const c = s.cat; c.setSuit(false); c.setScarf(false); c.setBlue(0); c.setVisible(true); c.root.scale.setScalar(1.3); c.root.rotation.set(0, 0, 0); c.root.position.set(0, 0, -5.5); hall.add(c.root);
    this.craft.group.visible = false; sc.add(this.craft.group); this.hall = hall;
    this.lair = new Lair(s); s.score.play('legend');
  }
  private lair: Lair; private away = false; private hall: THREE.Group; private palace: THREE.Group;

  update(dt: number, t: number, _i: StoryInput, _p: Phase, _pt: number, shot: string, st: number): Readout {
    const { cat, dust, sound } = this.s, n = this.n, r = this.rig, y = this.gy, milk = this.milk; r.shot(shot);
    if (shot === 'bath' || shot === 'smooth' || shot === 'rain') { this.away = true; this.scene = this.lair.scene; this.lair.update(dt, t, shot, st, r); return {}; }
    if (this.away) { this.away = false; this.lair.leave(); this.scene = n.scene; n.enter(); this.s.score.play('siege'); }
    const first = shot !== this.at; this.at = shot;
    this.flash *= Math.exp(-dt * 5);
    if (shot === 'siege') {
      for (const f of this.fires) {
        f.l.intensity = 900 * f.k * (0.75 + 0.25 * Math.sin(t * 17 + f.p.x)) + this.flash * 3000;
        if (Math.random() < dt * 30) dust.emit({ x: f.p.x + (Math.random() - 0.5) * 6, y: f.p.y, z: f.p.z + 4, vy: 5 + Math.random() * 5, vx: 1.5, size: 1 + Math.random() * 1.6, life: 1.3, alpha: 0.8, color: 0xff6a1c, glow: 1, grow: 0.4 });
        if (Math.random() < dt * 7) dust.emit({ x: f.p.x, y: f.p.y + 6, z: f.p.z + 2, vy: 6, vx: 4, size: 6, life: 4.5, alpha: 0.3, grow: 3, color: 0x3a3440 });
      }
      if ((this.boomAt -= dt) < 0) { this.boomAt = 1.1 + Math.random() * 1.4; this.flash = 1; sound.boom(0.9, 44, 1.6); r.shake = 0.35; const x = (Math.random() - 0.5) * 70; for (let k = 0; k < 50; k++) dust.emit({ x, y: y + 14, z: -42, vx: (Math.random() - 0.5) * 22, vy: 4 + Math.random() * 16, vz: Math.random() * 14, size: 0.7 + Math.random(), life: 1.4, alpha: 1, color: 0xffa040, glow: 1, g: -13 }); }
      if (++this.tick % 2 === 0) this.army.update(t, 1);
      r.aim(V(24 - st * 0.8, y + 5.5 + st * 0.25, 42 - st), V(0, y + 15, -60), 46, dt, 99, t);
    } else if (shot === 'storm') {
      if (first) { this.hall.visible = this.palace.visible = false; this.craft.group.visible = true; this.craft.seat.add(cat.root); cat.root.position.set(0, 0, 0); cat.root.scale.setScalar(0.95); n.field.group.visible = false; sound.thunder(); this.flash = 1; dust.clear(); }
      const fog = this.scene.fog as THREE.FogExp2, k = smoothstep(0.4, 4.4, st), g = this.craft.group;
      n.sky.uniforms.uStorm.value = 0.4; fog.density = 0.006 + k * k * 0.05; fog.color.setRGB(0.03 + this.flash * 0.16, 0.034 + this.flash * 0.18, 0.05 + this.flash * 0.24); n.hemi.intensity = 0.9 + this.flash * 5;
      if ((this.boomAt -= dt) < 0) { this.boomAt = 0.8 + Math.random() * 1.2; this.flash = 1; sound.thunder(); r.shake = 0.5; }
      g.position.set(Math.sin(t * 1.7) * 1.4, 120 + Math.sin(t * 2.6) * 1.1 - k * 6, -st * 2.5 - k * k * 26); g.rotation.set(0.12 + k * 0.5, Math.PI, Math.sin(t * 2.1) * 0.25 + k * k * 1.6, 'YXZ'); this.craft.update(t, 1 - k * 0.5, dt);
      for (let i = 0; i < 5; i++) dust.emit({ x: (Math.random() - 0.5) * 34 - 14, y: 120 + (Math.random() - 0.5) * 18, z: 14 - Math.random() * 50, vx: 38, vz: 12, size: 1 + Math.random() * 2.4, life: 0.8, alpha: 0.13, grow: 2.2, color: 0x4a4350 });
      sound.scene(0.7 * (1 - k), 1.1); r.aim(V(6, 123.5, 11), V(0, 119.2, -5 - st * 1.5), 48, dt, 4, t);
    } else { // 문 앞의 매니와 우유
      if (first && shot === 'milk' && this.hall.visible) this.army.group.visible = false;
      const flick = 0.8 + 0.2 * Math.sin(t * 19) * Math.sin(t * 6.3); this.glow.intensity = 260 * flick; this.mob.update(t, 0.9);
      if (Math.random() < dt * 22) dust.emit({ x: (Math.random() - 0.5) * 7, y: y + Math.random() * 3, z: Z + 2 + Math.random() * 6, vy: 1.5 + Math.random() * 2, vx: 0.6, size: 0.05 + Math.random() * 0.08, life: 2, alpha: 1, color: 0xff8a34, glow: 1 });
      if ((this.boomAt -= dt) < 0) { this.boomAt = 1.6 + Math.random() * 1.8; sound.boom(0.5, 40, 1.2); r.shake = 0.05; }
      const gone = shot === 'door', turn = gone ? smoothstep(0, 1.1, st) : 0;
      milk.root.position.set(0, 0, gone ? -2.3 + smoothstep(0.7, 2.2, st) * 1.7 : -2.3); milk.root.rotation.set(0, Math.PI * (1 - turn), 0); milk.root.scale.set(1.5 * (1 + turn * 0.42), 1.5 * (1 + turn * 0.12), 1.5); cat.root.position.set(gone ? -1.35 : 0, 0, gone ? -4.9 : -5.5); cat.root.rotation.y = gone ? 0.25 : 0; milk.arch = gone ? turn : 0.1;
      const walk = gone && st > 0.7 && st < 2.2; if (gone && st >= 1.2 && st - dt < 1.2) sound.bark(0, 3);
      milk.update({ mode: 'idle', speed: walk ? 1.2 : 0, time: t, dt, lookAt: gone ? V(0, y + 1, Z + 5) : cat.headWorld(V(0, 0, 0)) });
      cat.update({ mode: 'idle', speed: 0, time: t, dt, lookAt: milk.headWorld(V(0, 0, 0)) });
      if (shot === 'milk') r.aim(V(0.72, y + 1.22, Z - 5.2 + st * 0.03), V(-0.02, y + 1.12, Z - 2.7), 39, dt, 99, t);
      else if (shot === 'many') r.aim(V(-0.72, y + 1.1, Z - 3.15 - st * 0.03), V(0.02, y + 0.92, Z - 5.2), 32, dt, 99, t);
      else r.aim(V(0.3, y + 0.95, Z - 6.6 + st * 0.12), V(-0.05, y + 0.98, Z), 34, dt, 99, t);
    }
    n.update(dt, t, shot === 'siege' ? V(0, y, -20) : shot === 'storm' ? this.craft.group.position : V(0, y, Z));
    this.flash = clamp(this.flash, 0, 1);
    return {};
  }
  win() { /* 4장의 조작은 사막에서 한다 */ }
  dispose() { this.milk.arch = 0; this.milk.root.scale.setScalar(1.5); this.s.sound.scene(0, 0); this.lair.dispose(); this.n.dispose(); freeScene(this.n.scene, [this.s.cat.root, this.milk.root, this.s.dust.points]); }
}
