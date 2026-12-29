// 5장 동굴의 방어막 결투와 8장 흑백 투기장. 규칙은 같고 무대와 상대가 다르다.
import * as THREE from 'three';
import { HOPPANG, KID, MILK, JJABDAM, SIAMESE, SPHYNX, TABBY, actor, setFurRim, type Cat } from '../cat';
import { hoodMesh } from './box';
import { Mirror, SleepingDesert } from './ending';
import { Cliff } from './villain';
import { createSand, rockGeo, sharedNoise } from '../world';
import { clamp, lerp, noise2, smoothstep } from '../terrain';
import { Rig, V, freeScene, type Chapter, type Phase, type Readout, type Stage, type StoryInput } from './stage';
import { ARENA, CAVE, createDuel, stepDuel, type Side, skipDuel } from './rules';
import { Crowd, Shield, box, cageMesh, cucumberGeometry, figureGeometry, lightShaft, mesh } from './props';

const GAP = 1.55;
export class DuelChapter implements Chapter {
  private room = new THREE.Scene(); scene = this.room; cause = '';
  private milk = actor(MILK); private pals = [actor(KID), actor(JJABDAM)]; private chief = actor(TABBY); private hop = actor(HOPPANG); private cage = new THREE.Group(); private mirror: Mirror | null = null; private night: SleepingDesert | null = null; private warm = 0;
  private sim; private rig: Rig; private foe: Cat; private pivot = new THREE.Group(); private crowd: Crowd; private mine = new Shield(); private theirs = new Shield();
  private slide = 0; private lunge = 0; private cheer = 0; private hurt = 0; private spin = 0; private slow = 0; private ink = { uT: { value: 0 }, uB: { value: Array.from({ length: 5 }, () => new THREE.Vector4(0, 1, 0, -1)) }, uMono: { value: 1 } };
  private nextInk = 0; private tick = 0; private light!: THREE.DirectionalLight | THREE.SpotLight;
  private cliff: Cliff | null = null; private out = false; private spots: THREE.Mesh[] = []; private elder = actor(SIAMESE); private hood: THREE.Mesh | null = null;
  get result() { return this.sim.result; }

  constructor(private s: Stage, private arena: boolean) {
    this.sim = createDuel(arena ? ARENA : CAVE, (Math.random() * 1e9) | 0);
    this.rig = new Rig(s.cam);
    const sc = this.room; sc.environment = s.env;
    this.foe = actor(arena ? SPHYNX : TABBY); this.foe.root.visible = true; this.foe.setSuit(true, arena ? 0 : 1);
    this.crowd = arena ? this.buildArena() : this.buildCave();
    sc.add(this.crowd.group, this.pivot);
    const c = s.cat; c.setSuit(true, 0); c.setScarf(true, true); c.setVisible(true); c.root.scale.setScalar(1.3); c.root.position.set(0, 0, 0); c.root.rotation.set(0, 0, 0); c.setBlue(arena ? 1 : 0.35);
    this.foe.root.scale.setScalar(arena ? 1.45 : 1.38);
    this.pivot.add(c.root, this.foe.root); sc.add(c.tail); this.foe.setScarf(false);
    this.cast();
    if (!arena) { c.root.add(this.mine.mesh); this.foe.root.add(this.theirs.mesh); }
    sc.add(s.dust.points); s.dust.ground = () => 0; s.dust.clear();
    s.score.play(arena ? 'arena' : 'desert');
  }

