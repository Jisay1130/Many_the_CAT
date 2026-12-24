// 오이 가문의 장면: 검은 식초에서 떠오르는 대공, 빗속의 군대, 절벽을 떠오르는 정찰대
import * as THREE from 'three';
import { SPHYNX, TABBY, actor, setFurRim, type Cat } from '../cat';
import { SUN_DIR, createSand, createSky, createSun, aimSun, rockGeo, sharedNoise } from '../world';
import { noise2, smoothstep } from '../terrain';
import { Crowd, box, cucumberGeometry, lamp, lightShaft, mesh } from './props';
import { V, freeScene, type Rig, type Stage } from './stage';

/** 검은 물낯. 잔물결만 희게 빛난다 */
const inkMaterial = (light: number) => new THREE.ShaderMaterial({ uniforms: { uNoise: sharedNoise(), uT: { value: 0 }, uL: { value: light }, uC: { value: new THREE.Vector4(0, 0, 0, 0) } },
  vertexShader: 'varying vec3 w; void main(){ vec4 p=modelMatrix*vec4(position,1.); w=p.xyz; gl_Position=projectionMatrix*viewMatrix*p; }',
  fragmentShader: `varying vec3 w; uniform sampler2D uNoise; uniform float uT,uL; uniform vec4 uC; float n(vec2 p){ return texture2D(uNoise,p/64.).g; }
    void main(){ vec2 p=w.xz; float r=length(p-uC.xy), e=.03; vec2 q=p*2.2+vec2(uT*.5,uT*.32);
      float h=n(q)+n(p*6.-uT*.7)*.35, hx=n(q+vec2(e*8.,0.))+n(p*6.-uT*.7+vec2(e*8.,0.))*.35, hz=n(q+vec2(0.,e*8.))+n(p*6.-uT*.7+vec2(0.,e*8.))*.35;
      float ring=cos(r*5.-uT*4.)*exp(-r*.35)*uC.w; vec3 N=normalize(vec3((h-hx)*.5+ring*.12*(p.x-uC.x)/max(r,.1),1.,(h-hz)*.5+ring*.12*(p.y-uC.y)/max(r,.1)));
      vec3 v=normalize(cameraPosition-w), l=reflect(-v,N); float s=pow(max(dot(l,normalize(vec3(-.12,1.,.34))),0.),26.); float f=pow(1.-max(dot(v,N),0.),4.);
      gl_FragColor=vec4(vec3(.006,.007,.009)+vec3(.85,.93,1.)*s*uL+vec3(.05,.06,.07)*f*uL,1.); }` });

