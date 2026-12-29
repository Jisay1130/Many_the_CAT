// 이야기 진행: 제목 → 도입 → 플레이 → 결말 → 다음 장. 자막과 계기판도 여기서 그린다.
import * as THREE from 'three';
import type { Mood as Piece } from '../music/cues';
import { CHAPTER_TEXT, DESERT, type ChapterText, type Line } from './script';
import { IDLE, type Chapter, type Phase, type Readout, type Stage, type StoryInput } from './stage';
import { BoxChapter } from './box';
import { SeekChapter } from './seek';
import { DeepChapter } from './deep';
import { FlightChapter } from './flight';
import { DuelChapter } from './duel';
import { RideChapter } from './ride';
import { EscapeChapter } from './escape';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
type Id = ChapterText['id'];
const MAKE: Record<Id, (s: Stage) => Chapter> = {
  box: (s) => new BoxChapter(s), seek: (s) => new SeekChapter(s), flight: (s) => new FlightChapter(s), desert: (s) => new EscapeChapter(s),
  cave: (s) => new DuelChapter(s, false), deep: (s) => new DeepChapter(s), ride: (s) => new RideChapter(s), arena: (s) => new DuelChapter(s, true),
};
/** 장마다 쓰는 곡. 제목이 떠 있는 동안 미리 굽는다 */
const SCORES: Record<Id, Piece[]> = { box: ['hush'], seek: ['arrival', 'desert', 'hush'], flight: ['arrival', 'flight', 'desert'], desert: ['legend', 'siege', 'desert'], cave: ['duel', 'desert'], deep: ['desert', 'dream', 'crown'], ride: ['summon', 'ride', 'crown'], arena: ['arena', 'theme', 'lullaby'] };
export const TUNES: Piece[][] = CHAPTER_TEXT.map((c) => SCORES[c.id]);
const CARD = 3.1;

export class Director {
  chapter: Chapter | null = null; index = -1; phase: Phase = 'intro';
  /** 장면을 통째로 넘기는 중인지, 조작을 건너뛰는 중인지, 그동안 화면을 가린 정도 */
  private rush = false; private winning = false; private veil = 0;
  private card = 0; private lines: Line[] = []; private line = 0; private lt = 0; private pt = 0; private wait = 0; private shot = ''; private st = 0; private scene: THREE.Scene | null = null; private v = new THREE.Vector3(); private html = new Map<string, string>(); private marks: HTMLElement[] = [];
  constructor(private stage: Stage, private on: { scene(s: THREE.Scene | null): void; desert(): void; won(index: number): void; lost(index: number, title: string, text: string): void }) {}

  get active() { return this.chapter !== null || this.card > 0; }
  /** 배경을 짓는 동안에도 제목이 보이도록 두 프레임을 먼저 그린다 */
  open(index: number, again = false, win = false) {
    this.close(); this.winning = win; this.index = index; this.card = CARD; this.phase = 'intro'; this.line = 0; this.lt = this.pt = this.st = this.wait = 0;
    // 다시 할 때는 도입을 건너뛰고 바로 시작한다
    this.lines = again ? [] : CHAPTER_TEXT[index].intro; this.shot = this.lines[0]?.shot ?? ''; this.stage.talk.open(index);
    $('story').hidden = false; $('story').dataset.phase = 'intro';
    const c = $('card'); c.children[0].textContent = `${index + 1}장`; c.children[1].textContent = CHAPTER_TEXT[index].title; c.classList.add('on'); this.clear();
    this.stage.sound.boom(0.8, 44, 2.4); this.stage.score.tension(0); this.stage.score.prepare(...TUNES[index]);
  }
  close() {
    // 장면을 먼저 치워야 매니와 먼지가 사막으로 돌아온다
    if (this.chapter) { this.chapter.dispose(); this.chapter = null; this.scene = null; this.on.scene(null); }
    this.stage.talk.clear(); this.stage.sound.hush(false); this.rush = this.winning = false; this.veil = 0;
    this.card = 0; this.stage.grade.uFade.value = 0; $('story').hidden = true;
  }
  skip() {
    if (this.card > 0) { if (this.chapter) this.card = Math.min(this.card, 0.5); return; }
    if (this.phase === 'play') return;
    this.lt = 99;
  }
  /** 도입이나 결말의 남은 컷을 모두 넘긴다. 화면을 가린 채 컷마다 한 번씩 거쳐 가서 장면의 상태가 어긋나지 않는다 */
  skipScene() { if (this.phase === 'play' && this.card <= 0) return; this.skip(); if (!this.rush) { this.rush = true; this.stage.sound.hush(true); } }
  get canWin() { return this.phase === 'play' && !!this.chapter && !this.chapter.result && !this.winning; }
  /** 조작을 건너뛰고 결말로 간다 */
  skipPlay() { if (this.canWin) { this.winning = true; this.veil = 1; this.stage.talk.clear(); this.chapter!.win(); } }
  /** 대본의 컷을 따라간다. 컷이 그대로면 시간도 이어진다 */
  private follow() { const s = this.lines[this.line]?.shot; if (s && s !== this.shot) { this.shot = s; this.st = 0; } }
  private cut() { const s = this.chapter!.scene; if (s !== this.scene) { this.scene = s; this.on.scene(s); } }
  private put(id: string, html: string) { if (this.html.get(id) !== html) { this.html.set(id, html); $(id).innerHTML = html; } }
  private clear() { this.html.clear(); for (const k of ['goal', 'hint', 'cue', 'gauges', 'hearts', 'sub', 'marks']) { $(k).innerHTML = ''; } this.marks = []; $('breath').classList.remove('on'); $('tells').className = ''; }

