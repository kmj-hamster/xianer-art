import "../styles/tokens.css";
import "../shell/crt.css";
import "./glass.css";
import "./sample.css";
import "./console.css";
import { installWarp } from "../shell/crt-warp.js";
import { installGrain } from "../shell/crt-grain.js";
import { isDeskMargin, SCREEN_H } from "../ui/viewport.js";
import { BOOT_AUDIO, BOOT_SCRIPT, RECOVERY_SCRIPT } from "../data/boot-text.js";
import { runBoot } from "./boot.js";
import { skyFor, weatherFor } from "./night.js";
import { openRoom } from "./index.js";
import talisman from "./talisman.svg?raw";

const root = document.documentElement;
const stage = document.querySelector("#stage");
const screen = stage.querySelector(".screen");
const edge = stage.querySelector(".crt-edge");
stage.querySelector("[data-talisman]").outerHTML = talisman;
installGrain(stage);
installWarp(screen);

const panel = document.querySelector("#console");
const status = panel.querySelector("output");
const skies = panel.querySelector("#skies");
for (let i = 0; i < 6; i++) {
  const button = document.createElement("button");
  button.dataset.sky = i;
  button.innerHTML = `<small>${i+1}</small>${weatherFor(i).name}`;
  skies.append(button);
}
const params = new URLSearchParams(location.search);
const sky = /^[0-5]$/.test(params.get("sky")) ? Number(params.get("sky")) : skyFor(0);
const lamp = panel.querySelector("#lamp");
const paper = panel.querySelector("#paper");
const view = panel.querySelector("#view");
const powerButtons = [...panel.querySelectorAll("[data-power]")];
let mode = "ready", busy = false;

function hidePanel() {
  panel.hidden = !panel.hidden;
  if (panel.hidden) document.activeElement?.blur();
}
panel.querySelector("#hide").onclick = hidePanel;
window.addEventListener("keydown", e => {
  if (!e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey && e.code === "KeyH") hidePanel();
});

function failure(error) {
  panel.hidden = false;
  panel.querySelector("fieldset").disabled = true;
  status.textContent = "场景加载失败，请检查 WebGL 2 并刷新。";
  console.error(error);
}
const room = await openRoom(sky, {
  lampOn: params.get("lamp") !== "off", caseNoteRead: true,
  onLamp: sync, onLost: failure,
}).catch(failure);
if (room) init();

function sync() {
  const { shot, lampOn, lampEnabled } = room;
  const locked = busy || shot === "moving";
  const startup = room.root.dataset.startup;
  const atScreen = shot === "screen";
  const atPaper = shot === "paper";
  for (const button of skies.children) button.setAttribute("aria-pressed", Number(button.dataset.sky) === room.progress);
  for (const button of powerButtons) {
    button.setAttribute("aria-pressed", button.dataset.power === mode);
    button.disabled = locked;
  }
  lamp.disabled = locked || !lampEnabled;
  lamp.setAttribute("aria-pressed", lampOn && lampEnabled);
  lamp.textContent = lampEnabled ? (lampOn ? "台灯 · 开" : "台灯 · 关") : "台灯 · 锁定";
  paper.disabled = locked || atScreen || mode === "off";
  paper.textContent = atPaper ? "放下稿纸" : "查看稿纸";
  view.disabled = locked || atPaper || mode === "off" || startup === "paper";
  view.textContent = atScreen ? "返回书桌" : startup === "tower" ? "启动主机" : "聚焦屏幕";
  status.textContent = locked ? (startup === "booting" ? "开机自检中…" : "切换镜头中…")
    : atPaper ? "点击画面或按 Esc 放回稿纸"
    : atScreen ? "点击外壳或按 Esc 返回书桌"
    : mode === "off" ? "已停电，选择「来电」恢复供电"
    : startup === "paper" ? "点击键盘左侧的稿纸"
    : startup === "tower" ? "点击闪烁的主机红灯开机"
    : "点击显示器或按 Enter 聚焦";
}

