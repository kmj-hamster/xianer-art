import "../styles/tokens.css";
import "../shell/crt.css";
import "../shell/film.css";
import "./menu.css";
import "./editor.css";
import { installWarp } from "../shell/crt-warp.js";
import { FilmPlayer } from "../film/player.js";
import { createTitle } from "./scene.js";
import { mountTitleMenu } from "./menu.js";
import { COVER_TEXT } from "./defaults.js";

const el = id => document.getElementById(id);
const screen = document.querySelector(".screen");
function fit() {
  screen.parentElement.style.setProperty("--fit", Math.min(innerWidth / 1712, innerHeight / 963));
}
fit();
window.addEventListener("resize", fit);
installWarp(screen);
await document.fonts.load('12px "Fusion Pixel"', "仙儿冬至悬案");

const film = new FilmPlayer(screen);
const branding = {};
let fading = false;
const menu = mountTitleMenu(film.root, {
  canQuit: () => el("platform").value === "desktop",
  onNew: previewStart, onResume: previewStart, onQuit: refreshMenu,
});
function refreshMenu() {
  if (fading || el("platform").value === "none") menu.hide();
  else menu.show({ hasProgress: el("saved").checked });
}

// 播到原本要切入游戏的黑场就重置，始终停留在雪夜封面。
async function previewStart() {
  if (fading) return;
  fading = true;
  menu.hide();
  film.scene.leave();
  await film.fadeTo(1, 1.8);
  film.show(createTitle(branding));
  await film.fadeTo(0, .45);
  fading = false;
  refreshMenu();
}
el("platform").onchange = el("saved").onchange = refreshMenu;

const fields = ["title", "subtitle", "zoom", "dx", "dy"];
function update() {
  branding.title = el("title").value.trim();
  branding.subtitle = el("subtitle").value.trim();
  for (const id of ["zoom", "dx", "dy"]) {
    const value = el(id).valueAsNumber;
    branding[id] = id === "zoom" ? value / 100 : value;
    el(id).nextElementSibling.value = value + (id === "zoom" ? "%" : "");
  }
}
for (const id of fields) el(id).oninput = update;

// 把定稿放到本目录下的 logo.png / logo.webp 即可随工程一起打包。
const logos = import.meta.glob("./logo.{png,webp}", { eager: true, import: "default" });
const defaultLogo = logos["./logo.png"] || logos["./logo.webp"];
let request = 0;
async function setLogo(url, name) {
  const current = ++request;
  let image = null;
  if (url) {
    image = new Image();
    image.src = url;
    try {
      await image.decode();
    } catch {
      if (current === request) el("source").textContent = "图片读取失败，请重新选择 PNG 或 WebP。";
      return;
    }
  }
  if (current !== request) return;
  branding.image = image;
  el("title").disabled = Boolean(image);
  el("source").textContent = name || "可选透明 PNG / WebP，仅本地预览";
}
el("choose").onclick = () => el("file").click();
el("file").onchange = async e => {
  const file = e.target.files[0];
  if (!file) return;
  e.target.value = "";
  const url = URL.createObjectURL(file);
  try { await setLogo(url, file.name); }
  finally { URL.revokeObjectURL(url); }
};
el("useText").onclick = () => setLogo(null);
function reset() {
  el("title").value = COVER_TEXT.title;
  el("subtitle").value = COVER_TEXT.subtitle;
  for (const id of ["zoom", "dx", "dy"]) el(id).value = el(id).defaultValue;
  el("platform").value = "desktop";
  el("saved").checked = false;
  update();
  setLogo(defaultLogo, defaultLogo && "工程默认字标");
  refreshMenu();
}
el("reset").onclick = reset;
el("save").onclick = () => {
  film.step(0);
  const link = document.createElement("a");
  link.download = "仙儿-雪夜封面.png";
  link.href = film.out.toDataURL("image/png");
  link.click();
};

function toggle() {
  el("editor").hidden = !el("editor").hidden;
}
el("hide").onclick = toggle;
window.addEventListener("keydown", e => {
  if (e.isComposing || e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.target.matches("input:not([type]), select")) {
    if (e.key === "Escape" || e.key === "Enter") e.target.blur();
    return;
  }
  if (e.code === "KeyH" && !e.repeat) toggle();
  else if (!e.target.closest("#editor")) menu.key(e);
});

reset();
film.show(createTitle(branding));
