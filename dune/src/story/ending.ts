// 6장의 끝: 물그릇에 비친 얼굴과, 모두가 잠든 밤
import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { bagShelter, catnipPlant } from '../world';
import type { Cat } from '../cat';
import { smoothstep } from '../terrain';
import { hoodedBlanket } from './blanket';
import { flatDune } from './field';
import { NightDesert } from './night';
import { Crowd, merge, mesh, metal } from './props';
import { V, freeScene, type Rig, type Stage } from './stage';

/** 물그릇. 물낯에 장면이 그대로 비친다 */
export class Mirror {
  readonly group = new THREE.Group(); private water: Reflector;
  constructor() {
    const prof = [[0, 0.02], [0.5, 0.02], [0.62, 0], [0.66, 0.03], [0.56, 0.2], [0.53, 0.22], [0.5, 0.2], [0.4, 0.06], [0, 0.05]].map(([x, y]) => new THREE.Vector2(x, y));
    this.group.add(mesh(new THREE.LatheGeometry(prof, 72), metal(0xc9ccd2, 0.24, 1)));
    this.water = new Reflector(new THREE.CircleGeometry(0.49, 72), { textureWidth: 1024, textureHeight: 1024, shader: {
      name: 'water', uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null }, uT: { value: 0 } },
      vertexShader: 'uniform mat4 textureMatrix; varying vec4 u; varying vec2 p; void main(){ p=position.xy; u=textureMatrix*vec4(position,1.); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `uniform sampler2D tDiffuse; uniform float uT; varying vec4 u; varying vec2 p;
        void main(){ float r=length(p); vec2 w=normalize(p+1e-4)*sin(r*46.-uT*3.4)*.0035*exp(-uT*.28)+vec2(sin(p.y*17.+uT*1.1),cos(p.x*15.-uT))*.0012;
          vec3 c=texture2D(tDiffuse,u.xy/u.w+w).rgb; c=mix(c*vec3(.72,.86,.96),vec3(.05,.13,.17),smoothstep(.30,.49,r)*.55+.06); gl_FragColor=vec4(c,1.); }` } });
    this.water.rotation.x = -Math.PI / 2; this.water.position.y = 0.185; this.group.add(this.water); this.group.visible = false;
  }
  /** 물을 들여다보는 매니. 고개를 물 위로 맞춘다 */
  look(cat: Cat, t: number, st: number, dt: number, rig: Rig) {
    this.group.visible = true; const b = this.group.position; (this.water.material as THREE.ShaderMaterial).uniforms.uT.value = st;
    cat.root.rotation.set(0.5, 0, 0); cat.lean = 0;
    cat.update({ mode: 'idle', speed: 0, time: t, dt, lookAt: V(b.x, b.y - 2, b.z + 0.5) }); cat.root.updateMatrixWorld(true);
    const h = cat.headWorld(V(0, 0, 0)); cat.root.position.add(V(b.x - h.x, b.y + 1.12 - h.y, b.z - 0.72 - h.z)); cat.root.updateMatrixWorld(true);
    rig.aim(V(b.x + 0.06, b.y + 1.62 - st * 0.035, b.z + 1.1 - st * 0.02), V(b.x, b.y + 0.18, b.z), 34, dt, 99, t);
  }
  dispose() { this.water.dispose(); }
}

/** 식빵을 굽는 고양이의 실루엣 */
const loafGeometry = () => merge([new THREE.SphereGeometry(0.4, 14, 10).scale(0.8, 0.62, 1.2).translate(0, 0.2, 0), new THREE.SphereGeometry(0.2, 12, 9).translate(0, 0.36, 0.42), ...[-1, 1].map((s) => new THREE.ConeGeometry(0.07, 0.16, 5).rotateZ(-s * 0.3).translate(s * 0.12, 0.55, 0.4))]);

export interface Cast { many: Cat; milk: Cat; kid: Cat; jjabdam: Cat; tabby: Cat; bald: Cat; hop: Cat }
export class SleepingDesert {
  readonly n: NightDesert; private y: number; private bag = bagShelter(); private others: Crowd; private on = false; private blanket = hoodedBlanket();
  constructor(private s: Stage) {
    const H = flatDune(12, 60); this.n = new NightDesert(s, H, 0.007); this.y = H(0, 0); const sc = this.n.scene;
    this.bag.getObjectByName('beam')?.removeFromParent(); this.bag.position.set(0, this.y + 1.55, 0); this.bag.rotation.y = 0; ((this.bag.children[0] as THREE.Mesh).material as THREE.MeshStandardMaterial).map = null; sc.add(this.bag);
    for (let i = 0; i < 9; i++) { const a = i * 2.4 + 0.6, r = 9 + (i * 5) % 11, x = Math.sin(a) * r, z = Math.cos(a) * r * 0.8 - 2, p = catnipPlant(i); if (z > 2 && Math.abs(x) < 8) continue; p.position.set(x, H(x, z), z); sc.add(p); }
    this.others = new Crowd(Array.from({ length: 90 }, (_, i) => { const a = i * 2.399, r = 8.5 + Math.sqrt(i) * 3.1, x = Math.sin(a) * r, z = Math.cos(a) * r; return { x, y: H(x, z) - 0.04, z, face: i * 1.7, s: 1.25 + Math.sin(i * 5) * 0.2 }; }).filter((p) => !(p.z > 3 && Math.abs(p.x + 3) < 6)), loafGeometry(), new THREE.MeshStandardMaterial({ color: 0x9a7f68, roughness: 0.95 }));
    const warm = new THREE.PointLight(0xffc49a, 9, 12, 1.6); warm.position.set(-1.4, this.y + 2.2, 7); sc.add(this.others.group, warm);
  }
  update(c: Cast, dt: number, t: number, shot: string, st: number, rig: Rig) {
    const y = this.y, sc = this.n.scene, all = [c.many, c.milk, c.kid, c.jjabdam, c.tabby, c.bald, c.hop];
    if (!this.on) {
      this.on = true; this.n.enter();
      for (const q of all) { q.reach = q.lean = q.arch = 0; q.setSuit(false); q.setVisible(true); q.root.rotation.set(0, 0, 0); sc.add(q.root); }
      c.milk.wrap(this.blanket.hood, this.blanket.cape); // 목도리는 매끈이에게 갔으니, 우유는 물방울무늬 담요를 덮는다
      sc.add(c.bald.tail); c.bald.root.scale.setScalar(1.3); c.milk.root.scale.setScalar(1.36); c.milk.wag = 0.5; for (const q of [c.many, c.kid, c.jjabdam, c.tabby]) q.root.scale.setScalar(q === c.kid ? 1.1 : 1.3);
      const put = (q: Cat, x: number, dy: number, z: number, f: number) => { q.root.position.set(x, y + dy, z); q.root.rotation.y = f; };
      put(c.milk, 1.0, 0, 5.0, -0.12); put(c.kid, 2.7, 0, 4.3, -0.4); put(c.tabby, -2.6, 0, 4.2, 0.5); put(c.jjabdam, 3.7, 0, 5.3, -0.5); put(c.bald, -0.5, 0.14, 2.7, 0.1); c.hop.root.scale.set(1.5, 1.38, 1.42); c.hop.wag = 0.2; put(c.hop, 0.6, 0.14, 2.75, -0.12);
    }
    const warm = shot === 'warm'; c.many.setVisible(!warm); c.milk.setVisible(!warm);
    c.hop.root.position.x = 0.6 + (warm ? 0.95 * (1 - smoothstep(0.5, 2.2, st)) : 0);
    // 매니는 두 바퀴 돌고 눕는다
    const k = shot === 'night' ? smoothstep(0.4, 4.6, st) : 1, turning = k < 1 && st > 0.4, a = k * Math.PI * 4;
    c.many.root.position.set(-0.42 + Math.sin(a) * 0.22 * (1 - k), y, 5.05 + (Math.cos(a) - 1) * 0.22 * (1 - k)); c.many.root.rotation.y = 0.1 + a;
    const late = shot === 'bread' && st > 5.4;
    c.many.update({ mode: turning ? 'sneak' : 'loaf', speed: turning ? 1.6 : 0, time: t, dt, lookAt: late || shot === 'night' ? undefined : c.milk.headWorld(V(0, 0, 0)), sleepy: late });
    c.milk.update({ mode: 'loaf', speed: 0, time: t + 1, dt, lookAt: late || shot === 'night' ? undefined : c.many.headWorld(V(0, 0, 0)).add(V(0.5, 0, 1.15)), sleepy: late }); if (late) c.milk.wag = 0;
    [c.kid, c.jjabdam, c.tabby].forEach((q, i) => q.update({ mode: 'loaf', speed: 0, time: t + i * 2, dt, sleepy: true }));
    // 떨던 매끈이가 호빵이 옆에서 처음으로 눈을 감는다
    c.bald.update({ mode: 'loaf', speed: 0, time: t + 6, dt, lookAt: warm ? c.hop.headWorld(V(0, 0, 0)) : undefined, sleepy: !warm || st > 6 }); c.hop.update({ mode: 'loaf', speed: warm && st > 0.5 && st < 2.2 ? 0.5 : 0, time: t + 8, dt, lookAt: warm ? c.bald.headWorld(V(0, 0, 0)) : undefined, sleepy: !warm });
    c.bald.updateScarf(dt, t); this.others.update(t * 0.35, 0);
    this.n.update(dt, t, V(0, y, 3)); this.s.sound.update(0, 0, true);
    if (Math.random() < dt * 10) this.s.dust.emit({ x: (Math.random() - 0.5) * 26, y: y + Math.random() * 3, z: (Math.random() - 0.5) * 20, vy: 0.2, vx: 0.1, size: 0.05, life: 4, alpha: 0.8, color: 0xffbe3a, glow: 1 });
    if (warm) rig.aim(V(0.35 - st * 0.02, y + 1.12, 5.35 - st * 0.03), V(0.14, y + 0.86, 2.8), 47, dt, 99, t);
    else if (shot === 'night') rig.aim(V(-7.4 + st * 0.12, y + 2.5 + st * 0.05, 14.5 - st * 0.2), V(0.9, y + 2.3, 0), 44, dt, 99, t);
    else { const u = smoothstep(6, 13, st); rig.aim(V(0.1 - u * 8, y + 0.95 + u * 3.2, 8.2 - st * 0.03 + u * 13), V(0.3 + u * 1.92, y + 0.68 + u * 1.54, 5 - u * 4), 36 + u * 4, dt, late ? 2.4 : 99, t); }
  }
  dispose(c: Cast) { c.milk.wrap(); this.blanket.dispose(); this.n.dispose(); this.s.sound.update(0, 0, false); freeScene(this.n.scene, [...[c.many, c.milk, c.kid, c.jjabdam, c.tabby, c.bald, c.hop].map((q) => q.root), c.bald.tail, this.s.dust.points]); }
}