// Align the static UI and hit area with the same projected glass as the game.
function fit() {
  const r = room.rect();
  stage.style.setProperty("--fit", r.height / SCREEN_H);
  stage.style.left = (r.left + r.width / 2) + "px";
  stage.style.top = (r.top + r.height / 2) + "px";
}
function margin(e) {
  return root.dataset.seat === "screen" && !busy && !panel.contains(e.target)
    && isDeskMargin(screen.getBoundingClientRect(), e.clientX, e.clientY);
}
function glow(level) {
  edge.style.opacity = String(.52 + .48 * Math.min(1, level / .14));
  room.glow(0xff6045, level);
}

// Only the visual startup sequence runs here. No game session, audio or saves.
async function approach(target) {
  if (!target) return;
  busy = true;
  sync();
  const start = performance.now();
  const clock = target === "tower" ? { now: () => performance.now()-start, duration: BOOT_AUDIO.duration } : null;
  await room.focus(clock);
  fit();
  if (clock) {
    if (mode === "start") room.setLamp(true);
    const fx = document.createElement("div");
    fx.className = "power-cut dark";
    fx.innerHTML = '<div class="pc-boot"><div class="pc-lines"></div></div>';
    screen.append(fx);
    const lines = fx.querySelector(".pc-lines");
    const sample = () => {
      const cover = Number(fx.style.opacity || 1);
      glow(.14 * (1-cover) + Math.min(.09, lines.textContent.length * .00032) * cover);
    };
    sample();
    root.dataset.seat = "screen";
    const timer = setInterval(sample, 150);
    try {
      await runBoot(fx, clock, mode === "return" ? RECOVERY_SCRIPT : BOOT_SCRIPT);
    } finally {
      clearInterval(timer);
      fx.remove();
      room.finishStartup();
    }
    mode = "ready";
  }
  glow(.14);
  root.dataset.seat = "screen";
  busy = false;
  sync();
}

async function desk(nextMode) {
  if (busy || room.shot === "moving") return;
  busy = true;
  const fromScreen = room.shot === "screen";
  if (room.shot === "paper") await room.readNote(false);
  if (nextMode) {
    mode = nextMode;
    room.previewPower(mode);
  }
  if (fromScreen) {
    delete root.dataset.leave;
    root.dataset.seat = "desk";
    await room.leave();
    room.wait().then(approach);
  }
  busy = false;
  sync();
}

function init() {
  const preset = params.get("power");
  if (powerButtons.some(btn => btn.dataset.power === preset)) {
    mode = preset;
    room.previewPower(mode);
  }
  window.addEventListener("resize", fit);
  fit();
  panel.querySelector("fieldset").disabled = false;
  new MutationObserver(sync).observe(room.root, { attributes: true, attributeFilter: ["data-shot", "data-startup"] });
  for (const button of skies.children) button.onclick = () => {
    room.setProgress(Number(button.dataset.sky));
    sync();
  };
  for (const button of powerButtons) button.onclick = () => desk(button.dataset.power);
  lamp.onclick = () => { room.setLamp(!room.lampOn); sync(); };
  paper.onclick = () => room.readNote(room.shot !== "paper");
  view.onclick = () => {
    if (room.shot === "screen") return desk();
    room.enter(room.root.dataset.startup === "tower" ? "tower" : "screen");
  };
  window.addEventListener("pointermove", e => root.toggleAttribute("data-leave", margin(e)));
  window.addEventListener("click", e => { if (margin(e)) desk(); });
  window.addEventListener("keydown", e => {
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    if (/^[1-6]$/.test(e.key)) skies.children[Number(e.key)-1].click();
    if (e.code === "KeyL") lamp.click();
    if (e.key === "Escape" && !busy && ["screen","paper"].includes(room.shot)) desk();
    if (e.key === "Enter" && !panel.contains(e.target) && room.shot === "desk") view.click();
  });
  // Mouse use should not leave Enter trapped on a panel button.
  panel.addEventListener("click", e => { if (e.detail) e.target.closest("button")?.blur(); });
  room.wait().then(approach);
  sync();
}
