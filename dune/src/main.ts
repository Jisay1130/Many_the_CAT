import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import '@fontsource/gowun-batang/700.css';
import '@fontsource/ibm-plex-sans-kr/400.css';
import '@fontsource/ibm-plex-sans-kr/600.css';
import './style.css';
import { createWorld } from './world';
import { Cat } from './cat';
import { Worm } from './worm';
import { Footprints, Particles } from './fx';
import { Sound } from './audio';
import { Hud } from './hud';
import { NO_INPUT, RULES, createSim, nearestPlant, step, type GameEvent, type Input, type Sim } from './sim';
import { buy, load, newSave, settle, store, type UpgradeId } from './save';
import { SHELTER, START, clamp, heightAt, lerp, normalAt } from './terrain';

type Screen = 'title' | 'play' | 'pause' | 'end';
const CAT_SCALE = 1.3;

const renderer = new THREE.WebGLRenderer({ canvas: document.getElementById('view') as HTMLCanvasElement, antialias: false, powerPreference: 'high-performance' });
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.86;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;

const world = createWorld(renderer);
const cam = new THREE.PerspectiveCamera(46, 1, 0.08, 1400);
const cat = new Cat(), worm = new Worm(), dust = new Particles(), prints = new Footprints();
cat.addTo(world.scene);
cat.root.scale.setScalar(CAT_SCALE);
world.scene.add(worm.group, dust.points, prints.mesh);
const sound = new Sound(), hud = new Hud();

const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 }));
composer.addPass(new RenderPass(world.scene, cam));
const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.34, 0.55, 1.0);
composer.addPass(bloom);
composer.addPass(new OutputPass());
const grade = new ShaderPass({
  uniforms: { tDiffuse: { value: null }, uT: { value: 0 }, uDanger: { value: 0 } },
  vertexShader: `varying vec2 v; void main(){ v=uv; gl_Position=vec4(position.xy,0.,1.); }`,
  fragmentShader: `varying vec2 v; uniform sampler2D tDiffuse; uniform float uT,uDanger;
    float h(vec2 p){ return fract(sin(dot(mod(p,511.)+uT*37.,vec2(12.9898,78.233)))*43758.5453); }
    void main(){ vec3 c=texture2D(tDiffuse,v).rgb; vec2 q=v-.5; float r=dot(q,q);
      float l=dot(c,vec3(.3,.59,.11)); c=mix(c*vec3(.96,.98,1.07),c*vec3(1.05,1.,.93),smoothstep(.1,.7,l));
      c*=1.-r*.62; c=mix(c,c*vec3(1.1,.62,.55),smoothstep(.12,.5,r)*uDanger); c+=(h(gl_FragCoord.xy)-.5)*.014; gl_FragColor=vec4(c,1.); }`,
});
composer.addPass(grade);

/** 한 프레임에 그리는 픽셀 수의 상한. 느린 컴퓨터에서는 자동으로 줄인다. */
let budget = 2.1e6;
function resize() {
  const w = innerWidth, h = innerHeight, ratio = Math.min(devicePixelRatio, 1.5, Math.sqrt(budget / (w * h)));
  renderer.setPixelRatio(ratio); renderer.setSize(w, h, false);
  composer.setPixelRatio(ratio); composer.setSize(w, h);
  cam.aspect = w / h; cam.updateProjectionMatrix();
  dust.uniforms.uH.value = (h * ratio) / (2 * Math.tan((cam.fov * Math.PI) / 360)) ;
}
addEventListener('resize', resize);
resize();

// 역광에서도 매니의 얼굴이 보이도록 카메라 쪽에서 약하게 비춘다
const fill = new THREE.DirectionalLight(0xffdcc0, 0.75);
world.scene.add(fill, fill.target);

