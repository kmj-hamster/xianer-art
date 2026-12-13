// 质感台（从游戏的 src/dev/texture-panel.js 搬来）：试“复古质感”的各种画面效果，每项可单独开关、调强度，设置只存在本浏览器。
// A 组只改 CSS：整屏发糊、色差、重影、整屏泛光。B 组是叠在屏幕上的特效层：斑驳、偶发信号故障。C 组改弧面玻璃的强度。
// 全部叠在屏幕玻璃里（.crt-layer）。
// 抬黑位、柔边扫描线、动态颗粒、文字只留近光是游戏正式版的效果（crt.css、tokens.css），不在这里开关，
// 这里只叠加还在试的效果；试好了把“复制数值”的结果发回来，再写进游戏。
// hidden：不出按钮和面板，只把已存的设置用上（CG 联播页）。

import { CHROMA, SAMPLES, SOFTEN, WARP, setWarp } from "./crt-warp.js";

// 2026-11-24 起正式版自带质感，换新键，旧的测试设置不再读
const KEY = "xianer.dev-texture.v3";

// 正式版外框的线宽（ui.css 里 var(--frame-w, 3px) 的默认值）
export const FRAME_W = 3;

// 每项效果：on 开关，其余为滑杆或选项
export const EFFECTS = [
  { group: "A 调参", id: "blur", label: "整屏发糊",
    params: [{ k: "px", label: "半径", min: 0.1, max: 1.5, step: 0.05, def: 0.5, unit: "px" }] },
  { id: "fringe", label: "色差（左红右青）",
    params: [{ k: "px", label: "偏移", min: 0.5, max: 4, step: 0.5, def: 1, unit: "px" }, { k: "a", label: "强度", min: 0, max: 1, step: 0.05, def: 0.35 }] },
  { id: "ghost", label: "重影",
    params: [{ k: "px", label: "距离", min: 2, max: 16, step: 1, def: 6, unit: "px" }, { k: "a", label: "强度", min: 0, max: 0.5, step: 0.01, def: 0.12 }] },
  { id: "bloom", label: "整屏泛光",
    params: [{ k: "px", label: "半径", min: 2, max: 24, step: 1, def: 6, unit: "px" }, { k: "a", label: "强度", min: 0, max: 1, step: 0.05, def: 0.4 }] },
  { group: "B 叠加层", id: "mottle", label: "大块斑驳",
    params: [{ k: "a", label: "强度", min: 0, max: 1, step: 0.05, def: 0.18 }, { k: "mode", label: "方式", type: "select", def: "screen", options: { screen: "提亮暗部", multiply: "压暗亮部" } }, { k: "drift", label: "缓慢漂移", type: "check", def: true }] },
  { id: "glitch", label: "偶发信号故障", note: "录音框打开时不发生",
    params: [{ k: "every", label: "平均间隔", min: 5, max: 90, step: 1, def: 30, unit: "s" }, { k: "power", label: "强度", min: 0.5, max: 3, step: 0.25, def: 1 }] },
  // 正式版已有（ui/crt-warp.js 的 WARP、CHROMA）；勾上就用这里的数试，不勾用正式版的
  { group: "C 玻璃（正式版已开）", id: "warp", label: "玻璃弯曲：用下面的数试", note: "不勾 = 正式版数值",
    params: [{ k: "bend", label: "弯曲", min: 0, max: 0.03, step: 0.001, def: WARP }, { k: "chroma", label: "色散", min: 0, max: 0.5, step: 0.01, def: CHROMA }, { k: "soften", label: "柔化", min: 0, max: 1.5, step: 0.05, def: SOFTEN, unit: "px" }, { k: "samples", label: "取样次数", min: 1, max: 8, step: 1, def: SAMPLES }] },
];

export const READ_CLEAR_DEF = true;

export function defaultTexture() {
  const s = { readClear: READ_CLEAR_DEF };
  for (const e of EFFECTS) s[e.id] = { on: false, ...Object.fromEntries(e.params.map((p) => [p.k, p.def])) };
  return s;
}

