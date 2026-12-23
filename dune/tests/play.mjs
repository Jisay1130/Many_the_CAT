// 실제 Chrome에서 키 입력으로 조작, 패배, 승리를 확인한다.
// 먼저 `npm run dev -- --port 5199`를 켜 두고 `npm run test:play`를 실행한다.
import { chromium } from 'playwright-core';
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--mute-audio'] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } }); const errs = [];
p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
await p.goto('http://localhost:5199/'); await p.waitForFunction(() => window.__dune);
const S = () => p.evaluate(() => { const s = __dune.sim; return { screen: __dune.screen, x: s.cat.x, z: s.cat.z, mode: s.cat.mode, noise: s.noise, nip: s.catnip, worm: s.worm.state, cd: s.meowCd, phase: s.phase, cause: s.cause }; });
const ok = (n, v, x = '') => { console.log(v ? 'PASS' : 'FAIL', n, x); if (!v) process.exitCode = 1; };
const hold = async (k, ms) => { for (const c of k) await p.keyboard.down(c); await p.waitForTimeout(ms); const s = await S(); for (const c of k) await p.keyboard.up(c); return s; };
const press = (text) => p.click(`#menu button:has-text("${text}")`);
await press('자유 탐험'); await p.waitForTimeout(300); let a = await S(); ok('시작', a.screen === 'play');
let c = await hold(['KeyW'], 900); ok('W 살금살금', c.mode === 'sneak' && Math.hypot(c.x - a.x, c.z - a.z) > 1.5 && c.noise === 0);
a = await S(); c = await hold(['KeyD'], 700); ok('D 는 오른쪽', await p.evaluate(([dx, dz]) => { const e = __dune.cam.matrixWorld.elements; return dx * e[0] + dz * e[2] > 0.5; }, [c.x - a.x, c.z - a.z]));
c = await hold(['Space'], 400); ok('Space 식빵', c.mode === 'loaf');
await p.evaluate(() => { const s = __dune.sim; s.cat.x = -64; s.cat.z = 77.2; });
c = await hold(['KeyE'], 2600); ok('E 캣닢', c.nip === 1, `소음 ${c.noise.toFixed(0)} 벌레 ${c.worm}`);
await p.keyboard.press('KeyQ'); await p.waitForTimeout(100); c = await S(); ok('Q 목소리', c.cd > 11);
c = await hold(['ShiftLeft', 'KeyW'], 900); ok('Shift 우다다', c.mode === 'run' && c.noise > 5);
await p.keyboard.press('KeyP'); await p.waitForTimeout(200); a = await S(); await p.waitForTimeout(400); c = await S(); ok('P 멈춤', c.screen === 'pause' && a.x === c.x);
await p.click('.buttons button'); await p.waitForTimeout(200); ok('계속하기', (await S()).screen === 'play');
await p.evaluate(() => { const s = __dune.sim; s.cat.x = -40; s.cat.z = 110; s.worm.x = -30; s.worm.z = 100; s.worm.lock = 0; s.worm.state = "roam"; __dune.view(0, 0.2, 4.6); });
await p.keyboard.down('ShiftLeft'); await p.keyboard.down('KeyW'); await p.waitForFunction(() => __dune.screen === 'end', null, { timeout: 25000 }); await p.keyboard.up('KeyW'); await p.keyboard.up('ShiftLeft');
c = await S(); ok('계속 뛰면 벌레에게 잡힘', c.cause === 'worm');
const saved = () => p.evaluate(() => JSON.parse(localStorage.getItem('manys-dune-save')));
ok('실패도 저장됨', (await saved()).runs === 1);
await p.click('.buttons .quiet'); await p.waitForTimeout(300); c = await S(); ok('다시 하기', c.screen === 'play' && c.phase === 'play' && c.nip === 0);
await p.evaluate(() => { const s = __dune.sim; s.catnip = 6; s.cat.x = 93; s.cat.z = -89; }); await p.waitForFunction(() => __dune.sim.phase === 'won', null, { timeout: 8000 });
let s = await saved(); ok('승리 즉시 저장', s.nip === 6 && s.stage === 2 && s.best > 0);
await p.waitForFunction(() => __dune.screen === 'end'); await p.click('.buttons button'); ok('가방 열기', (await p.textContent('#menu h2')) === '가방 안');
await p.click('[data-id=suit]'); s = await saved(); ok('강화 구매', s.nip === 3 && s.up.suit === 1);
await p.reload(); await p.waitForFunction(() => window.__dune); ok('다시 열어도 남아 있음', (await p.textContent('.buttons')).includes('자유 탐험 (2번째)'));
await press('자유 탐험'); await p.waitForTimeout(300); ok('2번째 탐험에 강화 적용', await p.evaluate(() => __dune.sim.stage === 2 && __dune.sim.rules.waterRun < 1));
ok('캣닢 위치가 규칙과 일치', await p.evaluate(() => __dune.world.plants.every((g, i) => Math.abs(g.position.x - __dune.sim.plants[i].x) < 0.01)));
await p.keyboard.press('KeyP'); await p.click('.buttons .quiet'); ok('포기하면 타이틀로', (await S()).screen === 'title');