// ── 입력 (한글 입력 상태에서도 동작하도록 key 대신 code를 쓴다) ──
const keys = new Set<string>();
let meowQueued = false;
addEventListener('keydown', (e) => {
  if (screen !== 'play') { if (screen === 'pause' && e.code === 'Escape' && !e.repeat) { hud.hideMenu(); resume(); } return; }
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
  keys.add(e.code);
  if (e.repeat) return;
  if (e.code === 'KeyQ') meowQueued = true;
  if (e.code === 'KeyM') hud.toast(sound.toggle() ? '소리를 껐습니다' : '소리를 켰습니다', 1.5);
  if (e.code === 'Escape' || e.code === 'KeyP') pause();
});
addEventListener('keyup', (e) => keys.delete(e.code));
addEventListener('blur', () => { keys.clear(); if (screen === 'play') pause(); });
const canvas = renderer.domElement;
let yaw = 0, pitch = 0.2, looked = 0, dragging = false, zoom = 4.6;
const lock = () => { try { void (canvas.requestPointerLock() as unknown as Promise<void> | undefined)?.catch?.(() => {}); } catch { /* 끌어서 돌리기로 대신한다 */ } };
canvas.addEventListener('pointerdown', () => { dragging = true; if (screen === 'play' && !document.pointerLockElement) lock(); });
addEventListener('pointerup', () => { dragging = false; });
addEventListener('pointermove', (e) => {
  if (screen !== 'play' || !(dragging || document.pointerLockElement)) return;
  yaw -= e.movementX * 0.0034; pitch = clamp(pitch + e.movementY * 0.0026, -0.12, 1.05); looked = 2.2;
});
addEventListener('wheel', (e) => { zoom = clamp(zoom + e.deltaY * 0.004, 2.8, 9); }, { passive: true });
document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement && screen === 'play' && wasLocked) pause(); wasLocked = !!document.pointerLockElement; });
let wasLocked = false;

function readInput(): Input {
  const on = (...c: string[]) => c.some((k) => keys.has(k));
  const f = Number(on('KeyW', 'ArrowUp')) - Number(on('KeyS', 'ArrowDown')), r = Number(on('KeyD', 'ArrowRight')) - Number(on('KeyA', 'ArrowLeft'));
  const l = Math.hypot(f, r) || 1, s = Math.sin(yaw), c = Math.cos(yaw);
  const meow = meowQueued; meowQueued = false;
  return { mx: (s * f - c * r) / l, mz: (c * f + s * r) / l, run: on('ShiftLeft', 'ShiftRight'), loaf: on('Space'), harvest: on('KeyE'), meow };
}

// ── 상태 ──
let screen: Screen = 'title', sim: Sim = createSim(1);
let time = 0, shake = 0, endT = 0, fade = 0, digT = 0, trailT = 0, strike = 0, mound = 0, pulseT = 0, landed = false, titleT = 5, gaze = 0;
const seen = new Set<string>();
let save = load(), kept = 0, stored = true;
cat.setScarf(save.up.suit > 0);
const look = new THREE.Vector3(), camPos = new THREE.Vector3(), tmp = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
const tilt = new THREE.Quaternion(), spin = new THREE.Quaternion();

function once(id: string, html: string, sec = 6) { if (!seen.has(id)) { seen.add(id); hud.toast(html, sec); } }

