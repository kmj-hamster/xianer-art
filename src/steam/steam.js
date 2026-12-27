// Steam 宣传图工作台：左边选尺寸、调文字、边框、特效，右边预览；导出的 PNG 就是预览这张图（compose.js 画的）。
// 设置存在本浏览器（localStorage）；“复制设置”得到一段 JSON，可以发回给程序或者贴到别的电脑上（“粘贴设置”）。
// 每种尺寸独立保存设置；背景图片保存在浏览器本地。
import "../styles/tokens.css";
import "./steam.css";
import { PRESETS } from "./presets.js";
import { BACKGROUNDS, COLORS, DEFAULTS, LAYOUT, compose, resolve, titleBounds } from "./compose.js";
import { STYLES } from "./borders.js";

const KEY = "xianer-art.steam.v1";
const clone = (o) => JSON.parse(JSON.stringify(o));

function normalize(saved) {
  const value = { ...clone(DEFAULTS), ...saved, fx: { ...clone(DEFAULTS.fx), ...(saved.fx || {}) } };
  if (saved.seal !== undefined) {
    value.titleSeal = saved.titleSeal ?? saved.seal;
    value.subSeal = saved.subSeal ?? saved.seal;
    delete value.seal;
  }
  return value;
}

function load() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || "null");
    if (saved?.version === 2 && saved.byPreset) {
      return Object.fromEntries(PRESETS.map((p) => [p.id, normalize(saved.byPreset[p.id] || { ...clone(DEFAULTS), ...p.force })]));
    }
    if (saved && typeof saved === "object") {
      // 旧版共享文字、边框和特效；迁移时为每个尺寸保留原来的外观。
      return Object.fromEntries(PRESETS.map((p) => [p.id, normalize({ ...clone(saved), ...p.force })]));
    }
  } catch { /* 使用默认值 */ }
  return Object.fromEntries(PRESETS.map((p) => [p.id, normalize({ ...clone(DEFAULTS), ...p.force })]));
}

let byPreset = load();
let presetId = localStorage.getItem(`${KEY}.preset`) || PRESETS[0].id;
if (!byPreset[presetId]) presetId = PRESETS[0].id;
let settings = byPreset[presetId];
const backgroundImages = {};
const selectedImages = {};
const SLOT_KEY = `${KEY}.slots`;
let activeSlots;
try { activeSlots = JSON.parse(localStorage.getItem(SLOT_KEY) || "{}"); } catch { activeSlots = {}; }
const COPIES_KEY = `${KEY}.slot-copies`;
let slotCopies;
try { slotCopies = JSON.parse(localStorage.getItem(COPIES_KEY) || "{}"); } catch { slotCopies = {}; }
const SLOT_NAMES_KEY = `${KEY}.slot-names`;
let slotNames;
try { slotNames = JSON.parse(localStorage.getItem(SLOT_NAMES_KEY) || "{}"); } catch { slotNames = {}; }
let slotBusy = false;
let imageLoading = false;
const layers = (id = presetId) => backgroundImages[id] || [];
let imageDb;
let imageWrites = Promise.resolve();
let imageStorageError = false;
function openImageDb() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("xianer-art.images.v1", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("images");
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error("图片数据库被其他页面占用"));
  });
}
function imageTransaction(mode, action) {
  return new Promise((resolve, reject) => {
    const tx = imageDb.transaction("images", mode);
    const request = action(tx.objectStore("images"));
    tx.oncomplete = () => resolve(request?.result);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error("图片保存中断"));
  });
}
async function decodeImage(blob) {
  const url = URL.createObjectURL(blob);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    return image;
  } finally { URL.revokeObjectURL(url); }
}
function persistImage(id) {
  const items = layers(id);
  imageWrites = imageWrites.then(async () => {
    if (!imageDb) throw new Error("浏览器本地存储不可用");
    await imageTransaction("readwrite", (store) => items.length
      ? store.put(items.map(({ image, ...rest }) => rest), id)
      : store.delete(id));
  }).catch((error) => {
    imageStorageError = true;
    console.error("背景图片保存失败", error);
    syncImageName();
  });
}
async function restoreImages() {
  try {
    imageDb = await openImageDb();
    const entries = await Promise.all(PRESETS.map(async (p) => {
      const record = await imageTransaction("readonly", (store) => store.get(p.id));
      if (!record) return null;
      const old = byPreset[p.id];
      const saved = Array.isArray(record) ? record : [{ ...record, id: crypto.randomUUID(), visible: true, opacity: old.imageOpacity, scale: old.imageScale, x: old.imageX, y: old.imageY }];
      try { return [p.id, await Promise.all(saved.map(async (item) => ({ ...item, image: await decodeImage(item.blob) })))]; }
      catch (error) { console.error("背景图片读取失败", p.id, error); imageStorageError = true; return null; }
    }));
    for (const entry of entries) if (entry) backgroundImages[entry[0]] = entry[1];
  } catch (error) { imageStorageError = true; console.error("背景图片存储不可用", error); }
}
let zoom = "fit"; // fit 缩放到窗口 | 1 原尺寸
const preset = () => PRESETS.find((p) => p.id === presetId) || PRESETS[0];