// 이야기: 멈춤, 나가기, 지고 다시 하기, 그 뒤 탐험 화면이 원래대로인지
await press('이야기 시작'); await p.waitForFunction(() => __dune.director.chapter); await p.waitForFunction(() => __dune.director.card <= 0, null, { timeout: 8000 });
await p.keyboard.press('KeyP'); await p.waitForTimeout(150); const t0 = await p.evaluate(() => __dune.director.pt); await p.waitForTimeout(300); ok('이야기 멈춤', (await S()).screen === 'pause' && t0 === await p.evaluate(() => __dune.director.pt));
await press('계속하기'); for (let i = 0; i < 9 && await p.evaluate(() => __dune.director.phase !== 'play'); i++) { await p.keyboard.press('Enter'); await p.waitForTimeout(150); }
ok('자막 넘기기', await p.evaluate(() => __dune.director.phase === 'play'));
await p.waitForSelector('#menu:not([hidden]) h2', { timeout: 40000 }); ok('아무것도 안 하면 1장에서 짐', (await p.textContent('#menu h2')).includes('앞발을 빼고'));
await press('다시 하기'); await p.waitForFunction(() => __dune.director.chapter && __dune.director.card <= 0, null, { timeout: 9000 }); ok('이야기 다시 하기', (await S()).screen === 'story');
await p.keyboard.press('Escape'); await press('이야기 나가기'); ok('이야기를 나가면 타이틀로', (await S()).screen === 'title' && !(await p.isVisible('#story')));
await press('자유 탐험'); await p.waitForTimeout(400); ok('탐험 화면이 원래대로', await p.evaluate(() => __dune.cat.root.parent === __dune.world.scene && Math.abs(__dune.cat.root.scale.x - 1.3) < 1e-6 && Math.abs(__dune.cam.fov - 46) < 1e-6 && ['uMono', 'uPain', 'uFade', 'uSpice'].every((k) => __dune.grades[k].value < 0.01)));
a = await S(); await p.evaluate(() => { __dune.sim.cat.x = -70; __dune.sim.cat.z = 70; }); await p.keyboard.press('KeyF'); await p.waitForTimeout(200); ok('F 쿵쿵이', await p.evaluate(() => __dune.sim.thumper !== null && __dune.sim.thumpers === 0));
await p.keyboard.press('KeyP'); await press('포기하기');
await press('가방'); await press('처음부터 다시'); await press('모두 지우기'); s = await saved(); ok('처음부터 다시', s.runs === 0 && s.nip === 0 && s.up.suit === 0);
ok('콘솔 오류 없음', !errs.length, errs.join('\n')); await b.close();
