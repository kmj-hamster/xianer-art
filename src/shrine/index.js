import { mountEditor } from "../capsule-editor.js";
import { makeCanvas } from "../film/lib.js";
import { paintSnow } from "./scene.js";

const layouts = {
  header: { label: "页头胶囊", w: 920, h: 430, px: 4, shrineX: .72, scale: 1.9, titleX: .277, titleY: .337, width: .462, gap: .071, ratio: .53 },
  main: { label: "主胶囊", w: 1232, h: 706, px: 5, shrineX: .745, scale: 1.88, titleX: .275, titleY: .36, width: .448, gap: .065, ratio: .55 },
  // 小图的副标题避开雪地亮边。
  small: { label: "小胶囊", w: 462, h: 174, px: 2, shrineX: .76, scale: 2.04, titleX: .30, titleY: .277, width: .512, gap: .068, ratio: .59 },
};
const defaults = size => ({
  ...layouts[size], title: "九九冬至", subtitle: "连环案", light: 1, bloom: .55,
});

const groups = {
  "标题排版": [
    ["title", "主标题", "text", 10],
    ["subtitle", "副标题", "text", 10],
    ["titleX", "水平位置", .2, .4, .001],
    ["titleY", "垂直位置", .2, .54, .001],
    ["width", "标题宽度", .24, .59, .001],
    ["ratio", "副标题比例", .3, .85, .01],
    ["gap", "两行间距", 0, .2, .001],
  ],
  "灯光与质感": [
    ["shrineX", "小庙位置", .6, .82, .001],
    ["scale", "小庙大小", 1.25, 2.5, .01],
    ["light", "庙后暖光", .25, 1.6, .01],
    ["px", "网点间距", 1, 8, 1],
    ["bloom", "辉光", 0, 1, .01],
  ],
};

// 用原小庙图的字形取样方式，去掉每个字两侧的空列，保留同一行的基线。
function glyphPixels(text, gap) {
  const c = makeCanvas(40, 24);
  const ctx = c.getContext("2d", { willReadFrequently: true });
  ctx.font = '12px "Fusion Pixel"';
  ctx.fillStyle = "#fff";
  const glyphs = [];
  for (const ch of text) {
    ctx.clearRect(0, 0, 40, 24);
    ctx.fillText(ch, 2, 16);
    const { data } = ctx.getImageData(0, 0, 40, 24);
    const px = [];
    for (let y = 0; y < 24; y++) for (let x = 0; x < 40; x++) if (data[(y * 40 + x) * 4 + 3] >= 128) px.push([x, y]);
    if (!px.length) continue;
    const left = Math.min(...px.map(([x]) => x));
    glyphs.push(px.map(([x, y]) => [x - left, y]));
  }
  const top = Math.min(...glyphs.flat().map(([, y]) => y));
  let cursor = 0;
  return glyphs.flatMap((px) => {
    const placed = px.map(([x, y]) => [x + cursor, y - top]);
    cursor += Math.max(...px.map(([x]) => x)) + 1 + gap;
    return placed;
  });
}

function drawLine(ctx, text, cx, top, maxWidth, unitLimit, secondary) {
  const pixels = glyphPixels(text, secondary ? 5 : 2);
  if (!pixels.length) return 0;
  const cols = Math.max(...pixels.map(([x]) => x)) + 1;
  const rows = Math.max(...pixels.map(([, y]) => y)) + 1;
  const unit = Math.min(maxWidth / cols, unitLimit);
  const w = cols * unit;
  const h = rows * unit;
  const left = cx - w / 2;
  // 像素边界对齐，避免非整数倍率下相邻笔画出现细缝。
  const ink = new Path2D();
  for (const [x, y] of pixels) {
    const x0 = Math.round(left + x * unit);
    const y0 = Math.round(top + y * unit);
    ink.rect(x0, y0, Math.round(left + (x + 1) * unit) - x0, Math.round(top + (y + 1) * unit) - y0);
  }
  ctx.save();
  ctx.fillStyle = secondary ? "rgba(6,2,2,.85)" : "rgba(6,2,2,.65)";
  ctx.filter = `blur(${2 * unit}px)`;
  ctx.fillRect(left - 2 * unit, top - unit, w + 4 * unit, h + 2 * unit);
  ctx.restore();
  ctx.save();
  ctx.shadowBlur = 2.4 * unit;
  ctx.shadowColor = secondary ? "#d17956" : "#ff3829";
  ctx.fillStyle = secondary ? "#ffe7cb" : "#ff4a3d";
  ctx.fill(ink);
  ctx.restore();
  return h;
}

async function createStudio(canvas) {
  await document.fonts.load('12px "Fusion Pixel"');
  let background;
  return (s, titleOnly) => {
    if (!titleOnly) background = paintSnow(s);
    const { w, h, titleX, titleY, title, subtitle, width, gap, ratio, bloom } = s;
    const layer = makeCanvas(w, h);
    const ctx = layer.getContext("2d");
    ctx.drawImage(background, 0, 0);
    const cx = titleX * w;
    const lineWidth = Math.min(width * w, 2 * cx - w * .04);
    const unit = lineWidth / 50;
    const top = titleY * h - 5.5 * unit;
    const height = drawLine(ctx, title, cx, top, lineWidth, unit * 1.3, false);
    drawLine(ctx, subtitle, cx, top + height + gap * h, lineWidth, ratio * unit, true);

    // 保留旧版成图的滤色辉光和暗角。导出与预览共用此画布。
    canvas.width = w;
    canvas.height = h;
    canvas.setAttribute("aria-label", title + subtitle);
    const out = canvas.getContext("2d");
    out.drawImage(layer, 0, 0);
    out.save();
    out.globalCompositeOperation = "screen";
    out.globalAlpha = bloom;
    out.filter = `blur(${w / 460}px)`;
    out.drawImage(layer, 0, 0);
    out.restore();
    const vignette = out.createRadialGradient(w/2, h/2, h*.45, w/2, h/2, w*.62);
    vignette.addColorStop(0, "rgba(0,0,0,0)");
    vignette.addColorStop(1, "rgba(0,0,0,.35)");
    out.fillStyle = vignette;
    out.fillRect(0, 0, w, h);
  };
}

mountEditor({
  id: "shrine", groups, layouts, defaults, createStudio,
  errorMessage: "无法生成小庙预览，请检查本地字体与画布支持。",
});
