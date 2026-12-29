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
import { createWorld, glowTexture } from './world';
import { Cat } from './cat';
import { Worm } from './worm';
import { Footprints, Particles } from './fx';
import { Sound } from './audio';
import { Hud, PLAY_SKIP } from './hud';
import { Score, type Mood } from './score';
import { Talk } from './story/talk';
import { Crowd, Thumper, figureGeometry } from './story/props';
import { Director, TUNES } from './story/director';
import { CHAPTER_TEXT, DESERT, VISIONS } from './story/script';
import type { StoryInput } from './story/stage';
import { NO_INPUT, RULES, createSim, nearestPlant, rulesFor, step, storyRules, type GameEvent, type Input, type Sim } from './sim';
import { CHAPTERS, buy, finishChapter, load, newSave, settle, store, type UpgradeId } from './save';
import { SHELTER, START, clamp, heightAt, lerp, normalAt } from './terrain';

type Screen = 'title' | 'play' | 'pause' | 'end' | 'story';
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
const sound = new Sound(), hud = new Hud(), score = new Score(sound), talk = new Talk(), thumper = new Thumper();
thumper.group.visible = false;
world.scene.add(thumper.group);

const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 }));
const renderPass = new RenderPass(world.scene, cam);
composer.addPass(renderPass);
const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.34, 0.55, 1.0);
composer.addPass(bloom);
composer.addPass(new OutputPass());
const grade = new ShaderPass({
  uniforms: { tDiffuse: { value: null }, uT: { value: 0 }, uDanger: { value: 0 }, uMono: { value: 0 }, uSpice: { value: 0 }, uPain: { value: 0 }, uWarp: { value: 0 }, uFade: { value: 0 }, uNight: { value: 0 } },
  vertexShader: `varying vec2 v; void main(){ v=uv; gl_Position=vec4(position.xy,0.,1.); }`,
  fragmentShader: `varying vec2 v; uniform sampler2D tDiffuse; uniform float uT,uDanger,uMono,uSpice,uPain,uWarp,uFade,uNight;
    float h(vec2 p){ return fract(sin(dot(mod(p,511.)+uT*37.,vec2(12.9898,78.233)))*43758.5453); }
    void main(){ vec2 q=v-.5; float r=dot(q,q), rl=sqrt(r)+1e-4;
      // 목소리의 물결, 캣닢의 아지랑이, 고통의 일그러짐
      vec2 w=q/rl*sin(rl*46.-uT*9.)*.011*uWarp*smoothstep(0.,.12,rl);
      w+=vec2(sin(v.y*15.+uT*2.1),cos(v.x*13.+uT*1.7))*.0055*uSpice;
      w+=-q*r*.35*uPain*(.7+.3*sin(uT*11.));
      vec2 p=v+w; vec3 c=texture2D(tDiffuse,p).rgb;
      float ab=.004*uSpice+.007*uPain*r*4.+.006*uWarp; if(ab>.0002){ c.r=texture2D(tDiffuse,p+q*ab*2.).r; c.b=texture2D(tDiffuse,p-q*ab*2.).b; }
      float l=dot(c,vec3(.3,.59,.11)); c=mix(c*vec3(.96,.98,1.07),c*vec3(1.05,1.,.93),smoothstep(.1,.7,l));
      if(uSpice>.003){ vec3 g=texture2D(tDiffuse,p+vec2(.016,.007)*uSpice).rgb; c=mix(c,max(c,g),.5*uSpice); float s=h(floor(gl_FragCoord.xy/2.5)+floor(uT*3.)); c=mix(c,(c*.8+dot(c,vec3(.33))*.5)*vec3(1.3,.98,.56),.72*uSpice)+vec3(1.,.72,.25)*step(.9985,s)*uSpice; }
      if(uMono>.003){ float m=dot(c,vec3(.36,.5,.14)); m=smoothstep(.02,.93,m); c=mix(c,vec3(m)*vec3(1.,1.,1.015),uMono); }
      c=mix(c,c*vec3(.6,.9,1.26),uNight*.6*(1.-smoothstep(.25,.9,c.r-c.b)));
      c=mix(c,c*vec3(1.35,.5,.3)+vec3(.24,.02,0.)*smoothstep(.05,.4,r),uPain*.62);
      c*=1.-r*.62; c=mix(c,c*vec3(1.1,.62,.55),smoothstep(.12,.5,r)*uDanger); c+=(h(gl_FragCoord.xy)-.5)*.014; c*=1.-uFade; gl_FragColor=vec4(c,1.); }`,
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

// 4장 끝에 가방을 둘러싸는 모래고양이들
const watchers = new Crowd(Array.from({ length: 34 }, (_, i) => {
  const f = Math.atan2(-1, 1) + Math.PI + (i / 33 - 0.5) * 4.1, r = 6.6 + (i % 3) * 1.5, x = SHELTER.x + Math.sin(f) * r, z = SHELTER.z + Math.cos(f) * r;
  return { x, y: heightAt(x, z), z, face: f + Math.PI, s: 1.7 + Math.sin(i * 7) * 0.2 };
}), figureGeometry(), new THREE.MeshStandardMaterial({ color: 0x4a3a30, roughness: 0.95 }), 0x2f8fff);
watchers.group.visible = false; world.scene.add(watchers.group);

// 환각 속에서 비치는 벌레
const ghost = new THREE.Group();
for (let i = 0; i < 12; i++) ghost.add(new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: 0xffb03a, transparent: true, blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false, fog: false })));
ghost.visible = false; ghost.renderOrder = 9;
world.scene.add(ghost);

