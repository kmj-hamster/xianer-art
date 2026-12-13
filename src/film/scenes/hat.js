// 神帽：出马看事时戴的帽子，当一件物品摆在黑底上看。
// 画法照回忆里的棉袄：粗像素静物、叠一层跳动的颗粒、单灯从上方压下来，物件放在画面正中。
// 照 ref/神帽.png 改过：孔雀翎换成一对鹿角（萨满神帽那样），垂下的布条不分彩色，都是深浅不一的红，
// 额带也是红的，整体像新娘的凤冠；正面的布条一整排垂下来，把脸整个挡住。

import { H, W, applyLight, fbm, glow, noise2, rng, texture } from "../lib.js";
import { ROUGH, frayed, polygon, shot, stillLife } from "./backstory.js";

const CX = W / 2;
const MID_Y = 462; // 整件东西（角尖到布条下摆）的竖向中点，挪到画面正中
const FIT = 0.92; // 整体缩一点，上下留出黑边

// 额带：上沿中间挑起一个尖，下沿中间微微上拱；两头在 CX ± HALF
const HALF = 344;
const bandTop = (x) => 394 - 80 * Math.pow(Math.max(0, 1 - Math.abs(x - CX) / HALF), 1.4);
const bandBottom = (x) => 470 - 38 * (1 - ((x - CX) / HALF) ** 2);

const RED = ["rgb(170,22,20)", "rgb(140,16,18)", "rgb(196,38,30)", "rgb(118,12,16)", "rgb(182,28,38)", "rgb(154,20,24)"];
const GOLD = "rgb(218,172,72)";
const GOLD_DARK = "rgb(132,92,30)";

// 一对鹿角里的一枝（画左边那枝，右边镜像）：主干从额带后面往左上长、慢慢弯向上，
// 外侧分出几个杈，杈也微微往上弯；末梢分成两个尖。骨白色，暗边勾出轮廓
function antler(c, seed) {
  const r = rng(seed);
  const segs = []; // [x0, y0, x1, y1, 粗细]
  const grow = (x, y, ang, len, w0, w1, bend, tines, depth) => {
    const n = Math.max(4, Math.round(len / 18));
    let px = x;
    let py = y;
    const nodes = [];
    for (let i = 1; i <= n; i++) {
      const u = i / n;
      ang += bend / n + (noise2(u * 5, depth * 3, seed) - 0.5) * 0.12;
      const nx = px + Math.cos(ang) * (len / n);
      const ny = py + Math.sin(ang) * (len / n);
      segs.push([px, py, nx, ny, w0 + (w1 - w0) * u]);
      nodes.push([nx, ny, ang, u]);
      px = nx;
      py = ny;
    }
    for (const [at, tl, turn] of tines) {
      const [tx, ty, ta, u] = nodes[Math.min(nodes.length - 1, Math.round(at * n) - 1)];
      const w = w0 + (w1 - w0) * u;
      grow(tx, ty, ta + turn + (r() - 0.5) * 0.1, tl, w * 0.78, 6, -0.45, [], depth + 1);
    }
    if (depth === 0) {
      // 末梢开叉
      grow(px, py, ang - 0.35, 56, w1, 6, 0.2, [], 5);
      grow(px, py, ang + 0.4, 48, w1, 6, -0.2, [], 6);
    }
  };
  grow(CX - 92, 396, -Math.PI / 2 - 1.02, 390, 36, 13, 0.98, [[0.26, 128, 1.05], [0.5, 112, 0.82], [0.72, 84, 0.66]], 0);

  const pass = (tone, extra, dx = 0, dy = 0, k = 1) => {
    c.strokeStyle = tone;
    c.lineCap = "round";
    for (const [x0, y0, x1, y1, w] of segs) {
      c.lineWidth = w * k + extra;
      c.beginPath();
      c.moveTo(x0 + dx, y0 + dy);
      c.lineTo(x1 + dx, y1 + dy);
      c.stroke();
    }
  };
  pass("rgb(34,24,18)", 8);
  pass("rgb(196,174,140)", 0);
  pass("rgb(240,226,200)", 0, -3, -3, 0.35); // 迎着灯的一面发亮
}

// 缎子的反光：横过布面一道亮、两边暗
function sheen(c, x0, x1, top, bottom, k = 0.3) {
  const g = c.createLinearGradient(x0, 0, x1, 0);
  g.addColorStop(0, "rgba(20,0,0,0.35)");
  g.addColorStop(0.25 + k, "rgba(255,190,170,0.22)");
  g.addColorStop(1, "rgba(20,0,0,0.4)");
  c.fillStyle = g;
  c.fillRect(x0, top, x1 - x0, bottom - top);
}

