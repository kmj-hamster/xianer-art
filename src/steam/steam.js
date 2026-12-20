// Steam 宣传图工作台：左边选尺寸、调文字、边框、特效，右边预览；导出的 PNG 就是预览这张图（compose.js 画的）。
// 设置存在本浏览器（localStorage）；“复制设置”得到一段 JSON，可以发回给程序或者贴到别的电脑上（“粘贴设置”）。
// 版式（标题大小、位置、边框内缩）每种尺寸各存一份，其余设置所有尺寸共用。
import "../styles/tokens.css";
import "./steam.css";
import { PRESETS } from "./presets.js";
import { BACKGROUNDS, COLORS, DEFAULTS, LAYOUT, compose, resolve } from "./compose.js";
import { STYLES } from "./borders.js";

const KEY = "xianer-art.steam.v1";
const clone = (o) => JSON.parse(JSON.stringify(o));

function load() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || "null");
    if (saved && typeof saved === "object") return { ...clone(DEFAULTS), ...saved, fx: { ...clone(DEFAULTS.fx), ...(saved.fx || {}) } };
  } catch {
    // 忽略
  }
  return clone(DEFAULTS);
}

let settings = load();
let presetId = localStorage.getItem(`${KEY}.preset`) || PRESETS[0].id;
let zoom = "fit"; // fit 缩放到窗口 | 1 原尺寸
const preset = () => PRESETS.find((p) => p.id === presetId) || PRESETS[0];

