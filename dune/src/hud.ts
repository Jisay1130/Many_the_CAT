import { RULES, type Sim } from './sim';
import { CHAPTER_TEXT, DESERT } from './story/script';
import { MAX_LEVEL, UPGRADES, nextCost, type Save, type UpgradeId } from './save';
import { SHELTER, clamp } from './terrain';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const CONTROLS = `<dl>
  <dt><kbd>W</kbd> <kbd>A</kbd> <kbd>S</kbd> <kbd>D</kbd></dt><dd>살금살금 걷기. 소리가 나지 않습니다</dd>
  <dt><kbd>Shift</kbd></dt><dd>우다다. 빠르지만 벌레가 듣습니다</dd>
  <dt><kbd>E</kbd> 길게</dt><dd>캣닢 캐기</dd>
  <dt><kbd>Space</kbd> 길게</dt><dd>식빵 굽기. 진동이 빨리 가라앉습니다</dd>
  <dt><kbd>Q</kbd></dt><dd>목소리. 앞쪽 멀리 벌레를 유인합니다</dd>
  <dt><kbd>F</kbd></dt><dd>쿵쿵이 꽂기. 울리는 동안 벌레가 그쪽으로 갑니다 (한 번)</dd>
  <dt>마우스</dt><dd>둘러보기</dd>
</dl>`;

/** 테스트하는 동안만 조작 구간도 건너뛸 수 있게 한다. 정식판에서는 false로 바꾼다. 장면 건너뛰기는 그대로 남는다 */
export const PLAY_SKIP: boolean = true;
export interface Button { label: string; go: () => void; quiet?: boolean }
const clock = (t: number) => `${Math.floor(t / 60)}분 ${Math.floor(t % 60)}초`;

export class Hud {
  private trace = $<HTMLCanvasElement>('trace').getContext('2d')!;
  private comp = $<HTMLCanvasElement>('compass').getContext('2d')!;
  private hist: number[] = new Array(240).fill(0);
  private acc = 0;
  private toastT = 0;
  private hot = 0;

  private need = RULES.goal;

  constructor() { this.goal(RULES.goal); }
  /** 돌아가는 데 필요한 캣닢 수 */
  goal(n: number) { this.need = n; $('nip').innerHTML = '<i></i>'.repeat(n) + '<span></span>'; }

