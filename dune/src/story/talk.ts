// 플레이 도중의 말. 조작을 막지 않고 화면 위쪽에 차례로 띄운다.
import { CHAPTER_TEXT, type Line } from './script';

const GAP = 0.35;
export class Talk {
  private el = document.getElementById('talk') as HTMLElement;
  private list: Line[] = []; private t = 0; private said = new Set<string>(); private chapter = -1;
  /** 아직 할 말이 남았는지 */
  get busy() { return this.list.length > 0; }
  get left() { return this.list.length; }
  open(chapter: number) { this.chapter = chapter; this.said.clear(); this.clear(); }
  clear() { this.list = []; this.t = 0; this.draw(); }
  /** 대본에 적어 둔 말을 이름으로 부른다. once면 장마다 한 번만 한다 */
  say(key: string | number, once = true) {
    const lines = CHAPTER_TEXT[this.chapter]?.talk[key]; if (!lines || (once && this.said.has(String(key)))) return;
    this.said.add(String(key));
    // 상황이 바뀌면 밀린 말은 버리고 새 말을 한다
    if (this.list.length > 1) this.list.length = 1;
    this.list.push(...lines); this.draw();
  }
  skip() { if (this.busy) this.t = 99; }
  show(on: boolean) { this.el.hidden = !on; }
  update(dt: number) {
    const l = this.list[0]; if (!l) return;
    this.t += dt; if (this.t > l.sec + GAP) { this.list.shift(); this.t = 0; }
    this.draw();
  }
  private html = '';
  private draw() {
    const l = this.list[0], h = l && this.t <= l.sec ? `${l.who ? `<b>${l.who}</b>` : ''}${l.text}` : '';
    if (h !== this.html) { this.html = h; this.el.innerHTML = h; }
  }
}