// ---------- 控件表：k 是设置里的路径；layout. 开头的存进当前尺寸的版式 ----------
const colorOptions = Object.fromEntries(Object.keys(COLORS).map((k) => [k, k]));
const CONTROLS = [
  { sec: "文字显示" },
  { k: "showText", label: "显示文字", type: "check" },
  { sec: "主标题" },
  { k: "title", label: "文字", type: "text" },
  { k: "titleSeal", label: "镂空印章", type: "check" },
  { k: "titleFill", label: "填充", type: "select", options: { solid: "实心", dots: "网点", outline: "空心描边", dither: "抖动（上亮下暗）" } },
  { k: "titleColor", label: "颜色", type: "select", options: colorOptions },
  { k: "titleDirection", label: "排版", type: "select", options: { horizontal: "横排", vertical: "竖排" } },
  { k: "titleSpacing", label: "字距", type: "range", min: 0, max: 16, step: 1 },
  { k: "layout.titleScale", label: "缩放", type: "range", min: 0.2, max: 100, step: 0.01, pct: true },
  { sec: "主标题 2" },
  { k: "title2", label: "文字", type: "text" },
  { k: "title2Seal", label: "镂空印章", type: "check" },
  { k: "title2Fill", label: "填充", type: "select", options: { solid: "实心", dots: "网点", outline: "空心描边", dither: "抖动（上亮下暗）" } },
  { k: "title2Color", label: "颜色", type: "select", options: colorOptions },
  { k: "title2Direction", label: "排版", type: "select", options: { horizontal: "横排", vertical: "竖排" } },
  { k: "title2Spacing", label: "字距", type: "range", min: 0, max: 16, step: 1 },
  { k: "layout.title2Scale", label: "缩放", type: "range", min: 0.2, max: 100, step: 0.01, pct: true },
  { sec: "副标题" },
  { k: "subtitle", label: "文字", type: "text" },
  { k: "subSeal", label: "镂空印章", type: "check" },
  { k: "subColor", label: "颜色", type: "select", options: colorOptions },
  { k: "subFont", label: "字体", type: "select", options: { pixel: "像素字（同主标题）", vt323: "VT323（游戏数字字体）" } },
  { k: "subDirection", label: "排版", type: "select", options: { horizontal: "横排", vertical: "竖排" } },
  { k: "subSpacing", label: "字距", type: "range", min: 0, max: 12, step: 1 },
  { k: "layout.subScale", label: "缩放", type: "range", min: 0.2, max: 100, step: 0.01, pct: true },
  { sec: "边框与底色" },
  { k: "layout.inset", label: "边框内缩", type: "range", min: 0, max: 0.2, step: 0.005, pct: true },
  { k: "border", label: "边框样式", type: "select", options: Object.fromEntries(Object.entries(STYLES).map(([k, v]) => [k, v.label])) },
  { k: "borderColor", label: "边框颜色", type: "select", options: colorOptions },
  { k: "lineW", label: "线宽", type: "range", min: 1, max: 16, step: 1, unit: "px" },
  { k: "borderGap", label: "间距 / 点距", type: "range", min: 2, max: 30, step: 1, unit: "px" },
  { k: "bg", label: "底色", type: "select", options: { screen: `屏幕底 ${BACKGROUNDS.screen}`, paper: `阅读面 ${BACKGROUNDS.paper}`, black: "纯黑", transparent: "透明" } },
  { sec: "背景图片" },
  { sec: "游戏特效" },
  { k: "fxEnabled", label: "显示游戏特效", type: "check" },
  { k: "fx.brightness", label: "整体亮度", type: "range", min: 0.5, max: 2, step: 0.05 },
  { k: "fx.glow", label: "文字近光", type: "range", min: 0, max: 12, step: 0.5, unit: "px" },
  { k: "fx.bloom.on", label: "泛光", type: "check" },
  { k: "fx.bloom.a", label: "强度", type: "range", min: 0, max: 1, step: 0.05, sub: true },
  { k: "fx.bloom.r", label: "模糊", type: "range", min: 0, max: 20, step: 0.5, unit: "px", sub: true },
  { k: "fx.lift.on", label: "抬黑位", type: "check" },
  { k: "fx.lift.v", label: "强度", type: "range", min: 0, max: 40, step: 1, sub: true },
  { k: "fx.grain.on", label: "颗粒", type: "check" },
  { k: "fx.grain.a", label: "强度", type: "range", min: 0, max: 0.5, step: 0.01, sub: true },
  { k: "fx.scan.on", label: "扫描线", type: "check" },
  { k: "fx.scan.a", label: "深浅", type: "range", min: 0, max: 0.8, step: 0.01, sub: true },
  { k: "fx.scan.period", label: "周期", type: "range", min: 2, max: 12, step: 1, unit: "px", sub: true },
  { k: "fx.vignette.on", label: "暗角", type: "check" },
  { k: "fx.vignette.a", label: "强度", type: "range", min: 0, max: 1, step: 0.05, sub: true },
  { k: "fx.glare.on", label: "玻璃反光", type: "check" },
  { k: "fx.glare.a", label: "强度", type: "range", min: 0, max: 0.3, step: 0.005, sub: true },
  { k: "fx.warp.on", label: "弧面玻璃", type: "check" },
  { k: "fx.warp.k", label: "弯曲", type: "range", min: 0, max: 0.06, step: 0.001, sub: true },
  { k: "fx.fringe.on", label: "色差", type: "check" },
  { k: "fx.fringe.px", label: "偏移", type: "range", min: 0.5, max: 6, step: 0.5, unit: "px", sub: true },
  { k: "fx.fringe.a", label: "强度", type: "range", min: 0, max: 1, step: 0.05, sub: true },
  { k: "unit", label: "特效像素倍数", type: "range", min: 1, max: 4, step: 1, note: "扫描线、颗粒、线宽一起放大（大图用）" },
];

// 路径读写；layout. 开头的读写当前尺寸的版式
function get(k) {
  if (k.startsWith("layout.")) return resolve(settings, preset()).layout[k.slice(7)];
  return k.split(".").reduce((o, p) => o?.[p], settings);
}
function set(k, v) {
  if (k.startsWith("layout.")) {
    settings.layouts ??= {};
    settings.layouts[presetId] = { ...(settings.layouts[presetId] || {}), [k.slice(7)]: v };
    return;
  }
  const path = k.split(".");
  let o = settings;
  for (const p of path.slice(0, -1)) o = o[p] ??= {};
  o[path.at(-1)] = v;
}
const fmt = (c, v) => (c.pct ? `${Math.round(v * 100)}%` : `${Math.round(v * 1000) / 1000}${c.unit || ""}`);

