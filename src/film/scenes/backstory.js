// 回忆演出（结案报告归档后播放）：关小仙与孙利文的往事。
// 一共十二页（神帽三页、顶棚两页、地窖三页、棉袄两页、除夕、东屋），页与页之间由播放器的像素遮罩淡入淡出；同一页里换行都等点击。
// 前后几页是同一个场景（神帽三页、顶棚两页、地窖三页、棉袄两页）时不淡出：画面接着走，只把字消去，下一页的三行从空白处重新出。
// 文字规格沿用游戏的 Cutscene，全部垂直居中；黑底静物也放在画面正中，字压在它上面。

import { Cutscene } from "../cutscene.js";
import { BACKSTORY_SCRIPT } from "../../data/film-text.js";
import { H, W, applyLight, fbm, glow, makeCanvas, noise1, noise2, rng, texture } from "../lib.js";
import { createCover } from "./cover.js";
import { hatBackground } from "./hat.js";
import { createLantern } from "./lantern.js";

const STEPS_PER_SEC = 12; // 背景变化按这个频率跳档，与其他演出一致
const GRAIN_FPS = 10;
export const ROUGH = { block: 8, grain: true }; // 黑底静物：粗像素加颗粒，不要太清晰
const CX = W / 2;

// 把背景和一段文字拼成播放器要的场景；params 里的每个参数都成为场景上的属性（渲染器读 fade、mono）
export function shot(id, label, bg, script, params = {}, opts) {
  const cs = new Cutscene(script, params, opts);
  const turn = Boolean(script.at(-1)?.turn); // 页尾写了 turn：演完自动换页（调用 onTurn），不等点击
  let turned = false;
  const scene = {
    id,
    label,
    bg, // 同一场景的下一页接着用这个背景
    snow: bg.snow,
    cutscene: cs, // 调试用

    get done() {
      return cs.finished;
    },

    reset() {
      cs.reset();
      turned = false;
    },

    click() {
      cs.click();
    },

    // 换页开始：不再出提示三角
    leave() {
      cs.leave();
    },

    // 同一场景换页：只消去字，返回要用的秒数
    clearText() {
      return cs.clearText();
    },

    update(dt, t) {
      bg.update?.(dt, t);
      cs.update(dt);
      if (turn && !turned && cs.finished) {
        turned = true;
        scene.onTurn?.();
      }
    },

    flakeLight(x, y) {
      return bg.flakeLight(x, y);
    },

    draw(c, t) {
      bg.draw(c, t);
    },

    overlay(o, t) {
      cs.overlay(o, t);
    },
  };
  for (const key of Object.keys(params)) {
    Object.defineProperty(scene, key, { get: () => cs.get(key, STEPS_PER_SEC) });
  }
  return scene;
}

// 第一页：黑底上神帽慢慢显出来（fade 从 0 走到 1，像素按 Bayer 顺序一颗颗亮起），停一会儿再出字。
// 神帽没亮全时点了没用，光标是箭头，亮全才变回小手；神帽偏红，等待点击的小三角用白色
function createBlackShot() {
  const scene = shot("black", "神帽", hatBackground(), BACKSTORY_SCRIPT.black, { fade: 0, wait: 0 }, { whiteCue: true });
  scene.place = "hat";
  Object.defineProperty(scene, "clickable", { get: () => scene.cutscene.clickable });
  // 神帽亮全的那一帧：revealed 变真，调用 onReveal（游戏在这时才放回忆的音乐）
  scene.revealed = false;
  const update = scene.update;
  scene.update = (dt, t) => {
    update(dt, t);
    if (!scene.revealed && scene.fade >= 1) {
      scene.revealed = true;
      scene.onReveal?.();
    }
  };
  return scene;
}

// 神帽的第二、三页：接着用上一页的神帽（已经亮全），只换字
function createHatShot(key, prev) {
  const scene = shot(key, "神帽", prev?.place === "hat" ? prev.bg : hatBackground(), BACKSTORY_SCRIPT[key], { fade: 1, wait: 0 }, { whiteCue: true });
  scene.place = "hat";
  return scene;
}

// 第二页：病人躺在炕上往上看到的顶棚。粗木檩子横过上方，椽子一根根往远处收，椽子间是秫秸箔抹泥，
// 糊着几块发黄的旧报纸、洇着水渍。檩子上垂下一盏光灯泡，黄光照不远，四周沉在黑里；灯泡周围的光晕隐隐地明灭
const CEIL_VP = -3000; // 椽子往画面上方收拢的消失点（世界坐标 y）
const CEIL_BOTTOM = 950;
const BULB = { x: CX - 16, y: 300 }; // 和字的中轴对齐（字尾的逗号让字看着偏右，灯泡往左让一点）

// 屏幕上的 y 处，平面离眼睛的远近：1 在画面下沿，越往上越远、越小
const ceilDepth = (y) => (CEIL_BOTTOM - CEIL_VP) / (y - CEIL_VP);

// 灯泡周围那圈光晕的强弱（0～1）：轻轻地抖，按 STEPS_PER_SEC 跳档，光晕边上的颗粒一颗颗明灭，整屏不动
export function bulbHalo(t) {
  return noise1(Math.floor(t * STEPS_PER_SEC) * 0.3, 41);
}