export function loadTextureSettings(storage) {
  const s = defaultTexture();
  try {
    const saved = JSON.parse((storage ?? localStorage).getItem(KEY) || "{}");
    if (typeof saved.readClear === "boolean") s.readClear = saved.readClear;
    for (const e of EFFECTS) {
      const v = saved[e.id];
      if (!v || typeof v !== "object") continue;
      if (typeof v.on === "boolean") s[e.id].on = v.on;
      for (const p of e.params) if (typeof v[p.k] === typeof p.def) s[e.id][p.k] = v[p.k];
    }
  } catch {
    // 忽略
  }
  return s;
}

const BASE_FILTER = "brightness(calc(var(--game-brightness) * var(--visual-brightness, 1)))";
const r2 = (v) => Math.round(v * 100) / 100;

// .screen-content 上的滤镜链：色差、重影先做，再泛光，最后整体发糊
export function contentFilter(s) {
  const f = [BASE_FILTER];
  if (s.fringe.on) {
    f.push(`drop-shadow(${-s.fringe.px}px 0 0 rgba(255, 40, 90, ${r2(s.fringe.a)}))`);
    f.push(`drop-shadow(${s.fringe.px}px 0 0 rgba(90, 220, 255, ${r2(s.fringe.a * 0.6)}))`);
  }
  if (s.ghost.on) f.push(`drop-shadow(${s.ghost.px}px 0 0 rgba(255, 74, 61, ${r2(s.ghost.a)}))`);
  if (s.bloom.on) f.push(`drop-shadow(0 0 ${s.bloom.px}px rgba(255, 74, 61, ${r2(s.bloom.a)}))`);
  if (s.blur.on) f.push(`blur(${s.blur.px}px)`);
  return f.join(" ");
}

// 随设置生成的样式表
export function textureCss(s) {
  let css = "";
  const filter = contentFilter(s);
  if (filter !== BASE_FILTER) {
    css += `.screen-content { filter: ${filter}; }\n`;
    if (s.readClear) css += `.screen.reading-box .screen-content { filter: ${BASE_FILTER}; }\n`;
  }
  if (s.mottle.on) {
    css += `.tx-mottle { display: block; opacity: ${r2(s.mottle.a)}; mix-blend-mode: ${s.mottle.mode}; }\n`;
    if (!s.mottle.drift) css += `.tx-mottle > i { animation: none; }\n`;
  }
  return css;
}

// 固定样式：特效层的位置与叠放，默认都不显示
const STATIC_CSS = `
.tx-layer { display: none; overflow: hidden; }
.tx-mottle { z-index: 48; }
.tx-mottle > i { position: absolute; inset: -12%; background-size: 100% 100%; animation: tx-drift 40s ease-in-out infinite alternate; }
@keyframes tx-drift { from { transform: translate(-4%, -3%); } to { transform: translate(4%, 3%); } }
.tx-band { z-index: 53; display: block; inset: auto 0 auto 0; height: 0; opacity: 0;
  background: rgba(255, 110, 90, 0.1); -webkit-backdrop-filter: brightness(1.7); backdrop-filter: brightness(1.7); }
.screen.reading-box .tx-mottle {
  -webkit-mask: var(--read-mask) 0 0 / 100% 100% no-repeat; mask: var(--read-mask) 0 0 / 100% 100% no-repeat;
}
@media (prefers-reduced-motion: reduce) { .tx-mottle > i { animation: none; } }
.texture-console { left: auto; right: 8px; width: 340px; }
.texture-console .tx-sub { padding-left: 22px; }
.texture-console .tx-sub input[type="range"] { flex: 1; accent-color: #c0483c; }
.texture-console .tx-sub .tx-val { width: 44px; text-align: right; font-variant-numeric: tabular-nums; }
.texture-console .tx-sub .tx-name { width: 56px; }
`;

