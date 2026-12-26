// 雪夜标题，沿用游戏里的渐变、字标缺口和窗灯时序。
import { COVER_TEXT } from "./defaults.js";
import { H, W, clamp, makeCanvas, rng, smooth } from "../film/lib.js";
import { createCover } from "./winter.js";

// 字区：左边一列从 MARK.x 起，字标、细线、副标题、按钮（按钮的位置在 film.css 的 .title-menu，与这里对齐）
export const MARK = { x: 140, y: 196, size: 192 };

// 左边的黑：上半截边界是直的（到 VEIL.solid 纯黑，到 VEIL.clear 完全露出画面）；从 VEIL.from 往下，
// 边界像“儿”的撇一样渐渐往左甩一点，到画面底边多伸出 VEIL.sweep——整体还是竖的，只在尾巴上缓缓甩出
export const VEIL = { solid: 500, clear: 860, from: 500, sweep: 140 };
const reach = (y) => VEIL.sweep * Math.pow(clamp((y - VEIL.from) / (H - VEIL.from)), 2.2);
export const veilAt = (x, y = 0) => smooth(VEIL.solid - reach(y), VEIL.clear - reach(y), x); // 0 全黑 … 1 不挡

// 一层渐变遮罩，画在场景上（之后照常抖动，渐变处是一颗颗的点过渡）。strength：最浓处多浓；color：遮罩的颜色
// （雪夜是黑）。形状不随时间变，按 strength、color 各画一张半分辨率的图存着
const veils = new Map();
export function drawVeil(c, strength = 1, color = [0, 0, 0]) {
  const key = `${strength}|${color}`;
  let veil = veils.get(key);
  if (!veil) {
    veil = makeCanvas(W / 2, Math.ceil(H / 2));
    const g = veil.getContext("2d");
    const img = g.createImageData(veil.width, veil.height);
    for (let y = 0; y < veil.height; y++) {
      for (let x = 0; x < veil.width; x++) img.data.set([...color, 255 * strength * (1 - veilAt(x * 2, y * 2))], (y * veil.width + x) * 4);
    }
    g.putImageData(img, 0, 0);
    veils.set(key, veil);
  }
  c.drawImage(veil, 0, 0, W, veil.height * 2);
}

// ——— 字标与副标题：12px 像素字按整格放大（字标 16 倍，粗像素），字标上再刻扫描线 ———
const fontReady = () => typeof document === "undefined" || document.fonts?.check?.('12px "Fusion Pixel"') !== false;

function pixelLine(text, gap) {
  const c = makeCanvas([...text].length * (12 + gap) - gap, 14);
  const g = c.getContext("2d");
  g.font = '12px "Fusion Pixel"';
  g.fillStyle = "#fff";
  g.textBaseline = "top";
  [...text].forEach((k, i) => g.fillText(k, i * (12 + gap), 1));
  const img = g.getImageData(0, 0, c.width, c.height);
  for (let i = 3; i < img.data.length; i += 4) img.data[i] = img.data[i] > 110 ? 255 : 0;
  g.putImageData(img, 0, 0);
  return c;
}

// 竖笔挖缺口：竖笔上的格子在外侧被啃掉四分之一宽，笔画不那么实。按固定的种子挑格子，每次画出来一样。
// zones[i]：第 i 个字从第几列起挑（12px 字里的列）。挑的过程照旧走完（种子序列不变），
// 但只在“山”中间那一竖的最下面几格真的挖（2026-12-15 定：别处的都撤回）
function erode(src, g, scale, gap, zones) {
  const { width: w, height: h } = src;
  const d = src.getContext("2d").getImageData(0, 0, w, h).data;
  const on = (x, y) => x >= 0 && y >= 0 && x < w && y < h && d[(y * w + x) * 4 + 3] > 0;
  const r = rng(5);
  const q = scale / 4;
  // “山”中间那一竖：仙字（第 0 个字）第 zones[0] 列以后最高的那一列；只挖它最下面 4 格
  let mid = -1;
  let top = Infinity;
  let bottom = -1;
  for (let x = zones[0]; x < 12; x++) {
    for (let y = 0; y < h; y++) {
      if (!on(x, y)) continue;
      if (y < top) [top, mid] = [y, x];
      break;
    }
  }
  for (let y = 0; y < h; y++) if (on(mid, y)) bottom = y;
  const keep = (x, y) => x === mid && y >= bottom - 3;
  g.globalCompositeOperation = "destination-out";
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!on(x, y)) continue;
      const ch = Math.floor(x / (12 + gap));
      const from = zones[ch];
      if (from == null || x - ch * (12 + gap) < from) continue;
      const vertical = on(x, y - 1) && on(x, y + 1) && !(on(x - 1, y) && on(x + 1, y));
      if (!vertical || r() > 0.32) continue;
      // 啃外侧：哪边空着啃哪边，两边都空就随机一边
      const right = !on(x + 1, y) && (on(x - 1, y) || r() < 0.5);
      if (keep(x, y)) g.fillRect(x * scale + (right ? scale - q : 0), y * scale, q, scale);
    }
  }
}

