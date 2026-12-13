// Steam 素材的合成：在一张 w×h 的画布上依次画 底色 → 边框 → 标题 → 泛光 → 整体亮度 → CRT 特效（抬黑位、颗粒、扫描线、暗角、反光）
// → 逐像素的弧面玻璃和色差。全部在画布里做，预览和导出的 PNG 是同一张图。
// 特效的默认值都取自游戏（src/shell/crt.css、src/shell/film.css、src/styles/tokens.css），数值的含义和游戏里一样。
//
// 想加别的内容（插画、CG、人物剪影……）：在 drawContent() 里画，它在边框和标题之前、底色之后。
import { drawBorder } from "./borders.js";

// 游戏的颜色（src/styles/tokens.css）
export const COLORS = {
  red: "#ff4a3d",
  "red-hot": "#ff7466",
  "red-dim": "#8c2a22",
  "red-dim-ui": "#c04236",
  "red-low": "#5e1c16",
  "red-faint": "#3a100c",
  body: "#cfae96",
  lamp: "#e0a24a",
  white: "#fff3ea",
};
export const BACKGROUNDS = { screen: "#0c0404", paper: "#140807", black: "#000000" };

// 每种尺寸各自的版式（比例都是相对画面的）；presets.js 里的 text 盖在这上面
export const LAYOUT = {
  titleH: 0.4, // 主标题的像素字高（12 原始像素）占画面高的比例；按整数倍放大，所以实际会略小
  maxW: 0.78, // 主标题最宽占画面宽的比例
  subRatio: 0.26, // 副标题的放大倍数 / 主标题的放大倍数
  gap: 1.6, // 主副标题之间的空隙（主标题一个像素块的倍数）
  offsetY: 0, // 整组文字上下偏移（画面高的比例，正数往下）
  inset: 0.045, // 边框离画面边缘的距离（画面短边的比例）
};

export const DEFAULTS = {
  bg: "screen", // screen 屏幕底色 | paper 阅读面底色 | black 纯黑 | transparent 透明
  showText: true,
  title: "仙儿",
  subtitle: "Solstice '99",
  titleSpacing: 1, // 主标题字间距（像素字的原始像素）
  subSpacing: 1,
  subFont: "pixel", // pixel 像素字放大（和主标题同一种字）| vt323 游戏里数字用的等宽字
  titleFill: "solid", // solid 实心 | dots 网点 | outline 空心描边 | dither 上亮下暗的抖动
  titleColor: "red",
  subColor: "red-dim-ui",
  border: "double",
  borderColor: "red",
  lineW: 4, // 边框线宽（px，乘特效像素倍数）
  borderGap: 6, // 双线框两道线之间、点阵框的点距（px）
  unit: 1, // 特效像素倍数：扫描线周期、颗粒、边框线宽一起放大（大图可以调到 2）
  layouts: {}, // 每种尺寸的版式：{ [presetId]: { titleH, ... } }
  fx: {
    glow: 2, // 文字近光（游戏 24px 正文上是 2px；按标题放大倍数等比放大）
    brightness: 1.35, // 游戏的全局亮度
    bloom: { on: true, a: 0.55, r: 3 }, // 泛光：缩小 4 倍的副本模糊后滤色叠回（演出画面同款）
    lift: { on: true, v: 10 }, // 抬黑位：滤色叠一层 rgb(v, v*0.6, v*0.5)
    grain: { on: true, a: 0.1 }, // 动态颗粒（这里是静止的一帧）
    scan: { on: true, a: 0.2, period: 4 }, // 柔边扫描线
    vignette: { on: true, a: 0.55 }, // 暗角
    glare: { on: true, a: 0.045 }, // 左上方的玻璃反光
    warp: { on: false, k: 0.012 }, // 弧面玻璃（游戏是 0.012；四角收进黑里，宣传图默认不开）
    fringe: { on: false, px: 1, a: 0.35 }, // 色差（质感台里的试验效果）
  },
};

const clone = (o) => JSON.parse(JSON.stringify(o));