// ── 입력 (한글 입력 상태에서도 동작하도록 key 대신 code를 쓴다) ──
const keys = new Set<string>();
let meowQueued = false, thumperQueued = false;
const pressed = new Set<string>(), ENTER = ['Enter', 'NumpadEnter'];
/** Enter를 누르고 있은 시간. 다 차면 장면을 통째로 넘긴다 */
let held = 0;
const HOLD = 0.7;
addEventListener('keydown', (e) => {
  if (e.repeat && ENTER.includes(e.code)) e.preventDefault(); // 길게 누른 Enter가 뒤이어 뜬 메뉴의 단추까지 누르지 않게 한다
  if (screen === 'story') {
    if (e.code === 'Escape' || e.code === 'KeyP') { if (!e.repeat) pause(); return; }
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
    if (e.repeat) return;
    keys.add(e.code); pressed.add(e.code);
    if (e.code === 'Enter' || e.code === 'NumpadEnter' || (e.code === 'Space' && director.phase !== 'play')) director.skip();
    if (e.code === 'KeyM') sound.toggle();
    return;
  }
  if (screen !== 'play') { if (e.code === 'KeyM' && !e.repeat) sound.toggle(); if (screen === 'pause' && e.code === 'Escape' && !e.repeat) { hud.hideMenu(); resume(); } return; }
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
  keys.add(e.code);
  if (e.repeat) return;
  if (e.code === 'KeyQ') meowQueued = true;
  if (e.code === 'KeyF') thumperQueued = true;
  if (e.code === 'Enter' && sim.phase === 'won') talk.skip();
  if (e.code === 'KeyM') hud.toast(sound.toggle() ? '소리를 껐습니다' : '소리를 켰습니다', 1.5);
  if (e.code === 'Escape' || e.code === 'KeyP') pause();
});
addEventListener('keyup', (e) => keys.delete(e.code));
addEventListener('blur', () => { keys.clear(); if (screen === 'play' || screen === 'story') pause(); });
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
  const meow = meowQueued, plant = thumperQueued; meowQueued = thumperQueued = false;
  return { mx: (s * f - c * r) / l, mz: (c * f + s * r) / l, run: on('ShiftLeft', 'ShiftRight'), loaf: on('Space'), harvest: on('KeyE'), meow, thumper: plant };
}
function storyInput(): StoryInput {
  const on = (...c: string[]) => c.some((k) => keys.has(k)), hit = (...c: string[]) => c.some((k) => pressed.has(k));
  const out: StoryInput = {
    ax: Number(on('KeyD', 'ArrowRight')) - Number(on('KeyA', 'ArrowLeft')), ay: Number(on('KeyW', 'ArrowUp')) - Number(on('KeyS', 'ArrowDown')),
    space: on('Space'), tap: hit('Space'), down: on('ShiftLeft', 'ShiftRight', 'ControlLeft'), hold: on('KeyE'), voice: hit('KeyQ'),
    side: hit('KeyA', 'ArrowLeft') ? -1 : hit('KeyD', 'ArrowRight') ? 1 : hit('KeyS', 'ArrowDown') ? 0 : null,
  };
  pressed.clear();
  return out;
}