function begin() {
  sound.start();
  sim = createSim((Math.random() * 1e9) | 0, save.stage, save.up);
  screen = 'play'; endT = 0; landed = false; strike = 0; mound = 0;
  yaw = Math.atan2(SHELTER.x - START.x, SHELTER.z - START.z) + 0.3; pitch = 0.17;
  sim.cat.heading = yaw;
  keys.clear(); prints.clear(); hud.reset(); hud.show(true); hud.dark(0); fade = 0;
  worm.group.visible = false;
  world.plants.forEach((p, i) => {
    const { x, z } = sim.plants[i];
    p.visible = true; p.position.set(x, heightAt(x, z) - 0.05, z);
  });
  world.bowlWater.forEach((w) => { w.visible = true; });
  cat.setVisible(true); cat.root.scale.setScalar(CAT_SCALE);
  snapCamera();
  lock();
  once('start', '<kbd>W</kbd> <kbd>A</kbd> <kbd>S</kbd> <kbd>D</kbd>로 걷습니다. 나침반의 노란 표시가 캣닢입니다', 8);
}
/** 탐험 결과를 바로 저장한다. 결과 화면 전에 창을 닫아도 남는다. */
function finish() { kept = settle(save, sim.phase === 'won', sim.catnip, sim.time); stored = store(save); }
function openBag(focus?: UpgradeId) {
  hud.bag(save, (id) => {
    if (buy(save, id)) { store(save); sound.start(); sound.harvest(); cat.setScarf(save.up.suit > 0); cat.lick(); }
    openBag(id);
  }, begin, () => { save = newSave(); store(save); cat.setScarf(false); toTitle(); }, focus);
}
function toTitle() { screen = 'title'; titleT = 5; cat.setVisible(true); cat.root.scale.setScalar(CAT_SCALE); hud.title(save, begin, () => openBag()); }
function quit() { finish(); worm.group.visible = false; world.sand.uStrike.value.w = 0; hud.show(false); toTitle(); }
function pause() { if (screen !== 'play') return; screen = 'pause'; keys.clear(); document.exitPointerLock?.(); sound.update(0, 0, false); hud.pause(resume, quit); }
function resume() { screen = 'play'; lock(); }

function handle(e: GameEvent) {
  const w = sim.worm, c = sim.cat;
  switch (e) {
    case 'meow': sound.meow(); cat.meow(); world.pulse(c.x + Math.sin(c.heading) * sim.rules.meowRange, c.z + Math.cos(c.heading) * sim.rules.meowRange, 2); break;
    case 'heard': sound.alert(); once('heard', '벌레가 들었습니다. 멈추고, 살금살금 옆으로 비켜나세요'); break;
    case 'telegraph': shake = Math.max(shake, 0.25); break;
    case 'breach': sound.breach(); dust.burst(w.x, w.z); landed = false; shake = Math.max(shake, clamp(1.5 - Math.hypot(w.x - c.x, w.z - c.z) / 50, 0.15, 1.3)); break;
    case 'harvested': {
      sound.harvest(); cat.lick();
      const p = sim.plants.findIndex((q, i) => q.taken && world.plants[i].visible);
      if (p >= 0) {
        world.plants[p].visible = false;
        const { x, z } = sim.plants[p], y = heightAt(x, z);
        for (let i = 0; i < 70; i++) {
          const a = Math.random() * 6.28, v = Math.random() * 1.6;
          dust.emit({ x, y: y + 0.3 + Math.random() * 0.8, z, vx: Math.cos(a) * v, vy: 0.6 + Math.random() * 2.2, vz: Math.sin(a) * v, size: 0.05 + Math.random() * 0.09, life: 0.8 + Math.random() * 1.2, alpha: 1, color: 0xffb52e, g: -0.8, glow: 1 });
        }
      }
      if (sim.catnip === RULES.goal) hud.toast('이제 분홍 빛기둥으로 돌아갈 수 있습니다. 더 캐면 가방에 더 많이 넣습니다', 8);
      else once('dug', '캐는 소리도 벌레를 부릅니다. 바로 자리를 옮기세요');
      break;
    }
    case 'drink': {
      sound.drink(); cat.lick();
      sim.bowls.forEach((b, i) => { if (b.used) world.bowlWater[i].visible = false; });
      hud.toast('물을 마셨습니다', 2.5);
      break;
    }
    case 'needMore': hud.toast(`캣닢이 ${RULES.goal - sim.catnip}개 더 필요합니다`, 4); break;
    case 'edge': hud.toast('이 너머는 모래 폭풍입니다', 3); break;
    case 'won': sound.win(); finish(); break;
    case 'swallowed': case 'parched': sound.lose(); finish(); break;
  }
}