// ---------- 界面 ----------
const app = document.getElementById("app");
app.innerHTML = `
  <aside class="side">
    <h1>仙儿 · Steam 宣传图</h1>
    <a class="back" href="./index.html">← 回首页</a>　<a class="back" href="./store.html#upload" target="_blank" rel="noopener">商店预览 ↗</a>
    <details class="section" open><summary>尺寸</summary>
    <div class="presets">${PRESETS.map((p) => `${p.group ? `<div class="pgroup">${p.group}</div>` : ""}<button data-preset="${p.id}">${p.label}<span>${p.w}×${p.h}</span></button>`).join("")}</div></details>
    <details class="section" open><summary>方案预设</summary><p class="hint">每个尺寸独立保存方案；点击复制可创建独立副本。</p><div class="slot-buttons"></div>
      <label class="row"><span>同步范围</span><select data-sync-scope><option value="all">所有尺寸</option><option value="orientation">相同横竖构图（不含正方形）</option></select></label>
      <button type="button" data-sync-schemes>同步当前方案</button><p class="hint">同步会覆盖目标尺寸的所有方案，包括复制方案；画布尺寸不变。</p>
    </details>
    <div class="controls">${CONTROLS.map((c) => {
      if (c.sec) {
        if (c.sec === "文字显示") return '<details class="section" open><summary>文字设置</summary><details class="subsection" open><summary>文字显示</summary>';
        if (["主标题", "主标题 2", "副标题"].includes(c.sec)) return `</details><details class="subsection" open><summary>${c.sec}</summary>`;
        const close = c.sec === "边框与底色" ? "</details></details>" : "</details>";
        return `${close}<details class="section" open><summary>${c.sec}</summary>${c.sec === "背景图片" ? '<label class="upload">添加图片<input type="file" accept="image/*" multiple data-image></label><p class="hint" data-image-name>正在读取本地图片…</p><p class="hint">选择图片后，在画板空白处拖动，拖右下角缩放；拖动 ⠿ 调整图层顺序，列表越靠后越靠上。</p><div data-layers></div>' : ""}`;
      }
      const cls = `row${c.sub ? " sub" : ""}`;
      if (c.type === "check") return `<label class="${cls}"><input type="checkbox" data-k="${c.k}"> ${c.label}</label>`;
      if (c.type === "text") return `<label class="${cls}"><span>${c.label}</span><input type="text" data-k="${c.k}"></label>`;
      if (c.type === "select") return `<label class="${cls}"><span>${c.label}</span><select data-k="${c.k}">${Object.entries(c.options).map(([v, l]) => `<option value="${v}">${l}</option>`).join("")}</select></label>`;
      return `<label class="${cls}" ${c.note ? `title="${c.note}"` : ""}><span>${c.label}</span><input type="range" data-k="${c.k}" min="${c.min}" max="${c.max}" step="${c.step}"><b data-v="${c.k}"></b></label>`;
    }).join("")}</details></div>
    <details class="section" open><summary>导出</summary>
    <div class="actions">
      <button data-act="export">导出当前 PNG</button>
      <button data-act="export-all">导出全部尺寸</button>
      <button data-act="copy">复制设置</button>
      <button data-act="paste">粘贴设置</button>
      <button data-act="reset-layout">当前尺寸版式复原</button>
      <button data-act="reset">全部恢复默认</button>
    </div></details>
  </aside>
  <main class="view">
    <div class="info"><b data-info="title"></b><span data-info="size"></span><span data-info="note"></span>
      <button data-act="zoom"></button></div>
    <div class="history-bar" aria-label="编辑历史"><button data-act="undo" title="撤回" aria-label="撤回">↶</button><button data-act="redo" title="前进" aria-label="前进">↷</button></div>
    <div class="stagebox"><div class="frame"><canvas></canvas><div class="safe" hidden></div><div class="image-box" hidden><span>背景图片</span><button class="resize-image" aria-label="缩放图片" title="拖动缩放图片"></button></div><div class="title-box" data-part="title" hidden><span>主标题</span><button class="resize-title" aria-label="缩放主标题" title="拖动缩放主标题"></button></div><div class="title-box" data-part="title2" hidden><span>主标题 2</span><button class="resize-title" aria-label="缩放主标题 2" title="拖动缩放主标题 2"></button></div><div class="title-box" data-part="sub" hidden><span>副标题</span><button class="resize-title" aria-label="缩放副标题" title="拖动缩放副标题"></button></div></div></div>
  </main>`;

const $ = (s) => app.querySelector(s);
const view = $(".view");
const stagebox = $(".stagebox");
const frame = $(".frame");
const shown = frame.querySelector("canvas");
const safe = frame.querySelector(".safe");
const imageBox = frame.querySelector(".image-box");
const titleBoxes = frame.querySelectorAll(".title-box");

// 历史只在当前会话保留；图片保留对象引用，避免重复拷贝大图。
const histories = {};
let historyTimer;
let imageHistoryPending = false;
function snapshot(id) { return { settings: clone(byPreset[id]), image: backgroundImages[id] || null }; }
function history(id) {
  return histories[id] ||= { entries: [snapshot(id)], index: 0 };
}
function recordHistory(id = presetId) {
  const h = history(id);
  const next = snapshot(id), last = h.entries[h.index];
  if (JSON.stringify(next.settings) === JSON.stringify(last.settings) && next.image === last.image) return;
  h.entries.splice(h.index + 1);
  h.entries.push(next);
  if (h.entries.length > 100) h.entries.shift();
  h.index = h.entries.length - 1;
  if (id === presetId) syncHistory();
}
function flushHistory() {
  if (historyTimer) { clearTimeout(historyTimer); historyTimer = null; if (imageHistoryPending) { persistImage(presetId); imageHistoryPending = false; } recordHistory(); }
}
function syncHistory() {
  const h = history(presetId);
  $('[data-act="undo"]').disabled = h.index === 0;
  $('[data-act="redo"]').disabled = h.index === h.entries.length - 1;
}
function navigateHistory(step) {
  flushHistory();
  const h = history(presetId);
  const index = h.index + step;
  if (index < 0 || index >= h.entries.length) return;
  h.index = index;
  const entry = h.entries[index];
  settings = clone(entry.settings);
  byPreset[presetId] = settings;
  if (entry.image) backgroundImages[presetId] = entry.image;
  else delete backgroundImages[presetId];
  persistImage(presetId);
  $("[data-image]").value = "";
  syncImageName();
  changed();
}
function maxTextScale(part) {
  const p = preset();
  const bounds = titleBounds(p.w, p.h, resolve(settings, p))[part];
  const current = get(`layout.${part}Scale`);
  if (!bounds || !bounds.width || !bounds.height) return Math.max(3, current);
  return Math.max(3, current, Math.min(1000, current * Math.max(p.w / bounds.width, p.h / bounds.height)));
}
function syncControls() {
  for (const el of app.querySelectorAll("[data-k]")) {
    const v = get(el.dataset.k);
    if (el.dataset.k === "layout.titleScale") el.max = maxTextScale("title");
    if (el.dataset.k === "layout.title2Scale") el.max = maxTextScale("title2");
    if (el.dataset.k === "layout.subScale") el.max = maxTextScale("sub");
    if (el.type === "checkbox") el.checked = Boolean(v);
    else el.value = String(v ?? "");
    const c = CONTROLS.find((x) => x.k === el.dataset.k);
    const out = app.querySelector(`[data-v="${el.dataset.k}"]`);
    if (out) out.textContent = fmt(c, Number(v));
  }
  for (const b of app.querySelectorAll("[data-preset]")) b.classList.toggle("on", b.dataset.preset === presetId);
  syncSlots();
  const p = preset();
  $('[data-info="title"]').textContent = p.label;
  $('[data-info="size"]').textContent = `${p.w} × ${p.h}`;
  $('[data-info="note"]').textContent = p.note;
  $('[data-act="zoom"]').textContent = zoom === "fit" ? "看原尺寸 1:1" : "缩放到窗口";
  syncHistory();
}