  menu(html: string, buttons: Button[]) {
    const m = $('menu');
    m.innerHTML = `${html}<div class="buttons"></div>`;
    m.hidden = false; m.scrollTop = 0;
    const box = m.querySelector('.buttons')!;
    buttons.forEach(({ label, go, quiet }) => {
      const b = document.createElement('button');
      b.type = 'button'; b.textContent = label; b.classList.toggle('quiet', !!quiet);
      b.onclick = () => { b.blur(); m.hidden = true; go(); };
      box.append(b);
    });
    box.querySelector('button')!.focus();
  }
  title(save: Save, on: { story: () => void; chapters: () => void; free: () => void; bag: () => void }) {
    const n = save.story, done = n >= CHAPTER_TEXT.length;
    this.menu(`<h1>매니의 듄</h1><p>고양이들이 깊은 잠을 잃은 지 여든 해. 잠을 돌려줄 황금 캣닢은 벌레가 사는 모래별에만 있습니다. 벌레는 소리를 듣습니다. 다행히 매니는 고양이입니다.</p>`,
      [done ? { label: save.fresh.length ? `새로 생긴 이야기 ${save.fresh.length}편 보기` : '이야기 다시 보기', go: on.chapters } : { label: n ? `이야기 계속: ${n + 1}장 ${CHAPTER_TEXT[n].title}` : '이야기 시작', go: on.story },
        ...(n && !done ? [{ label: '장 고르기', go: on.chapters, quiet: true }] : []),
        { label: `자유 탐험 (${save.stage}번째)`, go: on.free, quiet: true }, { label: `가방 (캣닢 ${save.nip}개)`, go: on.bag, quiet: true }]);
  }
  chapters(save: Save, go: (i: number) => void, back: () => void) {
    const open = save.story, fresh = (i: number) => save.fresh.includes(i);
    const rows = CHAPTER_TEXT.map((c, i) => `<li><button type="button" data-i="${i}" ${i > open ? 'disabled' : ''}><b>${i + 1}장</b>${c.title}<span>${fresh(i) ? '새로 생긴 이야기' : i < open ? '봤습니다' : i > open ? '잠김' : '새 이야기'}</span><small>${i > open ? '앞 장을 끝내면 열립니다' : c.tag}</small></button></li>`).join('');
    this.menu(`<h2>이야기</h2><ol class="chapters">${rows}</ol>`, [{ label: '처음 화면으로', go: back, quiet: true }]);
    const all = $('menu').querySelectorAll<HTMLButtonElement>('.chapters button');
    all.forEach((b) => { b.onclick = () => { b.blur(); $('menu').hidden = true; go(Number(b.dataset.i)); }; });
    all[save.fresh[0] ?? Math.min(open, all.length - 1)].focus();
  }
  chapterEnd(i: number, gift: number, stored: boolean, next: (() => void) | null, list: () => void) {
    const text = CHAPTER_TEXT[i].hook;
    this.menu(`<h2>${next ? `${i + 1}장을 마쳤습니다` : '모두 잘 자요'}</h2><p>${text}</p>${gift ? `<p class="gold">가방에 캣닢 ${gift}개를 넣었습니다</p>` : ''}${stored ? '' : '<p>이 브라우저에서는 진행 상황을 저장할 수 없습니다. 창을 닫으면 사라집니다.</p>'}`,
      [...(next ? [{ label: `${i + 2}장 ${CHAPTER_TEXT[i + 1].title}`, go: next }] : []), { label: '이야기 목록', go: list, quiet: !!next }]);
  }
  lost(title: string, text: string, again: () => void, list: () => void, skip: () => void) {
    this.menu(`<h2>${title}</h2><p>${text}</p>`, [{ label: '다시 하기', go: again }, ...(PLAY_SKIP ? [{ label: '이 대목 건너뛰기', go: skip, quiet: true }] : []), { label: '이야기 목록', go: list, quiet: true }]);
  }
  pause(go: () => void, quit: () => void, chapter = -1, skip: Button | null = null) {
    const how = chapter >= 0 && chapter !== DESERT ? `<ul class="howto">${CHAPTER_TEXT[chapter].howto.map((h) => `<li>${h}</li>`).join('')}</ul>` : CONTROLS;
    this.menu(`<h2>잠깐 쉬는 중</h2>${how}<p><kbd>M</kbd> 소리 켜고 끄기</p>`,
      [{ label: '계속하기', go }, ...(skip ? [skip] : []), { label: chapter >= 0 ? '이야기 나가기' : '이번 탐험 포기하기', go: quit, quiet: true }]);
  }
  end(s: Sim, save: Save, kept: number, stored: boolean, bag: () => void, again: () => void, skip: (() => void) | null = null) {
    const [title, text] = s.phase === 'won' ? ['매니, 가방에 도착', '캣닢 냄새가 밴 가방 안에서 매니는 곧 잠이 들었습니다.']
      : s.cause === 'worm' ? ['청소기 벌레가 삼켰습니다', '벌레는 마지막으로 소리가 난 곳을 덮칩니다. 뛰거나 캔 다음에는 살금살금 자리를 옮기세요.']
      : ['목이 말라 쓰러졌습니다', '바위 위 물그릇을 찾아 보세요. 캣닢을 캐도 목을 조금 축일 수 있습니다.'];
    const row = (k: string, v: string) => `<tr><td>${k}</td><td>${v}</td></tr>`;
    this.menu(`<h2>${title}</h2><p>${text}</p><table>${row('걸린 시간', clock(s.time))}${save.best ? row('가장 빠른 기록', clock(save.best)) : ''}${row('캔 캣닢', `${s.catnip}개`)}${skip ? '' : row('가방에 넣은 캣닢', `${kept}개`)}</table>${stored ? '' : '<p>이 브라우저에서는 진행 상황을 저장할 수 없습니다. 창을 닫으면 사라집니다.</p>'}`,
      skip ? [{ label: '다시 하기', go: again }, ...(PLAY_SKIP ? [{ label: '이 대목 건너뛰기', go: skip, quiet: true }] : []), { label: '이야기 목록', go: bag, quiet: true }] : [{ label: `가방 열기 (캣닢 ${save.nip}개)`, go: bag }, { label: s.phase === 'won' ? `${save.stage}번째 탐험 떠나기` : '다시 하기', go: again, quiet: true }]);
  }
  /** 가방 안: 모은 캣닢으로 능력을 키운다 */
  bag(save: Save, onBuy: (id: UpgradeId) => void, go: () => void, reset: () => void, focus?: UpgradeId) {
    const rows = UPGRADES.map((u) => {
      const n = save.up[u.id], c = nextCost(save, u.id);
      return `<li><div><b>${u.name}</b><span class="pips" role="img" aria-label="${MAX_LEVEL}단계 중 ${n}단계">${Array.from({ length: MAX_LEVEL }, (_, i) => `<i class="${i < n ? 'on' : ''}"></i>`).join('')}</span></div>
        <p>${u.effect(Math.min(n + 1, MAX_LEVEL))}</p>
        <button type="button" data-id="${u.id}" ${c === null || save.nip < c ? 'disabled' : ''}>${c === null ? '다 키웠습니다' : `캣닢 ${c}개`}</button></li>`;
    }).join('');
    this.menu(`<h2>가방 안</h2><p>캣닢 <b class="gold">${save.nip}개</b>가 있습니다. 매니의 능력을 키워 보세요.</p><ul class="shop">${rows}</ul>`,
      [{ label: `${save.stage}번째 탐험 떠나기`, go }, { label: '처음부터 다시', quiet: true, go: () => this.menu('<h2>처음부터 다시 할까요?</h2><p>모은 캣닢과 키운 능력, 기록이 모두 사라집니다.</p>',
        [{ label: '그대로 두기', go: () => this.bag(save, onBuy, go, reset) }, { label: '모두 지우기', go: reset, quiet: true }]) }]);
    const all = $('menu').querySelectorAll<HTMLButtonElement>('.shop button');
    all.forEach((b) => { b.onclick = () => onBuy(b.dataset.id as UpgradeId); if (b.dataset.id === focus && !b.disabled) b.focus(); });
  }
  /** 오른쪽 아래의 건너뛰기 안내. held: Enter를 누르고 있는 정도 0~1 */
  skipHint(mode: '' | 'scene' | 'play', held = 0) {
    const e = $('skip'); if (e.dataset.mode !== mode) e.dataset.mode = mode;
    const w = `${Math.round(Math.min(1, held) * 100)}%`; if (e.style.getPropertyValue('--held') !== w) e.style.setProperty('--held', w);
  }
  show(v: boolean) { $('hud').hidden = !v; }
  hideMenu() { $('menu').hidden = true; }
  toast(html: string, sec = 5) { const t = $('toast'); t.innerHTML = html; t.classList.add('on'); this.toastT = sec; }
  /** 환각 속의 속삭임 */
  whisper(text: string) { const w = $('whisper'); w.textContent = text; w.classList.remove('on'); void w.offsetWidth; w.classList.add('on'); }
  prompt(html: string) { const p = $('prompt'); if (p.innerHTML !== html) p.innerHTML = html; }
  dark(v: number) { $('flash').style.opacity = String(v); }
  reset() { this.hist.fill(0); this.toastT = 0; $('toast').classList.remove('on'); }