cat.onStep = (side, front) => {
  const c = sim.cat;
  if (screen !== 'play') return;
  const run = c.mode === 'run', s = Math.sin(c.heading), k = Math.cos(c.heading), o = side * 0.13 * CAT_SCALE, f = (front ? 0.3 : -0.28) * CAT_SCALE;
  const x = c.x + s * f + k * o, z = c.z + k * f - s * o;
  if (front) sound.step(run, c.onRock);
  if (c.onRock) return;
  prints.add(x, z, c.heading);
  if (run) dust.puff(x, z, 5, 0.9);
};

function placeCat(x: number, z: number, heading: number, dt: number, y = heightAt(x, z)) {
  const [nx, ny, nz] = normalAt(x, z, 0.5);
  tilt.setFromUnitVectors(up, tmp.set(nx * 0.8, ny, nz * 0.8).normalize());
  spin.setFromAxisAngle(up, heading);
  cat.root.position.set(x, y, z);
  cat.root.quaternion.slerp(tilt.multiply(spin), dt > 0 ? 1 - Math.exp(-dt * 16) : 1);
}

function orbit(dist: number, out: THREE.Vector3) {
  const c = Math.cos(pitch);
  return out.set(look.x - Math.sin(yaw) * c * dist, look.y + Math.sin(pitch) * dist + 0.25, look.z - Math.cos(yaw) * c * dist);
}
function snapCamera() {
  look.set(sim.cat.x, heightAt(sim.cat.x, sim.cat.z) + 0.85, sim.cat.z);
  orbit(zoom, camPos); cam.position.copy(camPos);
}

function ambient(dt: number) {
  // 카메라 앞을 스치는 모래바람
  if (Math.random() < dt * 34) {
    const a = Math.random() * 6.28, r = 3 + Math.random() * 26, x = look.x + Math.cos(a) * r, z = look.z + Math.sin(a) * r;
    dust.emit({ x, y: heightAt(x, z) + 0.08 + Math.random() * 0.4, z, vx: 5 + Math.random() * 3, vy: 0.1, vz: 2.4, size: 0.3 + Math.random() * 0.9, life: 1.2 + Math.random(), alpha: 0.055, grow: 2.2, color: 0xf0bd88 });
  }
  if (Math.random() < dt * 9) {
    const p = sim.plants[(Math.random() * sim.plants.length) | 0];
    if (!p.taken) dust.emit({ x: p.x + Math.random() - 0.5, y: heightAt(p.x, p.z) + 0.4 + Math.random(), z: p.z + Math.random() - 0.5, vy: 0.35, vx: 0.2, size: 0.05, life: 1.8, alpha: 0.9, color: 0xffbe3a, glow: 1 });
  }
}

function landing(x: number, z: number, dx: number, dz: number, t: number, scale = 1) {
  if (!landed && t > RULES.breachTime * 0.5) { landed = true; dust.burst(x + dx * 21 * scale, z + dz * 21 * scale, scale); if (screen === 'play') shake = Math.max(shake, 0.45); }
}

function updateTitle(dt: number) {
  const x = START.x + 1.5, z = START.z - 1.5;
  placeCat(x, z, -1.35, 0);
  cat.update({ mode: 'loaf', speed: 0, time, dt });
  // 멀리서 벌레가 주기적으로 솟는다
  titleT += dt;
  if (titleT > 11) { titleT = 0; landed = false; dust.burst(-14, 66, 1.2); }
  worm.pose(-14, 66, 0.2, 0.98, titleT, time, 1.2);
  landing(-14, 66, 0.2, 0.98, titleT, 1.2);
  const a = -1.5 + Math.sin(time * 0.07) * 0.2, y = heightAt(x, z);
  const narrow = innerWidth < innerHeight ? 2 : 1;
  cam.position.set(x + Math.sin(a) * 3.1 * narrow, y + 0.95, z + Math.cos(a) * 3.1 * narrow);
  // 왼쪽 글을 비켜 매니를 오른쪽에 둔다
  look.set(x - Math.cos(a) * 0.95, y + 0.62, z + Math.sin(a) * 0.95);
  if (narrow > 1) look.set(x, y + 1, z);
  cam.lookAt(look);
}

