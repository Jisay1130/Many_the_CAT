// 실제 Chrome에서 키보드만으로 이야기 여덟 장을 처음부터 끝까지 진행한다. 게임 상태는 읽기만 한다.
// 먼저 `npm run dev -- --port 5199`를 켜 두고 `node tests/story.mjs`를 실행한다. 장 번호를 주면 그 장만 한다.
import { chromium } from 'playwright-core';
const only = process.argv.slice(2).map(Number), chapters = only.length ? only : [1, 2, 3, 4, 5, 6, 7, 8];
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--mute-audio'] });

/** 페이지 안에서 도는 조종사. 사람이 화면에서 볼 수 있는 정보만 보고 키를 누른다 */
const pilot = () => {
  const held = new Set(), ev = (t, c) => dispatchEvent(new KeyboardEvent(t, { code: c }));
  const hold = (c, on) => { if (on && !held.has(c)) { held.add(c); ev('keydown', c); } if (!on && held.has(c)) { held.delete(c); ev('keyup', c); } };
  const tap = (c) => { ev('keydown', c); ev('keyup', c); };
  const ang = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  let planned = -1, seen = null;
  const steer = (e) => { hold('KeyD', e < -0.12); hold('KeyA', e > 0.12); };
  const go = {
    0: (s) => hold('Space', s.inhale),
    // 붉은 눈이 돌아오는 소리를 듣고 0.3초 뒤에 멈춘다
    1: (s) => { hold('KeyW', s.phase === 'stalk' && (s.eye === 'away' || (s.eye === 'turn' && s.et < 0.3))); if (s.phase === 'friend' && s.t > 1.5) tap('KeyQ'); hold('KeyE', s.phase === 'catch' && s.t > 0.6 && s.p > 0.42 && s.p < 0.58); },
    // 세 갈래의 말을 읽고 고른다. 한 번은 일부러 틀린다
    5: (s) => { if (s.phase === 'ask' && s.t > 2) { const wrong = s.round === 1 && !s.miss, at = wrong ? (s.right === 0 ? 1 : 0) : s.right; tap(['KeyA', 'KeyS', 'KeyD'][at + 1]); } },
    2: (s) => {
      const c = s.crew.filter((q) => !q.aboard).sort((p, q) => Math.hypot(p.x - s.x, p.z - s.z) - Math.hypot(q.x - s.x, q.z - s.z))[0];
      if (!c) { steer(0); hold('KeyW', true); hold('Space', true); hold('ShiftLeft', false); return; }
      const d = Math.hypot(c.x - s.x, c.z - s.z), e = ang(Math.atan2(c.x - s.x, c.z - s.z) - s.yaw);
      steer(d < 5 ? 0 : e); hold('KeyW', Math.abs(e) < 0.6 && d > 7 && (d > 70 || s.speed < Math.max(5, d * 0.35))); hold('KeyS', d < 9 && s.speed > 5);
      hold('ShiftLeft', d < 70 && s.alt > 6); hold('Space', d > 80 && s.alt < 18);
    },
    4: (s) => duel(s), 7: (s) => duel(s),
    6: (s) => {
      if (s.phase === 'mount') { if (s.t / 1.9 > 0.55 && planned !== s.tries) { planned = s.tries; tap('Space'); } return; }
      if (s.phase !== 'ride') return;
      const k = s.rocks.find((q) => !q.broken && q.d > s.d - 4 && q.d - s.d < 62 && Math.abs(q.x - s.x) < q.r + 9), want = k ? (Math.abs(k.x) > 30 ? -Math.sign(k.x) : Math.sign(s.x - k.x || 1)) : Math.abs(s.x / 30 + s.a) > 0.35 ? -Math.sign(s.x / 30 + s.a) : 0;
      hold('KeyD', want > 0); hold('KeyA', want < 0); hold('Space', s.gt >= 0.7 && s.gt < 1.9);
    },
  };
  const duel = (s) => {
    if (s.foe === 'wind') { const key = `${s.t - s.ft}`; if (s.r.wind - s.ft < 0.25 && seen !== key.slice(0, 6)) { seen = key.slice(0, 6); tap(s.side === 0 ? 'KeyS' : s.side < 0 ? 'KeyD' : 'KeyA'); } }
    hold('KeyE', s.foe === 'open' && s.ft > 0.3 && s.charge < (s.r.lo + s.r.hi) / 2);
  };
  // 4장: 살금살금 걸으며 캣닢을 캐고, 벌레가 들으면 비켜난다
  const desert = (s) => {
    const c = s.cat, need = s.rules.goal - s.catnip, list = s.plants.filter((p) => !p.taken).sort((p, q) => Math.hypot(p.x - c.x, p.z - c.z) - Math.hypot(q.x - c.x, q.z - c.z));
    const to = need > 0 ? list[0] : { x: 96, z: -92 }, d = Math.hypot(to.x - c.x, to.z - c.z), w = s.worm, near = Math.hypot(w.x - c.x, w.z - c.z), flee = !c.onRock && near < 13 && ['hunt', 'telegraph'].includes(w.state);
    if (need > 0 && d < 1.8 && !flee) { ['KeyW', 'KeyA', 'KeyS', 'KeyD'].forEach((k) => hold(k, false)); hold('KeyE', true); return; }
    hold('KeyE', false);
    if (s.catnip > 0 && s.thumpers && !c.onRock && w.state !== 'telegraph') tap('KeyF');
    const run = !!s.thumper && s.thumper.t > 1 && Math.hypot(s.thumper.x - c.x, s.thumper.z - c.z) < 60; hold('ShiftLeft', run);
    const a = flee ? Math.atan2(c.x - w.x, c.z - w.z) : Math.atan2(to.x - c.x, to.z - c.z), m = __dune.cam.matrixWorld.elements, yaw = Math.atan2(-m[8], -m[10]), e = ang(a - yaw);
    hold('KeyW', Math.cos(e) > 0.38); hold('KeyS', Math.cos(e) < -0.38); hold('KeyA', Math.sin(e) > 0.38); hold('KeyD', Math.sin(e) < -0.38);
  };
  window.__release = () => [...held].forEach((c) => hold(c, false));
  const loop = () => { requestAnimationFrame(loop); const D = __dune.director; if (D.active) { if (D.phase !== 'play') { window.__release(); planned = -1; if (D.card <= 0) tap('Enter'); return; } if (!D.chapter.sim.result) go[D.index](D.chapter.sim); } else if (__dune.screen === 'play') desert(__dune.sim); else window.__release(); };
  loop();
};
const results = await Promise.all(chapters.map(async (n) => {
  const ctx = await b.newContext({ viewport: { width: 960, height: 540 } }), p = await ctx.newPage(), errs = [];
  p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
  await p.addInitScript((k) => { if (!localStorage.getItem('manys-dune-save')) localStorage.setItem('manys-dune-save', JSON.stringify({ v: 1, nip: 0, up: { paws: 0, suit: 0, claws: 0, voice: 0 }, stage: 1, runs: 0, best: 0, story: k, fresh: [] })); }, n - 1);
  await p.goto('http://localhost:5199/'); await p.waitForFunction(() => window.__dune);
  await p.click('.buttons button'); await p.evaluate(pilot);
  let tries = 0, title = '';
  for (; tries < 4; tries++) { // 사람처럼 지면 다시 한다
    await p.waitForSelector('#menu:not([hidden]) h2', { timeout: 200000 }); title = await p.textContent('#menu h2');
    if (/마쳤습니다|잘 자요/.test(title)) break;
    await p.click('.buttons button'); await p.waitForTimeout(400);
  }
  const save = JSON.parse(await p.evaluate(() => localStorage.getItem('manys-dune-save'))), won = save.story === n && save.nip === 3;
  // 끝난 뒤 다음 버튼이나 목록이 실제로 열리는지
  await p.click('.buttons button'); await p.waitForTimeout(500); const next = n < 8 ? await p.evaluate(() => __dune.director.active || __dune.screen === 'play') : (await p.textContent('#menu h2')) === '이야기';
  await ctx.close(); return [`${n}장`, won && next && !errs.length ? 'PASS' : 'FAIL', title, `진 횟수 ${tries}`, errs.join(' | ')];
}));
for (const r of results) { console.log(r.join('  ')); if (r[1] === 'FAIL') process.exitCode = 1; }
await b.close();
