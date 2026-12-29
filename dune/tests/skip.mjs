// 여덟 장을 키와 마우스만으로 건너뛰며 지나간다. 도입(Enter 길게) → 조작(멈춤 메뉴) → 결말(단추), 그리고 진 다음의 건너뛰기.
// 먼저 `npm run dev -- --port 5199`를 켜 두고 `node tests/skip.mjs`를 실행한다. 장 번호를 주면 그 장만 한다.
import { chromium } from 'playwright-core';
const only = process.argv.slice(2).filter((a) => /^\d$/.test(a)).map(Number), chapters = only.length ? only : [1, 2, 3, 4, 5, 6, 7, 8], shots = process.argv.includes('--shots');
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--mute-audio'] });
const run = async (n) => {
  const ctx = await b.newContext({ viewport: shots ? { width: 960, height: 540 } : { width: 480, height: 270 } }), p = await ctx.newPage(), errs = [], bad = [], took = [];
  p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
  const ok = (name, v) => { if (!v) bad.push(name); }, mode = () => p.getAttribute('#skip', 'data-mode'), snap = async (k) => shots && p.screenshot({ path: `.shots/k_${n}${k}.png` });
  const wait = (f, a, ms = 60000) => p.waitForFunction(f, a, { timeout: ms }), menu = (t) => p.click(`.buttons button:has-text("${t}")`);
  const playing = () => wait(() => __dune.screen === 'play' || (__dune.director.phase === 'play' && __dune.director.card <= 0 && !!__dune.director.chapter));
  const bright = () => wait(() => __dune.grades.uFade.value === 0, null, 10000).catch(() => ok('화면이 다시 밝다', false));
  const hold = async (until) => { const t = Date.now(); await p.keyboard.down('Enter'); const rep = setInterval(() => p.keyboard.down('Enter').catch(() => {}), 40); try { await until(); took.push(Date.now() - t); await p.waitForTimeout(400); } finally { clearInterval(rep); await p.keyboard.up('Enter'); } };
  try {
    await p.addInitScript((k) => { if (!localStorage.getItem('manys-dune-save')) localStorage.setItem('manys-dune-save', JSON.stringify({ v: 1, nip: 0, up: { paws: 0, suit: 0, claws: 0, voice: 0 }, stage: 1, runs: 0, best: 0, story: k, fresh: [] })); }, n - 1);
    await p.goto('http://localhost:5199/'); await wait(() => window.__dune); await p.click('.buttons button');
    // 도입
    await wait(() => __dune.director.card <= 0 && document.querySelector('#sub').textContent); ok('안내가 보인다', await p.isVisible('#skip button') && await mode() === 'scene'); await snap('a');
    const one = await p.evaluate(() => __dune.director.line); await p.keyboard.press('Enter'); await wait((k) => __dune.director.line !== k, one); ok('한 줄만 넘긴다', await p.evaluate(() => __dune.director.line) === one + 1);
    await hold(playing); await bright();
    ok('도입을 건너뛰면 조작', await mode() === 'play' && await p.isVisible('#skip p.play')); await snap('b');
    // 조작
    await p.keyboard.press('KeyP'); await menu('이 대목 건너뛰기');
    await wait(() => (__dune.director.phase === 'outro' && __dune.director.active) || (__dune.screen === 'play' && __dune.sim.phase === 'won'), null, 20000);
    await bright(); await p.waitForTimeout(n === 4 ? 3500 : 700); ok('결말이 나온다', await mode() === 'scene'); await snap('c');
    if (shots && n !== 4) for (let k = 0; k < 3; k++) { await p.keyboard.press('Enter'); await p.waitForTimeout(900); await snap('d' + k); }
    // 결말. 4장의 마지막은 마우스가 잠겨 있어 Enter로 한다
    const end = () => wait(() => /마쳤습니다|잘 자요/.test(document.querySelector('#menu:not([hidden]) h2')?.textContent ?? ''), null, 15000);
    if (n === 4) await hold(end); else if (await p.evaluate(() => __dune.director.active)) { if (n % 2) { await p.click('#skip button'); await end(); } else await hold(end); }
    await p.waitForTimeout(300); ok('길게 눌러도 다음 장이 저절로 열리지 않는다', await p.isVisible('#menu h2') && !(await p.evaluate(() => __dune.director.active))); ok('안내가 사라진다', await mode() === '');
    const save = JSON.parse(await p.evaluate(() => localStorage.getItem('manys-dune-save'))); ok('저장', save.story === n && save.nip === 3);
    // 진 다음
    if (n !== 4) {
      await p.evaluate((i) => __dune.startChapter(i, true), n - 1); await playing(); await p.waitForTimeout(300);
      await p.evaluate(() => { const c = __dune.director.chapter; if ('done' in c) c.done = 'lost'; else c.sim.result = 'lost'; });
    } else {
      await p.evaluate(() => __dune.startChapter(3, true)); await playing(); await p.waitForTimeout(300); await p.evaluate(() => { __dune.sim.water = 0; });
    }
    await p.waitForSelector('.buttons button:has-text("이 대목 건너뛰기")', { timeout: 15000 }); await menu('이 대목 건너뛰기');
    await wait(() => (__dune.director.phase === 'outro' && __dune.director.active && document.querySelector('#sub').textContent) || (__dune.screen === 'play' && __dune.sim.phase === 'won'), null, 15000); await p.waitForTimeout(600); await snap('e');
  } catch (e) { bad.push(e.message.split('\n')[0]); await snap('x'); }
  await ctx.close(); return [`${n}장`, bad.length || errs.length ? 'FAIL' : 'PASS', `도입을 넘기는 데 ${took[0]}ms`, ...bad, ...errs.slice(0, 2)];
};
for (let i = 0; i < chapters.length; i += 2) for (const r of await Promise.all(chapters.slice(i, i + 2).map(run))) { console.log(r.join('  ')); if (r[1] === 'FAIL') process.exitCode = 1; }
await b.close();