/** 오이 가문의 별. 색이 거의 없는 곳이다 */
export class Lair {
  readonly scene = new THREE.Scene(); private bald: Cat = actor(SPHYNX); private lord = new THREE.Group(); private gown: THREE.Mesh; private hall = new THREE.Group(); private yard = new THREE.Group(); private ink = inkMaterial(1.5); private wet = inkMaterial(0.5); private army: Crowd; private rain: THREE.LineSegments; private bolt = 0; private boltAt = 1.4; private singer = new THREE.Group(); private lids: THREE.Mesh; private at = ''; private flash: THREE.DirectionalLight; private front = new THREE.DirectionalLight(0xdfe8f0, 2); private spot: THREE.SpotLight; private hemi = new THREE.HemisphereLight(0xb8c4d0, 0x1a1c1e, 0.35);
  constructor(private s: Stage) {
    const sc = this.scene; sc.background = new THREE.Color(0x040506); sc.fog = new THREE.FogExp2(0x0a0c0e, 0.03); sc.environment = s.env; sc.environmentIntensity = 0.06;
    const slab = new THREE.MeshStandardMaterial({ color: 0x24272a, roughness: 0.5, metalness: 0.3 });
    // 둥근 천장 아래의 검은 못
    const H = this.hall; H.add(new THREE.Mesh(new THREE.CircleGeometry(5.2, 64).rotateX(-Math.PI / 2).translate(0, 0.12, 0), this.ink), mesh([new THREE.TorusGeometry(5.35, 0.3, 10, 96).rotateX(Math.PI / 2).translate(0, 0.1, 0), new THREE.RingGeometry(5.3, 30, 96).rotateX(-Math.PI / 2)], slab));
    const rib: THREE.BufferGeometry[] = []; for (let i = 0; i < 22; i++) { const a = (i / 22) * Math.PI * 2; rib.push(new THREE.TorusGeometry(11.5, 0.42, 8, 40, Math.PI * 0.52).translate(0, 0, 0).rotateY(a)); } rib.push(new THREE.CylinderGeometry(12, 12, 9, 64, 1, true)); slab.side = THREE.DoubleSide; H.add(mesh(rib, slab));
    // 대공: 사람 셋은 들어갈 오이. 검은 자락이 식초까지 늘어진다
    const skin = new THREE.MeshPhysicalMaterial({ color: 0x5d7d46, roughness: 0.32, clearcoat: 0.8, clearcoatRoughness: 0.25 }), g = cucumberGeometry(), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), w = 1 + 0.12 * smoothstep(0.55, 0.62, noise2(x * 26 + 5, y * 22 + z * 26)), belly = 1 + 0.38 * smoothstep(0.75, 0.25, y); p.setXYZ(i, x * w * belly, y, z * w * belly); } g.computeVertexNormals();
    const L = this.lord; L.add(mesh(g.scale(3.1, 3.3, 3.1), skin));
    L.add(mesh([-1, 1].map((k) => new THREE.SphereGeometry(0.1, 16, 12).scale(1.5, 0.42, 0.6).rotateZ(k * 0.28).translate(k * 0.24, 2.92, 0.6)), lamp(0xffe39a, 2.2), false)); this.lids = mesh([-1, 1].map((k) => new THREE.SphereGeometry(0.035, 10, 8).scale(1, 1.1, 0.6).translate(k * 0.23, 2.9, 0.67)), new THREE.MeshBasicMaterial({ color: 0x050505 }), false); L.add(this.lids);
    L.add(mesh([new THREE.TorusGeometry(0.2, 0.022, 8, 24, Math.PI * 0.8).rotateZ(Math.PI * 1.1).translate(0, 2.62, 0.63)], new THREE.MeshStandardMaterial({ color: 0x141c10, roughness: 0.6 }), false));
    const robe = new THREE.LatheGeometry([[1.0, 0.3], [1.12, -0.5], [1.1, -1.8], [1.2, -3.2], [1.7, -5.0], [2.6, -6.4]].map(([x, y]) => new THREE.Vector2(x, y)).reverse(), 72), q = robe.attributes.position;
    for (let i = 0; i < q.count; i++) { const x = q.getX(i), y = q.getY(i), z = q.getZ(i), k = 1 + 0.11 * Math.sin(Math.atan2(x, z) * 15 + y) * smoothstep(0, -2, y); q.setXYZ(i, x * k, y, z * k); } robe.computeVertexNormals();
    this.gown = mesh(robe, new THREE.MeshStandardMaterial({ color: 0x07080a, roughness: 0.18, metalness: 0.55, side: THREE.DoubleSide })); this.gown.position.y = 1.7; L.add(this.gown); H.add(L);
    const shaft = lightShaft(1.6, 5.4, 15, 0xcfdcec, 0.12); H.add(shaft); sc.add(H);
    // 비 내리는 연병장
    const Y = this.yard; Y.visible = false; Y.add(new THREE.Mesh(new THREE.PlaneGeometry(260, 260).rotateX(-Math.PI / 2), this.wet));
    const list = Array.from({ length: 1150 }, (_, i) => { const c = i % 46, r = Math.floor(i / 46); return { x: (c - 22.5) * 1.75 + (c >= 23 ? 3 : -3), y: 0, z: -6 - r * 2.3, face: 0, s: 1.75 + Math.sin(i * 5) * 0.06 }; }); this.army = new Crowd(list, cucumberGeometry(), new THREE.MeshStandardMaterial({ color: 0x9fb0a0, roughness: 0.22, metalness: 0.15 }), undefined, false); Y.add(this.army.group);
    const tower = [box(5, 11, 5, 0, 5.5, -64, 0.2), box(9, 5, 9, 0, 2.5, -64, 0.2), ...[-34, -17, 17, 34].map((x) => box(3.4, 26 + Math.abs(x) * 0.3, 3.4, x, 13, -72, 0.2)), box(120, 7, 6, 0, 3.5, -78, 0.3)]; Y.add(mesh(tower, slab));
    this.singer.add(mesh(cucumberGeometry().scale(3.4, 4.2, 3.4), new THREE.MeshStandardMaterial({ color: 0xcfd6cc, roughness: 0.4 })), mesh(new THREE.ConeGeometry(2.1, 3.6, 40, 1, true).translate(0, 1.2, 0), new THREE.MeshStandardMaterial({ color: 0x101214, roughness: 0.6, side: THREE.DoubleSide }))); this.singer.position.set(0, 11, -64); this.singer.scale.setScalar(1.5); Y.add(this.singer);
    const N = 2600, P = new Float32Array(N * 6); for (let i = 0; i < N; i++) { const x = (Math.random() - 0.5) * 40, y = Math.random() * 16, z = 9 - Math.random() * 46; P.set([x, y, z, x + 0.06, y + 0.42 + Math.random() * 0.3, z], i * 6); }
    this.rain = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(P, 3)), new THREE.LineBasicMaterial({ color: 0xdfeaf2, transparent: true, opacity: 0.4, depthWrite: false })); this.rain.frustumCulled = false; Y.add(this.rain);
    this.spot = new THREE.SpotLight(0xdfe9f5, 1500, 60, 0.42, 0.8, 1.7); this.spot.castShadow = true; this.spot.shadow.mapSize.set(1024, 1024); this.spot.shadow.normalBias = 0.05; this.flash = new THREE.DirectionalLight(0xcfe0ff, 0.5); this.flash.position.set(-8, 14, -30); this.front.position.set(-7, 6, 9); sc.add(Y, this.front, this.spot, this.spot.target, this.hemi, this.flash);
  }
  update(dt: number, t: number, shot: string, st: number, rig: Rig) {
    const { sound, dust, renderer, grade } = this.s, first = shot !== this.at, yard = shot === 'rain'; this.at = shot; const L = this.lord, b = this.bald;
    if (first) {
      grade.uNight.value = 0; renderer.toneMappingExposure = 0.95; setFurRim(0.35); dust.uniforms.uTint.value.setRGB(1, 1, 1); if (dust.points.parent !== this.scene) { this.scene.add(dust.points); dust.ground = () => 0; dust.clear(); }
      this.hall.visible = !yard; this.yard.visible = yard; b.root.visible = !yard; this.flash.intensity = yard ? 1.2 : 0; (this.scene.fog as THREE.FogExp2).density = yard ? 0.017 : 0.03; (this.scene.fog as THREE.FogExp2).color.setHex(yard ? 0x59646b : 0x0c0f12); (this.scene.background as THREE.Color).setHex(yard ? 0x59646b : 0x040506); this.hemi.intensity = yard ? 4.2 : 0.9; this.spot.position.set(yard ? 0 : -2.4, yard ? 34 : 15, yard ? -30 : 7); this.spot.target.position.set(0, yard ? 8 : 1, yard ? -64 : 0); this.spot.intensity = yard ? 5000 : 620; this.front.intensity = yard ? 0.5 : 1.0;
      b.setSuit(true, 0); b.setScarf(false); b.root.scale.setScalar(1.45); b.root.position.set(1.5, 0.1, 5.9); b.root.rotation.set(0, Math.PI + 0.35, 0); this.scene.add(b.root);
    }
    grade.uMono.value = 0.62;
    if (yard) { // 비와 낮은 노래
      sound.scene(0, 0.55); this.wet.uniforms.uT.value = t; const p = this.rain.geometry.attributes.position as THREE.BufferAttribute, a = p.array as Float32Array; for (let i = 0; i < a.length; i += 6) { const d = dt * 17; a[i + 1] -= d; a[i + 4] -= d; if (a[i + 1] < 0) { a[i + 1] += 16; a[i + 4] += 16; } } p.needsUpdate = true;
      for (let k = 0; k < 3; k++) if (Math.random() < dt * 60) dust.emit({ x: (Math.random() - 0.5) * 14, y: 0.05, z: 3 - Math.random() * 12, vy: 0.9, vx: (Math.random() - 0.5) * 0.5, size: 0.05, life: 0.25, alpha: 0.5, color: 0xcfe0ea, glow: 1, g: -4 });
      if ((this.boltAt -= dt) < 0) { this.boltAt = 2.4 + Math.random() * 2.4; this.bolt = 1; sound.thunder(); } this.bolt *= Math.exp(-dt * 6); this.flash.intensity = 1.2 + this.bolt * 9; this.army.update(t * 0.5, 0.1); this.singer.rotation.z = Math.sin(t * 0.9) * 0.05; this.singer.scale.y = 1.5 + Math.sin(t * 5.2) * 0.008;
      const w = st < 5.2 ? 0 : 1; rig.shot(shot + w); if (w) rig.aim(V(-5.5 + st * 0.12, 1.0, 1.0), V(1.5, 1.9, -14), 42, dt, 99, t); else rig.aim(V(0, 3.2 + st * 0.55, 8 - st * 0.5), V(0, 5.4, -40), 44, dt, 99, t); return;
    }
    sound.scene(0, 0); const up = shot === 'bath' ? smoothstep(1.2, 7.8, st) : 1, y = -3.3 + up * 4.7 + Math.sin(t * 0.8) * 0.06 * up; L.position.set(0, y, 0); L.rotation.set(0, shot === 'smooth' ? 0.24 : Math.sin(t * 0.3) * 0.06, Math.sin(t * 0.6) * 0.02); this.lids.position.x = shot === 'smooth' ? 0.05 : Math.sin(t * 0.7) * 0.02; this.lids.position.y = shot === 'smooth' ? -0.03 : 0;
    this.ink.uniforms.uT.value = t; this.ink.uniforms.uC.value.set(0, 0, 0, shot === 'bath' ? 1 : 0.5); if (shot === 'bath' && st >= 1.2 && st - dt < 1.2) sound.boom(1, 36, 3);
    if (Math.random() < dt * 34 * (1 - up * 0.5)) { const a = Math.random() * 6.28, r = 0.6 + Math.random() * 0.3; dust.emit({ x: Math.cos(a) * r, y: Math.max(0.2, y + 1.6 * Math.random() + 0.4), z: Math.sin(a) * r, vy: -0.4, size: 0.05, life: 1.2, alpha: 0.9, color: 0x050607, g: -6 }); }
    if (Math.random() < dt * 14) dust.emit({ x: (Math.random() - 0.5) * 9, y: 0.3, z: (Math.random() - 0.5) * 9, vy: 0.5, vx: 0.1, size: 1.5, life: 4, alpha: 0.05, grow: 1.4, color: 0xc8d4d8 });
    b.root.position.x = 1.5 + Math.sin(t * 55) * 0.007; b.update({ mode: 'loaf', speed: 0, time: t, dt, lookAt: V(0, y + 2.9, 0) });
    if (shot === 'bath') rig.aim(V(-1.3 + st * 0.07, 1.35 + st * 0.03, 11.8 - st * 0.1), V(0.1, 1.5 + up * 1.35, 0), 44, dt, 99, t); else rig.aim(V(3.5 - st * 0.03, 1.0, 9.6 - st * 0.02), V(0.75, 2.35, 1.6), 47, dt, 99, t);
  }
  leave() { setFurRim(1); this.s.grade.uMono.value = 0; this.s.sound.scene(0, 0); this.bald.root.visible = false; }
  dispose() { this.leave(); this.bald.root.visible = true; freeScene(this.scene, [this.bald.root, this.s.cat.root, this.s.dust.points]); }
}

