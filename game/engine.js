// 核心玩法引擎：固定靶子、立体声方位提示、点击射击、命中判定、计分连击、难度渐进。
import { AudioEngine } from "../audio/engine.js";
import { Voice } from "../audio/voice.js";

const BASE_TIME = 3.2;      // 初始每个靶子限时（秒）
const MIN_TIME = 1.2;       // 最小时限
const HIT_RADIUS = 0.14;    // 命中判定半径（相对画布宽）
const MAX_RADIUS = 0.11;    // 靶子半径上限（相对画布宽）

export class GameEngine {
  constructor(canvas, opts = {}) {
    this.canvas = canvas;
    this.ctx2d = canvas.getContext("2d");
    this.audio = opts.audio || new AudioEngine();
    this.voice = opts.voice || new Voice();
    this.onState = opts.onState || (() => {}); // 向 HUD 推送状态
    window.__fallbackAudio = { blip: (f, at) => this._blip(f, at) };

    this.running = false;
    this.paused = false;
    this.score = 0;
    this.hits = 0;
    this.combo = 0;
    this.bestCombo = 0;
    this.best = Number(localStorage.getItem("zxqz_best") || 0);
    this.level = 1;
    this.target = null;
    this.targetDeadline = 0;
    this.muzzle = null;       // {x,y,t}
    this.flash = null;        // {x,y,t,color}
    this.shotsFired = 0;
    this._raf = null;
    this._lastT = 0;
    this._announceTimer = null;
  }

  _blip(freq, at) {
    if (!this.audio.resume()) return;
    const t = this.audio.ctx.currentTime + (at || 0);
    this.audio._osc("square", freq, t, 0.12, 0.25, this.audio.sfxGain);
  }