  /** 지켜보는 친구들. 굴에서는 둘레에 앉아 있고, 투기장에는 우유가 갇혀 있다 */
  private cast() {
    const sc = this.room;
    this.pals.forEach((q, i) => { q.setSuit(true, 0); q.setScarf(false); q.root.scale.setScalar(i ? 1.3 : 1.1); q.root.visible = !this.arena; const a = -1.08 - i * 0.24; q.root.position.set(-Math.sin(a) * 4.75, 0, -Math.cos(a) * 4.75); q.root.rotation.set(0, a, 0); sc.add(q.root); });
    // 굴의 난로 호빵이. 옆으로 조금 더 동그랗다
    { const h = this.hop; h.setSuit(false); h.setScarf(false); h.root.visible = !this.arena; h.root.scale.set(1.62, 1.5, 1.55); h.wag = 0.3; const a = -1.66; h.root.position.set(-Math.sin(a) * 4.6, 0, -Math.cos(a) * 4.6); h.root.rotation.set(0, a, 0); sc.add(h.root); }
    if (!this.arena) { // 침과 앞발 도장
      const wet = new THREE.MeshStandardMaterial({ color: 0x3a2114, roughness: 0.12, metalness: 0.1, transparent: true, opacity: 0.9, polygonOffset: true, polygonOffsetFactor: -2 }), blot = (r: number, x: number, z: number) => new THREE.CircleGeometry(r, 20).rotateX(-Math.PI / 2).translate(x, 0, z);
      this.spots = [mesh([blot(0.11, 0, 0), blot(0.045, 0.15, 0.05), blot(0.03, -0.12, 0.1)], wet, false), mesh([blot(0.052, 0, 0), ...[-0.06, -0.022, 0.022, 0.06].map((x, i) => blot(0.02, x, 0.07 - (i % 3 ? 0 : 0.018)))], wet, false)]; for (const m of this.spots) { m.visible = false; m.position.y = 0.012; this.pivot.add(m); } return;
    }
    { const e = this.elder, f = (this.hood = hoodMesh()); e.setSuit(false); e.setScarf(false); e.root.scale.setScalar(1.55); e.root.visible = f.visible = false; f.scale.set(1.35, 1.42, 1.5); sc.add(e.root, f); }
    const h = this.milk, c = this.chief; h.setSuit(false); h.setScarf(false); h.root.visible = true; h.wag = 0.2; h.root.scale.setScalar(1.5);
    this.cage.position.set(-6.2, 0, 2.6); this.cage.rotation.y = 2.09; h.root.position.copy(this.cage.position); h.root.rotation.set(0, this.cage.rotation.y, 0);
    this.cage.add(cageMesh());
    c.setSuit(true, 1); c.setScarf(false); c.root.visible = false; c.root.scale.setScalar(1.38); sc.add(this.cage, h.root, c.root, this.foe.tail);
    this.mirror = new Mirror(); this.mirror.group.position.set(3.5, 0, -3); sc.add(this.mirror.group);
    this.night = new SleepingDesert(this.s); this.s.dust.ground = () => 0; this.s.dust.uniforms.uTint.value.setRGB(1, 1, 1);
  }