// ── 상태 ──
let screen: Screen = 'title', sim: Sim = createSim(1);
let time = 0, shake = 0, endT = 0, fade = 0, digT = 0, trailT = 0, strike = 0, mound = 0, pulseT = 0, landed = false, titleT = 5, gaze = 0;
const seen = new Set<string>();
/** 지금 진행하는 이야기 장. 자유 탐험이면 -1 */
let chapter = -1, vision = 0, paused: Screen = 'play';
let save = load(), kept = 0, stored = true;
cat.setScarf(save.up.suit > 0);
const look = new THREE.Vector3(), camPos = new THREE.Vector3(), tmp = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
const tilt = new THREE.Quaternion(), spin = new THREE.Quaternion();

function once(id: string, html: string, sec = 6) { if (!seen.has(id)) { seen.add(id); hud.toast(html, sec); } }

const grades = grade.uniforms as Record<'uMono' | 'uSpice' | 'uPain' | 'uWarp' | 'uFade' | 'uDanger' | 'uNight', { value: number }>;
const director = new Director({ cam, cat, dust, renderer, sound, score, talk, grade: grades, env: world.scene.environment!, nightEnv: world.nightEnv }, {
  scene(s) {
    renderPass.scene = s ?? world.scene;
    if (s) return;
    // 사막으로 돌아온다
    renderer.toneMappingExposure = 0.86; cam.fov = 46; cam.updateProjectionMatrix();
    dust.ground = heightAt; dust.clear(); world.scene.add(dust.points); cat.addTo(world.scene);
    cat.root.scale.setScalar(CAT_SCALE); cat.root.rotation.set(0, 0, 0); cat.setSuit(false);
  },
  desert() { director.close(); begin(); },
  won: (i) => { director.close(); chapterDone(i); },
  lost(i, title, text) { director.close(); toDesert(); screen = 'end'; hud.lost(title, text, () => startChapter(i, true), openStory, () => startChapter(i, true, true)); },
});
function toDesert(tune: Mood = 'none') { chapter = -1; talk.clear(); talk.show(true); watchers.group.visible = false; grade.uniforms.uNight.value = 0; dust.uniforms.uTint.value.setRGB(1, 1, 1); world.night(false); score.play(tune); score.tension(0); sound.scene(0, 0); sound.update(0, 0, false); thumper.group.visible = false; worm.group.visible = false; cat.setSuit(false); cat.setBlue(blueness()); cat.setScarf(save.up.suit > 0); hud.show(false); grades.uSpice.value = grades.uWarp.value = grades.uDanger.value = 0; }
/** 이야기를 볼수록, 탐험을 거듭할수록 눈이 파래진다 */
const blueness = () => clamp(Math.max(save.story / CHAPTERS, (save.stage - 1) / 8), 0, 1);
/** win: 조작을 건너뛰고 결말부터 본다 */
function startChapter(i: number, again = false, win = false) {
  sound.start(); toDesert(); chapter = i; hud.hideMenu(); keys.clear(); pressed.clear();
  if (i === DESERT && again) { begin(); if (win) reachBag(); return; }
  screen = 'story'; director.open(i, again, win);
}
/** 4장의 조작을 건너뛴다. 가방 앞에 다다른 것으로 친다 */
function reachBag() {
  if (sim.phase !== 'play') return;
  const f = world.shelter.rotation.y, c = sim.cat, w = sim.worm;
  sim.catnip = Math.max(sim.catnip, sim.rules.goal); sim.thumper = null; sim.events.length = 0; thumper.group.visible = false; worm.group.visible = false;
  c.x = SHELTER.x + Math.sin(f) * 4.4; c.z = SHELTER.z + Math.cos(f) * 4.4; c.heading = f + Math.PI; c.speed = 0; c.mode = 'idle';
  w.x = -SHELTER.x; w.z = -SHELTER.z; w.state = 'roam'; w.t = w.lock = 0;
  talk.clear(); hud.reset(); yaw = f + Math.PI; pitch = 0.17; vision = 0; fade = 1; hud.dark(1); snapCamera();
}
/** 지금 건너뛸 수 있는 것: 컷신이나 가방 앞의 쪽지면 장면을, 조작 중이면 그 대목을 */
const skippable = (): '' | 'scene' | 'play' => (screen === 'story' ? (director.phase !== 'play' ? 'scene' : PLAY_SKIP && director.canWin ? 'play' : '') : screen === 'play' && chapter === DESERT ? (sim.phase === 'won' ? 'scene' : PLAY_SKIP && sim.phase === 'play' ? 'play' : '') : '');
function skipScene() { if (screen === 'story') director.skipScene(); else if (skippable() === 'scene') { talk.say('note'); talk.clear(); endT = 9; } }
function skipPlay() { if (skippable() !== 'play') return; if (screen === 'story') director.skipPlay(); else reachBag(); }
document.querySelector<HTMLButtonElement>('#skip button')!.addEventListener('click', (e) => { (e.currentTarget as HTMLElement).blur(); skipScene(); });
function chapterDone(i: number) {
  const gift = finishChapter(save, i), ok = store(save);
  // 4장은 밤의 가방 앞에 머문 채로 결과를 보여 준다
  if (i === DESERT) chapter = -1; else toDesert(i === CHAPTER_TEXT.length - 1 ? 'lullaby' : 'theme');
  screen = 'end';
  hud.chapterEnd(i, gift, ok, i + 1 < CHAPTER_TEXT.length ? () => startChapter(i + 1) : null, openStory);
}
function openStory() { toDesert(menuTune()); screen = 'title'; titleT = 5; hud.chapters(save, (i) => startChapter(i), toTitle); }
function beginFree() { toDesert(); begin(); }