// 一条垂下的布条：上头压在额带下，下摆斜着剪成尖
function ribbon(c, x, w, len, drift, tone, seed) {
  const top = bandBottom(x + w / 2) - 10;
  const bot = top + len;
  const cut = 16 + (seed % 3) * 8;
  const pts = frayed(
    [[x, top], [x + w, top], [x + w + drift, bot - (seed % 2 ? cut : 0)], [x + w / 2 + drift, bot], [x + drift, bot - (seed % 2 ? 0 : cut)]],
    2,
    seed,
  );
  c.save();
  polygon(c, pts);
  c.fillStyle = tone;
  c.fill();
  c.clip();
  sheen(c, x + Math.min(0, drift), x + w + Math.max(0, drift), top, bot, (seed % 5) / 10);
  c.restore();
}

// 两边垂下来的大块红布：从额带两头往外、往下摊开，几道褶子
function drape(c, dir, seed) {
  const m = (x) => CX + dir * (x - CX); // 左边画好，右边镜像
  const pts = frayed(
    [[m(500), 446], [m(610), 462], [m(600), 640], [m(588), 846], [m(486), 864], [m(420), 818], [m(436), 640], [m(470), 500]],
    4,
    seed,
  );
  c.save();
  polygon(c, pts);
  c.fillStyle = RED[seed % RED.length];
  c.fill();
  c.clip();
  // 褶子：暗的一道挨着亮的一道，从上头往下散开
  for (let k = 0; k < 5; k++) {
    const x0 = m(490 + k * 22);
    const x1 = m(430 + k * 38);
    c.strokeStyle = "rgba(30,0,0,0.45)";
    c.lineWidth = 18;
    c.beginPath();
    c.moveTo(x0, 460);
    c.quadraticCurveTo(m(470 + k * 26), 660, x1, 870);
    c.stroke();
    c.strokeStyle = "rgba(255,180,160,0.18)";
    c.lineWidth = 12;
    c.beginPath();
    c.moveTo(x0 + dir * 16, 460);
    c.quadraticCurveTo(m(486 + k * 26), 660, x1 + dir * 18, 870);
    c.stroke();
  }
  c.restore();
}

// 额带：红丝绒，上下沿压金边、缀一排珠子，正中一颗水滴形大宝石，两边各一朵宝石攒的花
function band(c, velvet) {
  const top = [];
  const bottom = [];
  for (let x = CX - HALF; x <= CX + HALF; x += 8) {
    top.push([x, bandTop(x)]);
    bottom.push([x, bandBottom(x)]);
  }
  c.save();
  polygon(c, [...top, ...bottom.reverse()]);
  c.clip();
  c.drawImage(velvet, 0, 0, W, H);
  c.restore();
  bottom.reverse();
  for (const edge of [top, bottom]) {
    c.strokeStyle = GOLD_DARK;
    c.lineWidth = 16;
    c.beginPath();
    edge.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
    c.stroke();
    c.strokeStyle = GOLD;
    c.lineWidth = 8;
    c.stroke();
    // 一颗颗小珠
    c.fillStyle = "rgb(246,226,190)";
    for (let i = 0; i < edge.length; i += 3) {
      c.beginPath();
      c.arc(edge[i][0], edge[i][1], 4, 0, Math.PI * 2);
      c.fill();
    }
  }

  // 正中：上头一颗红宝石，下面一颗水滴形的大宝石，都包着金托
  const gem = (x, y, rx, ry, tone) => {
    c.fillStyle = GOLD;
    c.beginPath();
    c.ellipse(x, y, rx + 9, ry + 9, 0, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = tone;
    c.beginPath();
    c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = "rgba(255,255,255,0.6)";
    c.beginPath();
    c.ellipse(x - rx * 0.35, y - ry * 0.4, rx * 0.3, ry * 0.25, 0, 0, Math.PI * 2);
    c.fill();
  };
  gem(CX, 346, 16, 11, "rgb(214,30,34)");
  c.fillStyle = GOLD;
  c.beginPath();
  c.moveTo(CX, 362);
  c.quadraticCurveTo(CX + 40, 402, CX, 432);
  c.quadraticCurveTo(CX - 40, 402, CX, 362);
  c.fill();
  c.fillStyle = "rgb(232,226,214)";
  c.beginPath();
  c.moveTo(CX, 376);
  c.quadraticCurveTo(CX + 26, 404, CX, 422);
  c.quadraticCurveTo(CX - 26, 404, CX, 376);
  c.fill();

  // 两朵花：一圈红、粉相间的宝石瓣，金心
  for (const dir of [-1, 1]) {
    const x = CX + dir * 178;
    const y = (bandTop(x) + bandBottom(x)) / 2 + 4;
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;
      c.fillStyle = k % 2 ? "rgb(236,120,140)" : "rgb(220,36,44)";
      c.beginPath();
      c.ellipse(x + Math.cos(a) * 24, y + Math.sin(a) * 20, 9, 9, 0, 0, Math.PI * 2);
      c.fill();
    }
    gem(x, y, 10, 10, "rgb(120,170,120)");
    // 花外头再点几颗小宝石
    for (const dx of [-80, 82]) {
      const gx = x + dx;
      const gy = (bandTop(gx) + bandBottom(gx)) / 2 + 2;
      c.fillStyle = "rgb(236,120,140)";
      c.beginPath();
      c.arc(gx, gy, 9, 0, Math.PI * 2);
      c.fill();
    }
  }
}