  update(dt: number, t: number, input: StoryInput) {
    const fade = this.stage.grade.uFade;
    if (this.card > 0) {
      const before = this.card; this.card -= this.chapter ? dt : 0.001;
      if (!this.chapter && before < CARD - 0.0015) { this.chapter = MAKE[CHAPTER_TEXT[this.index].id](this.stage); if (this.winning) this.card = 0.5; }
      if (this.card <= 0.7) $('card').classList.remove('on');
      if (!this.chapter) return;
      fade.value = Math.min(1, Math.max(0, this.card / 0.7));
      if (this.card > 0) { this.chapter.update(0, t, IDLE, this.lines.length ? 'intro' : 'play', 0, this.shot, 0); this.cut(); return; }
    }
    const ch = this.chapter; if (!ch) return;
    this.pt += dt; this.lt += dt; this.st += dt; this.stage.talk.update(dt);
    if (this.winning || this.rush) this.veil = this.winning ? 1 : Math.min(1, this.veil + dt / 0.22); else this.veil = Math.max(0, this.veil - dt / 0.5);
    fade.value = this.veil; if (this.rush && this.veil >= 1) { this.lt = 99; this.wait = 9; }
    // 자막
    if (this.phase !== 'play') {
      const l = this.lines[this.line];
      if (l && this.lt > l.sec) { this.line++; this.lt = 0; this.follow(); }
      if (this.line >= this.lines.length) {
        if (this.phase === 'intro' && this.index === DESERT) { this.wait += dt; fade.value = Math.max(this.veil, Math.min(1, this.wait / 0.9)); if (this.wait > 1) { this.on.desert(); return; } }
        else if (this.phase === 'intro') { this.phase = 'play'; this.pt = this.wait = 0; if (this.rush) { this.rush = false; this.stage.sound.hush(false); } $('story').dataset.phase = 'play'; if (this.winning) ch.win(); else this.stage.talk.say('start'); }
        else { this.wait += dt; fade.value = Math.max(this.veil, Math.min(1, this.wait / 1.1)); if (this.wait > 1.3) { const i = this.index; this.on.won(i); return; } }
      }
    }
    const shown = this.phase === 'play' || (this.rush && this.veil >= 1) ? undefined : this.lines[this.line];
    this.put('sub', shown ? `${shown.who ? `<b>${shown.who}</b>` : ''}${shown.text}` : '');
    const r = ch.update(dt, t, this.phase === 'play' ? input : IDLE, this.phase, this.pt, this.shot, this.st);
    this.cut(); this.draw(r);
    // 처음 몇 초 동안 조작법을 한 줄씩 알려 준다
    const how = CHAPTER_TEXT[this.index].howto; this.put('hint', this.phase === 'play' && !ch.result ? how[Math.floor(this.pt / 6)] ?? '' : '');
    if (this.phase === 'play' && ch.result) {
      if (ch.result === 'won') { this.winning = false; this.phase = 'outro'; this.pt = this.lt = this.line = this.wait = 0; this.lines = CHAPTER_TEXT[this.index].outro; this.shot = ''; this.follow(); this.stage.talk.clear(); $('story').dataset.phase = 'outro'; this.clear(); }
      else { this.wait += dt; if (this.wait > 2) { const x = CHAPTER_TEXT[this.index].lost, [title, text] = x[ch.cause] ?? x[''] ?? Object.values(x)[0]; this.on.lost(this.index, title, text); } }
    }
  }