// 设置 + 尺寸：盖上尺寸自己的版式和强制项
export function resolve(settings, preset) {
  const s = { ...clone(DEFAULTS), ...clone(settings) };
  s.fx = { ...clone(DEFAULTS.fx), ...clone(settings.fx || {}) };
  s.layout = { ...LAYOUT, ...(preset.text || {}), ...((settings.layouts || {})[preset.id] || {}) };
  Object.assign(s, preset.force || {});
  return s;
}

function canvas(w, h) {
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
}

// 可复现的随机数：同一组设置导出几次都是同一张图
function rng(seed) {
  let x = seed >>> 0 || 1;
  return () => {
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    return (x >>> 0) / 4294967296;
  };
}

// ---------- 像素字 ----------

// 在原始像素大小（12px）上画出文字，二值化，裁掉四周的空白：放大时按整数倍最近邻放大，笔画是方方正正的像素块
function glyphMask(text, font, spacing) {
  const probe = canvas(4, 4).getContext("2d");
  probe.font = font;
  const chars = [...text];
  const widths = chars.map((ch) => probe.measureText(ch).width);
  const m = probe.measureText(text || " ");
  const asc = Math.ceil(m.fontBoundingBoxAscent ?? 12);
  const desc = Math.ceil(m.fontBoundingBoxDescent ?? 4);
  const totalW = widths.reduce((a, b) => a + b, 0) + spacing * Math.max(0, chars.length - 1);
  const c = canvas(Math.ceil(totalW) + 4, asc + desc + 4);
  const g = c.getContext("2d");
  g.font = font;
  g.fillStyle = "#fff";
  g.textBaseline = "alphabetic";
  let x = 2;
  chars.forEach((ch, i) => {
    g.fillText(ch, x, asc + 2);
    x += widths[i] + spacing;
  });
  const img = g.getImageData(0, 0, c.width, c.height);
  const d = img.data;
  let x0 = c.width, y0 = c.height, x1 = -1, y1 = -1;
  for (let y = 0; y < c.height; y++) {
    for (let xx = 0; xx < c.width; xx++) {
      const i = (y * c.width + xx) * 4;
      const on = d[i + 3] >= 128;
      d[i] = d[i + 1] = d[i + 2] = 255;
      d[i + 3] = on ? 255 : 0;
      if (on) {
        x0 = Math.min(x0, xx); x1 = Math.max(x1, xx);
        y0 = Math.min(y0, y); y1 = Math.max(y1, y);
      }
    }
  }
  if (x1 < 0) return canvas(1, 1);
  g.putImageData(img, 0, 0);
  const out = canvas(x1 - x0 + 1, y1 - y0 + 1);
  out.getContext("2d").drawImage(c, -x0, -y0);
  return out;
}

// 空心：只留笔画的外沿一圈（上下左右有空的像素）
function outlineOf(mask) {
  const out = canvas(mask.width + 2, mask.height + 2);
  const g = out.getContext("2d");
  g.drawImage(mask, 1, 1);
  const img = g.getImageData(0, 0, out.width, out.height);
  const d = img.data;
  const W = out.width;
  const on = (x, y) => x >= 0 && y >= 0 && x < W && y < out.height && d[(y * W + x) * 4 + 3] > 0;
  const keep = new Uint8Array(W * out.height);
  for (let y = 0; y < out.height; y++) {
    for (let x = 0; x < W; x++) {
      // 笔画里的像素挨着空白，或空白挨着笔画：取笔画外面那一圈，字形不变细
      if (!on(x, y) && (on(x - 1, y) || on(x + 1, y) || on(x, y - 1) || on(x, y + 1))) keep[y * W + x] = 1;
    }
  }
  for (let i = 0; i < keep.length; i++) d[i * 4 + 3] = keep[i] ? 255 : 0;
  g.putImageData(img, 0, 0);
  return out;
}

const BAYER4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);

