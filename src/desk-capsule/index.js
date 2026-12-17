import { createStudio, defaults, layouts } from "./scene.js";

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
    ["signal", "屏幕亮度", 0, 1.5, .01],
    ["exposure", "曝光", .5, 1.6, .01],
    ["grain", "颗粒", 0, .08, .001],
    ["dither", "网点", 0, 1, .01],
    ["vignette", "暗角", 0, 1, .01],
  ],
  "相机": [
    ["x", "左右", -55, 0, .1],
    ["y", "高度", 10, 45, .1],
    ["z", "距离", 55, 115, .1],
    ["aimX", "取景左右", 0, 35, .1],
    ["aimY", "取景高低", 5, 28, .01],
    ["fov", "视场角", 18, 45, .05],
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
let size, settings, render, pending;
let sceneDirty = true;

const storageKey = () => "xianer-art.desk-capsule.v1." + size;
function saveChanges() {
  const base = defaults(size);
  const changed = {};
  for (const { key } of fields) {
    if (settings[key] !== base[key]) changed[key] = settings[key];
  }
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
  render(settings, !sceneDirty);
  sceneDirty = false;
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
      // 拖动时合并连续的昂贵渲染，导出前强制画完最后一次。
      if (name !== "标题排版") sceneDirty = true;
      clearTimeout(pending);
      pending = setTimeout(draw, 90);
    };
  }
}

function select(next, restore = false) {
  size = next;
  settings = defaults(size);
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
  for (const button of byId("sizes").children) {
    button.setAttribute("aria-pressed", button.value === size);
  }
  byId("file").textContent = size + "_desk_" + settings.w + "x" + settings.h + ".png";
  const url = new URL(location.href);
  url.searchParams.set("size", size);
  history.replaceState(null, "", url);
  saveChanges();
  sceneDirty = true;
  draw();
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
  sizes.forEach((key, i) => {
    const { label, w, h } = layouts[key];
    const button = document.createElement("button");
    button.value = key;
    button.innerHTML = `<kbd>${i + 1}</kbd> ${label} <small>${w} × ${h}</small>`;
    button.onclick = () => select(key);
    byId("sizes").append(button);
  });
  const initial = new URL(location.href).searchParams.get("size");
  select(sizes.includes(initial) ? initial : "header");
  canvas.hidden = save.disabled = controls.disabled = false;
  byId("loading").hidden = true;
  canvas.onclick = save.onclick = exportPNG;
  reset.onclick = () => select(size, true);
  zoom.onclick = () => {
    const actual = byId("stage").classList.toggle("actual");
    zoom.setAttribute("aria-pressed", actual);
    zoom.textContent = actual ? "适应窗口" : "原尺寸";
  };
  window.addEventListener("keydown", event => {
    if (event.ctrlKey || event.metaKey || event.altKey || event.repeat) return;
    if (event.key.toLowerCase() === "s") exportPNG();
    if (/^[123]$/.test(event.key)) select(sizes[Number(event.key) - 1]);
  });
}

start().catch(error => {
  byId("loading").textContent = "无法生成预览，请检查浏览器的 WebGL 2 支持和本地素材。";
  console.error(error);
});
