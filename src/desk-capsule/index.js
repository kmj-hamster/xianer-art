import { createStudio, defaults, layouts } from "./scene.js";
import { createImageTools } from "./images.js";
import { COLORS, DEFAULTS as STEAM_DEFAULTS, applyGameEffects } from '../steam/compose.js';
import { STYLES, drawBorder } from '../steam/borders.js';

// 只有标题这一组可以直接复用 3D 底图。每种尺寸单独存储改动过的参数。
const groups = {
  "标题排版": [
    ["titleX", "水平位置", .55, .9, .001],
    ["titleY", "垂直位置", .2, .58, .001],
    ["width", "标题宽度", .18, .48, .001],
    ["gap", "两行间距", .29, .53, .001],
  ],
  "灯光与质感": [
    ["light", "暖黄主光", 0, 1200, 1],
    ["lightHue", "主灯色调", -180, 180, 1],
    ["signal", "屏幕亮度", 0, 1.5, .01],
    ["exposure", "曝光", .5, 1.6, .01],
    ["grain", "颗粒", 0, .08, .001],
    ["dither", "网点", 0, 1, .01],
    ["vignette", "暗角", 0, 1, .01],
  ],
  "相机": [
    ["x", "左右", -120, 120, .1],
    ["y", "高度", 0, 120, .1],
    ["z", "距离", 30, 250, .1],
    ["aimX", "取景左右", -60, 60, .1],
    ["aimY", "取景高低", -10, 80, .01],
    ["fov", "视场角", 10, 85, .05],
  ],
  "桌面摆放": [
    ["keyX", "键盘左右", -20, 20, .1],
    ["keyZ", "键盘前后", 11, 22, .05],
    ["keyAngle", "键盘旋转", -.4, .4, .001],
    ["back", "屏幕后移", 0, 6, .1],
  ],
};
const sizes = Object.keys(layouts);
const byId = id => document.getElementById(id);
const canvas = byId("print");
const controls = byId("controls");
const save = byId("save");
const reset = byId("reset");
const zoom = byId("zoom");
const fields = [];
const extraFields = [];
const extraDefaults = { borderStyle: 'none', borderColor: 'red', borderInset: .045, borderLine: 4, borderGap: 6, fxEnabled: false, fxUnit: 1,
  fxBrightness: 1.35, fxGlow: 2, fxBloomOn: true, fxBloomA: .55, fxBloomR: 3, fxLiftOn: true, fxLiftV: 10,
  fxGrainOn: true, fxGrainA: .1, fxScanOn: true, fxScanA: .2, fxScanPeriod: 4, fxVignetteOn: true, fxVignetteA: .55,
  fxGlareOn: true, fxGlareA: .045, fxWarpOn: false, fxWarpK: .012, fxFringeOn: false, fxFringePx: 1, fxFringeA: .35 };