function begin() {
  sound.start();
  const story = chapter === DESERT; talk.open(chapter); talk.say('start');
  sim = createSim((Math.random() * 1e9) | 0, story ? 1 : save.stage, save.up, story ? storyRules(save.up) : rulesFor(save.stage, save.up));
  world.night(story); grade.uniforms.uNight.value = story ? 1 : 0; cat.setSuit(story); cat.setScarf(!story && save.up.suit > 0); cat.setBlue(story ? 0.2 : blueness());
  score.play('desert'); vision = 0; thumper.group.visible = false; hud.goal(sim.rules.goal); renderer.toneMappingExposure = story ? 0.92 : 0.86; dust.uniforms.uTint.value.setRGB(...(story ? [0.3, 0.42, 0.66] : [1, 1, 1]) as [number, number, number]);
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
  if (story) { seen.clear(); hud.toast(`캣닢 ${sim.rules.goal}개로 버티며 우유의 가방이 있는 분홍 빛기둥까지 걸어가세요`, 8); seen.add('start'); }
  else once('start', '<kbd>W</kbd> <kbd>A</kbd> <kbd>S</kbd> <kbd>D</kbd>로 걷습니다. 나침반의 노란 표시가 캣닢입니다', 8);
}
/** 탐험 결과를 바로 저장한다. 결과 화면 전에 창을 닫아도 남는다. */
function finish() { if (chapter >= 0) return; kept = settle(save, sim.phase === 'won', sim.catnip, sim.time); stored = store(save); }
function openBag(focus?: UpgradeId) {
  hud.bag(save, (id) => {
    if (buy(save, id)) { store(save); sound.start(); sound.harvest(); cat.setScarf(save.up.suit > 0); cat.lick(); }
    openBag(id);
  }, beginFree, () => { save = newSave(); store(save); cat.setScarf(false); toTitle(); }, focus);
}
function toTitle() { toDesert(menuTune()); renderer.toneMappingExposure = 0.86; screen = 'title'; titleT = 5; cat.setVisible(true); cat.root.scale.setScalar(CAT_SCALE); hud.title(save, { story: () => startChapter(Math.min(save.story, CHAPTER_TEXT.length - 1)), chapters: openStory, free: beginFree, bag: () => openBag() }); }
/** 첫 화면의 음악. 브라우저가 소리를 허락한 뒤(처음 누른 뒤)부터 나온다 */
const menuTune = (): Mood => (!sound.ctx ? 'none' : score.mood === 'lullaby' ? 'lullaby' : 'theme');
for (const k of ['pointerdown', 'keydown']) addEventListener(k, () => { if (sound.ctx || screen !== 'title') return; sound.start(); score.play('theme'); }, { capture: true });
function quit() { if (director.active) { director.close(); toTitle(); return; } finish(); worm.group.visible = false; world.sand.uStrike.value.w = 0; hud.show(false); toTitle(); }
function pause() { if (screen !== 'play' && screen !== 'story') return; const kind = skippable(); paused = screen; talk.show(false); screen = 'pause'; score.hold(true); sound.scene(0, 0); keys.clear(); document.exitPointerLock?.(); sound.update(0, 0, false); hud.pause(resume, quit, chapter, kind ? { label: kind === 'scene' ? '장면 건너뛰기' : '이 대목 건너뛰기', go: () => { resume(); (kind === 'scene' ? skipScene : skipPlay)(); }, quiet: true } : null); }
function resume() { screen = paused; keys.clear(); pressed.clear(); talk.show(true); score.hold(false); if (screen === 'play') lock(); }

