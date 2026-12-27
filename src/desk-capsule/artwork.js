import { makeCanvas } from "../film/lib.js";
import chen from "../../设计师素材/头像/1088px/01-陈雪.png";
import li from "../../设计师素材/头像/1088px/02-李小云.png";
import gang from "../../设计师素材/头像/1088px/08-关山岗.png";

export async function loadArtwork() {
  await Promise.all([document.fonts.load('12px "Fusion Pixel"'), document.fonts.load('12px VT323')]);
  const faces = await Promise.all([chen, li, gang].map(async src => {
    const img = new Image();
    img.src = src;
    await img.decode();
    return img;
  }));
  return { faces, title: glyph("仙儿", 4.6), subtitle: glyph("冬至悬案", 5) };
}

// 更新显像管原有的三通道贴图。R 为线稿，G 和 B 为近、远两层散射。
export function drawSignal(tube, faces, strength, screenImage = null) {
  const c = tube.image.getContext("2d");
  const { width: w, height: h } = tube.image;
  const page = makeCanvas(w, h);
  const g = page.getContext("2d");
  g.fillStyle = g.strokeStyle = "#fff";
  g.lineWidth = 6;
  if (screenImage) {
    const scale = Math.min(w / screenImage.width, h / screenImage.height);
    const iw = screenImage.width * scale, ih = screenImage.height * scale;
    g.drawImage(screenImage, (w - iw) / 2, (h - ih) / 2, iw, ih);
    const pixels = g.getImageData(0, 0, w, h);
    for (let i = 0; i < pixels.data.length; i += 4) {
      const d = pixels.data;
      d[i + 3] = d[i + 3] * ((d[i] * .2126 + d[i + 1] * .7152 + d[i + 2] * .0722) / 255) * Math.min(1, strength);
      d[i] = d[i + 1] = d[i + 2] = 255;
    }
    g.putImageData(pixels, 0, 0);
  } else {
  faces.forEach((face, i) => {
    g.save();
    g.translate(342 + 514 * i, 411);
    if (i === 2) g.scale(-1, 1);
    g.globalAlpha = Math.min(1, strength * (i === 1 ? .94 : .63));
    g.drawImage(face, -213, -213, 426, 426);
    g.globalAlpha = (i === 1 ? .44 : .17) * strength;
    g.strokeRect(-222, -222, 444, 444);
    g.restore();
  });
  g.save();
  g.globalCompositeOperation = "source-in";
  g.fillRect(0, 0, w, h);
  g.restore();

  // 每次重绘都从同一个种子开始，确保播放位置和波形不变。
  let seed = 13;
  const rand = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  for (let k = 0; k < 150; k++) {
    const amp = 11 + 102 * (.2 + .8 * rand()) * (.5 + .5 * Math.sin(k * .175)) * (.5 + .5 * rand());
    g.globalAlpha = Math.min(1, strength * (k < 92 ? .86 : .275));
    g.fillRect(112 + k * 10, 779 - amp, 6, 2 * amp);
  }
  g.globalAlpha = Math.min(1, strength);
  g.fillRect(1031, 678, 6, 202);
  g.globalAlpha = 1;
  }
  c.save();
  c.fillStyle = "#000";
  c.fillRect(0, 0, w, h);
  c.globalCompositeOperation = "lighter";
  g.globalCompositeOperation = "source-in";
  for (const [ink, blur] of [["#f00", 0], ["#0f0", 3], ["#00f", 17]]) {
    g.fillStyle = ink;
    g.fillRect(0, 0, w, h);
    c.filter = blur ? `blur(${blur}px)` : "none";
    c.globalAlpha = 1;
    c.drawImage(page, 0, 0);
    if (blur) {
      c.globalAlpha = .63;
      c.drawImage(page, 0, 0);
    }
  }
  c.restore();
  tube.needsUpdate = true;
}

