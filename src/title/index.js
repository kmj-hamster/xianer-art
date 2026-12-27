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
let logoBlob = null, overlayBlob = null, overlay = { x: .3, y: .2, w: .4, h: .2 }, ready = false, saveTimer;
let db, schemes = [{ id: '1', name: '方案 1' }], active = '1', writes = Promise.resolve();
const area = el('overlay-area'), box = el('overlay-box'), overlayImage = el('overlay-image');
function openDb() { return new Promise((resolve, reject) => { const r = indexedDB.open('xianer-art.title-schemes.v1', 1); r.onupgradeneeded = () => r.result.createObjectStore('schemes'); r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error); }); }
function transact(mode, fn) { return new Promise((resolve, reject) => { const tx = db.transaction('schemes', mode), request = fn(tx.objectStore('schemes')); tx.oncomplete = () => resolve(request?.result); tx.onerror = () => reject(tx.error); tx.onabort = () => reject(tx.error); }); }
function schemeUI() { el('scheme').replaceChildren(...schemes.map(s => { const o = document.createElement('option'); o.value = s.id; o.textContent = s.name; return o; })); el('scheme').value = active; }
function capture() { return { values: Object.fromEntries(['title','subtitle','zoom','dx','dy','platform'].map(id => [id, el(id).value])), saved: el('saved').checked, logoBlob, overlayBlob, overlay: { ...overlay } }; }
function queueSave() {
  if (!ready || !db) return;
  clearTimeout(saveTimer);
  const id = active, data = capture();
  saveTimer = setTimeout(() => { writes = writes.then(() => transact('readwrite', s => s.put(data, id))).then(() => { el('scheme-status').textContent = '方案已自动保存到当前浏览器。'; }).catch(error => { console.error(error); el('scheme-status').textContent = '保存失败，请检查浏览器存储空间。'; }); }, 150);
}
async function flushSave() { clearTimeout(saveTimer); if (ready && db) { const data = capture(), id = active; writes = writes.then(() => transact('readwrite', s => s.put(data, id))); } await writes; }
function drawOverlay() { box.hidden = !overlayBlob; Object.assign(box.style, { left: `${overlay.x * 100}%`, top: `${overlay.y * 100}%`, width: `${overlay.w * 100}%`, height: `${overlay.h * 100}%` }); }
async function setOverlay(blob) { overlayBlob = blob; if (blob) { const url = URL.createObjectURL(blob); try { overlayImage.src = url; await overlayImage.decode(); } finally { URL.revokeObjectURL(url); } } drawOverlay(); }
function dragOverlay(e) {
  if (e.button !== 0 || !overlayBlob) return;
  e.preventDefault(); const resizing = e.target.id === 'overlay-resize', rect = area.getBoundingClientRect(), start = { ...overlay }, x = e.clientX, y = e.clientY;
  box.setPointerCapture(e.pointerId); box.classList.add('moving');
  const move = ev => { const dx = (ev.clientX-x)/rect.width, dy = (ev.clientY-y)/rect.height; if (resizing) { const factor = Math.max(.05, 1 + dx / start.w); overlay.w = Math.min(3, start.w * factor); overlay.h = start.h * overlay.w / start.w; } else { overlay.x = start.x + dx; overlay.y = start.y + dy; } drawOverlay(); };
  const end = () => { box.classList.remove('moving'); box.removeEventListener('pointermove', move); box.removeEventListener('pointerup', end); box.removeEventListener('pointercancel', end); queueSave(); };
  box.addEventListener('pointermove', move); box.addEventListener('pointerup', end); box.addEventListener('pointercancel', end);
}
box.addEventListener('pointerdown', dragOverlay);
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
el("platform").onchange = el("saved").onchange = () => { refreshMenu(); queueSave(); };

