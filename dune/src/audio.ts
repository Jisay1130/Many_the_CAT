// 모든 소리를 WebAudio로 합성한다. 음원 파일이 없어 저작권 걱정이 없다.
export class Sound {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private noise!: AudioBuffer;
  private wind!: GainNode; private rumble!: GainNode; private motor!: GainNode; private motorOsc!: OscillatorNode; private purr!: GainNode;
  muted = false;

  start() {
    if (this.ctx) { void this.ctx.resume(); return; }
    const c = (this.ctx = new AudioContext());
    this.master = c.createGain(); this.master.gain.value = this.muted ? 0 : 0.7;
    const comp = c.createDynamicsCompressor();
    this.master.connect(comp).connect(c.destination);
    this.noise = c.createBuffer(1, c.sampleRate * 3, c.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;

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
    // 낮게 깔리는 지속음
    for (const [f, g] of [[55, 0.05], [82.4, 0.03], [110.4, 0.018]]) {
      const o = c.createOscillator(), a = c.createGain(); o.type = 'triangle'; o.frequency.value = f; a.gain.value = g; o.connect(a).connect(this.master); o.start();
    }
  }

  private filter(type: BiquadFilterType, f: number, q: number) {
    const n = this.ctx!.createBiquadFilter(); n.type = type; n.frequency.value = f; n.Q.value = q; return n;
  }
  private loop(f: BiquadFilterNode, gain: number, to: AudioNode = this.master) {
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
  private hit(type: BiquadFilterType, f: number, q: number, peak: number, a: number, d: number) {
    if (!this.ctx) return;
    const s = this.ctx.createBufferSource(), g = this.ctx.createGain();
    s.buffer = this.noise; s.connect(this.filter(type, f, q)).connect(g).connect(this.master);
    this.env(g.gain, peak, a, d); s.start(0, Math.random() * 2, a + d + 0.05);
  }
  private tone(f: number, peak: number, d: number, delay = 0, type: OscillatorType = 'sine') {
    if (!this.ctx) return;
    const o = this.ctx.createOscillator(), g = this.ctx.createGain(), t = this.ctx.currentTime + delay;
    o.type = type; o.frequency.value = f; o.connect(g).connect(this.master);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    o.start(t); o.stop(t + d + 0.05);
  }

  step(run: boolean, rock: boolean) { this.hit('bandpass', rock ? 1500 : 900, 0.8, run ? 0.16 : 0.03, 0.004, run ? 0.11 : 0.07); }
  dig() { this.hit('bandpass', 1300 + Math.random() * 500, 1, 0.16, 0.01, 0.1); }
  harvest() { [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.13, 0.8, i * 0.075, 'triangle')); }
  drink() { for (let i = 0; i < 5; i++) this.tone(420 + (i % 2) * 130, 0.1, 0.09, i * 0.13); }
  alert() { this.tone(98, 0.3, 1.1, 0, 'triangle'); this.tone(103.8, 0.3, 1.3, 0.06, 'triangle'); }
  breach() { this.hit('lowpass', 240, 1, 1.6, 0.02, 2.4); this.hit('bandpass', 700, 0.5, 0.6, 0.05, 1.8); this.tone(38, 0.8, 1.6); }
  win() { [392, 494, 587, 784, 988].forEach((f, i) => this.tone(f, 0.12, 2.2, i * 0.16, 'triangle')); }
  lose() { [294, 277, 233, 196].forEach((f, i) => this.tone(f, 0.16, 1.2, 0.5 + i * 0.28, 'triangle')); }

  meow() {
    if (!this.ctx) return;
    const c = this.ctx, t = c.currentTime, o = c.createOscillator(), g = c.createGain(), f1 = this.filter('bandpass', 900, 3.5), f2 = this.filter('bandpass', 2300, 5);
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(470, t); o.frequency.linearRampToValueAtTime(720, t + 0.17); o.frequency.exponentialRampToValueAtTime(390, t + 0.72);
    f1.frequency.setValueAtTime(600, t); f1.frequency.linearRampToValueAtTime(1500, t + 0.22); f1.frequency.linearRampToValueAtTime(650, t + 0.7);
    o.connect(f1).connect(g); o.connect(f2).connect(g); g.connect(this.master);
    this.env(g.gain, 0.6, 0.07, 0.68); o.start(); o.stop(t + 0.85);
  }

  toggle() {
    this.muted = !this.muted;
    if (this.ctx) this.master.gain.setTargetAtTime(this.muted ? 0 : 0.7, this.ctx.currentTime, 0.05);
    return this.muted;
  }
}
