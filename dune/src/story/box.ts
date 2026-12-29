// 1장. 고통의 상자
import * as THREE from 'three';
import { SIAMESE, actor, setFurRim } from '../cat';
import { clamp, lerp, smoothstep } from '../terrain';
import { Rig, V, freeScene, type Chapter, type Phase, type Readout, type Stage, type StoryInput } from './stage';
import { BOX, createBox, stepBox, skipBox } from './rules';
import { Space } from './space';
import { box, lamp, lightShaft, mesh, metal } from './props';

/** 대모의 두건 */
export function hoodMesh() {
  const cloth = new THREE.MeshStandardMaterial({ color: 0x2c2526, roughness: 0.9, side: THREE.DoubleSide });
  const hood = mesh(new THREE.LatheGeometry([[0.02, 0.66], [0.2, 0.62], [0.33, 0.46], [0.36, 0.24], [0.34, 0.0], [0.44, -0.3], [0.62, -0.62], [0.78, -0.86]].map(([x, y]) => new THREE.Vector2(x, y)), 48, 0.72, Math.PI * 2 - 1.44), cloth);
  { const p = hood.geometry.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 1 + 0.055 * Math.sin(Math.atan2(x, z) * 13) * clamp(0.5 - y, 0.1, 1); p.setXYZ(i, x * k, y, z * k); } hood.geometry.computeVertexNormals(); }
  return hood;
}

export class BoxChapter implements Chapter {
  private room = new THREE.Scene(); scene = this.room; cause = ''; private space: Space;
  private sim = createBox(); private rig: Rig; private elder = actor(SIAMESE); private ember: THREE.PointLight; private inside: THREE.MeshStandardMaterial; private needle = new THREE.Group(); private bt = 0;
  get result() { return this.sim.result; }