function updateGame(dt: number) {
  const playing = screen === 'play';
  const input = playing && sim.phase === 'play' ? readInput() : NO_INPUT;
  const n = Math.max(1, Math.ceil(dt * 60 - 0.2));
  for (let i = 0; i < n; i++) step(sim, i ? { ...input, meow: false } : input, dt / n);
  for (const e of sim.events.splice(0)) handle(e);

  const c = sim.cat, w = sim.worm, dist = Math.hypot(w.x - c.x, w.z - c.z);
  const y = heightAt(c.x, c.z);

  // 벌레
  const under = w.state === 'roam' || w.state === 'hunt' || w.state === 'telegraph';
  mound += ((under ? (w.state === 'hunt' ? 1.9 : w.state === 'telegraph' ? 0.7 : 1.15) : 0) - mound) * (1 - Math.exp(-dt * 3));
  world.sand.uMound.value.set(w.x, w.z, mound, 0);
  world.sand.uMoundDir.value.set(Math.sin(w.heading), Math.cos(w.heading));
  strike += ((w.state === 'telegraph' ? 1 : 0) - strike) * (1 - Math.exp(-dt * (w.state === 'telegraph' ? 5 : 12)));
  world.sand.uStrike.value.set(w.x, w.z, RULES.strikeRadius, strike);
  if (under && (trailT -= dt) < 0 && dist < 110) {
    trailT = w.state === 'roam' ? 0.09 : 0.035;
    const a = Math.random() * 6.28, r = w.state === 'telegraph' ? RULES.strikeRadius * Math.sqrt(Math.random()) : Math.random() * 2, x = w.x + Math.cos(a) * r, z = w.z + Math.sin(a) * r;
    dust.emit({ x, y: heightAt(x, z) + 0.7, z, vx: Math.cos(a), vy: w.state === 'telegraph' ? 3.5 : 1.6, vz: Math.sin(a), size: 0.9 + Math.random() * 1.4, life: 1.1 + Math.random(), alpha: 0.38, g: -2.4, grow: 2 });
  }
  if (w.state === 'breach') { worm.pose(w.x, w.z, w.dirX, w.dirZ, w.t, time); landing(w.x, w.z, w.dirX, w.dirZ, w.t); } else worm.pose(0, 0, 1, 0, -1, time);

  // 매니
  if (w.caught) {
    worm.mouth(tmp);
    const k = clamp(w.t / 0.42, 0, 1);
    cat.root.position.set(lerp(c.x, tmp.x, k), Math.max(y + k * 1.4, tmp.y - 0.4), lerp(c.z, tmp.z, k));
    cat.root.rotateX(dt * 7); cat.root.rotateZ(dt * 4);
    cat.root.scale.setScalar(CAT_SCALE * (1 - clamp((w.t - 0.75) / 0.5, 0, 0.98)));
    if (w.t > 1.25) cat.setVisible(false);
  } else if (sim.phase === 'won') {
    const f = world.shelter.rotation.y, k = clamp(endT / 1.2, 0, 1), e = k * k * (3 - 2 * k);
    const bx = SHELTER.x + Math.sin(f) * 1.7, bz = SHELTER.z + Math.cos(f) * 1.7;
    placeCat(lerp(c.x, bx, e), lerp(c.z, bz, e), k < 0.75 ? Math.atan2(bx - c.x, bz - c.z) : f, dt, lerp(y, world.shelter.position.y - 1.42, e));
  } else placeCat(c.x, c.z, c.heading, dt);

  const plant = nearestPlant(sim, 9);
  let target: THREE.Vector3 | undefined;
  if (dist < 34 && w.state !== 'dive' && sim.phase === 'play') target = tmp.set(w.x, heightAt(w.x, w.z) + (w.state === 'breach' ? 9 : 0.5), w.z);
  else if (plant) target = tmp.set(plant.x, heightAt(plant.x, plant.z) + 0.6, plant.z);
  const lying = sim.phase === 'won' && endT > 1;
  cat.update({
    mode: lying ? 'loaf' : sim.phase === 'play' ? c.mode : 'idle', flop: sim.cause === 'water', dt, time, lookAt: target ? target.clone() : undefined,
    speed: sim.phase === 'won' ? (endT < 1.2 ? 3 : 0) : sim.phase === 'lost' ? 0 : c.speed, sleepy: sim.phase === 'won' ? endT > 3 : sim.cause === 'water',
  });

  // 진동이 눈에 보이도록 모래에 물결을 그린다
  if (playing && sim.phase === 'play') {
    if (!c.onRock && (c.mode === 'run' || c.mode === 'harvest') && (pulseT -= dt) < 0) { pulseT = 0.42; world.pulse(c.x, c.z, 0.35 + sim.noise / 70); }
    if (c.mode === 'harvest' && (digT -= dt) < 0) {
      digT = 0.13; sound.dig();
      dust.puff(c.x + Math.sin(c.heading) * 0.6, c.z + Math.cos(c.heading) * 0.6, 3, 1.1);
    }
    if (!c.onRock) once('sand', '<kbd>Shift</kbd>로 우다다하면 빠르지만, 진동이 점선을 넘으면 벌레가 듣습니다');
    const near = nearestPlant(sim, 2.4);
    hud.prompt(near && c.mode !== 'harvest' ? '<kbd>E</kbd> 길게 눌러 캣닢 캐기' : near ? `캐는 중 ${Math.floor(near.progress * 100)}%` : '');
    if (sim.water < 25) once('dry', '물이 부족합니다. 바위 위 물그릇을 찾으세요');
  } else hud.prompt('');

  // 카메라
  looked = Math.max(0, looked - dt);
  if (looked <= 0 && c.speed > 1 && sim.phase === 'play') {
    const d = Math.atan2(Math.sin(c.heading - yaw), Math.cos(c.heading - yaw));
    if (Math.abs(d) < 2.4) yaw += d * (1 - Math.exp(-dt * 0.85));
  }
  let want = zoom + clamp((c.speed - 4) * 0.22, 0, 1.2), ky = 0.85;
  // 벌레가 솟으면 머리까지 보이도록 물러나 올려다본다
  const show = w.state === 'breach' && dist < 60 ? Math.sin(clamp(w.t / RULES.breachTime, 0, 1) * Math.PI) : 0;
  gaze += (show - gaze) * (1 - Math.exp(-dt * 4));
  want += gaze * 4.5; ky += gaze * 2.6;
  if (sim.phase !== 'play') {
    endT += dt;
    if (w.caught) { want = 27; pitch += (0.1 - pitch) * dt * 3; ky = 8.5; }
    else if (sim.phase === 'won') {
      const f = world.shelter.rotation.y + Math.PI + 0.22, d = Math.atan2(Math.sin(f - yaw), Math.cos(f - yaw));
      yaw += d * (1 - Math.exp(-dt * 2.8)); pitch += (0.12 - pitch) * dt * 3; want = 8.2; ky = 1.1;
    }
  }
  const px = sim.phase === 'won' ? cat.root.position.x : c.x, pz = sim.phase === 'won' ? cat.root.position.z : c.z;
  const e = 1 - Math.exp(-dt * 9);
  look.x += (px - look.x) * e; look.z += (pz - look.z) * e;
  look.y += ((sim.phase === 'won' ? cat.root.position.y : y) + ky - look.y) * (1 - Math.exp(-dt * 5));
  orbit(want, tmp);
  camPos.lerp(tmp, sim.phase === 'play' ? 1 - Math.exp(-dt * 14) : 1 - Math.exp(-dt * (w.caught ? 2.6 : 5)));
  // 사구나 바위에 카메라가 파묻히지 않게 시선 전체를 확인한다
  let lift = 0;
  const seeY = Math.min(look.y, cat.root.position.y + 0.7);
  for (let i = 3; i <= 10; i++) {
    const k = i / 10, gx = lerp(look.x, camPos.x, k), gz = lerp(look.z, camPos.z, k);
    lift = Math.max(lift, (heightAt(gx, gz) + 0.35 - lerp(seeY, camPos.y, k)) / k);
  }
  cam.position.copy(camPos); cam.position.y += Math.max(0, lift);
  shake = Math.max(w.state === 'telegraph' ? 0.22 * clamp(1.4 - dist / 30, 0, 1) : 0, shake * Math.exp(-dt * 1.8));
  cam.position.x += (Math.random() - 0.5) * shake * 0.35; cam.position.y += (Math.random() - 0.5) * shake * 0.35;
  cam.lookAt(look);

  const near = clamp(1 - dist / 70, 0, 1) * (w.state === 'dive' ? 0.4 : 1);
  sound.update(near, w.state === 'breach' ? clamp(1.3 - dist / 60, 0, 1) : w.state === 'telegraph' ? 0.45 * near : w.state === 'hunt' ? 0.22 * near : 0, playing && c.mode === 'loaf' || sim.phase === 'won');
  grade.uniforms.uDanger.value += ((w.state === 'telegraph' && dist < 12 ? 1 : w.state === 'hunt' ? near * 0.5 : 0) - grade.uniforms.uDanger.value) * (1 - Math.exp(-dt * 4));
  if (playing) hud.show(sim.phase === 'play');
  if (playing && sim.phase === 'play') hud.update(sim, yaw, near, dt);

  if (playing && sim.phase !== 'play' && endT > (sim.phase === 'won' ? 4.4 : w.caught ? 3.3 : 2.2)) {
    screen = 'end'; document.exitPointerLock?.(); hud.show(false); hud.end(sim, save, kept, stored, openBag, begin);
  }
}