  update(s: Sim, camYaw: number, near: number, dt: number) {
    if (this.toastT > 0 && (this.toastT -= dt) <= 0) $('toast').classList.remove('on');
    [...$('nip').children].forEach((e, i) => e.classList.toggle('on', i < Math.min(s.catnip, this.need)));
    $('nip').lastElementChild!.textContent = s.catnip > this.need ? `+${s.catnip - this.need}` : '';
    const w = $('water');
    (w.firstElementChild as HTMLElement).style.width = `${s.water}%`;
    w.classList.toggle('low', s.water < 25);
    $('meow').textContent = s.meowCd > 0 ? `${Math.ceil(s.meowCd)}초` : '준비됨';
    $('thump').textContent = s.thumper ? '울리는 중' : s.thumpers > 0 ? '1개' : '없음';
    const ws = s.worm.state, close = Math.hypot(s.worm.x - s.cat.x, s.worm.z - s.cat.z);
    const [text, hot] = ws === 'telegraph' && close < 16 ? ['발밑이 떨립니다. 조용히 벗어나세요', 1]
      : ws === 'hunt' && s.thumper ? ['벌레가 쿵쿵이로 가고 있습니다', 0]
      : ws === 'hunt' && s.worm.lock > 0 ? ['벌레가 목소리를 쫓아갑니다', 0]
      : ws === 'hunt' ? ['벌레가 들었습니다', 1]
      : ws === 'dive' || ws === 'breach' ? ['벌레가 다시 숨습니다', 0]
      : s.cat.onRock ? ['바위 위는 안전합니다', 0] : ['조용합니다', 0];
    const m = $('mood'); m.textContent = text as string; m.classList.toggle('hot', !!hot);
    this.hot += ((hot as number) - this.hot) * Math.min(1, dt * 5);

    this.acc += dt;
    while (this.acc > 1 / 60) {
      this.acc -= 1 / 60;
      this.hist.push((Math.random() - 0.5) * (1.5 + s.noise * 0.95 + near * near * 26)); this.hist.shift();
    }
    this.drawTrace(s.rules.hearAt);
    this.drawCompass(s, camYaw);
  }

