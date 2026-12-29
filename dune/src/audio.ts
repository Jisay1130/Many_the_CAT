// 모든 소리를 WebAudio로 합성한다. 음원 파일이 없어 저작권 걱정이 없다.
export class Sound {
  ctx: AudioContext | null = null;
  master!: GainNode;
  /** 넓은 공간의 울림. 음악과 큰 소리가 지나간다 */
  hall!: ConvolverNode;
  noise!: AudioBuffer;
  private wings!: GainNode; private wingLfo!: OscillatorNode; private gale!: GainNode;
  private wind!: GainNode; private rumble!: GainNode; private motor!: GainNode; private motorOsc!: OscillatorNode; private purr!: GainNode;
  muted = false;

  start() {
    if (this.ctx) { void this.ctx.resume(); return; }
    const c = (this.ctx = new AudioContext());
    this.master = c.createGain(); this.master.gain.value = this.muted || this.hushed ? 0 : 0.7;
    const comp = c.createDynamicsCompressor();
    comp.threshold.value = -11; comp.knee.value = 9; comp.ratio.value = 7; comp.attack.value = 0.004; comp.release.value = 0.22;
    this.master.connect(comp).connect(c.destination);
    // 다른 탭으로 가면 소리도 쉰다
    document.addEventListener('visibilitychange', () => void (document.hidden ? c.suspend() : c.resume()));
    this.noise = c.createBuffer(1, c.sampleRate * 3, c.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;

    this.hall = c.createConvolver();
    const len = Math.floor(c.sampleRate * 3.6), ir = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const q = ir.getChannelData(ch); for (let i = 0; i < len; i++) q[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2) * (i < 400 ? i / 400 : 1); }
    this.hall.buffer = ir;
    const wet = c.createGain(); wet.gain.value = 0.55; this.hall.connect(wet).connect(this.master);

    // 날갯짓: 낮은 잡음을 빠르게 끊는다
    this.wings = c.createGain(); this.wings.gain.value = 0;
    const chop = this.loop(this.filter('bandpass', 150, 0.8), 0.9, this.wings), cg = c.createGain();
    this.wingLfo = c.createOscillator(); this.wingLfo.type = 'square'; this.wingLfo.frequency.value = 19; cg.gain.value = 0.8; this.wingLfo.connect(cg).connect(chop.gain); this.wingLfo.start();
    this.wings.connect(this.master);
    this.gale = this.loop(this.filter('bandpass', 260, 0.4), 0);

    this.wind = this.loop(this.filter('bandpass', 420, 0.6), 0.1);
    const lfo = c.createOscillator(), lg = c.createGain();
    lfo.frequency.value = 0.11; lg.gain.value = 0.045; lfo.connect(lg).connect(this.wind.gain); lfo.start();
    this.rumble = this.loop(this.filter('lowpass', 85, 1.2), 0);
    this.motor = c.createGain(); this.motor.gain.value = 0;
    this.motorOsc = c.createOscillator(); this.motorOsc.type = 'sawtooth'; this.motorOsc.frequency.value = 70;
    this.motorOsc.connect(this.filter('lowpass', 900, 2)).connect(this.motor).connect(this.master); this.motorOsc.start();
    // 골골송: 25Hz로 떨리는 낮은 잡음
    this.purr = c.createGain(); this.purr.gain.value = 0;
    const am = this.loop(this.filter('lowpass', 210, 1), 0.5, this.purr), po = c.createOscillator(), pg = c.createGain();
    po.frequency.value = 25; pg.gain.value = 0.5; po.connect(pg).connect(am.gain); po.start();
    this.purr.connect(this.master);
  }

  filter(type: BiquadFilterType, f: number, q: number) {
    const n = this.ctx!.createBiquadFilter(); n.type = type; n.frequency.value = f; n.Q.value = q; return n;
  }
  loop(f: BiquadFilterNode, gain: number, to: AudioNode = this.master) {
    const s = this.ctx!.createBufferSource(), g = this.ctx!.createGain();
    s.buffer = this.noise; s.loop = true; g.gain.value = gain; s.connect(f).connect(g).connect(to); s.start(0, Math.random() * 2); return g;
  }