// 放大后的字上色：实心 / 网点 / 抖动；返回一张和放大后同尺寸的画布
function paintGlyphs(mask, k, fill, color) {
  const src = fill === "outline" ? outlineOf(mask) : mask;
  const c = canvas(src.width * k, src.height * k);
  const g = c.getContext("2d");
  g.imageSmoothingEnabled = false;
  g.drawImage(src, 0, 0, c.width, c.height);
  g.globalCompositeOperation = "source-in";
  if (fill === "dots") {
    // 棋盘网点：一格 cell 像素，笔画里隔一格亮一格
    const cell = Math.max(1, Math.round(k / 4));
    const p = canvas(cell * 2, cell * 2);
    const pg = p.getContext("2d");
    pg.fillStyle = color;
    pg.fillRect(0, 0, cell, cell);
    pg.fillRect(cell, cell, cell, cell);
    g.fillStyle = g.createPattern(p, "repeat");
  } else if (fill === "dither") {
    // 上亮下暗：亮度从 1 降到 0.35，按 4×4 Bayer 顺序把像素换成暗一档的颜色
    const cell = Math.max(1, Math.round(k / 3));
    const dim = COLORS["red-low"];
    g.fillStyle = color;
    g.fillRect(0, 0, c.width, c.height);
    g.fillStyle = dim;
    for (let y = 0; y < c.height; y += cell) {
      const level = 1 - 0.65 * (y / c.height);
      for (let x = 0; x < c.width; x += cell) {
        const t = BAYER4[((y / cell) & 3) * 4 + ((x / cell) & 3)];
        if (t > level) g.fillRect(x, y, cell, cell);
      }
    }
  } else {
    g.fillStyle = color;
  }
  if (fill !== "dither") g.fillRect(0, 0, c.width, c.height);
  return c;
}

// 主标题 + 副标题，整组在画面正中（offsetY 上下挪）
function drawTitle(g, w, h, s) {
  const L = s.layout;
  const mask = glyphMask(s.title, '12px "Fusion Pixel"', s.titleSpacing);
  const k = Math.max(1, Math.floor(Math.min((h * L.titleH) / 12, (w * L.maxW) / mask.width)));
  const title = paintGlyphs(mask, k, s.titleFill, COLORS[s.titleColor]);

  let sub = null;
  if (s.subtitle) {
    const k2 = Math.max(1, Math.round(k * L.subRatio));
    if (s.subFont === "vt323") {
      const px = k2 * 16;
      const probe = canvas(4, 4).getContext("2d");
      probe.font = `${px}px VT323`;
      const m = probe.measureText(s.subtitle);
      const asc = Math.ceil(m.actualBoundingBoxAscent);
      sub = canvas(m.width + s.subSpacing * k2 * s.subtitle.length + 4, asc + Math.ceil(m.actualBoundingBoxDescent) + 4);
      const sg = sub.getContext("2d");
      sg.font = `${px}px VT323`;
      sg.letterSpacing = `${s.subSpacing * k2}px`;
      sg.fillStyle = COLORS[s.subColor];
      sg.fillText(s.subtitle, 2, asc + 2);
    } else {
      sub = paintGlyphs(glyphMask(s.subtitle, '12px "Fusion Pixel"', s.subSpacing), k2, "solid", COLORS[s.subColor]);
    }
  }

  const gap = sub ? Math.round(L.gap * k) : 0;
  const groupH = title.height + gap + (sub ? sub.height : 0);
  const top = Math.round((h - groupH) / 2 + L.offsetY * h);
  const glow = (s.fx.glow * k) / 2;
  const put = (img, x, y, color) => {
    g.save();
    if (glow > 0) {
      g.shadowColor = color;
      g.shadowBlur = glow;
    }
    g.drawImage(img, x, y);
    g.restore();
  };
  put(title, Math.round((w - title.width) / 2), top, COLORS[s.titleColor]);
  if (sub) put(sub, Math.round((w - sub.width) / 2), top + title.height + gap, COLORS[s.subColor]);
}

// 留给设计师：在这里画别的内容（底色之后、边框和标题之前）。g 是 w×h 的画布，s 是当前设置（s.layout 是这一尺寸的版式）
function drawContent(g, w, h, s) {}