  constructor(private s: Stage) {
    const sc = this.room; this.rig = new Rig(s.cam); this.space = new Space(s.env);
    s.renderer.toneMappingExposure = 0.95; setFurRim(0.25);
    sc.background = new THREE.Color(0x050608); sc.fog = new THREE.FogExp2(0x07090c, 0.055);
    sc.environment = s.env; sc.environmentIntensity = 0.13;
    const stone = new THREE.MeshStandardMaterial({ color: 0x3c3f42, roughness: 0.62, metalness: 0.08 }), dark = new THREE.MeshStandardMaterial({ color: 0x1f2124, roughness: 0.75 });
    const floor = mesh(new THREE.PlaneGeometry(60, 60).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x24272a, roughness: 0.34, metalness: 0.25 }));
    sc.add(floor);
    const slabs: THREE.BufferGeometry[] = [], seams: THREE.BufferGeometry[] = [];
    for (let i = -6; i <= 6; i++) slabs.push(box(1.5, 16, 1.1 + (i % 2) * 0.35, i * 1.75, 8, 8.6, 0.05));
    for (const x of [-9, 9]) for (let i = 0; i < 6; i++) slabs.push(box(0.9, 16, 1.7, x, 8, 7 - i * 2.8, 0.05));
    for (let i = -8; i <= 8; i++) seams.push(box(0.03, 0.012, 40, i * 1.4, 0, 0, 0.005));
    sc.add(mesh(slabs, stone), mesh(seams, dark));
    // 대모의 높은 의자
    sc.add(mesh([box(1.7, 0.95, 1.5, 0, 0.47, 3.6, 0.04), box(1.9, 4.4, 0.3, 0, 2.2, 4.45, 0.04), box(0.24, 1.7, 1.5, -0.95, 0.85, 3.6, 0.04), box(0.24, 1.7, 1.5, 0.95, 0.85, 3.6, 0.04)], dark));
    const e = this.elder.root; e.scale.setScalar(1.55); e.position.set(0, 0.95, 3.35); e.rotation.y = Math.PI; sc.add(e);
    const hood = hoodMesh(); hood.scale.set(1.35, 1.42, 1.5); hood.position.set(0, 1.62, 2.86); hood.rotation.y = Math.PI; sc.add(hood);
    const veil = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.5, 0.78, 30, 1, true, -0.75, 1.5), new THREE.MeshStandardMaterial({ color: 0x08080a, roughness: 0.9, transparent: true, opacity: 0.5, side: THREE.DoubleSide, depthWrite: false }));
    veil.visible = false; veil.position.set(0, 1.86, 2.78); veil.rotation.y = Math.PI; sc.add(veil);

    // 상자: 매니 쪽(-z)이 열려 있다
    const steel = metal(0x4c5a50, 0.42, 0.75), g = new THREE.Group();
    g.add(mesh([box(0.72, 0.06, 0.72, 0, 0.6, 0, 0.02), box(0.72, 0.06, 0.72, 0, 0.0, 0, 0.02), box(0.06, 0.6, 0.72, -0.33, 0.3, 0, 0.02), box(0.06, 0.6, 0.72, 0.33, 0.3, 0, 0.02), box(0.66, 0.6, 0.06, 0, 0.3, 0.33, 0.02), ...[-0.2, 0, 0.2].map((x) => box(0.05, 0.03, 0.74, x, 0.64, 0, 0.01))], steel));
    this.inside = new THREE.MeshStandardMaterial({ color: 0x050505, emissive: 0xff4a10, emissiveIntensity: 0, side: THREE.DoubleSide });
    const core = mesh(new THREE.PlaneGeometry(0.6, 0.54), this.inside, false); core.position.set(0, 0.3, 0.27); core.rotation.y = Math.PI; g.add(core);
    this.ember = new THREE.PointLight(0xff5a1c, 0, 5, 1.6); this.ember.position.set(0, 0.3, -0.3); g.add(this.ember);
    g.position.set(0.14, 0.12, 0.98); sc.add(g, mesh(box(0.95, 0.12, 0.95, 0.14, 0.06, 0.98, 0.02), dark));
    // 목에 겨눈 주사기
    const glass = new THREE.MeshPhysicalMaterial({ color: 0xbfe8d0, roughness: 0.08, transparent: true, opacity: 0.55, emissive: 0x2f8f58, emissiveIntensity: 0.35 }), n = this.needle;
    n.add(mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.34, 20), glass), mesh([new THREE.CylinderGeometry(0.055, 0.055, 0.03, 20).translate(0, 0.18, 0), new THREE.CylinderGeometry(0.014, 0.014, 0.2, 10).translate(0, 0.27, 0), new THREE.CylinderGeometry(0.05, 0.05, 0.02, 20).translate(0, 0.37, 0), new THREE.CylinderGeometry(0.02, 0.045, 0.05, 16).translate(0, -0.19, 0), new THREE.CylinderGeometry(0.003, 0.004, 0.24, 6).translate(0, -0.33, 0)], metal(0xc9ccd2, 0.25, 0.9)));
    const arm = mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(0, 0.36, 0), V(0.05, 0.8, 0), V(0.5, 1.5, 0.6), V(1.2, 1.4, 1.8), V(1.1, 0.4, 2.6)]), 40, 0.022, 8), metal(0x33363a, 0.4, 0.8)); n.add(arm);
    sc.add(n);

    const key = new THREE.SpotLight(0xbcd2ff, 330, 30, 0.42, 0.7, 1.7); key.position.set(-5.5, 10.5, -1.5); key.target.position.set(0, 0.4, 1.0); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.bias = -0.0005; key.shadow.normalBias = 0.02;
    const back = new THREE.SpotLight(0xffd9a8, 90, 22, 0.5, 0.9, 1.7); back.position.set(4.5, 5, 6.5); back.target.position.set(0, 0.8, 0.4);
    const eye = new THREE.PointLight(0xc8dcff, 2.2, 6, 1.6); eye.position.set(-1.1, 1.7, 1.9);
    sc.add(key, key.target, back, back.target, eye, new THREE.HemisphereLight(0x6f86a8, 0x14110e, 0.35));
    const shaft = lightShaft(0.8, 2.9, 12.5, 0x9db9e8, 0.085); shaft.position.set(0, 0, 0.8); shaft.rotation.z = 0.5; sc.add(shaft);
    sc.add(mesh(box(0.35, 7, 0.05, 0, 9.4, 7.95, 0.01), lamp(0xa9c4ff, 2.4), false));
    s.cat.setSuit(false); s.cat.setScarf(false); s.cat.setBlue(0); s.cat.root.scale.setScalar(1.3); s.cat.root.position.set(0, 0, 0); s.cat.root.rotation.set(0, 0, 0); s.cat.setVisible(true);
    sc.add(s.cat.root, s.dust.points); s.dust.ground = () => 0; s.dust.clear();
    s.score.play('hush');
  }

  win() { skipBox(this.sim); }
  update(dt: number, t: number, i: StoryInput, phase: Phase, pt: number, shot: string, st: number): Readout {
    const out = shot === 'space' || shot === 'ships'; this.scene = out ? this.space.scene : this.room; this.rig.shot(phase === 'play' ? 'play' : shot);
    if (out) { this.space.update(t, dt, shot, st, this.rig); return {}; }
    const { cat, dust, sound, grade } = this.s, b = this.sim;
    if (phase === 'play') {
      stepBox(b, i.space, dt);
      for (const e of b.events.splice(0)) {
        if (e === 'in') sound.boom(0.35, 50, 0.5); if (e === 'out') sound.hit('lowpass', 700, 0.7, 0.12, 0.3, 1.2);
        if (e === 'breath') { this.s.talk.say(b.breath); sound.whisper(); this.rig.shake = 0.03 + b.breath * 0.01; }
        if (e === 'lost') { sound.hiss(); sound.lose(); } if (e === 'won') sound.win();
      }
      if ((this.bt -= dt) < 0) { this.bt = lerp(1.05, 0.42, b.fear / 100); sound.boom(0.16 + b.fear / 260, 44, 0.24); }
    }
    const inBox = phase === 'play' || (phase === 'intro' && shot === 'needle' && st > 1), pain = phase === 'play' ? clamp(0.25 + b.breath * 0.1 + b.fear / 160, 0, 1.2) : 0;
    const paw = phase === 'outro' && shot === 'paw';
    cat.reach += ((paw ? 0.82 : inBox && b.result !== 'lost' ? 1 : 0) - cat.reach) * (1 - Math.exp(-dt * (b.result === 'lost' ? 14 : 3)));
    cat.root.position.x = Math.sin(t * 47) * 0.004 * pain; cat.root.position.z = Math.sin(t * 39) * 0.003 * pain - (phase === 'outro' ? 0.6 * smoothstep(0, 0.9, pt) : 0);
    cat.update({ mode: 'idle', speed: 0, time: t, dt, lookAt: paw && st > 2.4 ? V(0.16, 0.5, 0.35) : phase === 'play' ? (b.fear > 60 ? V(0.1, 0.4, 1.2) : V(0, 1.75, 3)) : shot === 'needle' ? this.needle.position : V(0, 1.75, 3), sleepy: phase === 'play' && b.ok && b.inhale === false && b.fear < 45 });
    this.elder.update({ mode: 'loaf', speed: 0, time: t + 3, dt, lookAt: V(0, 0.9, 0.2) });
    const flick = 0.75 + 0.25 * Math.sin(t * 23) * Math.sin(t * 7.1);
    this.ember.intensity = pain * 13 * flick; this.inside.emissiveIntensity = pain * 2.6 * flick;
    grade.uPain.value = phase === 'play' ? clamp((b.fear - 25) / 75, 0, 1) * 0.9 : 0;
    const near = phase === 'intro' ? (shot === 'needle' ? clamp(0.35 + st * 0.5, 0, 1) : 0) : phase === 'play' ? 1 : clamp(1 - pt, 0, 1), jab = b.result === 'lost' ? 0.09 : 0;
    const tip = V(lerp(1.5, 0.52 - jab, near), lerp(2.6, 1.02, near), lerp(1.2, 0.36, near)); this.needle.position.copy(tip).add(V(0.33, 0.24, 0)); this.needle.rotation.z = -0.95;
    this.needle.position.y += Math.sin(t * 1.3) * 0.008;
    if (pain > 0.3 && Math.random() < dt * 26 * pain) dust.emit({ x: 0.14 + (Math.random() - 0.5) * 0.4, y: 0.3 + Math.random() * 0.3, z: 0.6, vx: (Math.random() - 0.5) * 0.2, vy: 0.5 + Math.random() * 0.6, vz: -0.25, size: 0.018, life: 1.2, alpha: 1, color: 0xff7a2a, glow: 1 });
    if (Math.random() < dt * 9) dust.emit({ x: (Math.random() - 0.5) * 4, y: Math.random() * 3, z: (Math.random() - 0.3) * 4, vx: 0.03, vy: -0.03, size: 0.012, life: 5, alpha: 0.5, color: 0xaec4e8, glow: 1 });

    // 컷: 넓은 방 → 대모 → 매니 → 주사기, 시험 중에는 매니의 얼굴로 천천히 다가간다
    const r = this.rig;
    if (shot === 'room' && phase !== 'play') r.aim(V(-3.4 + st * 0.12, 1.5, -5.4 + st * 0.18), V(0, 1.5, 3), 36, dt, 99, t);
    else if (shot === 'elder' && phase !== 'play') r.aim(V(-0.75 + st * 0.01, 1.35, 0.55 + st * 0.02), V(0.02, 1.72, 2.8), 30, dt, 99, t);
    else if ((shot === 'many' || shot === 'face') && phase !== 'play') r.aim(V(0.8 - st * 0.01, 1.35, (phase === 'outro' ? 1.85 : 2.25) - st * 0.02), V(0, 0.93, phase === 'outro' ? -0.2 : 0.35), 30, dt, 99, t);
    else if (shot === 'needle' && phase === 'intro') r.aim(V(1.25 - st * 0.04, 1.32, 2.35), V(0.3, 1.02, 0.45), 27, dt, 99, t);
    else if (phase === 'play') {
      const k = clamp(b.t / (BOX.breaths * (BOX.inhale + BOX.exhale)), 0, 1), e = k * k * (3 - 2 * k), a = lerp(-0.72, -0.34, e);
      r.aim(V(Math.sin(a) * lerp(2.7, 1.75, e) + 0.05, lerp(1.05, 1.12, e), 0.45 + Math.cos(a) * lerp(2.7, 1.75, e)), V(0.05, lerp(0.68, 0.9, e), 0.42), 33, dt, 5, t);
    } else r.aim(V(2.35 - st * 0.03, 0.98, 0.72), V(0, 0.6, 0.08), 36, dt, 99, t);
    if (phase !== 'play') return {};
    const cyc = BOX.inhale + BOX.exhale, c = b.t % cyc, rr = c < BOX.inhale ? c / BOX.inhale : 1 - (c - BOX.inhale) / BOX.exhale;
    return { goal: `숨 ${Math.min(b.breath + 1, BOX.breaths)} / ${BOX.breaths}`, cue: b.inhale ? '들이쉬기: <kbd>Space</kbd> 누르고 있기' : '내쉬기: 떼기', breath: { r: rr, press: b.inhale, ok: b.ok }, gauges: [{ label: '두려움', value: b.fear / 100, hot: b.fear > 65 }] };
  }
  dispose() { setFurRim(1); freeScene(this.space.scene, []); freeScene(this.room, [this.s.cat.root, this.elder.root, this.s.dust.points]); this.s.cat.reach = 0; this.s.grade.uPain.value = 0; }
}