function handle(e: GameEvent) {
  const w = sim.worm, c = sim.cat;
  switch (e) {
    case 'meow': sound.voice(); cat.meow(); grades.uWarp.value = 0.8; world.pulse(c.x + Math.sin(c.heading) * sim.rules.meowRange, c.z + Math.cos(c.heading) * sim.rules.meowRange, 2); break;
    case 'heard': sound.alert(); once('heard', '벌레가 들었습니다. 멈추고, 살금살금 옆으로 비켜나세요'); break;
    case 'telegraph': shake = Math.max(shake, 0.25); break;
    case 'breach': sound.breach(); dust.burst(w.x, w.z); landed = false; shake = Math.max(shake, clamp(1.5 - Math.hypot(w.x - c.x, w.z - c.z) / 50, 0.15, 1.3)); break;
    case 'harvested': {
      sound.harvest(); cat.lick(); sound.whisper();
      vision = 5; if (chapter === DESERT) talk.say(sim.catnip); else hud.whisper(VISIONS[(Math.random() * VISIONS.length) | 0]); once('vision', '캣닢 환각: 잠시 모래 속 벌레가 보입니다', 5);
      const p = sim.plants.findIndex((q, i) => q.taken && world.plants[i].visible);
      if (p >= 0) {
        world.plants[p].visible = false;
        const { x, z } = sim.plants[p], y = heightAt(x, z);
        for (let i = 0; i < 70; i++) {
          const a = Math.random() * 6.28, v = Math.random() * 1.6;
          dust.emit({ x, y: y + 0.3 + Math.random() * 0.8, z, vx: Math.cos(a) * v, vy: 0.6 + Math.random() * 2.2, vz: Math.sin(a) * v, size: 0.05 + Math.random() * 0.09, life: 0.8 + Math.random() * 1.2, alpha: 1, color: 0xffb52e, g: -0.8, glow: 1 });
        }
      }
      if (sim.catnip === sim.rules.goal) hud.toast('이제 분홍 빛기둥으로 돌아갈 수 있습니다. 더 캐면 가방에 더 많이 넣습니다', 8);
      else once('dug', '캐는 소리도 벌레를 부릅니다. 바로 자리를 옮기세요');
      break;
    }
    case 'drink': {
      sound.drink(); cat.lick();
      sim.bowls.forEach((b, i) => { if (b.used) world.bowlWater[i].visible = false; });
      hud.toast('물을 마셨습니다', 2.5);
      break;
    }
    case 'needMore': hud.toast(`캣닢이 ${sim.rules.goal - sim.catnip}개 더 필요합니다`, 4); break;
    case 'planted': { const q = sim.thumper!; thumper.group.visible = true; thumper.group.position.set(q.x, heightAt(q.x, q.z), q.z); sound.dig(); hud.toast('쿵쿵이가 울리는 동안 벌레는 매니의 소리를 듣지 못합니다. 멀리 달아나세요', 6); break; }
    case 'thump': { const q = sim.thumper; if (q) { thumper.thump(); sound.thump(); world.pulse(q.x, q.z, 1.4); dust.puff(q.x, q.z, 6, 1.1); } break; }
    case 'thumperGone': thumper.group.visible = false; break;
    case 'noThumper': hud.toast(sim.thumpers > 0 ? '쿵쿵이는 모래에만 꽂을 수 있습니다' : '쿵쿵이는 탐험마다 하나뿐입니다', 3); break;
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

  // 캣닢 환각: 모래를 뚫고 벌레의 몸이 금빛으로 비친다
  vision = Math.max(0, vision - dt);
  grades.uSpice.value += (clamp(vision / 1.5, 0, 1) * 0.6 - grades.uSpice.value) * (1 - Math.exp(-dt * 3));
  grades.uWarp.value *= Math.exp(-dt * 1.7);
  ghost.visible = grades.uSpice.value > 0.04 && under;
  if (ghost.visible) ghost.children.forEach((s, i) => { const x = w.x - Math.sin(w.heading) * i * 2.4, z = w.z - Math.cos(w.heading) * i * 2.4; s.position.set(x, heightAt(x, z) + Math.sin(time * 3 - i * 0.6) * 0.5, z); s.scale.setScalar((6.5 - i * 0.28) * clamp(dist / 30, 0.25, 1)); (s as THREE.Sprite).material.opacity = grades.uSpice.value * (0.62 - i * 0.03) * clamp(dist / 22, 0.15, 1); });
  thumper.update(dt);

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
    if (chapter === DESERT && sim.time > 14) once('thumper', '<kbd>F</kbd>로 쿵쿵이를 꽂으면 벌레를 그쪽으로 부를 수 있습니다', 7);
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
      yaw += d * (1 - Math.exp(-dt * 2.8)); pitch += (0.12 - pitch) * dt * 3; want = watchers.group.visible ? 13 : 8.2; ky = watchers.group.visible ? 2 : 1.1;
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
  score.tension(w.state === 'telegraph' || w.state === 'breach' ? clamp(1.5 - dist / 60, 0, 1) : w.state === 'hunt' ? 0.35 + near * 0.5 : near * near * 0.3);
  sound.update(near, w.state === 'breach' ? clamp(1.3 - dist / 60, 0, 1) : w.state === 'telegraph' ? 0.45 * near : w.state === 'hunt' ? 0.22 * near : 0, playing && c.mode === 'loaf' || sim.phase === 'won');
  grade.uniforms.uDanger.value += ((w.state === 'telegraph' && dist < 12 ? 1 : w.state === 'hunt' ? near * 0.5 : 0) - grade.uniforms.uDanger.value) * (1 - Math.exp(-dt * 4));
  if (playing) hud.show(sim.phase === 'play');
  if (playing && sim.phase === 'play') hud.update(sim, yaw, near, dt);

  // 4장의 끝: 가방 속 쪽지를 읽고, 모래고양이들에게 발견된다
  if (chapter === DESERT && playing) {
    talk.update(dt);
    if (sim.phase === 'won' && endT > 2) { if (!cat.wearing) cat.setScarf(true, true); talk.say('note'); }
    watchers.group.visible = sim.phase === 'won' && endT > 2.6 && talk.left <= 1; if (watchers.group.visible) watchers.update(time, 0.15);
  }
  if (playing && sim.phase !== 'play' && !(chapter === DESERT && talk.busy && sim.phase === 'won') && endT > (sim.phase === 'won' ? 4.4 : w.caught ? 3.3 : 2.2)) {
    screen = 'end'; document.exitPointerLock?.(); hud.show(false);
    if (chapter === DESERT) { if (sim.phase === 'won') chapterDone(DESERT); else hud.end(sim, save, 0, true, openStory, () => startChapter(DESERT, true), () => startChapter(DESERT, true, true)); return; }
    hud.end(sim, save, kept, stored, () => { toDesert(); openBag(); }, beginFree);
  }
}

// ── 루프 ──
let last = performance.now(), slow = 0, frames = 0;
const shadowFocus = new THREE.Vector3();
function frame(step: number) {
  // 로딩이 길면 첫 프레임의 시각이 시작 시각보다 앞설 수 있다. 음수 시간은 움직임 계산을 폭주시킨다.
  const dt = clamp(step, 0, 0.05), skip = skippable();
  held = skip === 'scene' && ENTER.some((k) => keys.has(k)) ? held + dt : 0; if (held > HOLD) { held = 0; for (const k of ENTER) keys.delete(k); skipScene(); }
  hud.skipHint(skip, held / HOLD);
  if (screen !== 'pause') {
    time += dt;
    score.update();
    if (screen === 'story') { grades.uWarp.value *= Math.exp(-dt * 1.7); director.update(dt, time, storyInput()); dust.update(dt); composerFrame(dt); return; }
    if (screen === 'title') updateTitle(dt); else updateGame(dt);
    ambient(dt);
    cat.updateScarf(dt, time);
    dust.update(dt);
    world.update(dt, time, shadowFocus.copy(screen === 'title' ? cat.root.position : look));
    const beam = world.shelter.getObjectByName('beam')!;
    beam.visible = screen !== 'title' && sim.phase !== 'won';
    if (fade > 0) hud.dark((fade = Math.max(0, fade - dt)));
  }
  if (director.active) { composerFrame(0); return; }
  fill.position.copy(cam.position); fill.position.y += 1.5; fill.target.position.copy(look);
  composerFrame(dt);
}
function composerFrame(dt: number) {
  grade.uniforms.uT.value = (time * 7) % 10;
  dust.uniforms.uH.value = renderer.domElement.height / (2 * Math.tan((cam.fov * Math.PI) / 360));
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
score.prepare('theme', TUNES[Math.min(save.story, TUNES.length - 1)][0]);
if (import.meta.env.DEV) Object.assign(window, { __dune: { director, startChapter, score, sound, grades, world, cat, bloom, composer, dust, get save() { return save; }, get sim() { return sim; }, get screen() { return screen; }, frame, cam, renderer, view: (y: number, p: number, z: number) => { yaw = y; pitch = p; zoom = z; looked = 99; } } });
requestAnimationFrame(loop);