/** 붉은 낮, 절벽을 소리 없이 떠오르는 정찰대와 바위 뒤에 엎드린 둘 */
export class Cliff {
  readonly scene = new THREE.Scene(); private sky = createSky(); private sun = createSun(); private squad: Crowd; private chief = actor(TABBY); private list: { x: number; y: number; z: number; face: number; s: number }[]; private y0: number[]; private on = false;
  constructor(private s: Stage) {
    const sc = this.scene; sc.fog = new THREE.FogExp2(0xd8622a, 0.0062); sc.environment = s.env; sc.environmentIntensity = 0.45; this.sun.color.set(0xff8a4a); this.sun.intensity = 4.4; const q = this.sun.shadow.camera; q.left = q.bottom = -40; q.right = q.top = 40; q.far = 260; q.updateProjectionMatrix(); this.sun.shadow.normalBias = 0.12;
    sc.add(this.sky.mesh, this.sun, this.sun.target, new THREE.HemisphereLight(0xe8a07a, 0x7a3a1c, 0.7));
    const { mat } = createSand(), g = new THREE.PlaneGeometry(300, 300, 140, 140).rotateX(-Math.PI / 2), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, noise2(p.getX(i) * 0.05, p.getZ(i) * 0.05) * 3.4 - 1.6); g.computeVertexNormals(); g.setAttribute('aRock', new THREE.BufferAttribute(new Float32Array(p.count), 1)); const sand = new THREE.Mesh(g, mat); sand.receiveShadow = true; sc.add(sand);
    // 켜켜이 깎인 절벽. 해가 비스듬히 스친다
    const c = new THREE.PlaneGeometry(190, 74, 260, 150).translate(0, 37, 0), v = c.attributes.position; for (let i = 0; i < v.count; i++) { const x = v.getX(i), y = v.getY(i), fold = noise2(x * 0.055 + 3, y * 0.012) * 15 + Math.abs(noise2(x * 0.17, y * 0.03 + 8) - 0.5) * 9, bed = Math.floor(y / 4.6 + noise2(x * 0.05, 4) * 1.4); v.setXYZ(i, x, y, fold - bed * 0.62 + noise2(x * 0.6, y * 0.8) * 1.0); } c.computeVertexNormals();
    const rock = new THREE.MeshStandardMaterial({ color: 0xa9673f, roughness: 0.96, side: THREE.DoubleSide }); const wall = mesh(c, rock); wall.position.set(0, -2, 32); wall.rotation.y = Math.PI; sc.add(wall);
    const near = new THREE.MeshStandardMaterial({ color: 0x7c4a2e, roughness: 0.96, flatShading: true }); for (const [x, z, k, r] of [[-1.7, -23.4, 1.5, 0], [1.9, -22.6, 1.25, 2], [4.2, -24.4, 2.4, 1], [-5.4, -23.6, 2.6, 4]]) { const m = mesh(rockGeo(r, 5), near); m.position.set(x, -0.2, z); m.scale.set(k, k * 0.72, k); m.rotation.y = x; sc.add(m); }
    this.list = Array.from({ length: 34 }, (_, i) => { const r = Math.sin(i * 91.7) * 0.5 + 0.5, k = Math.sin(i * 47.3) * 0.5 + 0.5; return { x: -26 + r * 50, y: 0, z: 8.5 + k * 5, face: 0, s: 2.6 + k * 0.4 }; }); this.y0 = this.list.map((_, i) => -4 + (Math.sin(i * 23.1) * 0.5 + 0.5) * 27);
    this.squad = new Crowd(this.list, cucumberGeometry(), new THREE.MeshStandardMaterial({ color: 0x3c5a30, roughness: 0.42, metalness: 0.2 })); sc.add(this.squad.group);
  }
  update(dt: number, t: number, shot: string, st: number, rig: Rig) {
    const { cat, dust, sound, renderer } = this.s, c = this.chief;
    if (!this.on) { this.on = true; renderer.toneMappingExposure = 0.82; setFurRim(0.8); this.scene.add(cat.root, cat.tail, c.root, dust.points); dust.clear(); c.root.visible = true; c.setSuit(true, 2); c.root.scale.setScalar(1.38); }
    const hide = shot === 'hide', u = st + (hide ? 6 : 0); cat.root.position.set(-0.62, 0.05, -25.6); cat.root.rotation.set(0, 0.1, 0); c.root.position.set(0.62, 0.05, -25.5); c.root.rotation.set(0, -0.1, 0);
    this.list.forEach((q, i) => { q.y = this.y0[i] + smoothstep(0, 1.5, u - (i % 6) * 0.35) * Math.max(0, u - (i % 6) * 0.35) * 2.3; }); this.squad.update(t * 0.6, 0);
    for (const q of this.list) if (Math.random() < dt * 1.6) dust.emit({ x: q.x, y: q.y - 0.4, z: q.z, vy: -1.2, vx: 0.6, size: 0.7, life: 1.6, alpha: 0.12, grow: 1.8 });
    cat.update({ mode: 'loaf', speed: 0, time: t, dt, lookAt: hide ? c.headWorld(V(0, 0, 0)) : V(-2, 18, 10) }); c.update({ mode: 'loaf', speed: 0, time: t + 2, dt, lookAt: hide && st < 2.6 ? cat.headWorld(V(0, 0, 0)) : V(3, 18, 10) }); cat.updateScarf(dt, t); this.sky.uniforms.uTime.value = t; aimSun(this.sun, V(0, 4, -6), SUN_DIR); sound.scene(0, 0.3);
    if (hide) rig.aim(V(0.5, 0.92, -22.7 + st * 0.02), V(-0.02, 0.62, -25.5), 38, dt, 99, t); else rig.aim(V(-1.2 + st * 0.1, 1.5, -29.4), V(0, 7.4 + st * 0.5, 6), 56, dt, 99, t);
  }
  dispose() { this.s.sound.scene(0, 0); const k = this.s.cat; freeScene(this.scene, [k.root, k.tail, this.chief.root, this.s.dust.points]); }
}