  /** near: 벌레와의 가까움 0~1, motor: 모터 소리 0~1 */
  update(near: number, motor: number, loaf: boolean) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.rumble.gain.setTargetAtTime(near * near * 2.4, t, 0.2);
    this.motor.gain.setTargetAtTime(motor * 0.2, t, 0.12);
    this.motorOsc.frequency.setTargetAtTime(62 + motor * 150, t, 0.25);
    this.purr.gain.setTargetAtTime(loaf ? 0.55 : 0, t, 0.4);
  }

  private env(g: AudioParam, peak: number, a: number, d: number) {
    const t = this.ctx!.currentTime;
    g.setValueAtTime(0.0001, t); g.linearRampToValueAtTime(peak, t + a); g.exponentialRampToValueAtTime(0.0001, t + a + d);
  }
  hit(type: BiquadFilterType, f: number, q: number, peak: number, a: number, d: number) {
    if (!this.ctx) return;
    const s = this.ctx.createBufferSource(), g = this.ctx.createGain();
    s.buffer = this.noise; s.connect(this.filter(type, f, q)).connect(g).connect(this.master);
    this.env(g.gain, peak, a, d); s.start(0, Math.random() * 2, a + d + 0.05);
  }
  tone(f: number, peak: number, d: number, delay = 0, type: OscillatorType = 'sine') {
    if (!this.ctx) return;
    const o = this.ctx.createOscillator(), g = this.ctx.createGain(), t = this.ctx.currentTime + delay;
    o.type = type; o.frequency.value = f; o.connect(g).connect(this.master);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    o.start(t); o.stop(t + d + 0.05);
  }

  /** 이야기 장면의 배경음: 날갯짓과 폭풍의 세기 0~1 */
  scene(wings: number, gale: number) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.wings.gain.setTargetAtTime(wings * 0.95, t, 0.15); this.wingLfo.frequency.setTargetAtTime(15 + wings * 9, t, 0.2);
    this.gale.gain.setTargetAtTime(gale * 1.1, t, 0.4);
  }
  /** 낮게 떨어지는 북소리 */
  boom(peak = 1, f = 62, d = 1.1) {
    if (!this.ctx) return;
    const c = this.ctx, t = c.currentTime, o = c.createOscillator(), g = c.createGain();
    o.frequency.setValueAtTime(f * 2.1, t); o.frequency.exponentialRampToValueAtTime(f * 0.55, t + 0.22);
    g.gain.setValueAtTime(peak, t); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    o.connect(g); g.connect(this.master); g.connect(this.hall); o.start(t); o.stop(t + d + 0.05);
  }
  thump() { this.boom(0.9, 46, 0.5); this.hit('lowpass', 500, 1, 0.35, 0.003, 0.12); }
  shield(red: boolean) { if (red) { this.tone(196, 0.18, 0.5, 0, 'sawtooth'); this.hit('bandpass', 420, 2, 0.5, 0.004, 0.35); } else { for (let i = 0; i < 5; i++) this.tone(900 + Math.random() * 1500, 0.07, 0.14, i * 0.022, 'square'); this.hit('highpass', 2600, 1, 0.3, 0.003, 0.2); } }
  swipe() { this.hit('bandpass', 1700, 0.9, 0.34, 0.05, 0.14); }
  hiss() { this.hit('highpass', 3200, 0.8, 0.34, 0.08, 0.6); }
  thunder() { this.hit('lowpass', 130, 0.8, 1.7, 0.03, 2.6); this.hit('bandpass', 900, 0.4, 0.35, 0.01, 0.35); }
  whisper() { for (let i = 0; i < 6; i++) setTimeout(() => this.hit('bandpass', 1900 + Math.random() * 2600, 5, 0.12, 0.05, 0.14), i * 105 + Math.random() * 50); }
  /** 목소리: 여러 겹으로 낮게 깔린 야옹 */
  voice() {
    if (!this.ctx) return;
    this.boom(1.1, 40, 2.2);
    for (const [k, gain, delay] of [[0.25, 0.7, 0], [0.5, 0.42, 0.03], [0.253, 0.5, 0.09], [1, 0.16, 0.05]]) this.cry(k, gain, delay, 1.5);
  }

  step(run: boolean, rock: boolean) { this.hit('bandpass', rock ? 1500 : 900, 0.8, run ? 0.16 : 0.03, 0.004, run ? 0.11 : 0.07); }
  dig() { this.hit('bandpass', 1300 + Math.random() * 500, 1, 0.16, 0.01, 0.1); }
  // 가락이 있는 효과음은 음악과 같은 D 음계를 쓴다
  harvest() { [587, 740, 880, 1175].forEach((f, i) => this.tone(f, 0.13, 0.8, i * 0.075, 'triangle')); }
  drink() { for (let i = 0; i < 5; i++) this.tone(420 + (i % 2) * 130, 0.1, 0.09, i * 0.13); }
  alert() { this.tone(110, 0.3, 1.1, 0, 'triangle'); this.tone(116.5, 0.3, 1.3, 0.06, 'triangle'); }
  breach() { this.hit('lowpass', 240, 1, 1.6, 0.02, 2.4); this.hit('bandpass', 700, 0.5, 0.6, 0.05, 1.8); this.tone(38, 0.8, 1.6); }
  win() { [294, 440, 587, 740, 880].forEach((f, i) => this.tone(f, 0.12, 2.2, i * 0.16, 'triangle')); }
  lose() { [294, 262, 233, 156].forEach((f, i) => this.tone(f, 0.16, 1.2, 0.5 + i * 0.28, 'triangle')); }

  meow() { this.cry(1, 0.6, 0, 1); }
  /** 우유가 짖는 소리. far가 크면 벽 너머에서 울린다 */
  bark(far = 0, times = 2) {
    if (!this.ctx) return;
    const c = this.ctx;
    for (let i = 0; i < times; i++) {
      const t = c.currentTime + i * 0.24, o = c.createOscillator(), g = c.createGain(), f = this.filter('bandpass', 1150, 1.6), low = this.filter('lowpass', far ? 900 : 5200, 0.7);
      o.type = 'sawtooth'; o.frequency.setValueAtTime(330, t); o.frequency.linearRampToValueAtTime(640, t + 0.035); o.frequency.exponentialRampToValueAtTime(230, t + 0.15);
      f.frequency.setValueAtTime(700, t); f.frequency.linearRampToValueAtTime(1500, t + 0.04); f.frequency.linearRampToValueAtTime(600, t + 0.16);
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(far ? 0.4 : 0.8, t + 0.014); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.17);
      o.connect(f).connect(low).connect(g); g.connect(this.master); if (far) g.connect(this.hall); o.start(t); o.stop(t + 0.2);
    }
  }
  /** k: 높이 배율, slow: 길이 배율 */
  private cry(k: number, peak: number, delay: number, slow: number) {
    if (!this.ctx) return;
    const c = this.ctx, t = c.currentTime + delay, o = c.createOscillator(), g = c.createGain(), f1 = this.filter('bandpass', 900, 3.5), f2 = this.filter('bandpass', 2300, 5);
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(470 * k, t); o.frequency.linearRampToValueAtTime(720 * k, t + 0.17 * slow); o.frequency.exponentialRampToValueAtTime(390 * k, t + 0.72 * slow);
    f1.frequency.setValueAtTime(600, t); f1.frequency.linearRampToValueAtTime(1500, t + 0.22 * slow); f1.frequency.linearRampToValueAtTime(650, t + 0.7 * slow);
    o.connect(f1).connect(g); o.connect(f2).connect(g); g.connect(this.master);
    if (slow > 1) g.connect(this.hall);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + 0.07 * slow); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.75 * slow);
    o.start(t); o.stop(t + 0.85 * slow);
  }

  private hushed = false;
  private level() { if (this.ctx) this.master.gain.setTargetAtTime(this.muted || this.hushed ? 0 : 0.7, this.ctx.currentTime, 0.05); }
  /** 장면을 건너뛰는 동안 밀린 소리가 한꺼번에 나지 않게 한다 */
  hush(on: boolean) { if (on !== this.hushed) { this.hushed = on; this.level(); } }
  toggle() {
    this.muted = !this.muted; this.level();
    return this.muted;
  }
}
