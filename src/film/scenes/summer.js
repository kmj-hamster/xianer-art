// 夏日：十几年后，关家大院早拆了，这一片荒成了草地，只剩那座小胡仙庙还在，偶尔有人来上香。
// 晴天，地方偏，草长得很高。画法照旧（抖动、发白的天、灰白的庙），只是草用一档偏橄榄的绿
// （渲染器按 palette: "summer" 分出这一档）。庙里香炉插着三炷点着的香。
// 只有草在动：风从左往右，草尖微微摆，按 STEPS_PER_SEC 跳档。
//
// 现在只用在通关后的封面上（尾声原来的夏日加字幕，2026-12-03 换成了书信，见 src/ui/letter.js）；测试页“看夏日”看不带阴影的原画。
//   cover：通关后的封面。同一画面多压几道阴影（左下压得最重，垫在白字底下），“仙儿”“> 开始游戏”在原来的位置，换成白字

import { H, W, fbm, makeCanvas, noise1, noise2, rng, texture } from "../lib.js";
import { drawCoverTitle } from "./cover.js";

const STEPS_PER_SEC = 10;
const HORIZON = 336;
const SX = 1180; // 小庙中线
const SHRINE_BASE = 800; // 台基底边
const SHRINE_SCALE = 1.2;

// 风：随时间和位置慢慢起伏，不来大阵风
function wind(T, x) {
  return 0.5 + 0.3 * Math.sin(T * 1.3 - x / 160) + 0.2 * Math.sin(T * 2.3 - x / 70);
}

// 小庙：青砖庙身、拱形神龛、小香炉、屋面和翘起的脊头（照破晓里塌之前的那座，去掉雪）
function drawShrine(c) {
  c.fillStyle = "rgb(150,144,136)";
  c.fillRect(SX - 112, 784, 224, 18);
  c.fillRect(SX - 98, 768, 196, 18);
  c.fillStyle = "rgb(196,198,200)";
  c.fillRect(SX - 112, 784, 224, 4);
  c.fillRect(SX - 98, 768, 196, 4);

  c.fillStyle = "rgb(164,164,170)";
  c.fillRect(SX - 82, 618, 164, 152);
  c.fillStyle = "rgb(96,94,102)";
  for (let y = 618, row = 0; y < 768; y += 13, row++) {
    c.fillRect(SX - 82, y, 164, 2);
    for (let x = SX - 82 + (row % 2) * 13; x < SX + 82; x += 26) c.fillRect(x, y, 2, 13);
  }
  // 太阳在左上：庙身右边一窄条背光
  c.fillStyle = "rgba(20,24,40,0.28)";
  c.fillRect(SX + 56, 618, 26, 150);

  c.strokeStyle = "rgb(200,198,204)";
  c.lineWidth = 6;
  c.fillStyle = "rgb(14,10,10)";
  c.beginPath();
  c.moveTo(SX - 34, 768);
  c.lineTo(SX - 34, 692);
  c.arc(SX, 692, 34, Math.PI, 0);
  c.lineTo(SX + 34, 768);
  c.closePath();
  c.fill();
  c.stroke();

  // 香炉
  c.fillStyle = "rgb(150,120,72)";
  c.fillRect(SX - 18, 750, 36, 18);
  c.fillRect(SX - 22, 748, 44, 5);

  c.fillStyle = "rgb(70,62,66)";
  c.beginPath();
  c.moveTo(SX - 118, 622);
  c.lineTo(SX + 118, 622);
  c.lineTo(SX + 86, 566);
  c.lineTo(SX - 86, 566);
  c.fill();
  c.fillStyle = "rgb(44,38,42)";
  for (let k = -9; k <= 9; k++) {
    c.beginPath();
    c.moveTo(SX + k * 9.5, 566);
    c.lineTo(SX + k * 13, 622);
    c.lineTo(SX + k * 13 + 3, 622);
    c.lineTo(SX + k * 9.5 + 3, 566);
    c.fill();
  }
  c.fillStyle = "rgb(52,44,48)";
  c.fillRect(SX - 122, 616, 244, 10);
  c.fillStyle = "rgb(84,74,78)";
  c.fillRect(SX - 92, 552, 184, 16);
  for (const d of [-1, 1]) {
    c.beginPath();
    c.moveTo(SX + d * 80, 552);
    c.lineTo(SX + d * 108, 536);
    c.lineTo(SX + d * 98, 562);
    c.fill();
  }
  // 屋面朝天的一面被太阳照亮
  c.fillStyle = "rgba(255,240,220,0.18)";
  c.beginPath();
  c.moveTo(SX - 86, 566);
  c.lineTo(SX + 86, 566);
  c.lineTo(SX + 96, 584);
  c.lineTo(SX - 96, 584);
  c.fill();
}

