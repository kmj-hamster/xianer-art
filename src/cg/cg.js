// CG 联播：游戏的 CRT 壳子里，20 张无文字 CG 依次播放，每张停 HOLD 秒，换张时走游戏同款的像素淡入淡出。
// 只放画面：没有控制台。键盘 ← → 换一张，空格 暂停 / 继续轮播。换张时左下角短暂写出画面名和源文件。
// 画面的代码在 src/film/scenes/，清单和每张停在哪一拍见 src/cg/list.js。
import { mountShell } from "../shell/shell.js";
import { FilmPlayer } from "../film/player.js";
import { CGS, buildCg } from "./list.js";
import "./cg.css";

const HOLD = 8; // 每张停几秒
const FADE = 0.6; // 淡出、淡入各几秒

const { screen } = mountShell();
const player = new FilmPlayer(screen);
const label = document.createElement("div");
label.className = "cg-label";
screen.appendChild(label);

let index = Number(location.hash.slice(1)) - 1;
if (!(index >= 0 && index < CGS.length)) index = 0;
let timer = 0;
let playing = true;
let busy = false;
let labelTimer = 0;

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
  if (fade) await player.fadeTo(1, FADE);
  try {
    player.show(buildCg(index));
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

window.addEventListener("keydown", (e) => {
  if (e.key === "ArrowRight" || e.key === "ArrowDown") go(index + 1);
  else if (e.key === "ArrowLeft" || e.key === "ArrowUp") go(index - 1);
  else if (e.key === " ") {
    playing = !playing;
    showLabel(playing ? "继续轮播" : "暂停轮播（← → 换一张）", 1.5);
    schedule();
  } else return;
  e.preventDefault();
});

// 演出的字形缓存要等像素字体载入（字虽不画，Cutscene 生成时就排版）
await document.fonts.load('12px "Fusion Pixel"', "仙儿福");
player.setCover(1);
go(index);
