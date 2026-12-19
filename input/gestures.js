// 手势识别：单指双击、单指左滑、单指右滑、单击。
// 同时支持触控、鼠标与键盘（桌面/触控都能触发核心操作）。
export class Gestures {
  constructor(el, handlers) {
    this.el = el;
    this.handlers = handlers; // { onTap(x,y), onDoubleTap(), onSwipeLeft(), onSwipeRight() }
    this._t0 = null; this._x0 = 0; this._y0 = 0;
    this._lastTapTime = 0;
    this._tapTimer = null;
    this._bind();
  }

  _bind() {
    const el = this.el;
    const onButton = (e) => e.target.closest && e.target.closest("button");
    el.addEventListener("touchstart", (e) => { if (onButton(e)) return; this._down(e.touches[0].clientX, e.touches[0].clientY); }, { passive: true });
    el.addEventListener("touchend", (e) => { if (onButton(e)) return; this._up(e.changedTouches[0].clientX, e.changedTouches[0].clientY); }, { passive: true });
    el.addEventListener("mousedown", (e) => { if (onButton(e)) return; this._down(e.clientX, e.clientY); });
    el.addEventListener("mouseup", (e) => { if (onButton(e)) return; this._up(e.clientX, e.clientY); });
    window.addEventListener("keydown", (e) => this._key(e));
  }

  _down(x, y) {
    this._x0 = x; this._y0 = y; this._t0 = performance.now();
  }

  _up(x, y) {
    if (this._t0 === null) return;
    const dt = performance.now() - this._t0;
    const dx = x - this._x0;
    const dy = y - this._y0;
    const adx = Math.abs(dx);
    const ady = Math.abs(dy);
    this._t0 = null;

    // 滑动：水平位移明显且大于垂直位移
    if (adx > 45 && adx > ady * 1.3 && dt < 600) {
      if (dx < 0) this._emit("onSwipeLeft");
      else this._emit("onSwipeRight");
      return;
    }

    // 点击 / 双击：短按且位移小
    if (dt < 350 && adx < 25 && ady < 25) {
      const now = performance.now();
      if (now - this._lastTapTime < 300) {
        // 双击
        if (this._tapTimer) { clearTimeout(this._tapTimer); this._tapTimer = null; }
        this._lastTapTime = 0;
        this._emit("onDoubleTap");
      } else {
        this._lastTapTime = now;
        if (this._tapTimer) clearTimeout(this._tapTimer);
        this._tapTimer = setTimeout(() => {
          this._tapTimer = null;
          this._emit("onTap", x, y);
        }, 300);
      }
    }
  }

  _key(e) {
    if (e.repeat) return;
    switch (e.key) {
      case "Enter": case " ":
        e.preventDefault();
        this._emit("onDoubleTap");
        break;
      case "ArrowLeft": e.preventDefault(); this._emit("onSwipeLeft"); break;
      case "ArrowRight": e.preventDefault(); this._emit("onSwipeRight"); break;
      case "a": case "A": case "f": case "F":
        e.preventDefault();
        this._emit("onTap", window.innerWidth / 2, window.innerHeight / 2);
        break;
    }
  }

  _emit(name, ...args) {
    if (this.handlers[name]) this.handlers[name](...args);
  }

  cancelPending() {
    if (this._tapTimer) { clearTimeout(this._tapTimer); this._tapTimer = null; }
    this._lastTapTime = 0;
  }

  destroy() {
    this.cancelPending();
  }
}
