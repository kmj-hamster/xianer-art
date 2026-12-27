// 把场景画面转成屏幕上的“信号”：抖动 / 单色。
// 场景先在一张低分辨率画布上用 Canvas2D 作画，再逐像素读回亮度与色调，用 Bayer 矩阵抖动。

import { H, W, clamp, makeCanvas } from "./lib.js";

// 色调：红磷光、窗灯暖色、雪的浅色取自 tokens 的色系；灰阶只给“画面变黑白”用。
const TONES = {
  red: [[0, "#1e0806"], [0.25, "#5e1c16"], [0.5, "#8c2a22"], [0.8, "#ff4a3d"], [1, "#ffa092"]],
  lamp: [[0, "#1e1006"], [0.25, "#5a3612"], [0.55, "#a8702c"], [0.8, "#e0a24a"], [1, "#ffe2ac"]],
  pale: [[0, "#1e1210"], [0.25, "#4a3430"], [0.55, "#8f6d64"], [0.8, "#f0d2c4"], [1, "#fff6f0"]],
  gray: [[0, "#141414"], [0.25, "#3c3c3c"], [0.55, "#7c7c7c"], [0.8, "#d4d4d4"], [1, "#ffffff"]],
  // 绿只给写了 palette: "summer" 的场景用（夏日的草）。偏橄榄、亮处发暖，和红、暖、浅三色放在一起不跳；别的场景照旧
  green: [[0, "#0a1208"], [0.25, "#24401e"], [0.55, "#4f7a34"], [0.8, "#a2c262"], [1, "#f0f4c4"]],
};
export const TONE_IDS = ["red", "lamp", "pale", "gray", "green"];
export const LEVELS = 24;

const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
function ramp(stops) {
  const out = [];
  for (let i = 0; i < LEVELS; i++) {
    const t = i / (LEVELS - 1);
    let k = 1;
    while (k < stops.length - 1 && stops[k][0] < t) k++;
    const [t0, c0] = stops[k - 1];
    const [t1, c1] = stops[k];
    const u = (t - t0) / (t1 - t0);
    const a = hex(c0);
    const b = hex(c1);
    out.push(a.map((v, j) => Math.round(v + (b[j] - v) * u)));
  }
  return out;
}
export const COLORS = TONE_IDS.map((id) => ramp(TONES[id]));

// 像素归类：偏白偏蓝 → 雪色；黄橙 → 窗灯；其余 → 红
export function toneOf(r, g, b) {
  if (b >= 0.55 * r && g >= 0.6 * r) return 2;
  if (g >= 0.4 * r) return 1;
  return 0;
}

// 同上，但雪色与暖色的分界（b/r = 0.55 上下 0.06）按阈值抖动过渡，渐变天空不会出现一条硬边
function toneDithered(r, g, b, thr) {
  if (g >= 0.6 * r) {
    const k = (b / Math.max(r, 1) - 0.49) / 0.12;
    if (k >= 1 || (k > 0 && k > thr)) return 2;
  }
  return g >= 0.4 * r ? 1 : 0;
}

// 夏日场景的归类：明显偏绿 → 绿，其余照旧（发白的天、灰白的庙、香头的红）
function toneSummer(r, g, b, thr) {
  if (g > 1.15 * r && g >= 0.9 * b) return 4;
  return toneDithered(r, g, b, thr);
}

export const MODES = {
  dither: { label: "抖动", px: 4, levels: 3 },
  mono: { label: "单色", px: 4, levels: 2 },
};

export const BAYER = (() => {
  const m = [[0, 2], [3, 1]];
  let cur = m;
  for (let n = 2; n < 8; n *= 2) {
    const next = [];
    for (let y = 0; y < n * 2; y++) {
      next.push([]);
      for (let x = 0; x < n * 2; x++) {
        next[y].push(4 * cur[y % n][x % n] + m[(y / n) | 0][(x / n) | 0]);
      }
    }
    cur = next;
  }
  return cur.flat().map((v) => (v + 0.5) / 64);
})();

export class Renderer {
  constructor(canvas, bloom) {
    this.out = canvas.getContext("2d");
    this.bloom = bloom.getContext("2d");
    this.exposure = 1;
    this.gain = 1; // 场景自带的曝光系数
    this.fade = 1; // 场景明暗（演出用）：乘在亮度上再抖动，变暗变亮时像素按 Bayer 顺序一颗颗翻转，而不是整体蒙一层
    this.mono = 0; // 画面变黑白的进度：0 彩色，1 全灰；中间按 Bayer 顺序一颗颗翻转
    this.overlayOverBloom = false; // 为真时演出文字画在辉光取样之后，不被辉光模糊（文字方案测试页切换）
    this.setMode("dither");
  }

  setMode(id, width = W, height = H, pixelSize = MODES[id].px) {
    this.modeId = id;
    const m = (this.mode = { ...MODES[id], px: pixelSize });
    this.cols = Math.ceil(width / m.px);
    this.rows = Math.ceil(height / m.px);
    this.src = makeCanvas(this.cols, this.rows);
    this.small = makeCanvas(this.cols, this.rows);
    this.img = this.small.getContext("2d").createImageData(this.cols, this.rows);
    this.sctx = this.src.getContext("2d", { willReadFrequently: true });
  }