function slotList(id = presetId) {
  return [{ id: "1", name: "方案 1" }, { id: "2", name: "方案 2" }, { id: "3", name: "方案 3" }, ...(Array.isArray(slotCopies[id]) ? slotCopies[id] : [])]
    .map(slot => ({ ...slot, name: slotNames[id]?.[slot.id] || slot.name }));
}
function syncSlots() {
  const container = $(".slot-buttons"), list = slotList();
  const signature = JSON.stringify([presetId, list]);
  if (container.dataset.signature !== signature) {
    container.replaceChildren();
    for (const slot of list) {
      const row = document.createElement("div"), select = document.createElement("button"), rename = document.createElement("button"), copy = document.createElement("button");
      row.className = "slot-row";
      select.type = rename.type = copy.type = "button";
      select.dataset.slot = slot.id; select.textContent = slot.name;
      rename.dataset.renameSlot = slot.id; rename.textContent = "改名"; rename.setAttribute("aria-label", `修改${slot.name}的名称`);
      copy.dataset.copySlot = slot.id; copy.textContent = "复制"; copy.setAttribute("aria-label", `复制${slot.name}`);
      row.append(select, rename, copy); container.append(row);
    }
    container.dataset.signature = signature;
  }
  for (const button of container.querySelectorAll("[data-slot]")) button.classList.toggle("on", button.dataset.slot === String(activeSlots[presetId] || 1));
  for (const button of container.querySelectorAll("button")) button.disabled = slotBusy;
}

let pending = 0;
function render() {
  cancelAnimationFrame(pending);
  pending = requestAnimationFrame(() => {
    const p = preset();
    const img = compose(settings, p, layers(p.id));
    shown.width = p.w;
    shown.height = p.h;
    shown.getContext("2d").drawImage(img, 0, 0);
    layoutPreview();
  });
}

function layoutPreview() {
  const p = preset();
  const box = stagebox.getBoundingClientRect();
  const s = zoom === "fit" ? Math.min(1, (box.width - 40) / p.w, (box.height - 40) / p.h) : 1;
  frame.style.width = `${p.w * s}px`;
  frame.style.height = `${p.h * s}px`;
  stagebox.classList.toggle("actual", zoom !== "fit");
  const layer = layers().find((item) => item.id === selectedImages[presetId]);
  imageBox.hidden = !layer?.visible;
  if (!imageBox.hidden) {
    const factor = Math.max(p.w / layer.image.width, p.h / layer.image.height) * layer.scale;
    const width = layer.image.width * factor, height = layer.image.height * factor;
    const left = Math.max(0, p.w / 2 + layer.x * p.w - width / 2), top = Math.max(0, p.h / 2 + layer.y * p.h - height / 2);
    const right = Math.min(p.w, p.w / 2 + layer.x * p.w + width / 2), bottom = Math.min(p.h, p.h / 2 + layer.y * p.h + height / 2);
    imageBox.hidden = right <= left || bottom <= top;
    Object.assign(imageBox.style, { left: `${left / p.w * 100}%`, top: `${top / p.h * 100}%`, width: `${Math.max(0, right - left) / p.w * 100}%`, height: `${Math.max(0, bottom - top) / p.h * 100}%` });
  }
  const resolved = resolve(settings, p);
  const bounds = titleBounds(p.w, p.h, resolved);
  for (const box of titleBoxes) {
    const b = bounds[box.dataset.part];
    box.hidden = !resolved.showText || !b;
    if (!box.hidden) Object.assign(box.style, { left: `${b.x / p.w * 100}%`, top: `${b.y / p.h * 100}%`, width: `${b.width / p.w * 100}%`, height: `${b.height / p.h * 100}%` });
  }
  safe.hidden = !p.safe;
  if (p.safe) {
    Object.assign(safe.style, { width: `${(p.safe[0] / p.w) * 100}%`, height: `${(p.safe[1] / p.h) * 100}%` });
  }
}

function save() {
  byPreset[presetId] = settings;
  localStorage.setItem(KEY, JSON.stringify({ version: 2, byPreset }));
  localStorage.setItem(`${KEY}.preset`, presetId);
}

function changed() {
  save();
  syncControls();
  render();
}

function download(canvas, name) {
  return new Promise((done) => {
    canvas.toBlob((blob) => {
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = name;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
      done();
    }, "image/png");
  });
}
const fileName = (p) => `xianer-steam-${p.id}-${p.w}x${p.h}.png`;

app.addEventListener("input", (e) => {
  const el = e.target;
  const k = el.dataset.k;
  if (!k) return;
  const c = CONTROLS.find((x) => x.k === k);
  if (imageHistoryPending) flushHistory();
  history(presetId);
  clearTimeout(historyTimer);
  set(k, c.type === "check" ? el.checked : c.type === "range" ? Number(el.value) : el.value);
  changed();
  historyTimer = setTimeout(() => { historyTimer = null; recordHistory(); }, c.type === "text" ? 700 : c.type === "range" ? 300 : 0);
});