const fields = ["title", "subtitle", "zoom", "dx", "dy"];
function update() {
  branding.title = el("title").value.trim();
  branding.subtitle = el("subtitle").value.trim();
  for (const id of ["zoom", "dx", "dy"]) {
    const value = el(id).valueAsNumber;
    branding[id] = id === "zoom" ? value / 100 : value;
    el(id).nextElementSibling.value = value + (id === "zoom" ? "%" : "");
  }
  queueSave();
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
  try { await setLogo(url, file.name); logoBlob = file; queueSave(); }
  finally { URL.revokeObjectURL(url); }
};
el("useText").onclick = async () => { await setLogo(null); logoBlob = null; queueSave(); };
function reset() {
  el("title").value = COVER_TEXT.title;
  el("subtitle").value = COVER_TEXT.subtitle;
  for (const id of ["zoom", "dx", "dy"]) el(id).value = el(id).defaultValue;
  el("platform").value = "desktop";
  el("saved").checked = true;
  logoBlob = null; overlayBlob = null; overlay = { x: .3, y: .2, w: .4, h: .2 }; drawOverlay();
  update();
  setLogo(defaultLogo, defaultLogo && "工程默认字标");
  refreshMenu();
  queueSave();
}
el("reset").onclick = reset;
el("save").onclick = () => {
  film.step(0);
  const link = document.createElement("a");
  link.download = "仙儿-雪夜封面.png";
  const output = document.createElement('canvas'); output.width = film.out.width; output.height = film.out.height;
  const ctx = output.getContext('2d'); ctx.drawImage(film.out, 0, 0);
  if (overlayBlob) ctx.drawImage(overlayImage, overlay.x * output.width, overlay.y * output.height, overlay.w * output.width, overlay.h * output.height);
  link.href = output.toDataURL("image/png");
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

el('overlay-choose').onclick = () => el('overlay-file').click();
el('overlay-file').onchange = async e => { const file = e.target.files[0]; e.target.value = ''; if (!file) return; try { await setOverlay(file); overlay = { x: .3, y: .2, w: .4, h: .4 * film.out.width / film.out.height * overlayImage.naturalHeight / overlayImage.naturalWidth }; drawOverlay(); queueSave(); } catch (error) { console.error(error); alert('图片读取失败，请重新选择。'); } };
el('overlay-remove').onclick = async () => { await setOverlay(null); queueSave(); };
async function loadScheme(id) {
  const data = await transact('readonly', s => s.get(id)); ready = false;
  if (data) {
    for (const [key, value] of Object.entries(data.values)) el(key).value = value;
    el('saved').checked = data.saved ?? true; logoBlob = data.logoBlob || null; overlay = data.overlay || { x: .3, y: .2, w: .4, h: .2 };
    if (logoBlob) { const url = URL.createObjectURL(logoBlob); try { await setLogo(url, logoBlob.name || '已保存的字标'); } finally { URL.revokeObjectURL(url); } } else await setLogo(defaultLogo, defaultLogo && '工程默认字标');
    await setOverlay(data.overlayBlob || null); update(); refreshMenu();
  } else reset();
  active = id; schemeUI(); ready = true;
}
el('scheme').onchange = async e => { const target = e.target.value; try { await flushSave(); await loadScheme(target); await transact('readwrite', s => s.put({ schemes, active }, '_meta')); } catch (error) { console.error(error); schemeUI(); alert('方案切换失败，请检查浏览器存储。'); } };
el('copy-scheme').onclick = async () => { try { await flushSave(); const current = schemes.find(s => s.id === active), id = crypto.randomUUID(), base = `${current.name} 复制版`; let name = base, n = 2; while (schemes.some(s => s.name === name)) name = `${base} ${n++}`; await transact('readwrite', s => s.put(capture(), id)); const next = [...schemes, { id, name }]; await transact('readwrite', s => s.put({ schemes: next, active: id }, '_meta')); schemes = next; active = id; schemeUI(); } catch (error) { console.error(error); alert('复制失败，请检查浏览器存储。'); } };
el('rename-scheme').onclick = async () => { const current = schemes.find(s => s.id === active), input = prompt('请输入方案名称：', current.name); if (input === null) return; const name = input.trim(); if (!name || name.length > 40 || schemes.some(s => s.id !== active && s.name === name)) { alert('请输入不重复的名称，最多 40 个字。'); return; } try { const next = schemes.map(s => s.id === active ? { ...s, name } : s); await transact('readwrite', s => s.put({ schemes: next, active }, '_meta')); schemes = next; schemeUI(); } catch (error) { console.error(error); alert('名称保存失败。'); } };
try { db = await openDb(); const meta = await transact('readonly', s => s.get('_meta')); if (meta?.schemes?.length) { schemes = meta.schemes; active = schemes.some(s => s.id === meta.active) ? meta.active : schemes[0].id; } await loadScheme(active); } catch (error) { console.error(error); el('scheme-status').textContent = '浏览器存储不可用，方案无法自动保存。'; schemeUI(); }
