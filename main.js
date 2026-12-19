// 装配：状态机（欢迎→主界面→说明→游戏中→暂停）、手势路由、HUD、画布。
import { GameEngine } from "./game/engine.js";
import { Gestures } from "./input/gestures.js";
import { AudioEngine } from "./audio/engine.js";
import { Voice } from "./audio/voice.js";

const app = document.getElementById("app");
const audio = new AudioEngine();
const voice = new Voice();

// ---- 构建 DOM 结构 ----
app.innerHTML = `
  <div id="stage" class="stage">
    <canvas id="game-canvas" class="game-canvas" aria-label="解压枪战游戏画面"></canvas>
    <div id="hud" class="hud" aria-live="polite">
      <div class="hud-row">
        <span class="hud-item">得分 <b id="hud-score">0</b></span>
        <span class="hud-item">命中 <b id="hud-hits">0</b></span>
        <span class="hud-item">连击 <b id="hud-combo">0</b></span>
      </div>
      <div class="hud-row">
        <span class="hud-item">最高 <b id="hud-best">0</b></span>
        <span class="hud-item">难度 <b id="hud-level">1</b></span>
      </div>
    </div>
    <div id="overlay" class="overlay"></div>
  </div>
`;

const canvas = document.getElementById("game-canvas");
const hud = document.getElementById("hud");
const overlay = document.getElementById("overlay");
const stage = document.getElementById("stage");

const engine = new GameEngine(canvas, { audio, voice, onState: updateHud });

function updateHud(s) {
  document.getElementById("hud-score").textContent = s.score;
  document.getElementById("hud-hits").textContent = s.hits;
  document.getElementById("hud-combo").textContent = s.combo;
  document.getElementById("hud-best").textContent = s.best;
  document.getElementById("hud-level").textContent = s.level;
}

// ---- 状态机 ----
let state = "welcome"; // welcome | menu | instructions | playing | paused

function setOverlay(html) {
  overlay.innerHTML = html;
  overlay.classList.toggle("hidden", !html);
}

function showWelcome() {
  state = "welcome";
  hud.style.display = "none";
  engine.stop();
  setOverlay(`
    <div class="panel pixel">
      <h1 class="title">解压枪战</h1>
      <p class="sub">复古像素 · 纯音频射击</p>
      <button id="btn-start" class="big-btn" data-harness-action="start">开始体验</button>
      <p class="hint">单指双击 / 回车 继续</p>
    </div>
  `);
  voice.speak("欢迎来到解压枪战，单指双击继续");
  const btn = document.getElementById("btn-start");
  btn.addEventListener("click", (e) => { e.stopPropagation(); enterMenu(); });
}

function enterMenu() {
  if (state === "menu") return;
  state = "menu";
  audio.resume();
  audio.uiTap();
  audio.startMusic();
  hud.style.display = "none";
  setOverlay(`
    <div class="panel pixel">
      <h1 class="title">解压枪战</h1>
      <p class="sub">主界面</p>
      <button id="btn-instr" class="big-btn">游戏说明</button>
      <button id="btn-play" class="big-btn primary">开始游戏</button>
      <button id="btn-feedback" class="big-btn">问题反馈</button>
      <p class="hint">左滑：说明　双击：开始</p>
    </div>
  `);
  voice.speak("已进入主界面，单指左滑游戏说明");
  document.getElementById("btn-instr").addEventListener("click", (e) => { e.stopPropagation(); showInstructions(); });
  document.getElementById("btn-play").addEventListener("click", (e) => { e.stopPropagation(); startGame(); });
  document.getElementById("btn-feedback").addEventListener("click", (e) => { e.stopPropagation(); openFeedback(); });
}

function openFeedback() {
  audio.uiTap();
  window.open("https://github.com/UnansweredState/jieya-qiangzhan/issues", "_blank", "noopener,noreferrer");
  voice.speak("问题反馈已打开，请用读屏器操作留言");
}

function showInstructions() {
  if (state !== "menu") return;
  state = "instructions";
  audio.uiTap();
  setOverlay(`
    <div class="panel pixel scroll">
      <h2 class="title small">游戏说明</h2>
      <ul class="rules">
        <li>屏幕上会出现固定不动的靶子。</li>
        <li>用左右声道立体声判断靶子方位。</li>
        <li>点击屏幕任意位置朝该方向开枪。</li>
        <li>凭枪声与命中音效判断是否击中。</li>
        <li>每个靶子限时，超时自动换新。</li>
        <li>连续命中触发连击加分。</li>
        <li>游戏中双击暂停，暂停中左滑退出。</li>
      </ul>
      <button id="btn-back" class="big-btn">返回主界面</button>
      <p class="hint">右滑 / 双击 返回</p>
    </div>
  `);
  voice.speak("游戏说明。屏幕出现固定靶子，用左右声道判断方位，点击任意位置朝该方向开枪，凭音效判断命中，每个靶子限时超时换新，连续命中有连击加分。游戏中双击暂停，暂停中左滑退出。右滑返回主界面。");
  document.getElementById("btn-back").addEventListener("click", (e) => { e.stopPropagation(); enterMenu(); });
}

function startGame() {
  if (state !== "menu") return;
  state = "playing";
  audio.uiTap();
  setOverlay("");
  hud.style.display = "flex";
  voice.speak("开始游戏");
  engine.start();
}

function pauseGame() {
  if (state !== "playing") return;
  state = "paused";
  engine.pause();
  setOverlay(`
    <div class="panel pixel">
      <h2 class="title small">已暂停</h2>
      <button id="btn-resume" class="big-btn primary">继续游戏</button>
      <button id="btn-quit" class="big-btn">退出到主界面</button>
      <p class="hint">双击继续 · 左滑退出</p>
    </div>
  `);
  document.getElementById("btn-resume").addEventListener("click", (e) => { e.stopPropagation(); resumeGame(); });
  document.getElementById("btn-quit").addEventListener("click", (e) => { e.stopPropagation(); exitToMenu(); });
}

function resumeGame() {
  if (state !== "paused") return;
  state = "playing";
  setOverlay("");
  engine.resume();
}

function exitToMenu() {
  engine.stop();
  enterMenu();
}

// ---- 手势路由（按当前状态分发）----
new Gestures(stage, {
  onTap: (x, y) => {
    if (state === "welcome") { enterMenu(); return; }
    if (state === "menu") { startGame(); return; }
    if (state === "instructions") { enterMenu(); return; }
    if (state === "playing") { engine.shoot(x, y); return; }
    // paused: 单击不响应
  },
  onDoubleTap: () => {
    if (state === "welcome") { enterMenu(); return; }
    if (state === "menu") { startGame(); return; }
    if (state === "instructions") { enterMenu(); return; }
    if (state === "playing") { pauseGame(); return; }
    if (state === "paused") { resumeGame(); return; }
  },
  onSwipeLeft: () => {
    if (state === "menu") { showInstructions(); return; }
    if (state === "paused") { exitToMenu(); return; }
  },
  onSwipeRight: () => {
    if (state === "instructions") { enterMenu(); return; }
  },
});

// 窗口尺寸变化时重绘
window.addEventListener("resize", () => {
  if (engine.running && !engine.paused) engine.render(performance.now());
});

showWelcome();