app.addEventListener("change", (e) => { if (e.target.dataset.k) flushHistory(); });

app.addEventListener("click", async (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  if (b.dataset.renameSlot) {
    if (slotBusy) return;
    const list = slotList(), slot = list.find(item => item.id === b.dataset.renameSlot);
    if (!slot) return;
    const input = prompt("请输入方案名称（最多 40 个字）：", slot.name);
    if (input === null) return;
    const name = input.trim();
    if (!name || name.length > 40) { alert("请输入 1 到 40 个字的方案名称。"); return; }
    if (list.some(item => item.id !== slot.id && item.name === name)) { alert("当前尺寸已有同名方案，请使用其他名称。"); return; }
    try {
      const updated = { ...slotNames, [presetId]: { ...(slotNames[presetId] || {}), [slot.id]: name } };
      localStorage.setItem(SLOT_NAMES_KEY, JSON.stringify(updated));
      slotNames = updated; syncSlots();
    } catch (error) { console.error("方案改名失败", error); alert("方案名称保存失败，请检查浏览器存储。"); }
    return;
  }
  if (b.hasAttribute("data-sync-schemes")) {
    if (slotBusy) return;
    if (imageLoading) { alert("图片正在加载，请稍后再同步。"); return; }
    const orientation = p => p.w === p.h ? "square" : p.w > p.h ? "horizontal" : "vertical";
    const scope = $("[data-sync-scope]").value, source = preset();
    if (scope === "orientation" && orientation(source) === "square") {
      alert("正方形尺寸不参与横竖构图同步，请选择所有尺寸，或切换到横版、竖版尺寸。"); return;
    }
    const targets = PRESETS.filter(p => scope === "all" || orientation(p) === orientation(source));
    const sourceSlot = String(activeSlots[presetId] || 1);
    const targetCount = targets.reduce((count, p) => count + slotList(p.id).length - (p.id === presetId ? 1 : 0), 0);
    if (!targetCount) { alert("没有可同步的其他方案。"); return; }
    const names = targets.map(p => p.label).join("、");
    if (!confirm(`将当前方案的文字、边框、效果和图片覆盖到以下尺寸的全部其他方案（共 ${targetCount} 个）：\n${names}\n\n包括方案 1、2、3 和复制方案；当前方案及画布尺寸不变。确定同步吗？`)) return;
    flushHistory(); slotBusy = true; syncControls(); app.inert = true;
    const oldStorage = localStorage.getItem(KEY);
    try {
      if (!imageDb) throw new Error("本地图片存储不可用");
      await imageWrites;
      if (imageStorageError) throw new Error("此前的图片保存失败，请检查浏览器存储");
      const sourceSettings = clone(settings);
      const sourceLayout = clone(resolve(settings, source).layout);
      const sourceLayers = layers().map(({ image, ...layer }) => ({ ...layer }));
      const nextByPreset = { ...byPreset };
      const writes = [];
      for (const target of targets) {
        const targetSettings = clone(sourceSettings);
        targetSettings.layouts = { [target.id]: clone(sourceLayout) };
        for (const slot of slotList(target.id)) {
          if (target.id === presetId && slot.id === sourceSlot) continue;
          writes.push([`slot:${target.id}:${slot.id}`, { settings: clone(targetSettings), layers: sourceLayers }]);
        }
        if (target.id !== presetId) {
          nextByPreset[target.id] = targetSettings;
          writes.push([target.id, sourceLayers]);
        }
      }
      localStorage.setItem(KEY, JSON.stringify({ version: 2, byPreset: nextByPreset }));
      try {
        await new Promise((resolveWrite, reject) => {
          const tx = imageDb.transaction("images", "readwrite"), store = tx.objectStore("images");
          for (const [id, data] of writes) store.put(data, id);
          tx.oncomplete = resolveWrite;
          tx.onerror = () => reject(tx.error);
          tx.onabort = () => reject(tx.error || new Error("同步中断"));
        });
      } catch (error) {
        if (oldStorage === null) localStorage.removeItem(KEY); else localStorage.setItem(KEY, oldStorage);
        throw error;
      }
      byPreset = nextByPreset;
      for (const target of targets) if (target.id !== presetId) {
        backgroundImages[target.id] = layers(presetId).map(layer => ({ ...layer }));
        delete selectedImages[target.id]; delete histories[target.id];
      }
      alert(`已同步到 ${targetCount} 个方案。`);
    } catch (error) { console.error("同步方案失败", error); alert("同步失败，请检查浏览器存储空间及图片保存状态后重试。"); }
    finally { app.inert = false; slotBusy = false; syncControls(); }
    return;
  }
  if (b.dataset.copySlot) {
    if (slotBusy) return;
    if (imageLoading) { alert("图片正在加载，请稍后再复制方案。"); return; }
    flushHistory();
    slotBusy = true; syncControls(); app.inert = true;
    try {
      if (!imageDb) throw new Error("本地存储不可用");
      await imageWrites;
      const id = presetId, sourceId = b.dataset.copySlot;
      const source = slotList(id).find((slot) => slot.id === sourceId);
      if (!source) throw new Error("找不到原方案");
      let data;
      if (sourceId === String(activeSlots[id] || 1)) {
        data = { settings: clone(settings), layers: layers(id).map(({ image, ...layer }) => ({ ...layer })) };
      } else {
        data = await imageTransaction("readonly", (store) => store.get(`slot:${id}:${sourceId}`));
        if (!data) data = { settings: normalize({ ...clone(DEFAULTS), ...preset().force }), layers: [] };
      }
      const newId = `copy-${crypto.randomUUID()}`;
      const existingNames = new Set(slotList(id).map((slot) => slot.name));
      const base = `${source.name} 复制版`;
      let name = base, n = 2;
      while (existingNames.has(name)) name = `${base} ${n++}`;
      await imageTransaction("readwrite", (store) => store.put(data, `slot:${id}:${newId}`));
      const updatedCopies = { ...slotCopies, [id]: [...(slotCopies[id] || []), { id: newId, name }] };
      localStorage.setItem(COPIES_KEY, JSON.stringify(updatedCopies));
      slotCopies = updatedCopies;
    } catch (error) { console.error("复制方案失败", error); alert("复制失败，请检查浏览器存储空间后重试。原方案未改变。"); }
    finally { app.inert = false; slotBusy = false; syncControls(); }
    return;
  }
  if (b.dataset.slot) {
    const next = b.dataset.slot, current = String(activeSlots[presetId] || 1);
    if (next === current || slotBusy) return;
    if (imageLoading) { alert("图片正在加载，请稍后再切换方案。"); return; }
    flushHistory();
    slotBusy = true; syncControls(); app.inert = true;
    try {
      if (!imageDb) throw new Error("本地存储不可用");
      await imageWrites;
      const id = presetId;
      const slotKey = (n) => `slot:${id}:${n}`;
      const saved = { settings: clone(settings), layers: layers(id).map(({ image, ...layer }) => layer) };
      await imageTransaction("readwrite", (store) => store.put(saved, slotKey(current)));
      const nextData = await imageTransaction("readonly", (store) => store.get(slotKey(next)));
      const nextLayers = await Promise.all((nextData?.layers || []).map(async (layer) => ({ ...layer, image: await decodeImage(layer.blob) })));
      settings = nextData ? normalize(nextData.settings) : normalize({ ...clone(DEFAULTS), ...preset().force });
      byPreset[id] = settings;
      backgroundImages[id] = nextLayers;
      delete selectedImages[id]; delete histories[id];
      activeSlots[id] = next;
      localStorage.setItem(SLOT_KEY, JSON.stringify(activeSlots));
      persistImage(id); $("[data-image]").value = ""; syncImageName(); changed();
    } catch (error) { console.error("切换方案失败", error); alert("方案保存或读取失败，请检查浏览器存储空间后重试。"); }
    finally { app.inert = false; slotBusy = false; syncControls(); }
    return;
  }
  if (b.dataset.preset) {
    if (slotBusy) return;
    flushHistory();
    presetId = b.dataset.preset;
    settings = byPreset[presetId];
    $("[data-image]").value = "";
    syncImageName();
    changed();
    return;
  }
  const act = b.dataset.act;
  if (act === "undo" || act === "redo") {
    navigateHistory(act === "undo" ? -1 : 1);
  } else if (act === "zoom") {
    zoom = zoom === "fit" ? 1 : "fit";
    syncControls();
    layoutPreview();
  } else if (act === "export") {
    await download(compose(settings, preset(), layers()), fileName(preset()));
  } else if (act === "export-all") {
    // 浏览器第一次会问“是否允许下载多个文件”，选允许
    for (const p of PRESETS) {
      await download(compose(byPreset[p.id], p, layers(p.id)), fileName(p));
      await new Promise((r) => setTimeout(r, 250));
    }
  } else if (act === "copy") {
    await navigator.clipboard.writeText(JSON.stringify(settings, null, 2));
    flash(b, "已复制");
  } else if (act === "paste") {
    try {
      const v = JSON.parse(await navigator.clipboard.readText());
      flushHistory(); history(presetId);
      settings = { ...clone(DEFAULTS), ...v, fx: { ...clone(DEFAULTS.fx), ...(v.fx || {}) } };
      changed(); recordHistory();
      flash(b, "已读入");
    } catch {
      flash(b, "剪贴板里不是设置");
    }
  } else if (act === "reset-layout") {
    flushHistory(); history(presetId);
    if (settings.layouts) delete settings.layouts[presetId];
    changed(); recordHistory();
  } else if (act === "reset") {
    if (!confirm("所有尺寸的设置都恢复默认？")) return;
    flushHistory();
    for (const p of PRESETS) history(p.id);
    byPreset = Object.fromEntries(PRESETS.map((p) => [p.id, normalize({ ...clone(DEFAULTS), ...p.force })]));
    settings = byPreset[presetId];
    for (const id of Object.keys(backgroundImages)) { delete backgroundImages[id]; persistImage(id); }
    $("[data-image]").value = ""; syncImageName();
    changed();
    for (const p of PRESETS) recordHistory(p.id);
  }
});