const allDefaults = id => ({ ...defaults(id), ...extraDefaults });
let size, settings, render, pending;
let images, switching = false;
let sceneDirty = true;
const schemeMetaKey = 'xianer-art.desk-capsule.schemes.v1';
let schemeMeta;
try { schemeMeta = JSON.parse(localStorage.getItem(schemeMetaKey) || '{}'); } catch { schemeMeta = {}; }
const schemeState = id => schemeMeta[id] ||= { active: 'original', copies: [] };
const schemeList = id => { const meta = schemeState(id); return [{ id: 'original', name: meta.originalName || '原方案' }, ...meta.copies]; };
let undoStack = [], redoStack = [], historyTimer, applyingHistory = false;
const blobIds = new WeakMap();
let nextBlobId = 1;
function blobId(blob) { if (!blob) return null; if (!blobIds.has(blob)) blobIds.set(blob, nextBlobId++); return blobIds.get(blob); }
const cleanSettings = () => { const { screenImage, ...rest } = settings; return structuredClone(rest); };
function snapshot() { return { settings: cleanSettings(), images: images.snapshot() }; }
function scheduleHistory() {
  if (applyingHistory || !settings || !images) return;
  clearTimeout(historyTimer);
  historyTimer = setTimeout(() => { historyTimer = null; recordHistory(); }, 300);
}
function flushHistory() { if (historyTimer) { clearTimeout(historyTimer); historyTimer = null; recordHistory(); } }
function recordHistory() {
  const next = snapshot(), prev = undoStack.at(-1);
  const signature = state => JSON.stringify({ settings: state.settings, screen: blobId(state.images.screen?.blob), layers: state.images.layers.map(({ image, blob, ...values }) => ({ ...values, blob: blobId(blob) })) });
  if (prev && signature(prev) === signature(next)) return;
  undoStack.push(next); if (undoStack.length > 100) undoStack.shift(); redoStack = []; syncHistory();
}
function syncHistory() { byId('undo').disabled = undoStack.length < 2; byId('redo').disabled = !redoStack.length; }
function syncFields() {
  for (const { key, input, value } of fields) { input.value = settings[key]; value.value = input.value; }
  for (const { key, input, value } of extraFields) { if (input.type === 'checkbox') input.checked = settings[key]; else input.value = settings[key]; if (value) value.value = input.value; }
  for (const input of visibility.querySelectorAll('input')) input.checked = settings[input.dataset.visible] !== false;
}
function applyHistory(entry) {
  applyingHistory = true;
  settings = structuredClone(entry.settings); images.applySnapshot(entry.images);
  syncFields(); saveChanges(); sceneDirty = true; draw(); applyingHistory = false; syncHistory();
}
function syncSchemes() {
  const meta = schemeState(size), select = byId('scheme'); select.replaceChildren();
  for (const item of schemeList(size)) { const option = document.createElement('option'); option.value = item.id; option.textContent = item.name; select.append(option); }
  select.value = meta.active;
}

const storageKey = () => "xianer-art.desk-capsule.v1." + size;
function saveChanges() {
  const base = allDefaults(size);
  const changed = {};
  for (const { key } of fields) {
    if (settings[key] !== base[key]) changed[key] = settings[key];
  }
  for (const { key } of extraFields) if (settings[key] !== base[key]) changed[key] = settings[key];
  for (const key of ["showTitle", "showKeyboard"]) if (settings[key] !== base[key]) changed[key] = settings[key];
  const hasChanges = Object.keys(changed).length > 0;
  reset.disabled = !hasChanges;
  try {
    if (hasChanges) localStorage.setItem(storageKey(), JSON.stringify(changed));
    else localStorage.removeItem(storageKey());
    byId("status").textContent = hasChanges ? "已保存到此浏览器，仅影响当前尺寸" : "默认构图 · 各尺寸单独保存";
  } catch {
    byId("status").textContent = "浏览器存储不可用，刷新后将恢复默认";
  }
}

function draw() {
  clearTimeout(pending);
  pending = null;
  settings.screenImage = images.screenImage;
  render(settings, !sceneDirty);
  fitCanvas();
  images.draw();
  const g = canvas.getContext('2d'), w = canvas.width, h = canvas.height;
  drawBorder(g, w, h, { style: settings.borderStyle, color: COLORS[settings.borderColor], lineW: settings.borderLine * settings.fxUnit, gap: settings.borderGap * settings.fxUnit, inset: Math.round(Math.min(w, h) * settings.borderInset), unit: settings.fxUnit });
  if (settings.fxEnabled) {
    const fx = { ...structuredClone(STEAM_DEFAULTS.fx), brightness: settings.fxBrightness, glow: settings.fxGlow,
      bloom: { on: settings.fxBloomOn, a: settings.fxBloomA, r: settings.fxBloomR }, lift: { on: settings.fxLiftOn, v: settings.fxLiftV },
      grain: { on: settings.fxGrainOn, a: settings.fxGrainA }, scan: { on: settings.fxScanOn, a: settings.fxScanA, period: settings.fxScanPeriod },
      vignette: { on: settings.fxVignetteOn, a: settings.fxVignetteA }, glare: { on: settings.fxGlareOn, a: settings.fxGlareA },
      warp: { on: settings.fxWarpOn, k: settings.fxWarpK }, fringe: { on: settings.fxFringeOn, px: settings.fxFringePx, a: settings.fxFringeA } };
    applyGameEffects(g, w, h, { fx, unit: settings.fxUnit }, true);
  }
  sceneDirty = false;
}
function fitCanvas() {
  if (!settings) return;
  const stage = byId('stage'), wrap = byId('canvas-wrap');
  const actual = stage.classList.contains('actual');
  const scale = actual ? 1 : Math.max(0.01, Math.min((stage.clientWidth - 40) / settings.w, (stage.clientHeight - 40) / settings.h));
  wrap.style.width = `${settings.w * scale}px`;
  wrap.style.height = `${settings.h * scale}px`;
}

