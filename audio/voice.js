// 游戏自行生成的中文语音播报（不依赖平台内置配音、无外部音频链接）。
// 优先使用浏览器合成语音；若不可用则回退为清晰的提示音序列，
// 保证盲人玩家在任何环境下都有可区分的听觉反馈。
export class Voice {
  constructor() {
    this.enabled = typeof window !== "undefined" && "speechSynthesis" in window;
    this._zhVoice = null;
    this._pickVoice();
    if (this.enabled && window.speechSynthesis.onvoiceschanged !== undefined) {
      window.speechSynthesis.onvoiceschanged = () => this._pickVoice();
    }
  }

  _pickVoice() {
    if (!this.enabled) return;
    const voices = window.speechSynthesis.getVoices() || [];
    this._zhVoice =
      voices.find((v) => /zh[-_]CN/i.test(v.lang)) ||
      voices.find((v) => /^zh/i.test(v.lang)) ||
      null;
  }

  speak(text, { interrupt = true } = {}) {
    if (!this.enabled) { this._fallback(text); return; }
    try {
      if (interrupt) window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = "zh-CN";
      if (this._zhVoice) u.voice = this._zhVoice;
      u.rate = 1.05;
      u.pitch = 1.0;
      u.volume = 1.0;
      window.speechSynthesis.speak(u);
    } catch (e) {
      this._fallback(text);
    }
  }

  stop() {
    if (!this.enabled) return;
    try { window.speechSynthesis.cancel(); } catch (e) {}
  }

  // 无语音引擎时的听觉回退：用不同音调/节奏区分关键播报。
  _fallback(text) {
    const audio = window.__fallbackAudio;
    if (!audio) return;
    const key = text.slice(0, 4);
    const map = { "欢迎": [440, 550], "已进": [660, 880], "开始": [523, 784, 1047],
                  "暂停": [784, 523], "继续": [523, 784], "命中": [880, 1320],
                  "超时": [220, 160] };
    const seq = map[key] || [660];
    seq.forEach((f, i) => audio.blip(f, i * 0.12));
  }
}