function syncImageName() {
  $("[data-image-name]").textContent = imageStorageError ? "图片本地保存或读取失败，请检查浏览器存储空间和权限。" : "可多选或拖入图片；图片保存在此浏览器。";
  const container = $("[data-layers]");
  container.replaceChildren();
  const list = layers();
  if (!list.some((item) => item.id === selectedImages[presetId])) selectedImages[presetId] = list.at(-1)?.id;
  for (const item of list) {
    const section = document.createElement("details");
    section.className = "image-layer";
    section.open = item.id === selectedImages[presetId];
    section.innerHTML = '<summary><span class="layer-grip" draggable="true" title="拖动调整图层顺序" aria-label="拖动调整图层顺序">⠿</span><span class="layer-name"></span><button type="button" class="eye" aria-label="切换图片显示" title="切换显示"><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12Z" fill="none" stroke="currentColor" stroke-width="1.6"/><circle cx="12" cy="12" r="3" fill="none" stroke="currentColor" stroke-width="1.6"/><path class="eye-slash" d="M4 4l16 16" stroke="currentColor" stroke-width="2"/></svg></button></summary><div class="layer-controls"></div><label class="mirror-row"><input type="checkbox"> 左右镜像</label><button type="button" class="remove-layer">移除图片</button>';
    section.querySelector(".layer-name").textContent = item.name;
    const eye = section.querySelector(".eye");
    eye.setAttribute("aria-label", item.visible ? "隐藏图片" : "显示图片");
    eye.title = item.visible ? "隐藏图片" : "显示图片";
    eye.querySelector(".eye-slash").style.display = item.visible ? "none" : "";
    eye.addEventListener("click", (e) => { e.preventDefault(); e.stopPropagation(); flushHistory(); history(presetId); updateLayer(item.id, { visible: !item.visible }); persistImage(presetId); recordHistory(); syncImageName(); render(); });
    section.querySelector("summary").addEventListener("click", () => { selectedImages[presetId] = item.id; render(); });
    const mirror = section.querySelector(".mirror-row input");
    mirror.checked = Boolean(item.mirror);
    mirror.addEventListener("change", () => { flushHistory(); history(presetId); updateLayer(item.id, { mirror: mirror.checked }); selectedImages[presetId] = item.id; persistImage(presetId); recordHistory(); render(); });
    const glowLabel = document.createElement("label");
    glowLabel.className = "mirror-row";
    const glowToggle = document.createElement("input");
    glowToggle.type = "checkbox";
    glowToggle.checked = Boolean(item.glowOn);
    glowLabel.append(glowToggle, document.createTextNode(" 图片泛光"));
    section.querySelector(".layer-controls").before(glowLabel);
    glowToggle.addEventListener("change", () => { flushHistory(); history(presetId); updateLayer(item.id, { glowOn: glowToggle.checked }); selectedImages[presetId] = item.id; persistImage(presetId); recordHistory(); render(); });
    const grip = section.querySelector(".layer-grip");
    grip.addEventListener("click", (e) => e.stopPropagation());
    grip.addEventListener("dragstart", (e) => { e.stopPropagation(); e.dataTransfer.setData("application/x-xianer-layer", item.id); e.dataTransfer.effectAllowed = "move"; section.classList.add("reordering"); });
    grip.addEventListener("dragend", () => section.classList.remove("reordering"));
    section.addEventListener("dragover", (e) => { if (e.dataTransfer.types.includes("application/x-xianer-layer")) { e.preventDefault(); e.dataTransfer.dropEffect = "move"; } });
    section.addEventListener("drop", (e) => {
      const fromId = e.dataTransfer.getData("application/x-xianer-layer");
      if (!fromId || fromId === item.id) return;
      e.preventDefault(); e.stopPropagation(); flushHistory(); history(presetId);
      const updated = [...layers()]; const from = updated.findIndex((layer) => layer.id === fromId);
      if (from < 0) return;
      const [moved] = updated.splice(from, 1); const target = updated.findIndex((layer) => layer.id === item.id);
      const after = e.clientY > section.getBoundingClientRect().top + section.offsetHeight / 2;
      updated.splice(target + (after ? 1 : 0), 0, moved); backgroundImages[presetId] = updated;
      selectedImages[presetId] = fromId; persistImage(presetId); recordHistory(); syncImageName(); render();
    });
    section.querySelector(".remove-layer").addEventListener("click", () => { flushHistory(); history(presetId); backgroundImages[presetId] = layers().filter((layer) => layer.id !== item.id); persistImage(presetId); recordHistory(); syncImageName(); render(); });
    const controls = section.querySelector(".layer-controls");
    for (const [key, label, min, max, step, fallback, unit] of [["opacity", "不透明度", 0, 1, 0.01, 1, "%"], ["glowStrength", "泛光强度", 0, 1, 0.05, 0.55, "%"], ["glowRadius", "泛光范围", 0, 80, 1, 12, "px"]]) {
      const row = document.createElement("label"); row.className = "row";
      row.innerHTML = `<span>${label}</span><input type="range" min="${min}" max="${max}" step="${step}"><b></b>`;
      const input = row.querySelector("input"), output = row.querySelector("b");
      const formatValue = (value) => unit === "%" ? `${Math.round(value * 100)}%` : `${value}px`;
      input.value = item[key] ?? fallback; output.textContent = formatValue(Number(input.value));
      input.addEventListener("input", () => { history(presetId); clearTimeout(historyTimer); selectedImages[presetId] = item.id; updateLayer(item.id, { [key]: Number(input.value) }); output.textContent = formatValue(Number(input.value)); render(); imageHistoryPending = true; historyTimer = setTimeout(() => { historyTimer = null; imageHistoryPending = false; persistImage(presetId); recordHistory(); }, 300); });
      input.addEventListener("change", () => { flushHistory(); persistImage(presetId); });
      controls.append(row);
    }
    container.append(section);
  }
}
function updateLayer(id, values, presetKey = presetId) {
  backgroundImages[presetKey] = layers(presetKey).map((layer) => layer.id === id ? { ...layer, ...values } : layer);
}