// 庙在场景里的位置换算（庙按台基底边放大）
const shrineXY = (x, y) => [SX + (x - SX) * SHRINE_SCALE, SHRINE_BASE + (y - 802) * SHRINE_SCALE];

// 静的部分画一次：发白的天、远处一溜树、草地
function paintBase() {
  const canvas = makeCanvas(W, H);
  const c = canvas.getContext("2d");

  // 天：大太阳底下晒得发白，左上最亮
  const sky = c.createLinearGradient(0, 0, 0, HORIZON);
  sky.addColorStop(0, "rgb(206,186,172)");
  sky.addColorStop(1, "rgb(250,240,226)");
  c.fillStyle = sky;
  c.fillRect(0, 0, W, HORIZON + 4);
  const sun = c.createRadialGradient(260, -80, 40, 260, -80, 760);
  sun.addColorStop(0, "rgba(255,250,240,0.9)");
  sun.addColorStop(1, "rgba(255,250,240,0)");
  c.fillStyle = sun;
  c.fillRect(0, 0, W, HORIZON + 4);

  // 草地：远处浅，近处深；竖着拉长的纹，像一片草
  const field = texture((x, y) => {
    const d = Math.min(1, Math.max(0, (y - HORIZON) / (H - HORIZON)));
    const n = fbm(x / (3 + 6 * d), y / (30 + 80 * d), 314) - 0.5;
    const m = fbm(x / 300, y / 90, 315) - 0.5;
    const v = 0.85 + 0.6 * n + 0.4 * m;
    return [(150 - 100 * d) * v, (176 - 96 * d) * v, (92 - 62 * d) * v];
  });
  c.save();
  c.beginPath();
  c.rect(0, HORIZON, W, H - HORIZON);
  c.clip();
  c.drawImage(field, 0, 0, W, H);
  c.restore();

  // 远处一溜树，压在草地上沿
  c.fillStyle = "rgb(52,84,44)";
  c.beginPath();
  c.moveTo(0, HORIZON + 8);
  for (let x = 0; x <= W; x += 8) c.lineTo(x, HORIZON - 6 - 22 * noise2(x / 70, 0, 312) - 8 * noise1(x / 13, 313));
  c.lineTo(W, HORIZON + 8);
  c.fill();

  // 小庙的影子落在右边草上
  c.fillStyle = "rgba(10,30,10,0.45)";
  c.beginPath();
  c.ellipse(SX + 70, SHRINE_BASE + 4, 190, 20, 0, 0, Math.PI * 2);
  c.fill();
  return canvas;
}

// 小庙单独画一张（透明底），夹在后排草和前排草之间
function paintShrine() {
  const canvas = makeCanvas(W, H);
  const c = canvas.getContext("2d");
  c.translate(SX, SHRINE_BASE);
  c.scale(SHRINE_SCALE, SHRINE_SCALE);
  c.translate(-SX, -802);
  drawShrine(c);
  return canvas;
}

// 香：三炷插在香炉里，香头红亮，各冒一缕淡烟（不动）
function drawIncense(c) {
  const [bx, by] = shrineXY(SX, 748);
  for (let k = -1; k <= 1; k++) {
    const x0 = bx + k * 12;
    const x1 = x0 + k * 5;
    const y1 = by - 64 + Math.abs(k) * 6;
    c.strokeStyle = "rgb(150,70,40)";
    c.lineWidth = 3;
    c.beginPath();
    c.moveTo(x0, by);
    c.lineTo(x1, y1);
    c.stroke();
    c.fillStyle = "rgb(255,96,40)";
    c.fillRect(x1 - 4, y1 - 6, 8, 8);
    for (let j = 1; j <= 8; j++) {
      const h = j * 10;
      c.fillStyle = `rgba(236,232,228,${0.55 * (1 - j / 9)})`;
      c.fillRect(x1 + h * 0.25 + Math.sin(j * 0.9 + k) * 3 - 2, y1 - 8 - h, 5, 6);
    }
  }
}