  private ground(size: number, amp: number) {
    const { mat } = createSand(), g = new THREE.PlaneGeometry(size, size, 90, 90).rotateX(-Math.PI / 2), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const d = Math.hypot(p.getX(i), p.getZ(i)); p.setY(i, noise2(p.getX(i) * 0.4, p.getZ(i) * 0.4) * amp * clamp((d - 4) / 6, 0, 1)); }
    g.computeVertexNormals(); g.setAttribute('aRock', new THREE.BufferAttribute(new Float32Array(p.count), 1));
    const m = new THREE.Mesh(g, mat); m.receiveShadow = true; return m;
  }

  private buildCave() {
    const sc = this.room; this.s.renderer.toneMappingExposure = 0.95; setFurRim(0.5);
    sc.background = new THREE.Color(0x070503); sc.fog = new THREE.FogExp2(0x1c110a, 0.03); sc.environmentIntensity = 0.16;
    const wall = new THREE.IcosahedronGeometry(1, 24), p = wall.attributes.position, v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const n = noise2(v.x * 4 + 9, v.z * 4 + v.y * 5) * 0.5 + noise2(v.x * 11, v.y * 14 + v.z * 9) * 0.2, st = Math.sin(v.y * 34 + n * 5) * 0.025; v.multiplyScalar(13.5 * (0.86 + n * 0.32 + st)); p.setXYZ(i, v.x, v.y * 0.92, v.z); }
    wall.computeVertexNormals();
    sc.add(new THREE.Mesh(wall, new THREE.MeshStandardMaterial({ color: 0x8a5a3c, roughness: 0.95, side: THREE.BackSide })), this.ground(40, 0.5));
    const rock = new THREE.MeshStandardMaterial({ color: 0x7a4f36, roughness: 0.95, flatShading: true });
    for (let i = 0; i < 16; i++) { const a = i * 0.41 + 0.2, m = mesh(rockGeo(i % 5, 2), rock), s = 1.3 + (i * 7 % 5) * 0.35; m.position.set(Math.cos(a * 2.45) * 9.6, 0.1, Math.sin(a * 2.45) * 9.6); m.scale.set(s, s * 1.1, s); m.rotation.y = i; sc.add(m); }
    const key = new THREE.SpotLight(0xffd6a0, 185, 40, 0.4, 0.75, 1.6); key.position.set(-4, 14, -4.5); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.bias = -0.0004; key.shadow.normalBias = 0.03; this.light = key;
    const cool = new THREE.PointLight(0x5fa8d8, 14, 22, 1.5); cool.position.set(6, 3.4, 7); const warm = new THREE.PointLight(0xff9a4a, 16, 20, 1.6); warm.position.set(-7, 1.8, 6);
    sc.add(key, key.target, cool, warm, new THREE.HemisphereLight(0x7a6a5a, 0x4a2c18, 0.5));
    const shaft = lightShaft(1.0, 4.4, 14, 0xffcf94, 0.045); shaft.position.set(0.4, 0, 0.4); shaft.rotation.set(-0.3, 0, 0.29); sc.add(shaft);
    const list = Array.from({ length: 74 }, (_, i) => { const row = i % 3, a = (i / 74) * Math.PI * 2 + row * 0.1, r = 5.2 + row * 1.05 + Math.sin(i * 7) * 0.25; return { x: Math.cos(a) * r, y: row * 0.24, z: Math.sin(a) * r, face: Math.atan2(-Math.cos(a), -Math.sin(a)), s: 1.15 + Math.sin(i * 13) * 0.14 }; });
    return new Crowd(list, figureGeometry(), new THREE.MeshStandardMaterial({ color: 0x6a4a35, roughness: 0.95 }), 0x2f8fff);
  }

  private buildArena() {
    const sc = this.room; this.s.renderer.toneMappingExposure = 0.8; setFurRim(0.3);
    sc.fog = new THREE.FogExp2(0xd8d8d8, 0.0085); sc.environmentIntensity = 0.55;
    // 적외선으로 찍은 듯한 흰 하늘과 검은 태양, 먹물 불꽃놀이
    const sky = new THREE.Mesh(new THREE.SphereGeometry(300, 48, 32), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { ...this.ink, uNoise: sharedNoise() },
      vertexShader: 'varying vec3 vD; void main(){ vD=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `varying vec3 vD; uniform float uT,uMono; uniform vec4 uB[5]; uniform sampler2D uNoise;
        float n(vec2 p){ return texture2D(uNoise,p/64.).g; }
        void main(){ vec3 d=normalize(vD); vec3 s=normalize(vec3(-.34,.66,.9)); float a=acos(clamp(dot(d,s),-1.,1.));
          vec3 u=normalize(cross(s,vec3(0.,1.,0.))), w=cross(u,s); float th=atan(dot(d,u),dot(d,w));
          float g=mix(.62,.98,smoothstep(0.,.5,d.y))-.12*n(d.xz*9./(abs(d.y)+.3)+uT*.02);
          vec3 day=mix(vec3(1.02,.62,.34),vec3(.34,.42,.62),smoothstep(0.,.55,d.y))+vec3(1.,.6,.3)*exp(-a*5.)*.6;
          vec3 c=mix(day,vec3(g),uMono);
          float cor=exp(-max(a-.115,0.)*(9.+4.*n(vec2(th*3.,uT*.15)))); c=mix(c,c+vec3(1.,.8,.5)*cor,1.-uMono); c*=mix(1.,1.-cor*.45,uMono);
          c=mix(mix(vec3(3.,2.3,1.5),vec3(.006),uMono),c,smoothstep(.112,.117,a));
          for(int i=0;i<5;i++){ vec4 b=uB[i]; if(b.w<0.) continue; vec3 q=normalize(vec3(b.x,b.y,b.z)); vec3 bu=normalize(cross(q,vec3(0.,1.,0.))), bw=cross(bu,q);
            vec2 e=vec2(dot(d-q,bu),dot(d-q,bw)); float r=length(e), an=atan(e.y,e.x), R=.34*(1.-exp(-b.w*2.2));
            float f=n(vec2(an*6.+float(i)*9.,r*16.-b.w))*.9+n(e*70.+b.w*2.)*.5; float ink=smoothstep(R,R*.35,r*(.65+f*.85))*step(.0,dot(d,q))*exp(-max(b.w-1.4,0.)*.9); c=mix(c,vec3(.02),ink*uMono*.95); }
          gl_FragColor=vec4(c,1.); }` }));
    sky.renderOrder = -5; sc.add(sky, this.ground(80, 0.12));
    const pale = new THREE.MeshStandardMaterial({ color: 0xc4c2be, roughness: 0.7 }), dark = new THREE.MeshStandardMaterial({ color: 0x222225, roughness: 0.5 });
    const wall: THREE.BufferGeometry[] = [], step: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 72; i++) { const a = (i / 72) * Math.PI * 2; wall.push(box(2.05, 5.4 + (i % 6 === 0 ? 2.2 : 0), 1.1, 0, 2.7, 21.6, 0.06).rotateY(a)); }
    for (let k = 0; k < 13; k++) step.push(new THREE.CylinderGeometry(23.4 + k * 1.9, 23.4 + k * 1.9, 1.5, 96, 1, true).translate(0, 4.6 + k * 1.15, 0), new THREE.RingGeometry(23.4 + k * 1.9, 25.4 + k * 1.9, 96).rotateX(-Math.PI / 2).translate(0, 5.35 + k * 1.15, 0));
    const fins: THREE.BufferGeometry[] = []; for (let i = 0; i < 5; i++) { const a = -0.95 + i * 0.55; fins.push(new THREE.CapsuleGeometry(4, 44 - Math.abs(i - 2) * 8, 6, 20).scale(1, 1, 0.42).translate(0, 26, 74).rotateY(a)); }
    pale.side = THREE.DoubleSide; sc.add(mesh(wall, dark), mesh(step, pale), mesh(fins, dark, false));
    const sun = new THREE.DirectionalLight(0xffffff, 2.5); sun.position.set(-9, 15, 15); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); const q = sun.shadow.camera; q.left = q.bottom = -9; q.right = q.top = 9; q.far = 60; sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03; this.light = sun;
    const front = new THREE.DirectionalLight(0xffffff, 0.3); front.position.set(6, 5, -12);
    sc.add(sun, front, new THREE.HemisphereLight(0xffffff, 0x9a9a9a, 0.75));
    const list: ConstructorParameters<typeof Crowd>[0] = [];
    for (let k = 0; k < 13; k++) { const r = 24.4 + k * 1.9, n = Math.floor(r * 7.4); for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2 + k * 0.13; list.push({ x: Math.sin(a) * r, y: 5.35 + k * 1.15, z: Math.cos(a) * r, face: a + Math.PI, s: 1.05 + Math.sin(i * 12.9 + k) * 0.18 }); } }
    return new Crowd(list, cucumberGeometry(), new THREE.MeshStandardMaterial({ color: 0x3d7a34, roughness: 0.55 }), undefined, false);
  }

  win() { skipDuel(this.sim); }
  update(dt: number, t: number, i: StoryInput, phase: Phase, _pt: number, shot: string, st: number): Readout {
    if (!this.arena && phase === 'intro' && (shot === 'cliff' || shot === 'hide')) { this.cliff ??= new Cliff(this.s); this.out = true; this.mine.mesh.visible = this.theirs.mesh.visible = false; this.scene = this.cliff.scene; this.rig.shot(shot); this.s.score.play('desert'); this.cliff.update(dt, t, shot, st, this.rig); return {}; }
    if (this.out) this.comeIn();
    if (phase === 'outro' && (shot === 'warm' || shot === 'night' || shot === 'bread')) return this.sleep(dt, t, shot, st);
    const { cat, dust, sound, grade } = this.s, d = this.sim, R = d.r, foe = this.foe;
    const wasSlow = this.slow; this.slow = Math.max(0, this.slow - dt); const sdt = wasSlow > 0 ? dt * 0.35 : dt;
    if (phase === 'play') {
      if (!this.arena) this.s.score.play('duel');
      stepDuel(d, { dodge: i.side, hold: i.hold, voice: i.voice }, sdt);
      for (const e of d.events.splice(0)) {
        if (e === 'wind') sound.hit('bandpass', 500, 1, 0.12, 0.1, 0.25);
        if (e === 'feint') sound.swipe();
        if (e === 'dodged') { sound.swipe(); this.cheer = Math.max(this.cheer, 0.5); this.kick(0, 0.3, 5); }
        if (e === 'hurt') { this.s.talk.say('hurt'); this.hurt = 1; this.rig.shake = 0.35; if (this.arena) sound.boom(0.8, 60, 0.4); else { sound.shield(true); this.mine.flash(true); } }
        if (e === 'open') sound.tone(740, 0.09, 0.5, 0, 'triangle');
        if (e === 'hit') { this.s.talk.say(`hit${R.foeHp - d.foeHp}`); this.slow = 0.7; this.cheer = 1; this.rig.shake = 0.2; sound.boom(0.9, 70, 0.5); if (!this.arena) { sound.shield(true); this.theirs.flash(true); } this.burstInk(3); this.kick(GAP, 0.5, 26); }
        if (e === 'fast') { if (this.arena) sound.swipe(); else { sound.shield(false); this.theirs.flash(false); } }
        if (e === 'late') sound.swipe();
        if (e === 'voice') { sound.voice(); cat.meow(); grade.uWarp.value = 1; this.rig.shake = 0.3; }
        if (e === 'won') { sound.win(); this.slow = 1.6; } if (e === 'lost') sound.lose();
      }
    }
    // 두 고양이는 서로를 보며 천천히 원을 그린다
    if (phase === 'play' && !d.result) this.spin += sdt * (d.foe === 'circle' ? 0.22 : 0.05);
    this.pivot.rotation.y = this.spin;
    const act = phase === 'play' && d.dt < 0.5 && d.dodge !== null, k = act ? Math.sin((d.dt / 0.5) * Math.PI) : 0;
    // 매니는 +z를 보므로 화면 오른쪽은 -x
    this.slide += ((act && d.dodge ? -d.dodge * 0.95 * k : 0) - this.slide) * (1 - Math.exp(-dt * 22));
    const duck = act && d.dodge === 0 ? k : 0;
    const winding = d.foe === 'wind' ? clamp(d.ft / R.wind, 0, 1) : 0, striking = d.foe === 'strike' ? Math.sin(clamp(d.ft / 0.42, 0, 1) * Math.PI) : 0;
    this.lunge += (striking - this.lunge) * (1 - Math.exp(-dt * 26));
    const push = d.foe === 'open' ? d.charge : 0, down = (d.result === 'won' && phase === 'play') || (phase === 'outro' && shot === 'down');
    // 매니의 왼쪽(화면 왼쪽)은 +x. 상대는 마주 보고 있다
    const sx = -d.side * (d.side ? 1 : 0), high = d.side === 0 ? 1 : 0;
    cat.root.position.set(this.slide, 0, -GAP + push * 0.55 - this.hurt * 0.25 - duck * 0.55); cat.root.rotation.set(0, -this.slide * 0.25, 0);
    cat.reach = d.foe === 'open' ? clamp(push * 1.25, 0, 1) : Math.max(0, cat.reach - dt * 5); cat.lean = clamp(this.slide * 0.9, -1, 1); cat.arch = d.result === 'lost' ? 0 : 0.2;
    this.hurt = Math.max(0, this.hurt - dt * 2.4);
    cat.update({ mode: duck > 0.3 || (false) ? 'loaf' : 'idle', speed: phase === 'play' && d.foe === 'circle' ? 0.7 : 0, flop: d.result === 'lost', time: t, dt: sdt, lookAt: foe.headWorld(V(0, 0, 0)) });
    foe.root.position.set(sx * (0.62 * winding * (1 - this.lunge) - 0.25 * this.lunge), high * (Math.sin(clamp(winding, 0, 1) * Math.PI * 0.5) * 0.08 + this.lunge * 0.75), GAP - this.lunge * 1.75 + winding * 0.28 + (d.foe === 'open' ? 0.05 : 0));
    foe.root.rotation.set(-high * this.lunge * 0.4, Math.PI + sx * this.lunge * 0.4, 0);
    foe.reach = Math.max(this.lunge, d.side === 0 ? 0 : winding * 0.75); foe.lean = clamp(sx * winding * -0.9, -1, 1); foe.arch = d.foe === 'wind' ? 0.7 * winding + high * 0.3 : 0.35;
    foe.update({ mode: d.foe === 'open' && !down ? (d.stunned ? 'idle' : 'sneak') : high && winding > 0.2 ? 'loaf' : 'idle', speed: d.foe === 'circle' && phase === 'play' ? 0.8 : 0, flop: down, time: t * (d.stunned ? 0.1 : 1), dt: sdt, lookAt: cat.headWorld(V(0, 0, 0)), sleepy: d.stunned });
    if (phase === 'intro' && shot === 'foe' && st < 0.05) foe.meow();
    if (!this.arena && phase === 'outro') this.s.score.play('desert');
    if (this.arena && phase === 'outro') this.finale(dt, t, shot, st); else { if (phase === 'outro' && shot === 'spit') this.spit(dt, st); cat.updateScarf(dt, t); }
    this.watch(dt, t, phase, shot, st);
    this.mine.update(dt, t, phase === 'play'); this.theirs.update(dt, t, phase === 'play');
    // 관중
    if (++this.tick % (this.arena ? 3 : 1) === 0) this.crowd.update(t, this.cheer);
    this.cheer = Math.max(this.arena ? 0.22 : 0, this.cheer - dt * 0.4);
    if (this.arena) this.sky(dt, t, phase);
    else if (Math.random() < dt * 12) dust.emit({ x: (Math.random() - 0.5) * 7, y: Math.random() * 4, z: (Math.random() - 0.5) * 7, vx: 0.05, vy: -0.05, size: 0.02, life: 5, alpha: 0.5, color: 0xffd9a0, glow: 1 });

    this.camera(dt, t, phase, shot, st);
    if (phase !== 'play') return {};
    const tell: Record<string, string> = { '-1': '왼쪽! <kbd>D</kbd>', '1': '오른쪽! <kbd>A</kbd>', '0': '위! <kbd>S</kbd>' };
    const cue = d.foe === 'wind' ? tell[String(d.side)] : d.foe === 'open' ? (d.charge > R.lo ? '지금 떼기!' : this.arena ? '<kbd>E</kbd> 누르기' : '<kbd>E</kbd> 천천히 뻗기') : '';
    return { cue, hot: d.foe === 'wind' || d.charge > R.lo, arrow: d.foe === 'wind' ? d.side : null, swing: winding,
      hearts: { name: '매니', left: d.hp, max: R.myHp, foe: this.arena ? '매끈이' : '번개발', foeLeft: d.foeHp, foeMax: R.foeHp },
      gauges: [...(d.foe === 'open' ? [{ label: '앞발', value: d.charge, zone: [R.lo, R.hi] as [number, number], wide: true }] : []), { label: '목소리', value: d.voices / R.voices }] };
  }

  private kick(z: number, y: number, n: number) { const a = this.spin, x = Math.sin(a) * z, w = Math.cos(a) * z; for (let i = 0; i < n; i++) this.s.dust.emit({ x: x + (Math.random() - 0.5) * 0.7, y: y * Math.random(), z: w + (Math.random() - 0.5) * 0.7, vx: (Math.random() - 0.5) * 2, vy: Math.random() * 1.6, vz: (Math.random() - 0.5) * 2, size: 0.12 + Math.random() * 0.2, life: 0.9, alpha: 0.35, g: -2, grow: 2 }); }
  private burstInk(n: number) { if (this.arena) this.nextInk = Math.min(this.nextInk, 0), this.s.sound.boom(0.3 * n / 3, 55, 1.2); }
  private sky(dt: number, t: number, phase: Phase) {
    const u = this.ink; u.uT.value = t; for (const b of u.uB.value) if (b.w >= 0) { b.w += dt; if (b.w > 5) b.w = -1; }
    if ((this.nextInk -= dt) < 0 && phase !== 'outro') { this.nextInk = 1.3 + Math.random() * 2; const b = u.uB.value.find((q) => q.w < 0); if (b) { const a = this.spin + (Math.random() - 0.5) * 1.5; b.set(Math.sin(a), 0.25 + Math.random() * 0.5, Math.cos(a), 0); } }
    // 이기면 세상에 색이 돌아온다
    const m = clamp(1 - this.warm / 3, 0, 1);
    u.uMono.value = m; this.s.grade.uMono.value = m; (this.room.fog as THREE.FogExp2).color.setRGB(lerp(0.75, 0.72, m), lerp(0.42, 0.72, m), lerp(0.24, 0.72, m)); this.light.color.setRGB(1, lerp(0.74, 1, m), lerp(0.45, 1, m));
    if (phase === 'outro' && this.arena) this.s.score.play('finale');
  }

  private camera(dt: number, t: number, phase: Phase, shot: string, st: number) {
    const r = this.rig, w = (x: number, y: number, z: number) => this.pivot.localToWorld(V(x, y, z)), side = this.arena ? -1 : 1; this.pivot.updateMatrixWorld();
    r.shot(phase === 'play' ? 'p' : phase + shot);
    if (phase === 'play') {
      const g = this.sim.foe === 'open' ? 1 : 0;
      r.aim(w(side * lerp(2.0, 2.3, g) + this.slide * 0.4, lerp(1.35, 1.1, g), -GAP - lerp(2.6, 1.8, g)), w(this.slide * 0.25 - side * 0.15, this.arena ? 0.95 : 0.8, 0.5), lerp(42, 36, g), dt, 5.5, t); return;
    }
    const cut = (a: THREE.Vector3, b: THREE.Vector3, fov: number) => r.aim(a, b, fov, dt, 99, t);
    if (shot === 'foe') return cut(w(1.25, 0.98 + st * 0.012, -1.35), w(0.06, 0.92, 0.95), 30);
    if (shot === 'foe2') return cut(w(1.2, 1.0, -0.75 + st * 0.012), w(0.05, 0.86, 1.1), 32);
    if (shot === 'many') return cut(w(-1.2, 1.0 + st * 0.01, 0.72), w(-0.04, 0.9, -1.0), 37);
    if (!this.arena) {
      if (shot === 'wide') return cut(V(-6.2 + st * 0.3, 2.9, -5.2 + st * 0.3), V(0, 0.8, 0), 42);
      if (shot === 'hop') return cut(V(1.75 + st * 0.03, 1.05, 1.0), V(4.55, 0.98, 0.36), 50);
      if (shot === 'pals') return cut(V(1.35, 1.15, -0.55), V(4.3, 0.86, -1.95), 34);
      if (shot === 'spit') return st > 5.4 && st < 9.4 ? cut(V(1.9, 0.95, 0.75), V(4.4, 0.8, -0.5), 46) : cut(w(3.1 - st * 0.03, 0.85, -0.1), w(-0.1, 0.5, 0), 42);
      return cut(w(2.5, 1.15, -1.6), w(0, 0.45, GAP), 34);
    }
    if (shot === 'wide') return cut(V(3.4 - st * 0.12, 0.7 + st * 0.05, -8.6 + st * 0.25), V(-1.6, 5.2, 7), 58);
    if (shot === 'cage') return cut(V(-3.35 - st * 0.02, 1.05, 1.0), V(-6.15, 1.05, 2.6), 34);
    if (shot === 'down') return cut(w(2.5, 0.85, -3.0), w(0, 0.6, 0.35), 38);
    if (shot === 'gift') { const k = clamp((st - 3.6) / 5, 0, 1); return cut(V(2.35 + k * 0.5, 1.1 + k * 0.15, -1.5 - k * 0.5), V(-0.15, 0.66 + k * 0.2, 0.42), 38 + k * 6); }
    if (shot === 'pals') return cut(V(1.5, 1.15, 0.9), V(-0.85, 1.0 + st * 0.03, 4.6), 48);
    if (shot === 'elder') return cut(V(0.2, 1.0, 1.0 - st * 0.02), V(1.42, 1.12, 4.3), 34);
    if (shot === 'kneel') return cut(V(-0.5, 0.95, 0.7), V(1.35, 0.95 - smoothstep(1, 2.6, st) * 0.18, 4.3), 34);
    if (shot === 'hush') return cut(V(-0.42, 0.98, 0.72 - st * 0.03), V(0.03, 0.9, -0.75), 28);
    if (shot === 'doze') return cut(V(-1.7, 0.95, -0.95), V(0.12, 0.62, 1.2), 36);
    if (shot === 'answer') return cut(V(-0.75, 1.02, 1.2 - st * 0.03), V(0.05, 0.92, -0.75), 31);
  }

  /** 둘레의 고양이들. 카메라 바로 앞을 가리면 잠시 숨긴다 */
  private watch(dt: number, t: number, phase: Phase, shot: string, st: number) {
    const cam = this.s.cam.position, me = this.s.cat.headWorld(V(0, 0, 0));
    this.pals.forEach((q, i) => { if (!this.arena) q.root.visible = phase !== 'play' || q.root.position.distanceTo(cam) > 2.2; if (q.root.visible) q.update({ mode: this.arena ? 'idle' : 'loaf', speed: 0, time: t + i * 3, dt, lookAt: me }); });
    if (!this.arena) { const h = this.hop; if (shot === 'hop' && st >= 1.8 && st - dt < 1.8) this.s.sound.bark(0, 1); h.root.visible = phase !== 'play' || h.root.position.distanceTo(cam) > 2.2; if (h.root.visible) h.update({ mode: 'loaf', speed: 0, time: t + 7, dt, lookAt: shot === 'hop' && st < 1.8 ? V(3.4, 0.3, 1.4) : me }); return; }
    this.milk.update({ mode: 'idle', speed: 0, time: t + 5, dt, lookAt: me }); if (this.chief.root.visible) this.chief.update({ mode: 'idle', speed: 0, time: t + 2, dt, lookAt: me });
    if (shot === 'cage' && this.barked !== phase) { this.barked = phase; this.s.sound.bark(0, 1); }
  }
  /** 절벽에서 굴로 돌아온다. 매니와 번개발, 먼지를 결투장에 다시 세운다 */
  private comeIn() {
    const c = this.s.cat; this.out = false; this.scene = this.room; this.s.sound.scene(0, 0); this.s.renderer.toneMappingExposure = 0.95; setFurRim(0.5); this.pivot.add(c.root, this.foe.root); this.room.add(c.tail, this.s.dust.points); this.s.dust.clear(); this.foe.setSuit(true, 1); c.root.rotation.set(0, 0, 0); this.s.score.play('duel');
  }
  /** 이 별에서 가장 큰 인사: 물을 내어 준다 */
  private spit(dt: number, st: number) {
    const c = this.s.cat, f = this.foe, a = this.spots, was = st - dt; f.reach = f.lean = f.arch = 0; f.root.position.set(0, 0, 1.2); f.root.rotation.set(0.22 * Math.sin(clamp((st - 0.9) / 0.7, 0, 1) * Math.PI), Math.PI, 0); c.root.position.set(0, 0, -1.2); c.root.rotation.set(0, 0, 0);
    if (st >= 1.2 && was < 1.2) { f.meow(); this.s.sound.hit('bandpass', 2300, 2, 0.4, 0.004, 0.09); const p = f.headWorld(V(0, 0, 0)), q = this.pivot.localToWorld(V(0.02, 0, -0.1)); for (let k = 0; k < 9; k++) this.s.dust.emit({ x: p.x, y: p.y - 0.06, z: p.z, vx: (q.x - p.x) * 2.3 + (Math.random() - 0.5) * 0.3, vy: 0.5, vz: (q.z - p.z) * 2.3, size: 0.03, life: 0.5, alpha: 1, color: 0xd8ecff, glow: 1, g: -7 }); }
    if (st >= 1.6 && was < 1.6) { a[0].visible = true; a[0].position.set(0.02, 0.012, -0.1); this.s.sound.tone(980, 0.16, 0.12); } if (st >= 3 && was < 3) { this.s.sound.hiss(); this.pals[1].meow(); }
    if (st >= 9.6 && was < 9.6) c.lick(); c.reach = Math.sin(clamp((st - 11) / 1.6, 0, 1) * Math.PI) * 0.5; if (st >= 11.8 && was < 11.8) { a[1].visible = true; a[1].position.set(-0.2, 0.012, -0.42); this.s.sound.tone(740, 0.16, 0.14); }
  }
  private staged = ''; private barked = '';
  /** 투기장의 결말. 목도리를 건네면 색이 돌아온다 */
  private finale(dt: number, t: number, shot: string, st: number) {
    const cat = this.s.cat, foe = this.foe, first = shot !== this.staged; this.staged = shot;
    if (this.warm > 0) this.warm += dt;
    if (shot === 'down') { cat.updateScarf(dt, t); return; }
    if (first && shot === 'gift') { this.spin = 0; this.pivot.rotation.y = 0; }
    cat.reach = 0; cat.lean = 0; foe.reach = foe.lean = foe.arch = 0;
    if (shot === 'water') { this.mirror!.look(cat, t, st, dt, this.rig); this.rig.shot('water'); this.s.cam.up.set(0, -1, 0); return; }
    // 마주 앉은 둘. 매끈이는 떨고 있다가, 목도리를 두르면 멎는다
    const given = this.warm > 0, shiver = given ? Math.max(0, 1 - this.warm) : 1;
    cat.root.position.set(0, 0, -1.02); cat.root.rotation.set(0, 0, 0); foe.root.position.set(Math.sin(t * 58) * 0.008 * shiver, 0, 1.28); foe.root.rotation.set(0, Math.PI, 0);
    if (shot === 'gift' && st > 3.6 && !given) { this.warm = 0.001; cat.setScarf(false); foe.setScarf(true, true); this.s.sound.harvest(); }
    cat.update({ mode: 'idle', speed: 0, time: t, dt, lookAt: shot === 'pals' || shot === 'answer' ? V(-0.4, 1.2, 4.6) : foe.headWorld(V(0, 0, 0)) });
    foe.update({ mode: 'loaf', speed: 0, time: t, dt, lookAt: cat.headWorld(V(0, 0, 0)), sleepy: this.warm > 3.5 });
    if (cat.wearing) cat.updateScarf(dt, t); else foe.updateScarf(dt, t);
    if (first && shot === 'pals') {
      this.milk.wag = 1; this.pals[1].hail = 1; this.s.sound.bark(); this.cage.visible = false; foe.root.visible = foe.tail.visible = false; this.cheer = 1;
      [[this.chief, 0.1, 3.9], [this.pals[0], -1.25, 4.5], [this.pals[1], 1.15, 4.9], [this.milk, -2.6, 3.7]].forEach(([q, x, z]) => { const r = (q as Cat).root; r.visible = true; r.position.set(x as number, 0, z as number); r.rotation.set(0, Math.PI + (x as number) * 0.2, 0); });
    }
    // 대모가 왕좌를 권한다. 매니의 대답은 '쉿' 한마디다
    if (['elder', 'hush', 'doze', 'kneel', 'answer'].includes(shot)) {
      const e = this.elder, f = this.hood!, down = shot === 'kneel' ? smoothstep(1, 2.6, st) : 0; e.root.visible = true; f.visible = true; for (const q of [this.chief, ...this.pals]) q.root.visible = shot !== 'elder' && shot !== 'kneel'; this.milk.root.visible = shot !== 'kneel' && shot !== 'elder';
      e.root.position.set(1.45, 0, 4.4); e.root.rotation.set(0, Math.PI + 0.3, 0); f.position.set(1.33, 0.78 - down * 0.24, 3.98); f.rotation.set(down * -0.1, Math.PI + 0.3, 0); e.update({ mode: down > 0.1 ? 'loaf' : 'idle', speed: 0, time: t + 3, dt, lookAt: down > 0.3 ? V(0.6, 0, 1.8) : cat.headWorld(V(0, 0, 0)), sleepy: down > 0.9 });
      foe.root.visible = foe.tail.visible = shot === 'doze'; if (first && shot === 'hush') { cat.meow(); this.s.sound.voice(); this.s.grade.uWarp.value = 1; this.rig.shake = 0.12; } if (shot !== 'elder') this.cheer = 0;
    }
    if (shot === 'pals' || shot === 'elder' || shot === 'hush' || shot === 'doze' || shot === 'answer') this.crowd.group.position.y = Math.max(-16, this.crowd.group.position.y - dt * 3.2);
  }
  private sleep(dt: number, t: number, shot: string, st: number): Readout {
    const c = this.s.cat, n = this.night!; this.s.score.play('lullaby'); this.scene = n.n.scene; this.s.grade.uMono.value = 0; setFurRim(1); this.s.cam.up.set(0, 1, 0); this.rig.shot(shot); this.foe.setScarf(true, true);
    n.update({ many: c, milk: this.milk, kid: this.pals[0], jjabdam: this.pals[1], tabby: this.chief, bald: this.foe, hop: this.hop }, dt, t, shot, st, this.rig); return {};
  }
  dispose() { setFurRim(1); this.pals[1].hail = 0; this.s.cam.up.set(0, 1, 0); this.mine.mesh.removeFromParent(); this.theirs.mesh.removeFromParent(); const c0 = this.s.cat; this.night?.dispose({ many: c0, milk: this.milk, kid: this.pals[0], jjabdam: this.pals[1], tabby: this.chief, bald: this.foe, hop: this.hop }); this.mirror?.dispose(); this.cliff?.dispose();
    freeScene(this.room, [this.elder.root, c0.root, c0.tail, this.foe.root, this.foe.tail, this.milk.root, this.chief.root, this.hop.root, ...this.pals.map((q) => q.root), this.s.dust.points]); this.foe.setScarf(false); const c = this.s.cat; c.reach = c.lean = c.arch = 0; this.s.grade.uMono.value = 0; this.s.grade.uWarp.value = 0; }
}
export type { Side };