// 按 12px 字库的实际像素排版，去掉每个字两边的空列。
function glyph(text, gap) {
  const c = makeCanvas(36, 24).getContext("2d", { willReadFrequently: true });
  c.font = '12px "Fusion Pixel"';
  const points = [];
  let columns = 0;
  for (const ch of text) {
    c.clearRect(0, 0, 36, 24);
    c.fillText(ch, 4, 16);
    const pixels = [];
    const { data } = c.getImageData(0, 0, 36, 24);
    for (let i = 0; i < data.length / 4; i++) {
      if (data[4 * i + 3] >= 128) pixels.push([i % 36, Math.floor(i / 36)]);
    }
    const left = Math.min(...pixels.map(([x]) => x));
    points.push(...pixels.map(([x, y]) => [columns + x - left, y]));
    columns += Math.max(...pixels.map(([x]) => x)) - left + 1 + gap;
  }
  const top = Math.min(...points.map(([, y]) => y));
  const rows = Math.max(...points.map(([, y]) => y)) - top + 1;
  return (ctx, cx, cy, width) => {
    const unit = width / (columns - gap);
    ctx.fillStyle = "#fff";
    for (const [x, y] of points) {
      ctx.fillRect(Math.round(cx - width / 2 + unit * x), Math.round(cy - unit * rows / 2 + unit * (y - top)),
        Math.ceil(unit), Math.ceil(unit));
    }
  };
}

// 从外晕到笔画核心依次叠印。每行参数为颜色、水平错位、模糊半径、不透明度、混合模式。
const red = [
  ["#c94130", 0, 31, .65], ["#f35d43", 0, 14, .8],
  ["#ff604c", 0, 5.6, .78], ["#ff4935", -1.25, 1.6, .9],
  ["#ffb6a2", 0, .65, .97, "source-over"],
];
const ivory = [
  ["#f46f53", 0, 14, .54], ["#f4c4a2", 0, 4.2, .56],
  ["#fc674b", -1.55, .45, .64], ["#9ec8bd", 1.3, .4, .57],
  ["#fff1d6", 0, .25, .98, "source-over"],
];

export function printTitle(canvas, background, art, settings) {
  const { w, h, titleX, titleY, width, gap } = settings;
  const { width: sw, height: sh } = background;
  const out = makeCanvas(sw, sh);
  const g = out.getContext("2d");
  g.drawImage(background, 0, 0);
  const scale = width * sw / 284;
  const small = w < 500;
  function line(draw, y, size, layers) {
    const pad = makeCanvas(sw, sh);
    const p = pad.getContext("2d");
    draw(p, titleX * sw, y, size);
    p.globalCompositeOperation = "source-in";
    let first = true;
    for (const [color, offset, blur, alpha, blend = "screen"] of layers) {
      p.fillStyle = color;
      p.fillRect(0, 0, sw, sh);
      if (first && settings.fxEnabled && settings.fxGlow > 0) {
        g.save(); g.globalCompositeOperation = 'screen'; g.globalAlpha = .7;
        g.filter = `blur(${settings.fxGlow * scale}px)`; g.drawImage(pad, 0, 0); g.restore();
      }
      first = false;
      g.save();
      g.globalCompositeOperation = blend;
      g.globalAlpha = alpha;
      g.filter = `blur(${blur * scale}px)`;
      g.drawImage(pad, Math.round(offset * scale), 0);
      g.restore();
    }
  }
  if (settings.showTitle !== false) {
  line(art.title, titleY * sh, width * sw, red);
  line(art.subtitle, titleY * sh + width * sw * gap, width * sw * (small ? .76 : .713), ivory);

  // 桌面已经过游戏的后处理，只给右侧字标补扫描线和固定颗粒。
  const left = Math.floor(sw * (titleX - .62 * width));
  const img = g.getImageData(left, 0, sw - left, sh);
  const { data } = img;
  let seed = 882;
  for (let y = 0; y < sh; y++) {
    const row = 1 - .205 * Math.pow(.5 + .5 * Math.cos(y * 6.2831853 / (small ? 5.3 : 6.6)), 2);
    for (let x = 0; x < img.width; x++) {
      const fade = Math.min(1, x / (29 * scale));
      const i = (y * img.width + x) * 4;
      seed = seed * 16807 % 2147483647;
      const noise = seed / 2147483647 - .5;
      const gain = 1 + (row - 1 + noise * .098) * fade;
      for (let ch = i; ch < i + 3; ch++) data[ch] = data[ch] * gain + (4 + noise * 10) * fade;
    }
  }
  g.putImageData(img, left, 0);
  }
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(out, 0, 0, w, h);
}
