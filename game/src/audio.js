// Synthesised sound: sliding granite, the click of a take-out, brush swishes
// and a soft chime for a scored end. No audio files, everything is WebAudio.

export class CurlingAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.slideGain = null;
  }

  ensureStarted() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.5;
    this.master.connect(this.ctx.destination);
    this.startSlideLoop();
  }

  noiseBuffer() {
    const len = this.ctx.sampleRate;
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    return buffer;
  }

  startSlideLoop() {
    const source = this.ctx.createBufferSource();
    source.buffer = this.noiseBuffer();
    source.loop = true;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 420;
    filter.Q.value = 0.7;
    this.slideGain = this.ctx.createGain();
    this.slideGain.gain.value = 0;
    source.connect(filter).connect(this.slideGain).connect(this.master);
    source.start();
  }

  // Called every frame with the fastest stone's speed and sweeping state.
  setSlide(speed, sweeping) {
    if (!this.ctx || !this.slideGain) return;
    const target = this.muted ? 0 : Math.min(0.16, speed * 0.028) * (sweeping ? 1.7 : 1);
    this.slideGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.08);
  }

  click(strength) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(1900 + strength * 500, t);
    osc.frequency.exponentialRampToValueAtTime(700, t + 0.07);
    gain.gain.setValueAtTime(Math.min(0.5, 0.12 + strength * 0.22), t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
    osc.connect(gain).connect(this.master);
    osc.start(t); osc.stop(t + 0.13);
  }

  release() {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(240, t);
    osc.frequency.exponentialRampToValueAtTime(140, t + 0.18);
    gain.gain.setValueAtTime(0.18, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
    osc.connect(gain).connect(this.master);
    osc.start(t); osc.stop(t + 0.21);
  }

  chime(points) {
    if (!this.ctx || this.muted) return;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    for (let i = 0; i < Math.min(4, 1 + points); i++) {
      const t = this.ctx.currentTime + i * 0.13;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = notes[i];
      gain.gain.setValueAtTime(0.16, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.5);
      osc.connect(gain).connect(this.master);
      osc.start(t); osc.stop(t + 0.52);
    }
  }
}