  private drawTrace(hearAt: number) {
    const c = this.trace, W = 960, H = 132, mid = H / 2, n = this.hist.length;
    c.clearRect(0, 0, W, H);
    // 이 선을 넘으면 벌레가 듣는다
    const lim = hearAt * 0.95 * 0.5 * 1.2;
    c.strokeStyle = 'rgba(255,180,150,.55)'; c.lineWidth = 1.5; c.setLineDash([5, 9]);
    for (const y of [mid - lim, mid + lim]) { c.beginPath(); c.moveTo(W * 0.1, y); c.lineTo(W * 0.9, y); c.stroke(); }
    c.setLineDash([]);
    const g = c.createLinearGradient(0, 0, W, 0), col = this.hot > 0.5 ? '255,120,90' : '255,240,220';
    g.addColorStop(0, `rgba(${col},0)`); g.addColorStop(0.3, `rgba(${col},.75)`); g.addColorStop(1, `rgba(${col},1)`);
    c.strokeStyle = g; c.lineWidth = 2.6; c.lineJoin = 'round';
    c.beginPath();
    this.hist.forEach((v, i) => { const y = mid + clamp(v * 1.2, -mid + 3, mid - 3); if (i) c.lineTo((i / (n - 1)) * W, y); else c.moveTo(0, y); });
    c.stroke();
  }

  private drawCompass(s: Sim, yaw: number) {
    const c = this.comp, W = 840;
    c.clearRect(0, 0, W, 88);
    const at = (a: number) => {
      const d = Math.atan2(Math.sin(a - yaw), Math.cos(a - yaw));
      return { x: W / 2 - (d / 1.25) * (W / 2), a: clamp((1.25 - Math.abs(d)) * 3, 0, 1) };
    };
    c.textAlign = 'center'; c.font = "600 30px 'IBM Plex Sans KR'";
    for (let i = 0; i < 24; i++) {
      const p = at((i / 24) * Math.PI * 2);
      if (p.a <= 0) continue;
      c.globalAlpha = p.a * 0.7; c.fillStyle = '#fff0dc';
      c.fillRect(p.x - 1, 8, 2, i % 6 ? 9 : 17);
      if (i % 6 === 0) c.fillText('남동북서'[i / 6], p.x, 56);
    }
    const home = at(Math.atan2(SHELTER.x - s.cat.x, SHELTER.z - s.cat.z)).x;
    const mark = (x: number, z: number, col: string, big: boolean, label = big) => {
      const d = Math.hypot(x - s.cat.x, z - s.cat.z), q = at(Math.atan2(x - s.cat.x, z - s.cat.z));
      const px = clamp(q.x, 26, W - 26);
      c.globalAlpha = big ? 1 : q.a; c.fillStyle = col;
      c.beginPath(); c.moveTo(px, 6); c.lineTo(px + 10, 18); c.lineTo(px, 30); c.lineTo(px - 10, 18); c.fill();
      if (label && (big || Math.abs(px - clamp(home, 26, W - 26)) > 96)) c.fillText(`${Math.round(d)}m`, px, 84);
    };
    s.plants.filter((p) => !p.taken && Math.hypot(p.x - s.cat.x, p.z - s.cat.z) < 75)
      .sort((a, b) => Math.hypot(a.x - s.cat.x, a.z - s.cat.z) - Math.hypot(b.x - s.cat.x, b.z - s.cat.z))
      .forEach((p, i) => mark(p.x, p.z, '#f6c04d', false, i === 0));
    mark(SHELTER.x, SHELTER.z, '#f08db3', true);
    c.globalAlpha = 1;
  }
}