for (const [name, rows] of Object.entries(groups)) {
  const section = document.createElement("details");
  section.open = name === "标题排版" || name === "灯光与质感";
  const summary = document.createElement("summary");
  summary.textContent = name;
  section.append(summary);
  controls.append(section);
  for (const [key, label, min, max, step] of rows) {
    const row = document.createElement("label");
    const input = document.createElement("input");
    Object.assign(input, { type: "range", min, max, step, id: key });
    const value = document.createElement("output");
    value.htmlFor.add(key);
    row.append(label, input, value);
    section.append(row);
    fields.push({ key, input, value, min, max });
    input.oninput = () => {
      value.value = input.value;
      settings[key] = input.valueAsNumber;
      saveChanges();
      scheduleHistory();
      // 拖动时合并连续的昂贵渲染，导出前强制画完最后一次。
      if (name !== "标题排版") sceneDirty = true;
      clearTimeout(pending);
      pending = setTimeout(draw, 90);
    };
    input.addEventListener('change', flushHistory);
  }
}

const extraSections = {
  '边框': [
    ['borderStyle', '边框样式', 'select', Object.fromEntries(Object.entries(STYLES).map(([k, v]) => [k, v.label]))],
    ['borderColor', '边框颜色', 'select', Object.fromEntries(Object.keys(COLORS).map(k => [k, k]))],
    ['borderInset', '边框内缩', 'range', 0, .2, .005], ['borderLine', '线宽', 'range', 1, 16, 1], ['borderGap', '间距 / 点距', 'range', 2, 30, 1],
  ],
  '游戏特效': [
    ['fxEnabled', '显示游戏特效', 'check'], ['fxBrightness', '整体亮度', 'range', .5, 2, .05], ['fxGlow', '文字近光', 'range', 0, 12, .5],
    ['fxBloomOn', '泛光', 'check'], ['fxBloomA', '泛光强度', 'range', 0, 1, .05], ['fxBloomR', '泛光模糊', 'range', 0, 20, .5],
    ['fxLiftOn', '抬黑位', 'check'], ['fxLiftV', '抬黑位强度', 'range', 0, 40, 1], ['fxGrainOn', '颗粒', 'check'], ['fxGrainA', '颗粒强度', 'range', 0, .5, .01],
    ['fxScanOn', '扫描线', 'check'], ['fxScanA', '扫描线深浅', 'range', 0, .8, .01], ['fxScanPeriod', '扫描线周期', 'range', 2, 12, 1],
    ['fxVignetteOn', '暗角', 'check'], ['fxVignetteA', '暗角强度', 'range', 0, 1, .05], ['fxGlareOn', '玻璃反光', 'check'], ['fxGlareA', '反光强度', 'range', 0, .3, .005],
    ['fxWarpOn', '弧面玻璃', 'check'], ['fxWarpK', '弯曲', 'range', 0, .06, .001], ['fxFringeOn', '色差', 'check'], ['fxFringePx', '色差偏移', 'range', .5, 6, .5], ['fxFringeA', '色差强度', 'range', 0, 1, .05], ['fxUnit', '特效像素倍数', 'range', 1, 4, 1],
  ],
};
for (const [name, rows] of Object.entries(extraSections)) {
  const section = document.createElement('details'), summary = document.createElement('summary'); summary.textContent = name; section.append(summary); controls.append(section);
  if (name === '游戏特效') { const hint = document.createElement('p'); hint.className = 'image-hint'; hint.textContent = '在原有 3D 灯光与质感之上叠加 Steam 游戏特效。'; section.append(hint); }
  for (const [key, label, type, a, b, step] of rows) {
    const row = document.createElement('label'); let input, value;
    if (type === 'check') { row.className = 'toggle-row'; input = document.createElement('input'); input.type = 'checkbox'; row.append(input, document.createTextNode(label)); }
    else if (type === 'select') { input = document.createElement('select'); for (const [v, text] of Object.entries(a)) { const option = document.createElement('option'); option.value = v; option.textContent = text; input.append(option); } row.append(label, input); }
    else { input = document.createElement('input'); Object.assign(input, { type: 'range', min: a, max: b, step }); value = document.createElement('output'); row.append(label, input, value); }
    section.append(row); extraFields.push({ key, input, value, type, options: type === 'select' ? a : null, min: a, max: b });
    input.addEventListener('input', () => { settings[key] = type === 'check' ? input.checked : type === 'range' ? input.valueAsNumber : input.value; if (value) value.value = input.value; saveChanges(); scheduleHistory(); clearTimeout(pending); pending = setTimeout(draw, 90); });
    input.addEventListener('change', flushHistory);
  }
}