// prev：上一页也是顶棚时接着用它的背景（只消去字）
function createCeilingShot(key = "ceiling", prev = null) {
  if (prev?.place === "ceiling") return ceilingScene(key, prev.bg);
  return ceilingScene(key, ceilingBackground());
}

function ceilingScene(key, bg) {
  const scene = shot(key, "顶棚", bg, BACKSTORY_SCRIPT[key]);
  scene.place = "ceiling";
  return scene;
}

function ceilingBackground() {
  // 椽子间的秫秸箔：一道道横纹，越远越密；上面抹的泥一块有一块没，泥上有裂纹
  const mat = texture((x, y) => {
    const z = ceilDepth(y);
    const wx = (x - CX) * z;
    const row = Math.floor(z * 250); // 画面下沿一道约 16 像素
    const reed = (row % 2 ? 84 : 64) + 22 * (noise2(wx / 30, row * 0.7, 81) - 0.5);
    const mud = fbm(wx / 160, y / 90, 82);
    const crack = Math.abs(noise2(wx / 70, y / 50, 83) - 0.5) < 0.018;
    let v = mud > 0.5 ? 100 + 36 * (fbm(wx / 30, y / 24, 84) - 0.5) : reed;
    if (crack && mud > 0.5) v *= 0.45;
    return [v, v * 0.88, v * 0.72];
  });
  // 木头：顺着纹路的长条斑驳，比椽子间的泥亮，看得出是一根根圆木
  const wood = texture((x, y) => {
    const v = 150 + 44 * (fbm(x / 160, y / 14, 85) - 0.5) + 16 * (noise2(x / 6, y / 6, 86) - 0.5);
    return [v, v * 0.74, v * 0.52];
  });
  const woodAlong = texture((x, y) => {
    const v = 150 + 44 * (fbm(x / 14, y / 160, 87) - 0.5) + 16 * (noise2(x / 6, y / 6, 88) - 0.5);
    return [v, v * 0.74, v * 0.52];
  });

  // 圆木的明暗：中间一道亮，两边往里卷进阴影
  const roll = (c, pts, horizontal, from, to) => {
    const g = horizontal ? c.createLinearGradient(0, from, 0, to) : c.createLinearGradient(from, 0, to, 0);
    g.addColorStop(0, "rgba(0,0,0,0.7)");
    g.addColorStop(0.4, "rgba(0,0,0,0)");
    g.addColorStop(1, "rgba(0,0,0,0.55)");
    c.fillStyle = g;
    polygon(c, pts);
    c.fill();
  };

  // 一块糊在顶上的旧报纸：边是撕的，字只是一排排看不清的短道，一角翘起来
  const paper = (c, x, y, w, h, seed) => {
    const z = ceilDepth(y + h / 2);
    const pts = frayed([[x, y], [x + w, y + 6], [x + w - 4, y + h], [x + 6, y + h - 4]], 7, seed);
    c.save();
    polygon(c, pts);
    c.fillStyle = "rgb(178,162,120)";
    c.fill();
    c.clip();
    const r = rng(seed);
    c.fillStyle = "rgba(70,56,40,0.55)";
    for (let col = 0; col < 3; col++) {
      for (let ly = y + 16; ly < y + h - 10; ly += 12 / z) {
        if (r() < 0.12) continue;
        c.fillRect(x + 14 + col * (w - 20) / 3, ly, ((w - 20) / 3 - 14) * (0.6 + r() * 0.4), 5);
      }
    }
    stain(c, x + w * 0.7, y + h * 0.3, w * 0.3, h * 0.25, seed + 1, "rgba(90,64,30,0.35)");
    c.restore();
    c.fillStyle = "rgb(58,48,36)";
    polygon(c, [[x + w, y + 6], [x + w - 46, y + 2], [x + w - 6, y + 52]]);
    c.fill();
  };

  const bg = stillLife((c) => {
    c.drawImage(mat, 0, 0, W, H);

    // 水渍：一圈圈发黄的印子
    stain(c, 420, 640, 210, 120, 91, "rgba(92,66,30,0.35)");
    stain(c, 430, 650, 150, 84, 92, "rgba(60,40,18,0.3)");
    stain(c, 1340, 160, 160, 70, 93, "rgba(80,56,26,0.3)");

    paper(c, 560, 560, 230, 190, 94);
    paper(c, 1190, 470, 200, 170, 95);
    paper(c, 250, 250, 180, 150, 96);

    // 椽子：一根根往上收拢，压在檩子上面（离眼睛更远，先画）
    // 灯泡正好吊在两根椽子中间
    for (let i = -6; i <= 5; i++) {
      const xb = CX + (i + 0.5) * 210;
      const at = (y) => CX + (xb - CX) / ceilDepth(y);
      const half = (y) => 24 / ceilDepth(y);
      const pts = [[at(-40) - half(-40), -40], [at(-40) + half(-40), -40], [at(H + 40) + half(H + 40), H + 40], [at(H + 40) - half(H + 40), H + 40]];
      c.save();
      polygon(c, pts);
      c.clip();
      c.drawImage(woodAlong, 0, 0, W, H);
      c.restore();
      // 明暗按画面中段的位置铺，上下略有偏差也看不出
      roll(c, pts, false, at(H / 2) - half(H / 2), at(H / 2) + half(H / 2));
    }

    // 檩子：一根粗圆木横过上方，底下一道黑影
    const beam = [[-20, 132], [W + 20, 120], [W + 20, 206], [-20, 214]];
    c.fillStyle = "rgba(8,6,6,0.6)";
    polygon(c, [[-20, 206], [W + 20, 198], [W + 20, 230], [-20, 240]]);
    c.fill();
    c.save();
    polygon(c, beam);
    c.clip();
    c.drawImage(wood, 0, 0, W, H);
    c.restore();
    roll(c, beam, true, 124, 212);

    // 灯泡头顶熏黑的一片
    stain(c, BULB.x - 20, 190, 120, 50, 97, "rgba(20,14,10,0.55)");

    // 蛛丝：檩子底下挂下来几缕
    c.strokeStyle = "rgba(170,160,150,0.5)";
    c.lineWidth = 3;
    for (const [x, len] of [[318, 90], [334, 60], [1508, 120]]) {
      c.beginPath();
      c.moveTo(x, 206);
      c.quadraticCurveTo(x + 14, 206 + len * 0.6, x + 6, 206 + len);
      c.stroke();
    }

    // 灯只照亮灯泡附近，四角沉进黑里
    applyLight(c, "rgb(8,6,6)", (l) => {
      glow(l, BULB.x, BULB.y, 1120, "255,168,88", 0.7, true);
      glow(l, BULB.x, BULB.y, 380, "255,184,110", 0.42);
    });

    // 花线从檩子上垂下来，黑胶木灯口，光灯泡
    c.strokeStyle = "rgb(30,22,18)";
    c.lineWidth = 5;
    c.beginPath();
    c.moveTo(BULB.x - 26, 204);
    c.quadraticCurveTo(BULB.x - 30, 240, BULB.x - 6, 262);
    c.stroke();
    c.fillStyle = "rgb(26,20,16)";
    c.beginPath();
    c.ellipse(BULB.x - 4, 268, 22, 16, -0.3, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = "rgb(250,214,150)";
    c.beginPath();
    c.ellipse(BULB.x, BULB.y, 28, 32, -0.3, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = "rgb(255,244,214)";
    c.fillRect(BULB.x - 10, BULB.y - 4, 20, 8); // 灯丝
    c.globalCompositeOperation = "lighter";
    glow(c, BULB.x, BULB.y, 150, "255,190,110", 0.28);
    c.globalCompositeOperation = "source-over";
  });

  const lit = {
    draw(c, t) {
      bg.draw(c, t);
      const k = bulbHalo(t);
      c.save();
      c.globalCompositeOperation = "lighter";
      // 底子一直亮着，只在上面加一点点起伏：光晕最弱时也不比平时暗
      glow(c, BULB.x, BULB.y, 250 + 16 * k, "255,180,100", 0.14 + 0.03 * k);
      c.restore();
    },
  };
  return lit;
}

// 地窖三页：封面的雪夜窗户，不要人影；第三页（window3）最后一句灯从黄变红，整体压暗
// prev：上一页也是地窖时接着用它的背景（雪、灯接着走）
function createWindowShot(key = "window", prev = null) {
  const bg = prev?.place === "window" ? prev.bg : createCover({ figures: false });
  const scene = shot(key, "地窖", bg, BACKSTORY_SCRIPT[key], { red: 0, fade: 1 });
  scene.place = "window";
  scene.draw = (c, t) => {
    bg.red = scene.red;
    bg.draw(c, t);
  };
  return scene;
}

// 一张与抖动画面同大的噪点图，乘到画面上：亮度被打散，抖动才显出颗粒
let grainTile = null;
function makeGrain() {
  const c = makeCanvas(Math.round(W / 4), Math.ceil(H / 4));
  const x = c.getContext("2d");
  const img = x.createImageData(c.width, c.height);
  const r = rng(91);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = 255 * (0.42 + 0.58 * Math.pow(r(), 0.7));
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
    img.data[i + 3] = 255;
  }
  x.putImageData(img, 0, 0);
  return c;
}

// 叠颗粒：每秒换 GRAIN_FPS 次位置，像胶片颗粒那样跳动
function addGrain(ctx, t) {
  grainTile ||= makeGrain();
  const r = rng(Math.floor(t * GRAIN_FPS) * 7919 + 1);
  const dx = Math.floor(r() * grainTile.width) * 4;
  const dy = Math.floor(r() * grainTile.height) * 4;
  ctx.save();
  ctx.globalCompositeOperation = "multiply";
  ctx.imageSmoothingEnabled = false;
  for (const [x, y] of [[dx, dy], [dx - W, dy], [dx, dy - H], [dx - W, dy - H]]) ctx.drawImage(grainTile, x, y, W, H);
  ctx.restore();
}

// 静物画一次缓存下来：之后每帧只贴图。paint 在世界坐标（1664×910）里作画。
// block 为缓存一格占的世界像素：8 是两个抖动像素宽，放大时不平滑，形状就碎成方块；grain 再叠一层跳动的颗粒
export function stillLife(paint, { block = 2, grain = false } = {}) {
  const canvas = makeCanvas(Math.round(W / block), Math.ceil(H / block));
  const c = canvas.getContext("2d");
  c.fillStyle = "#000";
  c.fillRect(0, 0, canvas.width, canvas.height);
  c.scale(canvas.width / W, canvas.height / H);
  paint(c);
  return {
    draw(ctx, t) {
      ctx.save();
      ctx.imageSmoothingEnabled = block <= 2;
      ctx.drawImage(canvas, 0, 0, W, H);
      ctx.restore();
      if (grain) addGrain(ctx, t);
    },
  };
}

// 沿折线每段细分，并沿法线方向加噪声：布边毛糙
export function frayed(pts, amp, seed) {
  const out = [];
  pts.forEach(([x1, y1], i) => {
    const [x2, y2] = pts[(i + 1) % pts.length];
    const len = Math.hypot(x2 - x1, y2 - y1);
    const n = Math.max(1, Math.round(len / 14));
    for (let k = 0; k < n; k++) {
      const u = k / n;
      const wob = (noise2((x1 + u * (x2 - x1)) / 37, (y1 + u * (y2 - y1)) / 37, seed) - 0.5) * 2 * amp;
      out.push([x1 + u * (x2 - x1) + (wob * (y2 - y1)) / len, y1 + u * (y2 - y1) - (wob * (x2 - x1)) / len]);
    }
  });
  return out;
}

export function polygon(c, pts) {
  c.beginPath();
  pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
  c.closePath();
}

// 破洞：不规则的黑口子，翻出一团发白的棉絮
function drawTear(c, x, y, rx, ry, seed) {
  const blob = (kx, ky, s) => {
    const pts = [];
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * Math.PI * 2;
      const k = 0.6 + 0.8 * noise2(Math.cos(a) * 2 + 3, Math.sin(a) * 2 + 3, seed + s);
      pts.push([x + Math.cos(a) * rx * kx * k, y + Math.sin(a) * ry * ky * k]);
    }
    return pts;
  };
  polygon(c, blob(1, 1, 0));
  c.fillStyle = "rgb(16,12,12)";
  c.fill();
  polygon(c, blob(0.78, 0.72, 5));
  c.fillStyle = "rgb(240,236,226)";
  c.fill();
  polygon(c, blob(0.36, 0.32, 9));
  c.fillStyle = "rgb(150,142,134)";
  c.fill();
}

