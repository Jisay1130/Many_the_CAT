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
await p.click('#menu button'); await p.waitForTimeout(300); let a = await S(); ok('시작', a.screen === 'play');
let c = await hold(['KeyW'], 900); ok('W 살금살금', c.mode === 'sneak' && Math.hypot(c.x - a.x, c.z - a.z) > 1.5 && c.noise === 0);
a = await S(); c = await hold(['KeyD'], 700); ok('D 는 오른쪽', await p.evaluate(([dx, dz]) => { const e = __dune.cam.matrixWorld.elements; return dx * e[0] + dz * e[2] > 0.5; }, [c.x - a.x, c.z - a.z]));
c = await hold(['Space'], 400); ok('Space 식빵', c.mode === 'loaf');
await p.evaluate(() => { const s = __dune.sim; s.cat.x = -64; s.cat.z = 77.2; });
c = await hold(['KeyE'], 2600); ok('E 캣닢', c.nip === 1, `소음 ${c.noise.toFixed(0)} 벌레 ${c.worm}`);
await p.keyboard.press('KeyQ'); await p.waitForTimeout(100); c = await S(); ok('Q 야옹', c.cd > 11);
c = await hold(['ShiftLeft', 'KeyW'], 900); ok('Shift 우다다', c.mode === 'run' && c.noise > 5);
await p.keyboard.press('KeyP'); await p.waitForTimeout(200); a = await S(); await p.waitForTimeout(400); c = await S(); ok('P 멈춤', c.screen === 'pause' && a.x === c.x);
await p.click('#menu button'); await p.waitForTimeout(200); ok('계속하기', (await S()).screen === 'play');
await p.evaluate(() => { const s = __dune.sim; s.cat.x = -40; s.cat.z = 110; s.worm.x = -30; s.worm.z = 100; s.worm.lock = 0; s.worm.state = "roam"; __dune.view(0, 0.2, 4.6); });
await p.keyboard.down('ShiftLeft'); await p.keyboard.down('KeyW'); await p.waitForFunction(() => __dune.screen === 'end', null, { timeout: 25000 }); await p.keyboard.up('KeyW'); await p.keyboard.up('ShiftLeft');
c = await S(); ok('계속 뛰면 벌레에게 잡힘', c.cause === 'worm');
await p.click('#menu button'); await p.waitForTimeout(300); c = await S(); ok('다시 하기', c.screen === 'play' && c.phase === 'play' && c.nip === 0);
await p.evaluate(() => { const s = __dune.sim; s.catnip = 5; s.cat.x = 88; s.cat.z = -84; }); await p.waitForFunction(() => { __dune.sim.cat.x += 0.02; __dune.sim.cat.z -= 0.02; return __dune.sim.phase === 'won'; }, null, { timeout: 8000 });
await p.waitForTimeout(4000); await p.waitForFunction(() => __dune.screen === 'end'); await p.waitForTimeout(300); ok('승리 화면', true);
ok('콘솔 오류 없음', !errs.length, errs.join('\n')); await b.close();