// 斑驳：小图随机灰度放大再模糊，得到大块的明暗起伏
function mottleUrl() {
  const small = document.createElement("canvas");
  small.width = 36;
  small.height = 20;
  const sctx = small.getContext("2d");
  const img = sctx.createImageData(36, 20);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = Math.random() ** 1.6 * 255;
    img.data[i] = v;
    img.data[i + 1] = v * 0.8;
    img.data[i + 2] = v * 0.75;
    img.data[i + 3] = 255;
  }
  sctx.putImageData(img, 0, 0);
  const c = document.createElement("canvas");
  c.width = 720;
  c.height = 400;
  const ctx = c.getContext("2d");
  ctx.filter = "blur(18px)";
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(small, -40, -40, 800, 480);
  return c.toDataURL();
}

const fmtParam = (p, v) => (p.type === "check" ? (v ? "开" : "关") : p.type === "select" ? p.options[v] : `${v}${p.unit || ""}`);

export function summary(s) {
  const on = EFFECTS.filter((e) => s[e.id].on).map((e) =>
    [e.label, ...e.params.map((p) => `${p.label}${fmtParam(p, s[e.id][p.k])}`)].join(" "));
  return (on.length ? on.join(" · ") : "全部关闭") + (s.readClear ? "" : " · 读录音时也不关");
}