// 血都压在暗红：亮了会抖成粉色，看着不像干掉的血
const BLOOD = ["rgb(120,10,8)", "rgb(138,12,8)", "rgb(104,8,6)"];

// 指头抹过的一道：粗细不匀，头重尾轻
function smear(c, x, y, len, ang, w, tone) {
  c.fillStyle = tone;
  const steps = Math.round(len / 5);
  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    const wob = (noise2(x / 50 + u * 3, y / 50, 71) - 0.5) * 12;
    const px = x + Math.cos(ang) * len * u - Math.sin(ang) * wob;
    const py = y + Math.sin(ang) * len * u + Math.cos(ang) * wob;
    const rad = w * (1 - u * 0.8) * (0.7 + 0.6 * noise2(u * 9, y / 30, 73));
    c.beginPath();
    c.ellipse(px, py, rad, rad * 0.8, ang, 0, Math.PI * 2);
    c.fill();
  }
}

// 往下淌的血滴
function drip(c, x, y, len, tone) {
  c.fillStyle = tone;
  c.fillRect(x - 2.5, y, 5, len);
  c.beginPath();
  c.ellipse(x, y + len, 5, 8, 0, 0, Math.PI * 2);
  c.fill();
}

// 洇开的一片：边缘不规则
function stain(c, x, y, rx, ry, seed, tone) {
  const pts = [];
  for (let i = 0; i < 40; i++) {
    const a = (i / 40) * Math.PI * 2;
    const k = 0.55 + 0.9 * noise2(Math.cos(a) * 2.4 + 5, Math.sin(a) * 2.4 + 5, seed);
    pts.push([x + Math.cos(a) * rx * k, y + Math.sin(a) * ry * k]);
  }
  polygon(c, pts);
  c.fillStyle = tone;
  c.fill();
}