async function loadImage(file, targetId = presetId) {
  if (!file || !file.type.startsWith("image/")) { alert("请选择图片文件。"); return; }
  try {
    const img = await decodeImage(file);
    if (targetId === presetId) flushHistory();
    history(targetId);
    const layer = { id: crypto.randomUUID(), image: img, name: file.name, blob: file, visible: true, opacity: 1, scale: 1, x: 0, y: 0 };
    backgroundImages[targetId] = [...layers(targetId), layer];
    selectedImages[targetId] = layer.id;
    persistImage(targetId);
    recordHistory(targetId);
    if (targetId === presetId) { syncImageName(); render(); }
  } catch { alert("图片无法读取，请尝试其他图片。"); }
}
async function loadImages(files) { const targetId = presetId; imageLoading = true; try { for (const file of files) await loadImage(file, targetId); } finally { imageLoading = false; } }
$("[data-image]").addEventListener("change", (e) => { const files = [...e.target.files]; e.target.value = ""; loadImages(files); });
for (const name of ["dragenter", "dragover"]) stagebox.addEventListener(name, (e) => { e.preventDefault(); stagebox.classList.add("dragover"); });
for (const name of ["dragleave", "drop"]) stagebox.addEventListener(name, (e) => { e.preventDefault(); stagebox.classList.remove("dragover"); });
stagebox.addEventListener("drop", (e) => loadImages([...e.dataTransfer.files]));
let imageIdleTimer, lastImagePointerX, lastImagePointerY;
frame.addEventListener("pointermove", (e) => {
  if (e.clientX === lastImagePointerX && e.clientY === lastImagePointerY) return;
  lastImagePointerX = e.clientX; lastImagePointerY = e.clientY;
  imageBox.classList.add("is-active");
  clearTimeout(imageIdleTimer);
  imageIdleTimer = setTimeout(() => imageBox.classList.remove("is-active"), 1200);
});
frame.addEventListener("pointerleave", () => { clearTimeout(imageIdleTimer); imageBox.classList.remove("is-active"); lastImagePointerX = lastImagePointerY = undefined; });
imageBox.querySelector(".resize-image").addEventListener("pointerdown", (e) => {
  const layer = layers().find((item) => item.id === selectedImages[presetId]);
  if (!layer?.visible || e.button !== 0) return;
  e.preventDefault(); e.stopPropagation(); e.currentTarget.blur();
  flushHistory(); history(presetId);
  const id = presetId, rect = frame.getBoundingClientRect();
  const cx = rect.left + rect.width * (0.5 + layer.x), cy = rect.top + rect.height * (0.5 + layer.y);
  const startDistance = Math.max(1, Math.hypot(e.clientX - cx, e.clientY - cy));
  const handle = e.currentTarget;
  handle.setPointerCapture(e.pointerId); imageBox.classList.add("is-manipulating");
  const move = (event) => {
    if (presetId !== id) return;
    const distance = Math.hypot(event.clientX - cx, event.clientY - cy);
    updateLayer(layer.id, { scale: Math.max(0.05, Math.min(20, layer.scale * distance / startDistance)) }, id);
    render();
  };
  const end = () => {
    persistImage(id); recordHistory(id); imageBox.classList.remove("is-manipulating");
    handle.removeEventListener("pointermove", move); handle.removeEventListener("pointerup", end); handle.removeEventListener("pointercancel", end); handle.removeEventListener("lostpointercapture", end);
  };
  handle.addEventListener("pointermove", move); handle.addEventListener("pointerup", end); handle.addEventListener("pointercancel", end); handle.addEventListener("lostpointercapture", end);
});
// 拖动画布上没有被文字占用的区域，移动当前尺寸的背景图。
shown.addEventListener("pointerdown", (e) => {
  const layer = layers().find((item) => item.id === selectedImages[presetId]);
  if (!layer || !layer.visible || e.button !== 0) return;
  e.preventDefault();
  flushHistory(); history(presetId);
  const id = presetId, rect = frame.getBoundingClientRect();
  const startX = e.clientX, startY = e.clientY;
  const x = layer.x, y = layer.y;
  shown.setPointerCapture(e.pointerId);
  shown.classList.add("moving-image");
  imageBox.classList.add("is-manipulating");
  const move = (event) => {
    if (presetId !== id) return;
    updateLayer(layer.id, { x: Math.max(-2, Math.min(2, x + (event.clientX - startX) / rect.width)), y: Math.max(-2, Math.min(2, y + (event.clientY - startY) / rect.height)) }, id);
    render();
  };
  const end = () => {
    persistImage(id); recordHistory(id); if (id === presetId) syncImageName(); shown.classList.remove("moving-image"); imageBox.classList.remove("is-manipulating");
    shown.removeEventListener("pointermove", move);
    shown.removeEventListener("pointerup", end);
    shown.removeEventListener("pointercancel", end);
    shown.removeEventListener("lostpointercapture", end);
  };
  shown.addEventListener("pointermove", move);
  shown.addEventListener("pointerup", end);
  shown.addEventListener("pointercancel", end);
  shown.addEventListener("lostpointercapture", end);
});
for (const box of titleBoxes) {
  let idleTimer, lastX, lastY;
  box.addEventListener("pointermove", (event) => {
    if (event.clientX === lastX && event.clientY === lastY) return;
    lastX = event.clientX; lastY = event.clientY;
    box.classList.add("is-active");
    clearTimeout(idleTimer);
    idleTimer = setTimeout(() => box.classList.remove("is-active"), 1200);
  });
  box.addEventListener("pointerleave", () => {
    clearTimeout(idleTimer);
    box.classList.remove("is-active");
    lastX = lastY = undefined;
  });
}
for (const titleBox of titleBoxes) titleBox.addEventListener("pointerdown", (e) => {
  e.preventDefault();
  flushHistory();
  history(presetId);
  const resizing = e.target.closest(".resize-title");
  if (document.activeElement === resizing) resizing.blur();
  const part = titleBox.dataset.part;
  const rect = frame.getBoundingClientRect();
  const boxRect = titleBox.getBoundingClientRect();
  const startX = e.clientX, startY = e.clientY;
  const xKey = `layout.${part}X`, yKey = `layout.${part}Y`, scaleKey = `layout.${part}Scale`;
  const x = get(xKey), y = get(yKey), scale = get(scaleKey);
  const centerX = boxRect.left + boxRect.width / 2;
  const centerY = boxRect.top + boxRect.height / 2;
  const distance = Math.max(1, Math.hypot(startX - centerX, startY - centerY));
  titleBox.classList.add("is-manipulating");
  titleBox.setPointerCapture(e.pointerId);
  const move = (event) => {
    if (resizing) set(scaleKey, Math.max(0.2, Math.min(maxTextScale(part), scale * Math.hypot(event.clientX - centerX, event.clientY - centerY) / distance)));
    else {
      set(xKey, Math.max(-1, Math.min(1, x + (event.clientX - startX) / rect.width)));
      set(yKey, Math.max(-1, Math.min(1, y + (event.clientY - startY) / rect.height)));
    }
    changed();
  };
  const end = () => { recordHistory(); titleBox.classList.remove("is-manipulating"); titleBox.removeEventListener("pointermove", move); titleBox.removeEventListener("pointerup", end); titleBox.removeEventListener("pointercancel", end); titleBox.removeEventListener("lostpointercapture", end); };
  titleBox.addEventListener("pointermove", move);
  titleBox.addEventListener("pointerup", end);
  titleBox.addEventListener("pointercancel", end);
  titleBox.addEventListener("lostpointercapture", end);
});

function flash(btn, text) {
  const old = btn.textContent;
  btn.textContent = text;
  setTimeout(() => (btn.textContent = old), 1200);
}

window.addEventListener("keydown", (e) => {
  if (!(e.metaKey || e.ctrlKey) || e.altKey || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
  const key = e.key.toLowerCase();
  if (key === "z" || key === "y") {
    e.preventDefault();
    navigateHistory(key === "y" || e.shiftKey ? 1 : -1);
  }
});
window.addEventListener("resize", layoutPreview);
new ResizeObserver(layoutPreview).observe(view);

await Promise.all([
  document.fonts.load('12px "Fusion Pixel"', `仙儿${DEFAULTS.subtitle}`),
  document.fonts.load("32px VT323", DEFAULTS.subtitle),
]);
await restoreImages();
syncImageName();
syncControls();
render();

// 调试用：在控制台里 __steam.compose(...) 直接出图
window.__steam = { compose, PRESETS, LAYOUT, get settings() { return settings; } };