// ---------- 控件表：k 是设置里的路径；layout. 开头的存进当前尺寸的版式 ----------
const colorOptions = Object.fromEntries(Object.keys(COLORS).map((k) => [k, k]));
const CONTROLS = [
  { sec: "文字" },
  { k: "showText", label: "显示文字", type: "check" },
  { k: "title", label: "主标题", type: "text" },
  { k: "subtitle", label: "副标题", type: "text" },
  { k: "titleFill", label: "主标题填充", type: "select", options: { solid: "实心", dots: "网点", outline: "空心描边", dither: "抖动（上亮下暗）" } },
  { k: "titleColor", label: "主标题颜色", type: "select", options: colorOptions },
  { k: "subColor", label: "副标题颜色", type: "select", options: colorOptions },
  { k: "subFont", label: "副标题字体", type: "select", options: { pixel: "像素字（同主标题）", vt323: "VT323（游戏数字字体）" } },
  { k: "titleSpacing", label: "主标题字距", type: "range", min: 0, max: 8, step: 1 },
  { k: "subSpacing", label: "副标题字距", type: "range", min: 0, max: 6, step: 1 },
  { sec: "版式（只改当前尺寸）" },
  { k: "layout.titleH", label: "主标题高度", type: "range", min: 0.1, max: 0.9, step: 0.01, pct: true },
  { k: "layout.maxW", label: "主标题最宽", type: "range", min: 0.2, max: 1, step: 0.01, pct: true },
  { k: "layout.subRatio", label: "副标题大小", type: "range", min: 0.1, max: 0.6, step: 0.01, pct: true },
  { k: "layout.gap", label: "主副间距", type: "range", min: 0, max: 6, step: 0.1 },
  { k: "layout.offsetY", label: "上下偏移", type: "range", min: -0.4, max: 0.4, step: 0.01, pct: true },
  { k: "layout.inset", label: "边框内缩", type: "range", min: 0, max: 0.2, step: 0.005, pct: true },
  { sec: "边框与底色" },
  { k: "border", label: "边框样式", type: "select", options: Object.fromEntries(Object.entries(STYLES).map(([k, v]) => [k, v.label])) },
  { k: "borderColor", label: "边框颜色", type: "select", options: colorOptions },
  { k: "lineW", label: "线宽", type: "range", min: 1, max: 16, step: 1, unit: "px" },
  { k: "borderGap", label: "间距 / 点距", type: "range", min: 2, max: 30, step: 1, unit: "px" },
  { k: "bg", label: "底色", type: "select", options: { screen: `屏幕底 ${BACKGROUNDS.screen}`, paper: `阅读面 ${BACKGROUNDS.paper}`, black: "纯黑", transparent: "透明" } },
  { sec: "游戏特效" },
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
  if (preset().force && k in preset().force) return preset().force[k];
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
    <div class="sec">尺寸</div>
    <div class="presets">${PRESETS.map((p) => `${p.group ? `<div class="pgroup">${p.group}</div>` : ""}<button data-preset="${p.id}">${p.label}<span>${p.w}×${p.h}</span></button>`).join("")}</div>
    <div class="controls">${CONTROLS.map((c) => {
      if (c.sec) return `<div class="sec">${c.sec}</div>`;
      const cls = `row${c.sub ? " sub" : ""}`;
      if (c.type === "check") return `<label class="${cls}"><input type="checkbox" data-k="${c.k}"> ${c.label}</label>`;
      if (c.type === "text") return `<label class="${cls}"><span>${c.label}</span><input type="text" data-k="${c.k}"></label>`;
      if (c.type === "select") return `<label class="${cls}"><span>${c.label}</span><select data-k="${c.k}">${Object.entries(c.options).map(([v, l]) => `<option value="${v}">${l}</option>`).join("")}</select></label>`;
      return `<label class="${cls}" ${c.note ? `title="${c.note}"` : ""}><span>${c.label}</span><input type="range" data-k="${c.k}" min="${c.min}" max="${c.max}" step="${c.step}"><b data-v="${c.k}"></b></label>`;
    }).join("")}</div>
    <div class="sec">导出</div>
    <div class="actions">
      <button data-act="export">导出当前 PNG</button>
      <button data-act="export-all">导出全部尺寸</button>
      <button data-act="copy">复制设置</button>
      <button data-act="paste">粘贴设置</button>
      <button data-act="reset-layout">当前尺寸版式复原</button>
      <button data-act="reset">全部恢复默认</button>
    </div>
  </aside>
  <main class="view">
    <div class="info"><b data-info="title"></b><span data-info="size"></span><span data-info="note"></span>
      <button data-act="zoom"></button></div>
    <div class="stagebox"><div class="frame"><canvas></canvas><div class="safe" hidden></div></div></div>
  </main>`;

const $ = (s) => app.querySelector(s);
const view = $(".view");
const stagebox = $(".stagebox");
const frame = $(".frame");
const shown = frame.querySelector("canvas");
const safe = frame.querySelector(".safe");

function syncControls() {
  for (const el of app.querySelectorAll("[data-k]")) {
    const v = get(el.dataset.k);
    if (el.type === "checkbox") el.checked = Boolean(v);
    else el.value = String(v ?? "");
    const c = CONTROLS.find((x) => x.k === el.dataset.k);
    const out = app.querySelector(`[data-v="${el.dataset.k}"]`);
    if (out) out.textContent = fmt(c, Number(v));
    // 尺寸强制的设置：控件锁住
    const forced = preset().force && el.dataset.k in preset().force;
    el.disabled = Boolean(forced);
    el.closest("label").classList.toggle("forced", Boolean(forced));
  }
  for (const b of app.querySelectorAll("[data-preset]")) b.classList.toggle("on", b.dataset.preset === presetId);
  const p = preset();
  $('[data-info="title"]').textContent = p.label;
  $('[data-info="size"]').textContent = `${p.w} × ${p.h}`;
  $('[data-info="note"]').textContent = p.note + (p.force ? "（这一尺寸锁定了部分设置）" : "");
  $('[data-act="zoom"]').textContent = zoom === "fit" ? "看原尺寸 1:1" : "缩放到窗口";
}

let pending = 0;
function render() {
  cancelAnimationFrame(pending);
  pending = requestAnimationFrame(() => {
    const p = preset();
    const img = compose(settings, p);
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
  safe.hidden = !p.safe;
  if (p.safe) {
    Object.assign(safe.style, { width: `${(p.safe[0] / p.w) * 100}%`, height: `${(p.safe[1] / p.h) * 100}%` });
  }
}

function save() {
  localStorage.setItem(KEY, JSON.stringify(settings));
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
  set(k, c.type === "check" ? el.checked : c.type === "range" ? Number(el.value) : el.value);
  changed();
});

app.addEventListener("click", async (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  if (b.dataset.preset) {
    presetId = b.dataset.preset;
    changed();
    return;
  }
  const act = b.dataset.act;
  if (act === "zoom") {
    zoom = zoom === "fit" ? 1 : "fit";
    syncControls();
    layoutPreview();
  } else if (act === "export") {
    await download(compose(settings, preset()), fileName(preset()));
  } else if (act === "export-all") {
    // 浏览器第一次会问“是否允许下载多个文件”，选允许
    for (const p of PRESETS) {
      await download(compose(settings, p), fileName(p));
      await new Promise((r) => setTimeout(r, 250));
    }
  } else if (act === "copy") {
    await navigator.clipboard.writeText(JSON.stringify(settings, null, 2));
    flash(b, "已复制");
  } else if (act === "paste") {
    try {
      const v = JSON.parse(await navigator.clipboard.readText());
      settings = { ...clone(DEFAULTS), ...v, fx: { ...clone(DEFAULTS.fx), ...(v.fx || {}) } };
      changed();
      flash(b, "已读入");
    } catch {
      flash(b, "剪贴板里不是设置");
    }
  } else if (act === "reset-layout") {
    if (settings.layouts) delete settings.layouts[presetId];
    changed();
  } else if (act === "reset") {
    if (!confirm("所有尺寸的设置都恢复默认？")) return;
    settings = clone(DEFAULTS);
    changed();
  }
});

function flash(btn, text) {
  const old = btn.textContent;
  btn.textContent = text;
  setTimeout(() => (btn.textContent = old), 1200);
}

window.addEventListener("resize", layoutPreview);
new ResizeObserver(layoutPreview).observe(view);

await Promise.all([
  document.fonts.load('12px "Fusion Pixel"', `仙儿${DEFAULTS.subtitle}`),
  document.fonts.load("32px VT323", DEFAULTS.subtitle),
]);
syncControls();
render();

// 调试用：在控制台里 __steam.compose(...) 直接出图
window.__steam = { compose, PRESETS, LAYOUT, get settings() { return settings; } };
