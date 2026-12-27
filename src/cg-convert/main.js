import "../styles/tokens.css";
import "./style.css";
import { Renderer } from "../film/render.js";
import { W, H } from "../film/lib.js";

const app = document.querySelector("#app");
app.innerHTML = `
  <aside class="panel">
    <h1>图片转 CG 风格</h1><a href="./index.html">← 回首页</a>
    <p>使用游戏 CG 的配色与有序抖动，将图片转换为像素画面。</p>
    <label class="upload">选择图片<input type="file" accept="image/*" id="file"></label>
    <p id="filename" class="hint">也可以把图片拖到右侧画布</p>
    <label>画面适配<select id="fit"><option value="cover">铺满画面（裁切）</option><option value="contain">完整显示（留黑边）</option></select></label>
    <label>色调<select id="tone"><option value="auto">自动（游戏配色）</option><option value="red">红磷光</option><option value="lamp">暖灯色</option><option value="pale">浅雪色</option><option value="gray">黑白</option><option value="summer">夏日（含绿色）</option></select></label>
    <label>抖动模式<select id="mode"><option value="dither">抖动（三明度）</option><option value="mono">单色（两明度）</option></select></label>
    <label>像素大小 <output id="pixel-out"></output><input id="pixel" type="range" min="2" max="12" step="1" value="4"></label>
    <label>曝光 <output id="exposure-out"></output><input id="exposure" type="range" min="0.2" max="3" step="0.05" value="1"></label>
    <label>图片缩放 <output id="scale-out"></output><input id="scale" type="range" min="0.5" max="3" step="0.01" value="1"></label>
    <label>水平位置 <output id="x-out"></output><input id="x" type="range" min="-1" max="1" step="0.01" value="0"></label>
    <label>垂直位置 <output id="y-out"></output><input id="y" type="range" min="-1" max="1" step="0.01" value="0"></label>
    <label>辉光 <output id="glow-out"></output><input id="glow" type="range" min="0" max="1" step="0.05" value="0.55"></label>
    <div class="actions"><button id="reset">恢复参数</button><button id="export" disabled>导出 PNG</button></div>
    <p class="hint">输出 1664×910 PNG；图片在本页面处理，刷新后需重新上传。</p>
  </aside>
  <main><div class="heading"><b>CG 风格预览</b><span>可拖动画面调整图片位置</span></div><div class="stage" id="stage"><div class="canvas-wrap"><canvas id="preview" width="1664" height="910"></canvas><div id="empty">选择图片，或拖拽图片到这里</div></div></div></main>`;
const $ = (id) => document.getElementById(id);
const preview = $("preview"), stage = $("stage");
const out = document.createElement("canvas"), bloom = document.createElement("canvas");
out.width = W; out.height = H; bloom.width = W / 4; bloom.height = Math.ceil(H / 4);
const renderer = new Renderer(out, bloom);
let photo = null, filename = "";
const defaults = { fit: "cover", tone: "auto", mode: "dither", pixel: "4", exposure: "1", scale: "1", x: "0", y: "0", glow: "0.55" };
const controls = Object.keys(defaults);
let pending;
function render() {
  cancelAnimationFrame(pending);
  pending = requestAnimationFrame(() => {
    for (const id of ["pixel", "exposure", "scale", "x", "y", "glow"]) $(id + "-out").textContent = ["scale", "x", "y", "glow"].includes(id) ? `${Math.round(Number($(id).value) * 100)}%` : $(id).value;
    const ctx = preview.getContext("2d");
    ctx.clearRect(0, 0, W, H);
    if (!photo) return;
    renderer.setMode($("mode").value, W, H, Number($("pixel").value));
    renderer.exposure = Number($("exposure").value);
    const color = $("tone").value;
    const tone = { red: 0, lamp: 1, pale: 2 }[color];
    const factor = ($("fit").value === "cover" ? Math.max(W / photo.width, H / photo.height) : Math.min(W / photo.width, H / photo.height)) * Number($("scale").value);
    const w = photo.width * factor, h = photo.height * factor;
    renderer.frame({
      tone, mono: color === "gray" ? 1 : 0, palette: color === "summer" ? "summer" : undefined,
      draw(g) { g.drawImage(photo, (W - w) / 2 + Number($("x").value) * W, (H - h) / 2 + Number($("y").value) * H, w, h); },
    }, 0);
    ctx.drawImage(out, 0, 0);
    ctx.save(); ctx.filter = "blur(3px)"; ctx.globalCompositeOperation = "screen"; ctx.globalAlpha = Number($("glow").value);
    ctx.drawImage(bloom, 0, 0, W, H); ctx.restore();
  });
}
async function load(file) {
  if (!file || !file.type.startsWith("image/")) { alert("请选择图片文件。"); return; }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image(); img.src = url; await img.decode();
    photo = img; filename = file.name; $("filename").textContent = filename;
    $("empty").hidden = true; $("export").disabled = false; render();
  } catch { alert("图片无法读取，请尝试其他图片。"); }
  finally { URL.revokeObjectURL(url); }
}
$("file").addEventListener("change", (e) => { if (e.target.files[0]) load(e.target.files[0]); });
for (const id of controls) $(id).addEventListener("input", render);
for (const type of ["dragenter", "dragover"]) stage.addEventListener(type, (e) => { e.preventDefault(); stage.classList.add("dragging"); });
for (const type of ["dragleave", "drop"]) stage.addEventListener(type, (e) => { e.preventDefault(); stage.classList.remove("dragging"); });
stage.addEventListener("drop", (e) => load(e.dataTransfer.files[0]));
preview.addEventListener("pointerdown", (e) => {
  if (!photo || e.button !== 0) return;
  e.preventDefault(); preview.setPointerCapture(e.pointerId);
  const rect = preview.getBoundingClientRect(), sx = e.clientX, sy = e.clientY, x = Number($("x").value), y = Number($("y").value);
  const move = (ev) => { $("x").value = Math.max(-1, Math.min(1, x + (ev.clientX - sx) / rect.width)); $("y").value = Math.max(-1, Math.min(1, y + (ev.clientY - sy) / rect.height)); render(); };
  const end = () => { preview.removeEventListener("pointermove", move); preview.removeEventListener("pointerup", end); preview.removeEventListener("pointercancel", end); };
  preview.addEventListener("pointermove", move); preview.addEventListener("pointerup", end); preview.addEventListener("pointercancel", end);
});
$("reset").addEventListener("click", () => { for (const id of controls) $(id).value = defaults[id]; render(); });
$("export").addEventListener("click", () => {
  // 先完成尚未执行的预览更新，再导出与预览一致的画面。
  requestAnimationFrame(() => preview.toBlob((blob) => {
    if (!blob) { alert("导出失败，请重试。"); return; }
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = `${filename.replace(/\.[^.]+$/, "") || "图片"}-CG.png`; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }, "image/png"));
});
render();
