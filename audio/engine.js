// 程序化合成音频引擎：Web Audio 生成芯片音风格 BGM 与全部音效。
// 无任何外部音频文件；语音由 voice.js 自行生成的中文语音承担。
export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.sfxGain = null;
    this.musicGain = null;
    this.musicOn = false;
    this._seqTimer = null;
    this._step = 0;
    this._nextNoteTime = 0;
  }

  _ensure() {
    if (this.ctx) return true;
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return false;
    this.ctx = new Ctx();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.9;
    this.master.connect(this.ctx.destination);
    this.sfxGain = this.ctx.createGain();
    this.sfxGain.gain.value = 1.0;
    this.sfxGain.connect(this.master);
    this.musicGain = this.ctx.createGain();
    this.musicGain.gain.value = 0.32;
    this.musicGain.connect(this.master);
    return true;
  }

  resume() {
    if (!this._ensure()) return false;
    if (this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
    return true;
  }

  // ---- 基础发声工具 ----
  _osc(type, freq, t0, dur, vol, dest, glideTo) {
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t0);
    if (glideTo) o.frequency.exponentialRampToValueAtTime(Math.max(1, glideTo), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g);
    g.connect(dest);
    o.start(t0);
    o.stop(t0 + dur + 0.02);
  }

  _noise(t0, dur, vol, filterType, filterFreq) {
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const f = this.ctx.createBiquadFilter();
    f.type = filterType;
    f.frequency.value = filterFreq;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(f); f.connect(g); g.connect(this.sfxGain);
    src.start(t0);
    src.stop(t0 + dur + 0.02);
  }

  // ---- 音效 ----
  shoot() {
    if (!this.resume()) return;
    const t = this.ctx.currentTime;
    this._noise(t, 0.14, 0.5, "lowpass", 1800);
    this._osc("square", 680, t, 0.12, 0.28, this.sfxGain, 120);
  }

  hit() {
    if (!this.resume()) return;
    const t = this.ctx.currentTime;
    this._osc("square", 880, t, 0.08, 0.3, this.sfxGain);
    this._osc("square", 1320, t + 0.07, 0.1, 0.28, this.sfxGain);
    this._osc("square", 1760, t + 0.15, 0.14, 0.24, this.sfxGain);
  }

  combo(level) {
    if (!this.resume()) return;
    const t = this.ctx.currentTime;
    const base = 660 + Math.min(level, 8) * 90;
    this._osc("triangle", base, t, 0.09, 0.24, this.sfxGain);
    this._osc("triangle", base * 1.5, t + 0.08, 0.12, 0.22, this.sfxGain);
  }

  miss() {
    if (!this.resume()) return;
    const t = this.ctx.currentTime;
    this._osc("sawtooth", 220, t, 0.22, 0.22, this.sfxGain, 90);
    this._osc("square", 110, t + 0.05, 0.2, 0.18, this.sfxGain, 60);
  }

  targetSpawn() {
    if (!this.resume()) return;
    const t = this.ctx.currentTime;
    this._osc("square", 520, t, 0.06, 0.2, this.sfxGain);
    this._osc("square", 780, t + 0.06, 0.08, 0.18, this.sfxGain);
  }

  uiTap() {
    if (!this.resume()) return;
    const t = this.ctx.currentTime;
    this._osc("square", 900, t, 0.05, 0.2, this.sfxGain);
  }

  start() {
    if (!this.resume()) return;
    const t = this.ctx.currentTime;
    [523, 659, 784, 1047].forEach((f, i) =>
      this._osc("square", f, t + i * 0.08, 0.12, 0.24, this.sfxGain)
    );
  }

  pause() {
    if (!this.resume()) return;
    const t = this.ctx.currentTime;
    [784, 659, 523].forEach((f, i) =>
      this._osc("square", f, t + i * 0.09, 0.12, 0.22, this.sfxGain)
    );
  }

  resumeSfx() {
    if (!this.resume()) return;
    const t = this.ctx.currentTime;
    [523, 659, 784].forEach((f, i) =>
      this._osc("square", f, t + i * 0.07, 0.1, 0.22, this.sfxGain)
    );
  }

  // ---- 芯片音 BGM（前瞻调度）----
  startMusic() {
    if (!this.resume()) return;
    if (this.musicOn) return;
    this.musicOn = true;
    this._step = 0;
    this._nextNoteTime = this.ctx.currentTime + 0.1;
    const bass = [110, 110, 146.83, 146.83, 130.81, 130.81, 98, 98];
    const lead = [440, 0, 523.25, 0, 587.33, 0, 523.25, 493.88,
                  440, 0, 392, 0, 440, 0, 523.25, 0];
    const stepDur = 0.16;
    const tick = () => {
      if (!this.musicOn || !this.ctx) return;
      while (this._nextNoteTime < this.ctx.currentTime + 0.2) {
        const s = this._step % 16;
        const b = bass[(this._step >> 1) % bass.length];
        if (s % 2 === 0) this._musicOsc("triangle", b, this._nextNoteTime, stepDur * 1.8, 0.5);
        const l = lead[s];
        if (l) this._musicOsc("square", l, this._nextNoteTime, stepDur * 0.9, 0.32);
        if (s % 4 === 0) this._musicNoise(this._nextNoteTime, 0.05, 0.12, "highpass", 6000);
        this._nextNoteTime += stepDur;
        this._step++;
      }
      this._seqTimer = setTimeout(tick, 60);
    };
    tick();
  }

  stopMusic() {
    this.musicOn = false;
    if (this._seqTimer) { clearTimeout(this._seqTimer); this._seqTimer = null; }
  }

  _musicOsc(type, freq, t0, dur, vol) {
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(this.musicGain);
    o.start(t0); o.stop(t0 + dur + 0.02);
  }

  _musicNoise(t0, dur, vol, filterType, filterFreq) {
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const f = this.ctx.createBiquadFilter();
    f.type = filterType; f.frequency.value = filterFreq;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(f); f.connect(g); g.connect(this.musicGain);
    src.start(t0); src.stop(t0 + dur + 0.02);
  }
}