// 把一片内衬铺进多边形：底纹加绗线，dim 压暗（敞开处的后背在阴影里）
function liningPanel(c, tex, pts, dim) {
  polygon(c, pts);
  c.clip();
  c.drawImage(tex, 0, 0, W, H);
  c.strokeStyle = "rgba(92,80,70,0.8)";
  c.lineWidth = 3;
  c.setLineDash([16, 12]);
  for (let y = 120; y < 620; y += 40) {
    c.beginPath();
    c.moveTo(380, y);
    c.quadraticCurveTo(CX, y + 26, 1290, y);
    c.stroke();
  }
  c.setLineDash([]);
  if (dim) {
    c.fillStyle = `rgba(14,10,12,${dim})`;
    c.fillRect(0, 0, W, H);
  }
}

// 第五、六页：黑底上摊开的破棉袄，前襟往两边翻开，露出内面。只有血痕，不写字。
// 第五页写血字（演完自动换页），第六页同一件棉袄换一段字（小云后来的事）
function coatBackground() {
  const r = rng(61);
  const lining = texture((x, y) => {
    const v = 186 + 44 * (fbm(x / 90, y / 70, 62) - 0.5) + 16 * (noise2(x / 7, y / 7, 63) - 0.5);
    return [v, v * 0.93, v * 0.84];
  });
  const outer = texture((x, y) => {
    const v = 62 + 34 * (fbm(x / 70, y / 70, 64) - 0.5);
    return [v * 0.86, v * 0.92, v * 1.28];
  });

  const bg = stillLife((c) => {
    // 棉袄放在画面正中（原图上下范围 58～612），字压在它上面
    c.translate(0, H / 2 - 335);

    const half = [
      [918, 58], [1020, 84], [1122, 122], [1300, 214], [1442, 342], [1366, 428],
      [1212, 330], [1150, 312], [1214, 420], [1262, 590], [1030, 612], [832, 604],
    ];
    const side = half.slice(1, -1).map(([x, y]) => [2 * CX - x, y]).reverse();

    // 外料：两只袖子和衣身，绗线压成一格格
    c.save();
    polygon(c, frayed([...half, ...side, [2 * CX - 918, 58]], 7, 65));
    c.clip();
    c.drawImage(outer, 0, 0, W, H);
    c.strokeStyle = "rgba(20,20,30,0.9)";
    c.lineWidth = 3;
    for (let k = -9; k <= 9; k++) {
      c.beginPath();
      c.moveTo(CX + k * 74, 40);
      c.lineTo(CX + k * 92, 640);
      c.stroke();
    }
    for (let y = 150; y < 620; y += 62) {
      c.beginPath();
      c.moveTo(220, y + 70);
      c.quadraticCurveTo(CX, y - 46, 1444, y + 70);
      c.stroke();
    }
    // 袖口磨破，露出棉絮
    drawTear(c, 1392, 372, 46, 30, 67);
    drawTear(c, 372, 318, 50, 28, 70);
    c.restore();

    // 敞开的中缝：看进去是后背的内衬，在阴影里
    c.save();
    liningPanel(c, lining, [[744, 92], [920, 92], [1052, 606], [612, 606]], 0.62);
    c.restore();

    // 两片前襟翻开，内面朝上；右边翻得更开，也是血最多的一面
    const left = frayed([[748, 92], [618, 606], [448, 576], [486, 420], [536, 292], [632, 150]], 5, 75);
    const right = frayed([[916, 92], [1046, 606], [1252, 578], [1222, 420], [1150, 286], [1034, 140]], 5, 76);
    for (const [flap, dx] of [[left, -16], [right, 18]]) {
      // 贴着翻边的一道投影，把翻开的那片从外料上托起来
      polygon(c, flap.map(([x, y]) => [x + dx, y + 16]));
      c.fillStyle = "rgba(4,4,8,0.85)";
      c.fill();
      c.save();
      liningPanel(c, lining, flap, 0);
      c.restore();
    }

    c.save();
    polygon(c, left);
    c.clip();
    c.fillStyle = "rgb(124,112,116)";
    c.fillRect(520, 330, 92, 76);
    c.strokeStyle = "rgb(58,50,52)";
    c.lineWidth = 3;
    c.setLineDash([9, 7]);
    c.strokeRect(526, 336, 80, 64);
    c.setLineDash([]);
    drawTear(c, 556, 500, 56, 44, 68);
    smear(c, 700, 210, 130, 1.9, 13, BLOOD[0]);
    smear(c, 668, 228, 110, 1.95, 10, BLOOD[2]);
    c.restore();

    c.save();
    polygon(c, right);
    c.clip();
    drawTear(c, 1160, 512, 62, 36, 69);
    // 大片洇开的血，从胸口往下
    stain(c, 1040, 300, 96, 112, 77, BLOOD[2]);
    stain(c, 1010, 432, 64, 86, 78, BLOOD[0]);
    // 几团抹开的血痕，一团挨一团往下排，看不出字形
    let y = 176;
    for (let k = 0; k < 5; k++) {
      const x = 1118 + (r() - 0.5) * 26;
      const n = 4 + Math.floor(r() * 4);
      for (let i = 0; i < n; i++) {
        smear(c, x + (r() - 0.5) * 44, y + (r() - 0.5) * 34, 22 + r() * 40, r() * Math.PI * 2, 6 + r() * 6, BLOOD[i % 3]);
      }
      if (k % 2 === 0) drip(c, x + (r() - 0.5) * 30, y + 16, 26 + r() * 40, BLOOD[0]);
      y += 66;
    }
    drip(c, 1006, 480, 86, BLOOD[2]);
    drip(c, 1040, 408, 112, BLOOD[0]);
    drip(c, 968, 410, 60, BLOOD[1]);
    c.restore();

    // 甩在各处的血点
    for (let i = 0; i < 70; i++) {
      const a = r() * Math.PI * 2;
      const d = 30 + Math.pow(r(), 1.6) * 250;
      const rad = 2 + r() * 4;
      c.fillStyle = BLOOD[i % 3];
      c.beginPath();
      c.ellipse(1040 + Math.cos(a) * d, 320 + Math.sin(a) * d, rad, rad, 0, 0, Math.PI * 2);
      c.fill();
    }

    // 翻折处压一道深线；左襟边缘两粒盘扣
    c.strokeStyle = "rgb(30,28,36)";
    c.lineWidth = 6;
    c.beginPath();
    c.moveTo(748, 92);
    c.lineTo(618, 606);
    c.moveTo(916, 92);
    c.lineTo(1046, 606);
    c.stroke();
    c.strokeStyle = "rgb(226,216,200)";
    c.lineWidth = 6;
    for (const [x, y2] of [[590, 214], [526, 330], [1170, 310], [1226, 470]]) {
      c.beginPath();
      c.arc(x, y2, 11, 0, Math.PI * 2);
      c.stroke();
      c.beginPath();
      c.moveTo(x - 26, y2);
      c.lineTo(x - 11, y2);
      c.stroke();
    }

    // 领口：黑洞洞的一圈，外料立领
    c.fillStyle = "rgb(6,4,4)";
    c.beginPath();
    c.ellipse(CX, 66, 88, 38, 0, 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = "rgb(84,86,118)";
    c.lineWidth = 16;
    c.beginPath();
    c.ellipse(CX, 66, 94, 44, 0, 0.1, Math.PI - 0.1);
    c.stroke();

    // 单灯从上方压下来，四周沉进黑里
    applyLight(c, "rgb(52,46,50)", (l) => {
      glow(l, CX + 60, 300, 760, "255,238,222", 0.8, true);
    });
  }, ROUGH);
  return bg;
}

// prev：上一页也是棉袄时接着用它的背景
function createCoatShot(key = "coat", prev = null) {
  const scene = shot(key, "棉袄", prev?.place === "coat" ? prev.bg : coatBackground(), BACKSTORY_SCRIPT[key]);
  scene.place = "coat";
  return scene;
}

// 第七页：游戏开场的院门，挂上小一号的灯笼，灯光更红、起雾；最后褪成黑白
function createGateShot() {
  const bg = createLantern({ lanternScale: 0.62, haze: true });
  const scene = shot("gate", "除夕", bg, BACKSTORY_SCRIPT.gate, { mono: 0 });
  // 雪花跟着一起褪色
  scene.flakeLight = (x, y) => {
    const lit = bg.flakeLight(x, y);
    return scene.mono > 0.5 ? { tone: 3, gain: 0.34 } : lit;
  };
  return scene;
}

// 钟一秒一响（原先和 sound/clock/ 的循环声对拍，现在回忆里不放钟声了，按画面时间走），每响落在整秒之后约 35 毫秒。
// 钟摆一个来回两秒，每响一声正好落到一端；seconds 为画面时刻，返回钟摆横向偏移（世界像素）和第几响
export const TICK_AT = 0.035;
export const SWING = 20; // 玻璃门内宽 ±55，摆锤半径 28：偏 20 碰不到框
// 钟摆只有五个姿势，一响分六帧逐帧换，偏移都是整数个抖动像素：离端点前顿一下，过中间快，到端点的那一帧正好踩响
export const SWING_FRAMES = [SWING, SWING, 12, 0, -12, -12];
export function clockAt(seconds) {
  const s = seconds - TICK_AT;
  const tick = Math.floor(s);
  const frame = Math.floor((s - tick) * SWING_FRAMES.length);
  return { swing: (tick % 2 ? -1 : 1) * SWING_FRAMES[frame], tick };
}

// 最后一页：入夜的东屋。主体是炕：青砖砌的炕墙、一圈立砖收边、苇席炕面；墙上挂锦旗，炕上方是窗，角落一座老式立钟走着
function createRoomShot() {
  const wallTex = texture((x, y) => {
    const v = 150 + 44 * (fbm(x / 120, y / 80, 102) - 0.5) + 14 * (noise2(x / 9, y / 9, 103) - 0.5);
    return [v, v * 0.93, v * 0.82];
  });
  const matTex = texture((x, y) => {
    // 苇席：一根根横着铺
    const v = (Math.floor(y / 12) % 2 ? 150 : 110) + 30 * (fbm(x / 120, y / 40, 104) - 0.5);
    return [v, v * 0.8, v * 0.54];
  });
  const brickTex = texture((x, y) => {
    // 青砖：砖块大、灰缝白，每块深浅不一，暗处也看得出一块块
    const row = Math.floor(y / 46);
    const bx = (x + (row % 2) * 62) / 124;
    const col = Math.floor(bx);
    if ((bx - col) * 124 < 9 || y - row * 46 < 9) return [196, 188, 168];
    const v = 70 + 62 * noise2(col * 2.3, row * 1.9, 105);
    return [v * 0.92, v, v * 0.94];
  });

  const tex = (c, t, pts) => {
    c.save();
    polygon(c, pts);
    c.clip();
    c.drawImage(t, 0, 0, W, H);
    c.restore();
  };

  // 锦旗：横杆吊着的红绸，下沿一排金穗；金字只画成看不清的小块
  function banner(c, x, y, w, h) {
    c.fillStyle = "rgb(60,40,24)";
    c.fillRect(x - 10, y - 8, w + 20, 7);
    c.fillStyle = "rgb(168,26,18)";
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(x + w, y);
    c.lineTo(x + w, y + h - 26);
    c.lineTo(x + w / 2, y + h);
    c.lineTo(x, y + h - 26);
    c.fill();
    c.fillStyle = "rgb(222,168,72)";
    c.fillRect(x + 12, y + 10, w - 24, 8);
    for (let col = 0; col < 2; col++) {
      for (let k = 0; k < 5; k++) c.fillRect(x + w * (0.3 + col * 0.4) - 9, y + 34 + k * 30, 18, 18);
    }
    c.strokeStyle = "rgb(222,168,72)";
    c.lineWidth = 3;
    for (let k = 0; k <= 10; k++) {
      const u = k / 10;
      const ex = x + w * u;
      const ey = y + h - 26 + 26 * (1 - Math.abs(u * 2 - 1));
      c.beginPath();
      c.moveTo(ex, ey);
      c.lineTo(ex, ey + 18);
      c.stroke();
    }
  }

  const CLOCK = { x: 196, faceY: 222, faceR: 64, pivotY: 332, rod: 272 };
  // 抖动像素一格占的世界像素（画面 416×228），dots 以格为单位作画
  const DOT_X = 4;
  const DOT_Y = H / Math.ceil(H / 4);
  const BOB = 7; // 摆锤半径 28 世界像素
  const dots = (c, x, y, w, h) => c.fillRect(x * DOT_X, y * DOT_Y, w * DOT_X, h * DOT_Y);

  const room = stillLife((c) => {
    // 后墙
    c.drawImage(wallTex, 0, 0, W, H);
    c.fillStyle = "rgb(24,16,12)";
    c.fillRect(0, 0, W, 34); // 顶棚的梁

    // 地面
    c.fillStyle = "rgb(58,48,40)";
    c.fillRect(0, 640, W, H - 640);

    // 墙上：三面锦旗
    banner(c, 470, 62, 112, 258);
    banner(c, 606, 62, 112, 258);
    banner(c, 742, 62, 112, 258);

    // 炕上方的窗：外面是夜，窗框木头，下沿结了一点霜
    c.fillStyle = "rgb(104,72,44)";
    c.fillRect(1148, 96, 300, 332);
    c.fillStyle = "rgb(12,12,20)";
    c.fillRect(1164, 112, 126, 300);
    c.fillRect(1306, 112, 126, 300);
    c.fillStyle = "rgb(70,70,86)";
    c.fillRect(1164, 384, 126, 28);
    c.fillRect(1306, 384, 126, 28);

    // 炕：青砖炕墙占满下半屏，顶上一圈立砖收边，炕面铺苇席
    tex(c, matTex, [[420, 500], [W + 40, 500], [W + 40, 612], [310, 612]]);
    tex(c, brickTex, [[310, 652], [W + 40, 652], [W + 40, 856], [310, 856]]);
    // 炕头的侧面，比正面暗
    tex(c, brickTex, [[310, 612], [420, 500], [420, 700], [310, 856]]);
    c.fillStyle = "rgba(10,8,8,0.6)";
    polygon(c, [[310, 612], [420, 500], [420, 700], [310, 856]]);
    c.fill();
    // 立砖一块挨一块，亮灰缝
    c.fillStyle = "rgb(128,122,108)";
    c.fillRect(310, 612, W, 40);
    c.fillStyle = "rgb(206,198,178)";
    c.fillRect(310, 612, W, 5);
    c.fillRect(310, 648, W, 6);
    for (let x = 310; x < W; x += 46) c.fillRect(x, 612, 6, 40);

    // 叠起来的深色被褥，靠着墙
    [[440, 472, 300], [452, 444, 276], [470, 420, 236]].forEach(([x, y, w], k) => {
      c.fillStyle = ["rgb(52,48,58)", "rgb(74,68,76)", "rgb(46,42,50)"][k];
      c.beginPath();
      c.roundRect(x, y, w, 32, 12);
      c.fill();
    });

    // 炕桌：矮木桌，桌上一只搪瓷缸
    c.fillStyle = "rgb(84,50,26)";
    c.fillRect(1090, 556, 16, 40);
    c.fillRect(1318, 556, 16, 40);
    c.fillRect(1124, 538, 12, 34);
    c.fillRect(1288, 538, 12, 34);
    c.fillStyle = "rgb(136,88,46)";
    polygon(c, [[1110, 520], [1314, 520], [1344, 556], [1080, 556]]);
    c.fill();
    c.fillStyle = "rgb(96,60,30)";
    c.fillRect(1080, 556, 264, 12);
    c.fillStyle = "rgb(206,198,180)";
    c.fillRect(1196, 494, 34, 38);

    // 立钟：木壳、白钟面、放钟摆的玻璃门
    const { x, faceY, faceR, pivotY, rod } = CLOCK;
    c.fillStyle = "rgb(30,18,12)";
    c.fillRect(x - 92, 800, 184, 16);
    c.fillStyle = "rgb(92,54,30)";
    c.fillRect(x - 84, 138, 168, 666);
    c.beginPath();
    c.moveTo(x - 92, 140);
    c.quadraticCurveTo(x, 84, x + 92, 140);
    c.fill();
    c.fillStyle = "rgb(216,204,176)";
    c.beginPath();
    c.arc(x, faceY, faceR, 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = "rgb(170,126,60)";
    c.lineWidth = 7;
    c.stroke();
    c.fillStyle = "rgb(40,26,18)";
    for (let k = 0; k < 12; k++) {
      const a = (k * Math.PI) / 6;
      c.fillRect(x + Math.cos(a) * (faceR - 12) - 3, faceY + Math.sin(a) * (faceR - 12) - 3, 6, 6);
    }
    c.fillStyle = "rgb(22,14,12)";
    c.fillRect(x - 58, pivotY - 16, 116, rod + 66);
    c.strokeStyle = "rgb(170,126,60)";
    c.lineWidth = 6;
    c.strokeRect(x - 58, pivotY - 16, 116, rod + 66);

    // 一盏小灯泡吊在屋子中间，光很暗，四角沉进黑里
    applyLight(c, "rgb(12,9,9)", (l) => {
      glow(l, 940, 150, 960, "255,172,92", 0.56, true);
      glow(l, 900, 760, 980, "255,170,90", 0.28, true); // 炕墙是主体，砖要看得清
      glow(l, 196, 320, 320, "255,170,90", 0.24); // 角落的立钟
    });

    // 灯泡、灯绳和搪瓷灯罩
    c.strokeStyle = "rgb(30,24,20)";
    c.lineWidth = 3;
    c.beginPath();
    c.moveTo(940, 30);
    c.lineTo(940, 112);
    c.stroke();
    c.fillStyle = "rgb(70,62,50)";
    polygon(c, [[914, 132], [966, 132], [944, 110], [936, 110]]);
    c.fill();
    c.fillStyle = "rgb(240,200,132)";
    c.beginPath();
    c.ellipse(940, 142, 12, 14, 0, 0, Math.PI * 2);
    c.fill();
    c.globalCompositeOperation = "lighter";
    glow(c, 940, 142, 130, "255,190,110", 0.2);
    c.globalCompositeOperation = "source-over";
  });

  const hand = (c, x, y, ang, len, w, color) => {
    c.strokeStyle = color;
    c.lineWidth = w;
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(x + Math.sin(ang) * len, y - Math.cos(ang) * len);
    c.stroke();
  };

  const bg = {
    draw(c, t) {
      room.draw(c, t);

      const { x, faceY, pivotY, rod } = CLOCK;
      const { swing, tick } = clockAt(t);
      // 钟摆：摆杆和摆锤都直接落在抖动像素格上，不留半透明的边，换姿势时整个跳过去
      const cx = x / DOT_X;
      const top = Math.round(pivotY / DOT_Y);
      const len = Math.round(rod / DOT_Y) - (Math.abs(swing) === SWING ? 1 : 0); // 摆到端点时抬高一格，走的是弧线
      const off = swing / DOT_X;
      c.fillStyle = "rgb(150,112,54)";
      for (let i = 0; i < len; i++) dots(c, cx + Math.round((off * i) / len), top + i, 1, 1);
      c.fillStyle = "rgb(214,164,76)";
      for (let dy = -BOB; dy < BOB; dy++) {
        const half = Math.round(Math.sqrt(BOB * BOB - (dy + 0.5) ** 2));
        dots(c, cx + off - half, top + len + dy, half * 2, 1);
      }
      // 指针：九点多，秒针随钟声一响跳一格；分针也走得比真钟快，才看得出在走
      hand(c, x, faceY, ((21 + 40 / 60 + tick / 3600) * Math.PI) / 6, 32, 7, "rgb(44,28,18)");
      hand(c, x, faceY, ((40 + tick / 6) * Math.PI) / 30, 50, 5, "rgb(44,28,18)");
      hand(c, x, faceY, (tick * Math.PI) / 30, 54, 2, "rgb(150,34,24)");
    },
  };

  return shot("room", "东屋", bg, BACKSTORY_SCRIPT.room);
}

// 和上一页同一个场景的那一页：工厂带 samePlace，生成时传入上一页，接着用它的背景
const samePlace = (make) => Object.assign(make, { samePlace: true });

// 播放顺序（每项是一个工厂，换页时才生成，省掉开场一次算完所有纹理）
export const BACKSTORY = [
  createBlackShot,
  samePlace((prev) => createHatShot("black2", prev)),
  samePlace((prev) => createHatShot("black3", prev)),
  () => createCeilingShot(),
  samePlace((prev) => createCeilingShot("ceiling2", prev)),
  () => createWindowShot(),
  samePlace((prev) => createWindowShot("window2", prev)),
  samePlace((prev) => createWindowShot("window3", prev)),
  () => createCoatShot(),
  samePlace((prev) => createCoatShot("coat2", prev)),
  createGateShot,
  createRoomShot,
];