  private draw(r: Readout) {
    this.put('goal', r.goal ?? ''); this.put('cue', r.cue ?? ''); $('cue').classList.toggle('hot', !!r.hot);
    const g = r.gauges ?? [], key = g.map((q) => q.label.replace(/\d+/, '') + (q.zone ?? '')).join('|');
    if (this.html.get('gauges') !== key) { this.html.set('gauges', key); $('gauges').innerHTML = g.map((q) => `<div class="gauge${q.wide ? ' wide' : ''}"><span></span><div>${q.zone ? `<em style="left:${q.zone[0] * 100}%;width:${(q.zone[1] - q.zone[0]) * 100}%"></em>` : ''}<i></i></div></div>`).join(''); }
    [...$('gauges').children].forEach((e, i) => { e.children[0].textContent = g[i].label; e.classList.toggle('hot', !!g[i].hot); (e.querySelector('i') as HTMLElement).style.width = `${Math.min(1, Math.max(0, g[i].value)) * 100}%`; });
    const h = r.hearts, pips = (n: number, m: number) => Array.from({ length: m }, (_, i) => `<i class="${i < n ? 'on' : ''}"></i>`).join('');
    this.put('hearts', h ? `<div role="img" aria-label="${h.name} 체력 ${h.left}"><b>${h.name}</b>${pips(h.left, h.max)}</div><div class="foe" role="img" aria-label="${h.foe} 체력 ${h.foeLeft}"><b>${h.foe}</b>${pips(h.foeLeft, h.foeMax)}</div>` : '');
    const b = $('breath'); b.classList.toggle('on', !!r.breath);
    if (r.breath) { b.classList.toggle('press', r.breath.press); b.classList.toggle('bad', !r.breath.ok); (b.firstElementChild as HTMLElement).style.transform = `scale(${0.28 + r.breath.r * 0.72})`; }
    const tells = $('tells').children; for (const e of tells) { const on = r.arrow !== undefined && r.arrow !== null && (e as HTMLElement).dataset.side === String(r.arrow); e.classList.toggle('on', on); if (on) (e as HTMLElement).style.setProperty('--k', String(r.swing ?? 0)); }
    // 화면 밖의 목표는 가장자리에 붙여 방향을 알린다
    const m = r.marks ?? [], cam = this.stage.cam;
    while (this.marks.length < m.length) { const e = document.createElement('div'); $('marks').append(e); this.marks.push(e); }
    this.marks.forEach((e, i) => {
      const q = m[i]; e.hidden = !q; if (!q) return;
      const v = this.v.copy(q.at).project(cam), behind = v.z > 1, x = behind ? -v.x : v.x, y = behind ? -1 : v.y, out = behind || Math.abs(x) > 0.92 || Math.abs(y) > 0.7;
      const cx = behind ? Math.sign(x || 1) * 0.92 : Math.max(-0.92, Math.min(0.92, x)), cy = Math.max(-0.6, Math.min(0.7, behind ? 0 : y));
      e.style.left = `${(cx + 1) * 50}%`; e.style.top = `${(1 - cy) * 50}%`; e.classList.toggle('hot', !!q.hot); e.classList.toggle('out', out);
      e.classList.toggle('say', !!q.say); e.textContent = q.say ? q.label : `${q.label} ${Math.round(q.at.distanceTo(cam.position))}m`;
    });
  }
}