const visibility = document.createElement("details");
visibility.open = true;
visibility.innerHTML = '<summary>显示内容</summary><label class="toggle-row"><input type="checkbox" data-visible="showTitle"> 显示标题与副标题</label><label class="toggle-row"><input type="checkbox" data-visible="showKeyboard"> 显示键盘</label>';
controls.prepend(visibility);
for (const input of visibility.querySelectorAll('input')) input.addEventListener('change', () => {
  settings[input.dataset.visible] = input.checked;
  if (input.dataset.visible === 'showKeyboard') sceneDirty = true;
  saveChanges(); draw(); scheduleHistory();
});

async function select(next, restore = false) {
  if (switching) return;
  flushHistory();
  switching = true;
  for (const button of byId('sizes').children) button.disabled = true;
  try { await images.selectSize(next); } catch (error) { console.error(error); alert('图片读取失败，请检查浏览器存储。原尺寸未改变。'); switching = false; for (const button of byId('sizes').children) button.disabled = false; return; }
  size = next;
  settings = allDefaults(size);
  let changes;
  if (!restore) {
    try { changes = JSON.parse(localStorage.getItem(storageKey())); } catch { /* 使用默认值 */ }
  }
  for (const { key, input, value, min, max } of fields) {
    const v = changes?.[key];
    if (Number.isFinite(v) && v >= min && v <= max) settings[key] = v;
    input.value = settings[key];
    value.value = input.value;
  }
  for (const { key, input, value, type, options, min, max } of extraFields) {
    const v = changes?.[key];
    if ((type === 'check' && typeof v === 'boolean') || (type === 'select' && Object.hasOwn(options, v)) || (type === 'range' && Number.isFinite(v) && v >= min && v <= max)) settings[key] = v;
    if (type === 'check') input.checked = settings[key]; else input.value = settings[key]; if (value) value.value = input.value;
  }
  for (const input of visibility.querySelectorAll('input')) {
    const value = changes?.[input.dataset.visible];
    if (typeof value === 'boolean') settings[input.dataset.visible] = value;
    input.checked = settings[input.dataset.visible];
  }
  for (const button of byId("sizes").children) {
    button.setAttribute("aria-pressed", button.value === size);
  }
  byId("file").textContent = size + "_desk_" + settings.w + "x" + settings.h + ".png";
  byId('size-title').textContent = layouts[size].label;
  const note = byId('size-note');
  note.textContent = size === 'lib-logo' ? '此页面输出的是不透明的 3D 场景，库 Logo 如需透明底请使用 Steam 宣传图工具制作。' : size === 'lib-hero' ? '库大横幅默认隐藏标题；请自行检查画面内是否有文字以及 Steam 安全区要求。' : '';
  note.hidden = !note.textContent;
  const url = new URL(location.href);
  url.searchParams.set("size", size);
  history.replaceState(null, "", url);
  saveChanges();
  sceneDirty = true;
  draw();
  if (!restore || !undoStack.length) { undoStack = [snapshot()]; redoStack = []; }
  else recordHistory();
  syncHistory(); syncSchemes();
  switching = false;
  for (const button of byId('sizes').children) button.disabled = false;
}