// ── 루프 ──
let last = performance.now(), slow = 0, frames = 0;
const shadowFocus = new THREE.Vector3();
function frame(step: number) {
  // 로딩이 길면 첫 프레임의 시각이 시작 시각보다 앞설 수 있다. 음수 시간은 움직임 계산을 폭주시킨다.
  const dt = clamp(step, 0, 0.05);
  if (screen !== 'pause') {
    time += dt;
    if (screen === 'title') updateTitle(dt); else updateGame(dt);
    ambient(dt);
    cat.updateScarf(dt, time);
    dust.update(dt);
    world.update(dt, time, shadowFocus.copy(screen === 'title' ? cat.root.position : look));
    const beam = world.shelter.getObjectByName('beam')!;
    beam.visible = screen !== 'title' && sim.phase !== 'won';
    if (fade > 0) hud.dark((fade = Math.max(0, fade - dt)));
  }
  fill.position.copy(cam.position); fill.position.y += 1.5; fill.target.position.copy(look);
  grade.uniforms.uT.value = (time * 7) % 10;
  composer.render(dt);
}
function loop(now: number) {
  requestAnimationFrame(loop);
  const raw = (now - last) / 1000; last = now;
  // 느린 컴퓨터에서는 해상도를 낮춘다
  if (raw < 0.25 && ++frames > 90) { slow = slow * 0.97 + raw * 0.03; if (slow > 0.021 && budget > 6e5) { budget *= 0.7; slow = 0; frames = 0; resize(); } }
  frame(raw);
}

toTitle();
if (import.meta.env.DEV) Object.assign(window, { __dune: { world, cat, bloom, composer, dust, get save() { return save; }, get sim() { return sim; }, get screen() { return screen; }, frame, cam, renderer, view: (y: number, p: number, z: number) => { yaw = y; pitch = p; zoom = z; looked = 99; } } });
requestAnimationFrame(loop);