export function mountTexturePanel({ toolbar, hidden = false } = {}) {
  let s = loadTextureSettings();

  if (!toolbar) {
    const bar = document.createElement("div");
    bar.className = "dev-visual";
    bar.hidden = hidden;
    toolbar = document.createElement("div");
    toolbar.className = "dv-toolbar";
    bar.appendChild(toolbar);
    document.body.appendChild(bar);
  }

  const fixed = document.createElement("style");
  fixed.id = "dev-texture-static";
  fixed.textContent = STATIC_CSS;
  document.head.appendChild(fixed);
  const style = document.createElement("style");
  style.id = "dev-texture";
  document.head.appendChild(style);

  // 特效层放进屏幕玻璃，和扫描线等 .crt-layer 同级
  const screen = document.querySelector(".screen");
  const layer = (cls, inner) => {
    const el = document.createElement("div");
    el.className = `crt-layer tx-layer ${cls}`;
    if (inner) el.appendChild(document.createElement("i"));
    screen.appendChild(el);
    return el;
  };
  const mottle = layer("tx-mottle", true);
  const band = layer("tx-band");
  let texturesMade = false;
  function makeTextures() {
    if (texturesMade) return;
    texturesMade = true;
    mottle.firstChild.style.backgroundImage = `url(${mottleUrl()})`;
  }

  // ---------- 偶发信号故障 ----------
  const SVG_NS = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("width", "0");
  svg.setAttribute("height", "0");
  svg.style.position = "absolute";
  svg.innerHTML = `<filter id="tx-tear" filterUnits="userSpaceOnUse" primitiveUnits="userSpaceOnUse" x="0" y="0" width="1712" height="963" color-interpolation-filters="sRGB">
      <feImage result="map" x="0" y="0" width="1712" height="963" preserveAspectRatio="none"/>
      <feDisplacementMap in="SourceGraphic" in2="map" scale="40" xChannelSelector="R" yChannelSelector="G"/>
    </filter>`;
  document.body.appendChild(svg);
  const content = document.querySelector(".screen-content");
  const screenEl = screen;

  // 竖向的位移图：灰（不动）为底，几条横带往左或往右错开
  function tearMap(h, bands) {
    const c = document.createElement("canvas");
    c.width = 1;
    c.height = h;
    const ctx = c.getContext("2d");
    ctx.fillStyle = "rgb(128,128,128)";
    ctx.fillRect(0, 0, 1, h);
    for (const b of bands) {
      ctx.fillStyle = `rgb(${128 + b.dx},128,128)`;
      ctx.fillRect(0, b.y, 1, b.h);
    }
    return c.toDataURL();
  }

  let glitchTimer = 0;
  let glitching = false;
  const rand = (a, b) => a + Math.random() * (b - a);

  function glitch() {
    if (glitching) return;
    glitching = true;
    const power = s.glitch.power;
    const w = content.offsetWidth;
    const h = content.offsetHeight;
    // 横向撕裂：1～3 条横带错开
    const bands = Array.from({ length: 1 + Math.floor(Math.random() * 3) }, () => ({
      y: Math.floor(rand(0, h - 40)),
      h: Math.floor(rand(3, 18) * power),
      dx: Math.round(rand(12, 60) * (Math.random() < 0.5 ? -1 : 1)),
    }));
    const f = svg.querySelector("filter");
    f.setAttribute("width", w);
    f.setAttribute("height", h);
    const img = svg.querySelector("feImage");
    img.setAttribute("width", w);
    img.setAttribute("height", h);
    img.setAttribute("href", tearMap(h, bands));
    svg.querySelector("feDisplacementMap").setAttribute("scale", String(Math.round(6 * power)));
    const base = getComputedStyle(content).filter;
    content.style.filter = `${base === "none" ? "" : base} url(#tx-tear)`;
    // 亮带：落在第一条撕裂带上
    band.style.top = `${bands[0].y - 4}px`;
    band.style.height = `${bands[0].h + 8}px`;
    band.style.opacity = "1";
    // 整屏横跳一下
    const jump = Math.random() < 0.5;
    if (jump) content.style.transform = `translateX(${Math.round(rand(2, 4) * power) * (Math.random() < 0.5 ? -1 : 1)}px)`;
    const dur = rand(70, 160);
    setTimeout(() => {
      content.style.transform = "";
      band.style.top = `${Math.floor(rand(0, h))}px`;
    }, dur / 2);
    setTimeout(() => {
      content.style.filter = "";
      band.style.opacity = "0";
      glitching = false;
    }, dur);
  }

  function scheduleGlitch() {
    clearTimeout(glitchTimer);
    if (!s.glitch.on) return;
    const every = s.glitch.every * 1000;
    glitchTimer = setTimeout(() => {
      const reading = screenEl.classList.contains("reading-box");
      const crtOff = document.documentElement.dataset.crt === "off";
      if (!document.hidden && !reading && !crtOff) glitch();
      scheduleGlitch();
    }, rand(every * 0.5, every * 1.5));
  }

  // ---------- 面板 ----------
  const button = document.createElement("button");
  button.type = "button";
  button.className = "dc-toggle";
  button.textContent = "质感台";
  toolbar.appendChild(button);

  const paramRow = (e, p) => {
    const attr = `data-tx-p="${e.id}.${p.k}"`;
    if (p.type === "check") return `<div class="dc-row tx-sub"><label><input type="checkbox" ${attr}>${p.label}</label></div>`;
    if (p.type === "select") {
      return `<div class="dc-row tx-sub"><span class="tx-name">${p.label}</span><select ${attr}>${
        Object.entries(p.options).map(([k, v]) => `<option value="${k}">${v}</option>`).join("")}</select></div>`;
    }
    return `<div class="dc-row tx-sub"><span class="tx-name">${p.label}</span><input type="range" ${attr} min="${p.min}" max="${p.max}" step="${p.step}"><span class="tx-val" data-tx-val="${e.id}.${p.k}"></span></div>`;
  };

  const box = document.createElement("div");
  box.className = "dev-visual dev-console texture-console";
  box.innerHTML = `
    <div class="dv-title">质感台（测试用）</div>
    <div class="dc-row"><span class="dc-note">抬黑位、柔边扫描线、动态颗粒、收掉大光晕已是正式版效果，这里关不掉；下面只叠加还在试的效果</span></div>
    <div class="dc-row"><span class="dc-note">帧率</span><span data-tx-fps>—</span>
      <button type="button" data-tx="glitch-now">立即触发一次故障</button></div>
    <input type="checkbox" data-tx-read hidden>
    ${EFFECTS.map((e) => `
      ${e.group ? `<div class="dc-sec">${e.group}</div>` : ""}
      <div class="dc-row"><label><input type="checkbox" data-tx-on="${e.id}">${e.label}</label>${e.note ? `<span class="dc-note">${e.note}</span>` : ""}</div>
      ${e.params.map((p) => paramRow(e, p)).join("")}`).join("")}
    <div class="dv-readout" data-tx-readout></div>
    <div class="dv-actions"><button type="button" data-tx="copy">复制数值</button><button type="button" data-tx="all-off">全部关闭</button><button type="button" data-tx="reset">恢复默认值</button></div>`;
  document.body.appendChild(box);
  const $ = (sel) => box.querySelector(sel);

  function sync() {
    $("[data-tx-read]").checked = s.readClear;
    for (const e of EFFECTS) {
      $(`[data-tx-on="${e.id}"]`).checked = s[e.id].on;
      for (const p of e.params) {
        const el = $(`[data-tx-p="${e.id}.${p.k}"]`);
        if (p.type === "check") el.checked = s[e.id][p.k];
        else el.value = String(s[e.id][p.k]);
        const val = $(`[data-tx-val="${e.id}.${p.k}"]`);
        if (val) val.textContent = fmtParam(p, s[e.id][p.k]);
        el.disabled = !s[e.id].on;
      }
    }
    $("[data-tx-readout]").textContent = summary(s);
  }

  function apply() {
    if (s.mottle.on) makeTextures();
    if (s.warp.on) setWarp(s.warp.bend, s.warp.chroma, s.warp.soften, s.warp.samples);
    else setWarp();
    style.textContent = textureCss(s);
    try {
      localStorage.setItem(KEY, JSON.stringify(s));
    } catch {
      // 忽略
    }
    scheduleGlitch();
    sync();
  }

  box.addEventListener("input", (e) => {
    const t = e.target;
    if (t.matches("[data-tx-read]")) s.readClear = t.checked;
    else if (t.dataset.txOn) s[t.dataset.txOn].on = t.checked;
    else if (t.dataset.txP) {
      const [id, k] = t.dataset.txP.split(".");
      const p = EFFECTS.find((x) => x.id === id).params.find((x) => x.k === k);
      s[id][k] = p.type === "check" ? t.checked : p.type === "select" ? t.value : Number(t.value);
    } else return;
    apply();
  });
  box.addEventListener("click", (e) => {
    const btn = e.target.closest("button[data-tx]");
    if (!btn) return;
    btn.blur();
    const act = btn.dataset.tx;
    if (act === "glitch-now") glitch();
    else if (act === "all-off") {
      for (const x of EFFECTS) s[x.id].on = false;
      apply();
    } else if (act === "reset") {
      const ons = Object.fromEntries(EFFECTS.map((x) => [x.id, s[x.id].on]));
      s = defaultTexture();
      for (const x of EFFECTS) s[x.id].on = ons[x.id];
      apply();
    } else if (act === "copy") {
      navigator.clipboard.writeText(summary(s)).then(
        () => { btn.textContent = "已复制"; },
        () => { btn.textContent = "复制失败，请手抄"; },
      );
      setTimeout(() => { btn.textContent = "复制数值"; }, 1500);
    }
  });
  box.addEventListener("keydown", (e) => e.stopPropagation());

  // 面板打开时数帧率：每秒更新一次
  let frames = 0;
  let last = 0;
  function tick(t) {
    if (!box.classList.contains("open")) return;
    frames++;
    if (t - last >= 1000) {
      $("[data-tx-fps]").textContent = `${Math.round((frames * 1000) / (t - last))} fps`;
      frames = 0;
      last = t;
    }
    requestAnimationFrame(tick);
  }

  button.addEventListener("click", () => {
    button.blur();
    const open = box.classList.toggle("open");
    button.classList.toggle("on", open);
    if (open) {
      frames = 0;
      last = performance.now();
      requestAnimationFrame(tick);
    }
  });

  apply();
  return { toolbar, glitch };
}