// ---------- CRT 特效 ----------

let grainTile = null;
function grain() {
  if (grainTile) return grainTile;
  // 和游戏的颗粒图同一算法（src/shell/crt-grain.js）：灰度平方，多数偏暗、少数亮点，带一点暖色
  const c = canvas(256, 256);
  const g = c.getContext("2d");
  const img = g.createImageData(256, 256);
  const r = rng(99);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = r() ** 2 * 255;
    img.data[i] = v;
    img.data[i + 1] = v * 0.86;
    img.data[i + 2] = v * 0.8;
    img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return (grainTile = c);
}

// 双线性取样
function sample(d, w, h, x, y, ch) {
  if (x < 0 || y < 0 || x > w - 1 || y > h - 1) return ch === 3 ? 255 : 0;
  const x0 = Math.floor(x), y0 = Math.floor(y);
  const x1 = Math.min(w - 1, x0 + 1), y1 = Math.min(h - 1, y0 + 1);
  const fx = x - x0, fy = y - y0;
  const a = d[(y0 * w + x0) * 4 + ch], b = d[(y0 * w + x1) * 4 + ch];
  const c = d[(y1 * w + x0) * 4 + ch], e = d[(y1 * w + x1) * 4 + ch];
  return (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + e * fx) * fy;
}

// 弧面玻璃（和游戏 crt-warp.js 同一公式：取样点 = 输出点 + n × 半宽 × k × r²）与色差（红往左、青往右错开）
function pixelPass(g, w, h, fx, opaque) {
  const warp = fx.warp.on && opaque ? fx.warp.k : 0;
  const fr = fx.fringe.on ? fx.fringe : null;
  if (!warp && !fr) return;
  const src = g.getImageData(0, 0, w, h);
  const d = src.data;
  const out = g.createImageData(w, h);
  const o = out.data;
  for (let j = 0; j < h; j++) {
    const ny = ((j + 0.5) / h) * 2 - 1;
    for (let i = 0; i < w; i++) {
      const nx = ((i + 0.5) / w) * 2 - 1;
      const r2 = nx * nx + ny * ny;
      const sx = i + nx * (w / 2) * warp * r2;
      const sy = j + ny * (h / 2) * warp * r2;
      const k = (j * w + i) * 4;
      let r = sample(d, w, h, sx, sy, 0);
      const gg = sample(d, w, h, sx, sy, 1);
      let b = sample(d, w, h, sx, sy, 2);
      const a = sample(d, w, h, sx, sy, 3);
      if (fr) {
        r += (sample(d, w, h, sx + fr.px, sy, 0) - r) * fr.a;
        b += (sample(d, w, h, sx - fr.px, sy, 2) - b) * fr.a * 0.6;
      }
      const outside = warp && (sx < 0 || sy < 0 || sx > w - 1 || sy > h - 1);
      o[k] = outside ? 0 : r;
      o[k + 1] = outside ? 0 : gg;
      o[k + 2] = outside ? 0 : b;
      o[k + 3] = outside ? 255 : a;
    }
  }
  g.putImageData(out, 0, 0);
}