  // 亮度 → 0..1：曝光、黑位（压掉暗部底噪）、轻微伽马
  level(L) {
    return Math.pow(clamp((L * this.exposure * this.gain * this.fade - 0.035) / 0.965), 0.95);
  }

  frame(scene, t) {
    this.gain = scene.gain ?? 1;
    this.fade = scene.fade ?? 1;
    this.mono = scene.mono ?? 0;
    const s = this.sctx;
    s.setTransform(1, 0, 0, 1, 0, 0);
    s.globalCompositeOperation = "source-over";
    s.globalAlpha = 1;
    s.fillStyle = "#000";
    s.fillRect(0, 0, this.src.width, this.src.height);
    s.setTransform(this.src.width / W, 0, 0, this.src.height / H, 0, 0);
    scene.draw(s, t);
    s.setTransform(1, 0, 0, 1, 0, 0);
    s.globalCompositeOperation = "source-over";
    s.globalAlpha = 1;
    const data = s.getImageData(0, 0, this.src.width, this.src.height).data;

    this.drawPixels(data, scene);
    const copyBloom = () => this.bloom.drawImage(this.out.canvas, 0, 0, this.bloom.canvas.width, this.bloom.canvas.height);
    if (this.overlayOverBloom) copyBloom();
    if (scene.overlay) scene.overlay(this.out, t);
    if (!this.overlayOverBloom) copyBloom();
  }

  drawPixels(d, scene) {
    const { cols, rows } = this;
    const out = this.img.data;
    const two = this.mode.levels === 2;
    const bg = [12, 4, 4];
    const dimL = Math.round(LEVELS * 0.42);
    const hiL = Math.round(LEVELS * 0.86);
    const classify = scene.palette === "summer" ? toneSummer : toneDithered;
    // lift（0～2，场景给）：亮部（v > 0.5）分两步抬亮，都按 Bayer 顺序一颗颗翻过去（2026-12-08，片尾字幕的天用）：
    // 0～1 把中灰点换成亮色（到 1 时亮天是一片平的亮色，没有中灰和亮色交错的 X 形花纹）；1～2 再把亮色换成最白（LEVELS - 1）
    const lift = scene.lift ?? 0;
    const liftA = Math.min(1, lift);
    const liftB = lift - 1;
    const topL = LEVELS - 1;
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const i = (y * cols + x) * 4;
        const R = d[i];
        const G = d[i + 1];
        const B = d[i + 2];
        const mx = R > G ? (R > B ? R : B) : G > B ? G : B;
        // 翻成灰的像素改按明度取值：不然红光在灰阶里会亮得发白
        const gray = this.mono > 0 && BAYER[((y + 5) & 7) * 8 + ((x + 2) & 7)] < this.mono;
        const v = this.level((gray ? 0.45 * R + 0.4 * G + 0.15 * B : mx) / 255);
        const thr = BAYER[(y & 7) * 8 + (x & 7)];
        let col = bg;
        if (v > 0) {
          const tone = COLORS[gray ? 3 : scene.tone ?? classify(R, G, B, BAYER[((y + 3) & 7) * 8 + ((x + 5) & 7)])];
          if (two) {
            if (v > thr) col = tone[hiL];
          } else if (v > 0.5) {
            let k = (v - 0.5) * 2 > thr ? hiL : dimL;
            if (k === dimL && liftA > 0 && BAYER[((y + 6) & 7) * 8 + ((x + 1) & 7)] < liftA) k = hiL;
            if (k === hiL && liftB > 0 && BAYER[((y + 2) & 7) * 8 + ((x + 5) & 7)] < liftB) k = topL;
            col = tone[k];
          } else if (v * 2 > thr) {
            col = tone[dimL];
          }
        }
        out[i] = col[0];
        out[i + 1] = col[1];
        out[i + 2] = col[2];
        out[i + 3] = 255;
      }
    }

    if (scene.snow) {
      const px = this.mode.px;
      for (const f of scene.snow.flakes) {
        const x = Math.floor(f.x / px);
        const y = Math.floor(f.y / px);
        const lit = scene.flakeLight ? scene.flakeLight(f.x, f.y) : { tone: 2, gain: 0.6 };
        const v = lit.gain * (0.3 + 0.75 * f.z);
        if (v < 0.05 || (two && v < 0.35)) continue;
        const col = COLORS[lit.tone][v > 0.55 ? hiL : dimL];
        const size = f.z > 0.8 ? 2 : 1;
        for (let yy = y; yy < y + size; yy++) {
          for (let xx = x; xx < x + size; xx++) {
            if (xx < 0 || yy < 0 || xx >= cols || yy >= rows) continue;
            const i = (yy * cols + xx) * 4;
            out[i] = col[0];
            out[i + 1] = col[1];
            out[i + 2] = col[2];
          }
        }
      }
    }

    this.small.getContext("2d").putImageData(this.img, 0, 0);
    const o = this.out;
    o.imageSmoothingEnabled = false;
    o.drawImage(this.small, 0, 0, cols * this.mode.px, rows * this.mode.px);
  }
}