// 额带正中垂下的一挂金穗子
function fringe(c) {
  const r = rng(140);
  for (let x = CX - 128; x <= CX + 128; x += 16) {
    const top = bandBottom(x) - 6;
    const len = 150 + 10 * Math.sin(x / 23) + r() * 14;
    c.strokeStyle = r() < 0.5 ? GOLD : "rgb(196,148,56)";
    c.lineWidth = 7;
    c.beginPath();
    c.moveTo(x, top);
    c.lineTo(x + (r() - 0.5) * 4, top + len);
    c.stroke();
  }
  // 穗子上头一道金箍
  c.strokeStyle = GOLD_DARK;
  c.lineWidth = 14;
  c.beginPath();
  for (let x = CX - 138; x <= CX + 138; x += 8) (x === CX - 138 ? c.moveTo(x, bandBottom(x) + 4) : c.lineTo(x, bandBottom(x) + 4));
  c.stroke();
}

// 穗子两边各一条绣花长带：红底、金边，中间缀几朵小花，下头剪尖，尖上一枚金片
function strip(c, x) {
  const w = 46;
  const top = bandBottom(x) - 4;
  const bot = 790;
  const pts = [[x - w / 2, top], [x + w / 2, top], [x + w / 2, bot - 26], [x, bot], [x - w / 2, bot - 26]];
  polygon(c, pts);
  c.fillStyle = "rgb(186,26,26)";
  c.fill();
  c.strokeStyle = GOLD;
  c.lineWidth = 7;
  c.stroke();
  for (let y = top + 70; y < bot - 60; y += 84) {
    c.fillStyle = "rgb(236,120,140)";
    c.beginPath();
    c.arc(x, y, 10, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = GOLD;
    c.beginPath();
    c.arc(x, y, 4, 0, Math.PI * 2);
    c.fill();
  }
  c.fillStyle = GOLD;
  c.beginPath();
  c.arc(x, bot - 40, 13, 0, Math.PI * 2);
  c.fill();
}

// 回忆演出第一页的底图（backstory.js 的 createBlackShot），也在测试页单独看
export function hatBackground() {
  const r = rng(131);
  const velvet = texture((x, y) => {
    const v = 120 + 46 * (fbm(x / 40, y / 30, 132) - 0.5) + 20 * (noise2(x / 6, y / 6, 133) - 0.5);
    return [v * 1.2, v * 0.12, v * 0.14];
  });

  return stillLife((c) => {
    c.translate(CX, H / 2);
    c.scale(FIT, FIT);
    c.translate(-CX, -MID_Y);

    // 最后头：一对鹿角，从额带后面往两边斜着长上去
    antler(c, 141);
    c.save();
    c.translate(2 * CX, 0);
    c.scale(-1, 1);
    antler(c, 147);
    c.restore();

    // 两边大块红布、中间一排红布条，都压在额带下面
    drape(c, -1, 1);
    drape(c, 1, 4);
    // 正面一整排布条，一条压一条不留缝，下摆齐齐垂到下巴以下，把脸整个挡住
    let x = CX - HALF + 40;
    let k = 0;
    while (x < CX + HALF - 40) {
      const w = 42 + r() * 12;
      ribbon(c, x, w, 380 + r() * 22, (r() - 0.5) * 10, RED[k % RED.length], 150 + k);
      x += w - 10;
      k += 1;
    }

    band(c, velvet);
    fringe(c);
    strip(c, CX - 160);
    strip(c, CX + 160);

    // 单灯从上方压下来，四周沉进黑里
    applyLight(c, "rgb(52,46,50)", (l) => {
      glow(l, CX + 40, 380, 800, "255,238,222", 0.82, true);
    });
  }, ROUGH);
}

// 一件物品单独看：没有字，只有画
export function createHatShot() {
  return shot("hat", "神帽", hatBackground(), []);
}