function crt(g, w, h, s, opaque) {
  const fx = s.fx;
  const u = s.unit;
  // CRT 层只叠在有画的地方：透明底（库 Logo）时用 source-atop，不给透明处上色
  const over = opaque ? "screen" : "source-atop";
  g.save();
  if (fx.lift.on && opaque) {
    g.globalCompositeOperation = "screen";
    const v = fx.lift.v;
    g.fillStyle = `rgb(${v}, ${Math.round(v * 0.6)}, ${Math.round(v * 0.5)})`;
    g.fillRect(0, 0, w, h);
  }
  if (fx.grain.on) {
    const tile = canvas(512 * u, 512 * u);
    const tg = tile.getContext("2d");
    tg.imageSmoothingEnabled = false;
    tg.drawImage(grain(), 0, 0, tile.width, tile.height);
    g.globalCompositeOperation = over;
    g.globalAlpha = fx.grain.a;
    g.fillStyle = g.createPattern(tile, "repeat");
    g.fillRect(0, 0, w, h);
    g.globalAlpha = 1;
  }
  if (fx.scan.on) {
    const p = Math.max(2, Math.round(fx.scan.period * u));
    const line = canvas(1, p);
    const lg = line.getContext("2d");
    const grad = lg.createLinearGradient(0, 0, 0, p);
    grad.addColorStop(0, "rgba(0,0,0,0)");
    grad.addColorStop(0.5, `rgba(0,0,0,${fx.scan.a})`);
    grad.addColorStop(1, "rgba(0,0,0,0)");
    lg.fillStyle = grad;
    lg.fillRect(0, 0, 1, p);
    g.globalCompositeOperation = opaque ? "source-over" : "source-atop";
    g.fillStyle = g.createPattern(line, "repeat");
    g.fillRect(0, 0, w, h);
  }
  if (fx.vignette.on && opaque) {
    // 椭圆暗角：中心到 55% 透明，到四角 a
    g.globalCompositeOperation = "source-over";
    g.save();
    g.translate(w / 2, h / 2);
    g.scale((w / 2) * Math.SQRT2, (h / 2) * Math.SQRT2);
    const v = g.createRadialGradient(0, 0, 0, 0, 0, 1);
    v.addColorStop(0.55, "rgba(0,0,0,0)");
    v.addColorStop(1, `rgba(0,0,0,${fx.vignette.a})`);
    g.fillStyle = v;
    g.fillRect(-1, -1, 2, 2);
    g.restore();
  }
  if (fx.glare.on && opaque) {
    const cx = w * 0.28, cy = h * 0.22;
    const R = Math.hypot(w - cx, h - cy);
    const v = g.createRadialGradient(cx, cy, 0, cx, cy, R);
    v.addColorStop(0, `rgba(255,220,210,${fx.glare.a})`);
    v.addColorStop(0.42, "rgba(255,220,210,0)");
    g.globalCompositeOperation = "screen";
    g.fillStyle = v;
    g.fillRect(0, 0, w, h);
  }
  g.restore();
}

// ---------- 合成 ----------

export function compose(settings, preset) {
  const s = resolve(settings, preset);
  const { w, h } = preset;
  const opaque = s.bg !== "transparent";
  const out = canvas(w, h);
  const g = out.getContext("2d", { willReadFrequently: true });

  if (opaque) {
    g.fillStyle = BACKGROUNDS[s.bg] || BACKGROUNDS.screen;
    g.fillRect(0, 0, w, h);
  }
  drawContent(g, w, h, s);
  drawBorder(g, w, h, { style: s.border, color: COLORS[s.borderColor], lineW: s.lineW * s.unit, gap: s.borderGap * s.unit, inset: Math.round(Math.min(w, h) * s.layout.inset), unit: s.unit });
  if (s.showText && s.title) drawTitle(g, w, h, s);

  // 泛光：缩小 4 倍、模糊、滤色叠回
  if (s.fx.bloom.on) {
    const small = canvas(Math.ceil(w / 4), Math.ceil(h / 4));
    small.getContext("2d").drawImage(out, 0, 0, small.width, small.height);
    g.save();
    g.filter = `blur(${s.fx.bloom.r}px)`;
    g.globalCompositeOperation = opaque ? "screen" : "lighter";
    g.globalAlpha = s.fx.bloom.a;
    g.drawImage(small, 0, 0, w, h);
    g.restore();
  }

  // 整体亮度（游戏给整块画面加的 brightness 滤镜）
  if (s.fx.brightness !== 1) {
    const copy = canvas(w, h);
    copy.getContext("2d").drawImage(out, 0, 0);
    g.clearRect(0, 0, w, h);
    g.save();
    g.filter = `brightness(${s.fx.brightness})`;
    g.drawImage(copy, 0, 0);
    g.restore();
  }

  crt(g, w, h, s, opaque);
  pixelPass(g, w, h, s.fx, opaque);
  return out;
}