  _size() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = this.canvas.clientWidth;
    const h = this.canvas.clientHeight;
    if (this.canvas.width !== Math.round(w * dpr) || this.canvas.height !== Math.round(h * dpr)) {
      this.canvas.width = Math.round(w * dpr);
      this.canvas.height = Math.round(h * dpr);
    }
    this.ctx2d.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { w, h };
  }

  start() {
    this.reset();
    this.running = true;
    this.paused = false;
    this.audio.startMusic();
    this._spawnTarget();
    this._lastT = performance.now();
    this._loop(this._lastT);
    this.pushState();
  }

  reset() {
    this.score = 0; this.hits = 0; this.combo = 0; this.bestCombo = 0;
    this.level = 1; this.shotsFired = 0;
    this.target = null; this.muzzle = null; this.flash = null;
  }

  pause() {
    if (!this.running || this.paused) return;
    this.paused = true;
    this.audio.stopMusic();
    this.audio.pause();
    this.voice.speak("游戏已暂停，单指左滑退出，双击继续");
    this.render(performance.now());
    this.pushState();
  }

  resume() {
    if (!this.running || !this.paused) return;
    this.paused = false;
    this.audio.startMusic();
    this.audio.resumeSfx();
    this.voice.speak("继续游戏");
    this._lastT = performance.now();
    this._loop(this._lastT);
    this.pushState();
  }

  stop() {
    this.running = false;
    this.paused = false;
    this.audio.stopMusic();
    this.voice.stop();
    if (this._raf) cancelAnimationFrame(this._raf);
    if (this._announceTimer) clearTimeout(this._announceTimer);
  }

  _targetTime() {
    return Math.max(MIN_TIME, BASE_TIME - (this.level - 1) * 0.18);
  }

  _spawnTarget() {
    const { w, h } = this._size();
    const margin = 0.16;
    const x = w * (margin + Math.random() * (1 - margin * 2));
    const y = h * (margin + Math.random() * (1 - margin * 2));
    const r = w * (MAX_RADIUS * (0.8 + Math.random() * 0.4));
    this.target = { x, y, r };
    this.targetDeadline = performance.now() + this._targetTime() * 1000;
    // 立体声方位提示：靶子越靠右，声音越偏右声道
    const pan = (x / w) * 2 - 1;
    this._pannedSpawn(pan);
    this.audio.targetSpawn();
  }

  _pannedSpawn(pan) {
    if (!this.audio.resume()) return;
    const ctx = this.audio.ctx;
    const t = ctx.currentTime;
    const merger = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = "square";
    o.frequency.setValueAtTime(600, t);
    o.frequency.exponentialRampToValueAtTime(900, t + 0.15);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.3, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
    o.connect(g);
    if (merger) { merger.pan.value = pan; g.connect(merger); merger.connect(this.audio.sfxGain); }
    else g.connect(this.audio.sfxGain);
    o.start(t); o.stop(t + 0.22);
  }

  shoot(clientX, clientY) {
    if (!this.running || this.paused || !this.target) return;
    const rect = this.canvas.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    const { w } = this._size();
    this.shotsFired++;
    this.muzzle = { x, y, t: performance.now() };
    this.audio.shoot();

    const dx = x - this.target.x;
    const dy = y - this.target.y;
    const dist = Math.hypot(dx, dy);
    if (dist <= this.target.r + w * HIT_RADIUS * 0.5) {
      this._onHit();
    } else {
      this.combo = 0;
      this.flash = { x, y, t: performance.now(), color: "#ff5555" };
      this.audio.miss();
      this.pushState();
    }
  }

  _onHit() {
    const now = performance.now();
    this.hits++;
    this.combo++;
    this.bestCombo = Math.max(this.bestCombo, this.combo);
    const comboBonus = this.combo >= 2 ? this.combo * 10 : 0;
    this.score += 100 + comboBonus;
    this.level = 1 + Math.floor(this.hits / 5);
    if (this.score > this.best) {
      this.best = this.score;
      localStorage.setItem("zxqz_best", String(this.best));
    }
    this.flash = { x: this.target.x, y: this.target.y, t: now, color: "#7CFC00" };
    this.audio.hit();
    if (this.combo >= 2) this.audio.combo(this.combo);
    this._announce(`命中，得分${this.score}` + (this.combo >= 2 ? `，连击${this.combo}` : ""));
    this._spawnTarget();
    this.pushState();
  }

  _onTimeout() {
    this.combo = 0;
    this.audio.miss();
    this._announce("超时，换个靶子");
    this._spawnTarget();
    this.pushState();
  }

  _announce(text) {
    this.voice.speak(text);
  }

  _loop(t) {
    if (!this.running || this.paused) return;
    this._raf = requestAnimationFrame((nt) => this._loop(nt));
    const dt = Math.min(0.05, (t - this._lastT) / 1000);
    this._lastT = t;
    if (this.target && t >= this.targetDeadline) this._onTimeout();
    this.render(t);
  }

  render(now) {
    const { w, h } = this._size();
    const c = this.ctx2d;
    c.clearRect(0, 0, w, h);
    // 像素风背景网格
    c.fillStyle = "#0a0a1a";
    c.fillRect(0, 0, w, h);
    c.strokeStyle = "rgba(80,80,160,0.25)";
    c.lineWidth = 1;
    const grid = 32;
    for (let gx = 0; gx < w; gx += grid) { c.beginPath(); c.moveTo(gx, 0); c.lineTo(gx, h); c.stroke(); }
    for (let gy = 0; gy < h; gy += grid) { c.beginPath(); c.moveTo(0, gy); c.lineTo(w, gy); c.stroke(); }

    // 靶子（同心环）
    if (this.target) {
      const { x, y, r } = this.target;
      const rings = [
        [1.0, "#ff3b3b"], [0.7, "#ffffff"], [0.45, "#ff3b3b"], [0.2, "#ffd23b"]
      ];
      rings.forEach(([k, col]) => {
        c.fillStyle = col;
        c.beginPath();
        c.arc(x, y, r * k, 0, Math.PI * 2);
        c.fill();
      });
      // 倒计时环
      const remain = Math.max(0, (this.targetDeadline - now) / (this._targetTime() * 1000));
      c.strokeStyle = "#7CFC00";
      c.lineWidth = 4;
      c.beginPath();
      c.arc(x, y, r + 8, -Math.PI / 2, -Math.PI / 2 + remain * Math.PI * 2);
      c.stroke();
    }

    // 命中/未中闪光
    if (this.flash) {
      const age = (now - this.flash.t) / 300;
      if (age < 1) {
        c.globalAlpha = 1 - age;
        c.fillStyle = this.flash.color;
        c.beginPath();
        c.arc(this.flash.x, this.flash.y, 20 + age * 30, 0, Math.PI * 2);
        c.fill();
        c.globalAlpha = 1;
      } else this.flash = null;
    }

    // 枪口标记
    if (this.muzzle) {
      const age = (now - this.muzzle.t) / 250;
      if (age < 1) {
        c.globalAlpha = 1 - age;
        c.fillStyle = "#ffffff";
        c.fillRect(this.muzzle.x - 6, this.muzzle.y - 6, 12, 12);
        c.globalAlpha = 1;
      } else this.muzzle = null;
    }

    // 暂停遮罩
    if (this.paused) {
      c.fillStyle = "rgba(0,0,0,0.55)";
      c.fillRect(0, 0, w, h);
      c.fillStyle = "#fff";
      c.font = "bold 28px monospace";
      c.textAlign = "center";
      c.fillText("已暂停", w / 2, h / 2);
    }
  }

  pushState() {
    this.onState({
      running: this.running,
      paused: this.paused,
      score: this.score,
      hits: this.hits,
      combo: this.combo,
      bestCombo: this.bestCombo,
      best: this.best,
      level: this.level,
    });
  }
}
