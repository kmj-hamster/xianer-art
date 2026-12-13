// CG 联播：游戏的 CRT 壳子里，20 张无文字 CG 依次播放，每张停 HOLD 秒，换张时走游戏同款的像素淡入淡出。
// 右侧控制台：点选某一张、轮播开关、定格、重来、保存 PNG，并写明快捷键；H 把控制台和左下角的说明字一起藏起来，画面干净好截图。
// 画面的代码在 src/film/scenes/，清单和每张停在哪一拍见 src/cg/list.js。
import { mountShell } from "../shell/shell.js";
import { FilmPlayer } from "../film/player.js";
import { CGS, buildCg } from "./list.js";
import "./cg.css";

const HOLD = 8; // 轮播时每张停几秒
const FADE = 0.6; // 淡出、淡入各几秒

const { screen } = mountShell();
const player = new FilmPlayer(screen);
const label = document.createElement("div");
label.className = "cg-label";
screen.appendChild(label);
const panel = document.createElement("aside");
panel.className = "cg-panel";
document.body.appendChild(panel);

let index = Number(location.hash.slice(1)) - 1;
if (!(index >= 0 && index < CGS.length)) index = 0;
let timer = 0;
let playing = true; // 轮播：到时间自动换下一张
let frozen = false; // 定格：画面不动（雪、火光停住）
let busy = false;
let labelTimer = 0;

// 定格：播放器照常跑，只是不推进场景、不重画
const step = player.step.bind(player);
player.step = (dt) => {
  if (!frozen) step(dt);
};

function showLabel(text, sec = 3) {
  label.textContent = text;
  label.classList.add("on");
  clearTimeout(labelTimer);
  labelTimer = setTimeout(() => label.classList.remove("on"), sec * 1000);
}

async function go(i, { fade = true } = {}) {
  if (busy) return;
  busy = true;
  clearTimeout(timer);
  index = (i + CGS.length) % CGS.length;
  drawPanel();
  if (fade) await player.fadeTo(1, FADE);
  try {
    player.show(buildCg(index));
    if (frozen) step(0); // 定格时也要画出新这一张
  } catch (err) {
    console.error(err); // 某一张生成出错时不卡住轮播，跳过去
    player.show(null);
  }
  history.replaceState(null, "", `#${index + 1}`);
  const cg = CGS[index];
  showLabel(`${String(index + 1).padStart(2, "0")}　${cg.label}　${cg.file}`);
  await player.fadeTo(0, FADE);
  busy = false;
  schedule();
}

function schedule() {
  clearTimeout(timer);
  if (playing) timer = setTimeout(() => go(index + 1), HOLD * 1000);
}

// 保存当前画面：CG 原画 1664×910，画面 + 辉光（和屏幕上的叠法相同），不带 CRT 壳子的暗角和弧面
function save() {
  const out = player.out;
  const c = document.createElement("canvas");
  c.width = out.width;
  c.height = out.height;
  const g = c.getContext("2d");
  g.drawImage(out, 0, 0);
  g.filter = "blur(3px)";
  g.globalCompositeOperation = "screen";
  g.globalAlpha = 0.55;
  g.drawImage(player.bloom, 0, 0, c.width, c.height);
  c.toBlob((blob) => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `仙儿CG-${String(index + 1).padStart(2, "0")}-${CGS[index].label.replace(/[\s·（）]/g, "")}.png`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }, "image/png");
  showLabel("已保存 PNG（1664×910，CG 原画 + 辉光）", 1.5);
}

// 干净模式：控制台和左下角的说明字都不显示
function toggleHidden() {
  document.body.classList.toggle("clean");
}

const KEYS = [
  ["← →", "上一张 / 下一张（↑ ↓ 也行）"],
  ["空格", "轮播 开 / 关"],
  ["P", "定格画面（雪、火光停住）"],
  ["R", "重来：重新生成这一张"],
  ["S", "保存 PNG（CG 原画 1664×910）"],
  ["H", "隐藏 / 显示控制台和说明字（截图用）"],
];

function drawPanel() {
  let html = "";
  let group = null;
  CGS.forEach((cg, i) => {
    if (cg.group !== group) html += `<h2>${(group = cg.group)}</h2>`;
    html += `<button class="${i === index ? "on" : ""}" data-i="${i}">${String(i + 1).padStart(2, "0")}　${cg.label}</button>`;
  });
  html += `<h2>操作</h2>
    <div class="row"><button data-act="play">${playing ? `轮播：开（${HOLD} 秒）` : "轮播：关"}</button><button data-act="freeze">${frozen ? "继续动" : "定格"}</button></div>
    <div class="row"><button data-act="reset">重来</button><button data-act="save">保存 PNG</button></div>
    <div class="row"><button data-act="hide">隐藏控制台</button></div>
    <h2>快捷键</h2>
    <dl class="keys">${KEYS.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join("")}</dl>
    <div class="note">当前：${CGS[index].file}<br>截图：按 H 隐藏控制台后用系统截图（Win+Shift+S / Mac ⌘+Shift+4），会带上 CRT 的暗角和弧面；按 S 保存的是不带 CRT 壳子的原画。</div>`;
  panel.innerHTML = html;
}

function act(a) {
  if (a === "play") {
    playing = !playing;
    showLabel(playing ? "轮播：开" : "轮播：关（← → 换一张）", 1.5);
    schedule();
  } else if (a === "freeze") {
    frozen = !frozen;
    showLabel(frozen ? "定格" : "继续动", 1);
  } else if (a === "reset") {
    go(index, { fade: false });
    return;
  } else if (a === "save") save();
  else if (a === "hide") toggleHidden();
  drawPanel();
}

panel.addEventListener("click", (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  b.blur();
  if (b.dataset.i) go(Number(b.dataset.i));
  else act(b.dataset.act);
});

const SHORTCUTS = { " ": "play", p: "freeze", r: "reset", s: "save", h: "hide" };
window.addEventListener("keydown", (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const k = e.key.toLowerCase();
  if (k === "arrowright" || k === "arrowdown") go(index + 1);
  else if (k === "arrowleft" || k === "arrowup") go(index - 1);
  else if (SHORTCUTS[k]) act(SHORTCUTS[k]);
  else return;
  e.preventDefault();
});

// 演出的字形缓存要等像素字体载入（字虽不画，Cutscene 生成时就排版）
await document.fonts.load('12px "Fusion Pixel"', "仙儿福");
drawPanel();
player.setCover(1);
go(index);