// 放大、染色；字标每 6px 刮掉 lines px（0 不刮），像显像管的扫描线；zones 见 erode
const art = new Map();
function pixelArt(key, text, gap, scale, color, lines, zones = null) {
  const last = art.get(key);
  if (last?.text === text) return last.canvas;
  const src = pixelLine(text, gap);
  const c = makeCanvas(src.width * scale, src.height * scale);
  const g = c.getContext("2d");
  g.imageSmoothingEnabled = false;
  g.drawImage(src, 0, 0, c.width, c.height);
  g.globalCompositeOperation = "source-in";
  g.fillStyle = color;
  g.fillRect(0, 0, c.width, c.height);
  if (zones) erode(src, g, scale, gap, zones);
  if (lines) {
    g.globalCompositeOperation = "destination-out";
    for (let y = 4; y < c.height; y += 6) g.fillRect(0, y, c.width, lines);
  }
  if (fontReady()) art.set(key, { text, canvas: c }); // 字体还没载入时不记住，下一帧再画
  return c;
}

// 与主游戏相同的字标区域。换图不重画雪景，透明图保留自身颜色和描边。
export function drawTitleMark(o, { title = COVER_TEXT.title, subtitle = COVER_TEXT.subtitle,
  image = null, zoom = 1, dx = 0, dy = 0 } = {}) {
  const width = 400;
  o.save();
  if (image || title) {
    const logo = image || pixelArt("mark", title, 1, 16, "#ff4a3d", 2, title === "仙儿" ? [5, 6] : null);
    const fit = image ? Math.min(width / logo.width, MARK.size / logo.height) : Math.min(1, width / logo.width);
    const w = Math.round(logo.width * fit * zoom);
    const h = Math.round(logo.height * fit * zoom);
    o.save();
    o.imageSmoothingEnabled = Boolean(image);
    if (!image) {
      o.shadowColor = "rgba(200,40,28,0.75)";
      o.shadowBlur = 24;
    }
    o.drawImage(logo, MARK.x + dx, MARK.y + Math.round((MARK.size - h) / 2) + dy, w, h);
    o.restore();
  }
  if (subtitle) {
    o.fillStyle = "rgba(217,185,168,0.35)";
    o.fillRect(MARK.x + 4, MARK.y + MARK.size + 40, width - 8, 2);
    const sub = pixelArt("sub", subtitle, 6, 3, "#d9b9a8", 0);
    const fit = Math.min(1, width / sub.width);
    o.imageSmoothingEnabled = false;
    o.drawImage(sub, MARK.x + 2, MARK.y + MARK.size + 70, Math.round(sub.width * fit), Math.round(sub.height * fit));
  }
  o.restore();
}

// 原封面往右挪的距离：窗落在渐变右边的画面中间，门和春联退进渐变里，柴火垛出了右边
const SHIFT = 70;

export function createTitle(branding) {
  // 窗光照不到的中段（渐变刚露出来的地方）加一层冷的微光：房檐的雪、墙、院里的雪和门隐约看得见，中间不空
  // 门和春联落在渐变里只剩零星的点，不画
  const cover = createCover({ still: true, door: false, moon: { x: 640, y: 560, r: 700, alpha: 0.2 } });
  return {
    id: "cover",
    label: "封面",
    snow: cover.snow,

    // 点了开始游戏（新游戏、继续）：窗灯闪一下，人影消失。用过一次的封面回标题时换新的
    leave() {
      cover.leave();
    },
    get left() {
      return cover.left;
    },

    update(dt, t) {
      cover.update(dt, t);
    },

    // 雪花按挪过以后的位置取光；被黑挡住的地方不画
    flakeLight(x, y) {
      const lit = cover.flakeLight(x - SHIFT, y);
      return { tone: lit.tone, gain: lit.gain * veilAt(x, y) };
    },

    draw(c, t) {
      c.save();
      c.translate(SHIFT, 0);
      cover.draw(c, t);
      c.restore();
      drawVeil(c);
    },

    overlay(o) {
      drawTitleMark(o, branding);
    },
  };
}