// 封面多压的阴影：整体暗一点，左下（白字底下）最重，草地上再落几块大的云影。画一次
function paintShade() {
  const canvas = makeCanvas(W, H);
  const c = canvas.getContext("2d");
  c.fillStyle = "rgba(0,0,0,0.22)";
  c.fillRect(0, 0, W, H);
  const corner = c.createRadialGradient(240, 760, 60, 240, 760, 900);
  corner.addColorStop(0, "rgba(0,0,0,0.62)");
  corner.addColorStop(0.55, "rgba(0,0,0,0.3)");
  corner.addColorStop(1, "rgba(0,0,0,0)");
  c.fillStyle = corner;
  c.fillRect(0, 0, W, H);
  for (const [x, y, rx, ry] of [[520, 470, 420, 70], [1500, 560, 360, 90], [900, 900, 520, 120]]) {
    const g = c.createRadialGradient(x, y, 0, x, y, rx);
    g.addColorStop(0, "rgba(0,0,0,0.3)");
    g.addColorStop(1, "rgba(0,0,0,0)");
    c.save();
    c.translate(x, y);
    c.scale(1, ry / rx);
    c.translate(-x, -y);
    c.fillStyle = g;
    c.fillRect(x - rx, y - rx, rx * 2, rx * 2);
    c.restore();
  }
  return canvas;
}

export function createSummer({ cover = false } = {}) {
  const base = paintBase();
  const shade = cover ? paintShade() : null;
  const shrine = paintShrine();
  const r = rng(320);

  // 草：一根根细长的叶。离得越近越高；庙正前面给踩出一小块，草矮，露出神龛和香
  const blades = [];
  const add = (x, y, h, w) => {
    const front = Math.abs(x - SX) < 150 && y > SHRINE_BASE ? 0.35 + 0.65 * Math.min(1, Math.max(0, (Math.abs(x - SX) - 70) / 80)) : 1;
    blades.push({ x, y, h: h * front, w, lean: (r() - 0.35) * 0.22, g: r(), ph: r() * 6 });
  };
  // 中景：一丛丛，越往下越高
  for (let i = 0; i < 520; i++) {
    const y = HORIZON + 40 + Math.pow(r(), 0.8) * (SHRINE_BASE - HORIZON - 20);
    const d = (y - HORIZON) / (H - HORIZON);
    add(r() * W, y, (20 + r() * 50) * (0.4 + 1.6 * d), 3 + 5 * d + r() * 2);
  }
  // 庙脚一圈
  for (let i = 0; i < 90; i++) add(SX - 190 + r() * 380, SHRINE_BASE - 6 + r() * 30, 50 + r() * 70, 5 + r() * 3);
  // 近处一排很高的草
  for (let x = -30; x < W + 30; x += 5 + r() * 8) add(x, H - 40 + r() * 60, 180 + r() * 200, 7 + r() * 7);
  blades.sort((a, b) => a.y - b.y);
  const back = blades.filter((b) => b.y < SHRINE_BASE - 4);
  const fore = blades.filter((b) => b.y >= SHRINE_BASE - 4);

  const drawBlades = (c, list, T) => {
    for (const b of list) {
      const sway = (b.lean + 0.12 * wind(T, b.x) + 0.03 * Math.sin(T * 2 + b.ph)) * b.h;
      const tipX = b.x + sway;
      const tipY = b.y - b.h * (1 - (0.1 * Math.abs(sway)) / b.h);
      // 深浅不一：深的在底下，浅的被太阳照着（绿要压过红，免得归成暖黄）
      const g = b.g;
      c.fillStyle = g > 0.5 ? `rgb(${100 + 50 * g},${150 + 50 * g},${56 + 20 * g})` : `rgb(${36 + 40 * g},${70 + 60 * g},${30 + 20 * g})`;
      c.beginPath();
      c.moveTo(b.x - b.w / 2, b.y);
      c.quadraticCurveTo(b.x + sway * 0.2, b.y - b.h * 0.55, tipX, tipY);
      c.quadraticCurveTo(b.x + sway * 0.2 + b.w * 0.3, b.y - b.h * 0.5, b.x + b.w / 2, b.y);
      c.fill();
    }
  };

  const scene = {
    id: cover ? "summer-cover" : "summer",
    label: "夏日",
    palette: "summer",
    done: true,
    hand: cover, // 封面点哪里都开始

    update() {},

    draw(c, t) {
      const T = Math.floor(t * STEPS_PER_SEC) / STEPS_PER_SEC;
      c.drawImage(base, 0, 0, W, H);
      drawBlades(c, back, T);
      c.drawImage(shrine, 0, 0, W, H);
      drawIncense(c);
      drawBlades(c, fore, T);
      if (shade) c.drawImage(shade, 0, 0, W, H);
    },

    overlay(o, t) {
      if (cover) drawCoverTitle(o, t, { color: "#fff6f0", glow: "rgba(0,0,0,0.85)" });
    },
  };
  return scene;
}