function exportPNG() {
  if (pending) draw();
  const link = document.createElement("a");
  link.download = byId("file").textContent;
  link.href = canvas.toDataURL("image/png");
  link.click();
}

async function start() {
  render = await createStudio(canvas);
  images = await createImageTools(canvas, dirty => { if (dirty) sceneDirty = true; draw(); }, scheduleHistory);
  sizes.forEach((key, i) => {
    const { label, w, h } = layouts[key];
    const button = document.createElement("button");
    button.value = key;
    button.innerHTML = `${i < 3 ? `<kbd>${i + 1}</kbd> ` : ''}${label} <small>${w} × ${h}</small>`;
    button.onclick = () => select(key);
    byId("sizes").append(button);
  });
  const initial = new URL(location.href).searchParams.get("size");
  await select(sizes.includes(initial) ? initial : "header");
  canvas.hidden = save.disabled = controls.disabled = false;
  byId("loading").hidden = true;
  draw();
  save.onclick = exportPNG;
  reset.onclick = () => select(size, true);
  byId('undo').onclick = () => { flushHistory(); if (undoStack.length < 2) return; redoStack.push(undoStack.pop()); applyHistory(undoStack.at(-1)); };
  byId('redo').onclick = () => { flushHistory(); if (!redoStack.length) return; const entry = redoStack.pop(); undoStack.push(entry); applyHistory(entry); };
  byId('sync-sizes').onclick = async () => {
    if (switching || images.busy) return;
    const orientation = id => layouts[id].w === layouts[id].h ? 'square' : layouts[id].w > layouts[id].h ? 'horizontal' : 'vertical';
    const scope = byId('sync-scope').value;
    if (scope === 'orientation' && orientation(size) === 'square') {
      alert('正方形尺寸不参与横竖构图同步，请选择所有尺寸，或切换到横版、竖版尺寸。'); return;
    }
    const others = sizes.filter(id => id !== size && (scope === 'all' || orientation(id) === orientation(size)));
    if (!others.length) { alert('没有符合条件的其他尺寸。'); return; }
    const descriptions = others.map(id => {
      const meta = schemeState(id), active = schemeList(id).find(item => item.id === meta.active);
      return `${layouts[id].label}（${active?.name || '当前方案'}）`;
    });
    if (!confirm(`将当前方案的参数和图片覆盖到以下尺寸的当前方案：\n${descriptions.join('\n')}\n\n各自的画布尺寸和其他方案不变。确定同步吗？`)) return;
    flushHistory(); switching = true; document.body.inert = true;
    const previous = [];
    try {
      const params = Object.fromEntries([...fields.map(({ key }) => key), ...extraFields.map(({ key }) => key), 'showTitle', 'showKeyboard'].map(key => [key, settings[key]]));
      const targets = others.map(id => ({ size: id, schemeId: schemeState(id).active, settings: { ...allDefaults(id), ...params } }));
      for (const target of targets) {
        const key = `xianer-art.desk-capsule.v1.${target.size}`;
        previous.push({ key, value: localStorage.getItem(key) });
        const changed = Object.fromEntries(Object.entries(params).filter(([key, value]) => value !== allDefaults(target.size)[key]));
        localStorage.setItem(key, JSON.stringify(changed));
      }
      await images.syncTargets(targets);
      byId('status').textContent = '已同步到其他尺寸的当前方案';
    } catch (error) {
      console.error('同步失败', error);
      let rollbackFailed = false;
      for (const entry of previous) {
        try { if (entry.value === null) localStorage.removeItem(entry.key); else localStorage.setItem(entry.key, entry.value); }
        catch (rollbackError) { rollbackFailed = true; console.error('恢复设置失败', rollbackError); }
      }
      alert(rollbackFailed ? '同步失败，部分设置未能自动恢复，请勿继续编辑并检查浏览器存储。' : '同步失败，目标尺寸的设置已恢复，请检查浏览器存储。');
    } finally { document.body.inert = false; switching = false; }
  };
  byId('rename-scheme').onclick = () => {
    if (switching || images.busy) return;
    const meta = schemeState(size), list = schemeList(size), current = list.find(item => item.id === meta.active);
    if (!current) return;
    const input = prompt('请输入方案名称（最多 40 个字）：', current.name);
    if (input === null) return;
    const name = input.trim();
    if (!name || name.length > 40) { alert('请输入 1 到 40 个字的方案名称。'); return; }
    if (list.some(item => item.id !== current.id && item.name === name)) { alert('当前尺寸已有同名方案，请使用其他名称。'); return; }
    try {
      const next = current.id === 'original' ? { ...meta, originalName: name } : { ...meta, copies: meta.copies.map(item => item.id === current.id ? { ...item, name } : item) };
      const updated = { ...schemeMeta, [size]: next };
      localStorage.setItem(schemeMetaKey, JSON.stringify(updated)); schemeMeta = updated; syncSchemes();
    } catch (error) { console.error('方案改名失败', error); alert('方案名称保存失败，请检查浏览器存储。'); }
  };
  byId('copy-scheme').onclick = async () => {
    if (switching || images.busy) return;
    flushHistory(); switching = true; document.body.inert = true;
    try {
      const meta = schemeState(size), current = schemeList(size).find(item => item.id === meta.active);
      const source = cleanSettings(), id = `copy-${crypto.randomUUID()}`;
      const names = new Set(schemeList(size).map(item => item.name)), base = `${current?.name || '方案'} 复制版`;
      let name = base, i = 2; while (names.has(name)) name = `${base} ${i++}`;
      await images.saveScheme(meta.active, source);
      await images.saveScheme(id, source);
      const next = { ...meta, active: id, copies: [...meta.copies, { id, name }] };
      const updated = { ...schemeMeta, [size]: next };
      localStorage.setItem(schemeMetaKey, JSON.stringify(updated)); schemeMeta = updated;
      undoStack = [snapshot()]; redoStack = []; syncHistory(); syncSchemes();
    } catch (error) { console.error(error); alert('复制方案失败，请检查浏览器存储空间；原方案保持不变。'); }
    finally { document.body.inert = false; switching = false; }
  };
  byId('scheme').onchange = async e => {
    if (switching || images.busy) { syncSchemes(); return; }
    const target = e.target.value, meta = schemeState(size);
    if (target === meta.active) return;
    flushHistory(); switching = true; document.body.inert = true;
    try {
      await images.saveScheme(meta.active, cleanSettings());
      const loaded = await images.loadScheme(target);
      const updated = { ...schemeMeta, [size]: { ...meta, active: target } };
      localStorage.setItem(schemeMetaKey, JSON.stringify(updated));
      schemeMeta = updated; settings = { ...allDefaults(size), ...loaded.settings };
      images.applySnapshot(loaded.images); syncFields(); saveChanges(); sceneDirty = true; draw();
      undoStack = [snapshot()]; redoStack = []; syncHistory(); syncSchemes();
    } catch (error) { console.error(error); alert('切换方案失败，请检查浏览器存储。'); syncSchemes(); }
    finally { document.body.inert = false; switching = false; }
  };
  zoom.onclick = () => {
    const actual = byId("stage").classList.toggle("actual");
    zoom.setAttribute("aria-pressed", actual);
    zoom.textContent = actual ? "缩放到窗口" : "看原尺寸 1:1";
    fitCanvas();
  };
  new ResizeObserver(fitCanvas).observe(byId('stage'));
  window.addEventListener("keydown", event => {
    if ((event.ctrlKey || event.metaKey) && !event.altKey && !/^(INPUT|TEXTAREA|SELECT)$/.test(event.target.tagName)) {
      const key = event.key.toLowerCase();
      if (key === 'z' || key === 'y') { event.preventDefault(); byId(key === 'y' || event.shiftKey ? 'redo' : 'undo').click(); }
      return;
    }
    if (event.ctrlKey || event.metaKey || event.altKey || event.repeat || /^(INPUT|TEXTAREA|SELECT)$/.test(event.target.tagName)) return;
    if (event.key.toLowerCase() === "s") exportPNG();
    if (/^[123]$/.test(event.key)) select(sizes[Number(event.key) - 1]);
  });
}

start().catch(error => {
  byId("loading").textContent = "无法生成预览，请检查浏览器的 WebGL 2 支持和本地素材。";
  console.error(error);
});
