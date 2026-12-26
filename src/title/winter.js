// 封面：雪夜里东北平房的一扇昏黄窗户（参考 ref/窗户.png）。
// 画法：反照率 → 乘光照图 → 叠加自发光（窗玻璃）。

import { COVER_TEXT } from "./defaults.js";
import { H, Snow, W, applyLight, clamp, fbm, glow, lerp, noise1, noise2, rng, smooth, texture } from "../film/lib.js";

// 封面上的“仙儿”和闪烁的“> 开始游戏”。通关后的夏日封面也用这一套位置，只是换成白字（color、glow）
export function drawCoverTitle(o, t, { color = "#ff4a3d", glow = "#8c2a22" } = {}) {
  o.save();
  o.textBaseline = "alphabetic";
  o.font = '96px "Fusion Pixel"';
  o.fillStyle = color;
  o.shadowColor = glow;
  o.shadowBlur = 18;
  o.fillText(COVER_TEXT.title, 120, 690);
  o.shadowBlur = 0;
  o.font = '24px "Fusion Pixel"';
  o.fillText(Math.floor(t / 0.6) % 2 === 0 ? `${COVER_TEXT.start}_` : COVER_TEXT.start, 124, 790);
  o.restore();
}

const WIN = { x: 900, y: 196, w: 430, h: 316 };
const TOP = [[914, 210, 194, 78], [1122, 210, 194, 78]];
const LOW = [[914, 302, 76, 196], [1004, 302, 222, 196], [1240, 302, 76, 196]];
const PANES = [...TOP, ...LOW];
const BULB = { x: 1066, y: 300 };
const WALL_BASE = 770;

// 标题画面用的窗灯（still）：平时窗前一直站着人，灯不闪（2026-12-18）。
// 点了开始（新游戏、继续游戏）时 leave()：封面淡出的同时，窗灯快闪两下黑（每下 0.07～0.08 秒），黑着停一下，
// 再亮起来时人已经不在了。这一下在淡出的前半段演完，还看得清
const LEAVE = [[0.1, "dark"], [0.17, "figure"], [0.25, "dark"], [0.32, "figure"], [0.4, "dark"], [0.7, "lit"]];

// leftAt：点开始那一刻（场景时间）；没点过为 null
export function lampState(t, leftAt = null) {
  let state = "figure";
  if (leftAt == null) return state;
  for (const [at, s] of LEAVE) if (t - leftAt >= at) state = s;
  return state;
}

// standing：开场时人已经站在窗前（从入场走路结束的时刻起播），之后照常循环
// still：标题画面用，人不走动、灯不闪，点开始时 leave() 让窗灯闪一下、人影消失（见 LEAVE）；左边那扇窗不出人
// figures 为假时不要人影，灯也不闪（回忆演出用）；返回对象的 red 从 0 到 1 把灯光从黄变红
// moon：额外一层冷的微光（标题画面用，让窗光照不到的雪和墙也隐约看得见），{ x, y, r, alpha }
// door 为假时不画门、春联和门缝透出的光（标题画面：它们落在左边的黑色渐变里，只剩零星的点）
export function createCover({ standing = false, figures = true, still = false, moon = null, door = true } = {}) {
  const r = rng(7);
  let red = 0;
  let now = 0; // 上一帧画到的时间：leave() 从这一刻起算
  let leftAt = null;
  const lamp = () => `255,${Math.round(lerp(170, 44, red))},${Math.round(lerp(90, 28, red))}`;

  const bricks = texture((x, y) => {
    const row = Math.floor(y / 26);
    const bx = (x + (row % 2) * 27) / 54;
    const fx = bx - Math.floor(bx);
    const fy = y / 26 - row;
    const mortar = fx < 0.07 || fy < 0.12;
    const tone = 0.75 + 0.35 * noise2(Math.floor(bx) * 3.1, row * 2.7, 3) + 0.25 * (fbm(x / 40, y / 40, 9) - 0.5);
    const v = mortar ? 70 : 150 * tone;
    return [v, v * 0.82, v * 0.78];
  });

  const snowTex = texture((x, y) => {
    const v = 190 + 50 * (fbm(x / 120, y / 26, 4) - 0.5) + 30 * (noise2(x / 9, y / 6, 8) - 0.5);
    return [v * 0.95, v * 0.95, v];
  });

  // 冰花：从玻璃下沿往上长的羽状纹理，透明度做遮罩
  const frost = texture((x, y) => {
    const f = fbm(x / 22, y / 14, 21, 5);
    const rise = 1 - clamp((498 - y) / 90);
    const a = smooth(0.6, 0.85, f + rise * 0.55 - 0.15) * 0.5;
    return [255, 238, 214, a * 255];
  });

  const icicles = [];
  for (let x = 640; x < 1560; x += 16 + r() * 34) {
    icicles.push({ x, len: 8 + Math.pow(r(), 2) * 70, w: 5 + r() * 6 });
  }

  const logs = [];
  for (let row = 0; row < 5; row++) {
    for (let i = 0; i < 9; i++) {
      logs.push({ x: 1436 + i * 28 + (row % 2) * 14 + r() * 4, y: 774 - row * 30 - r() * 4, rr: 11 + r() * 4 });
    }
  }

  const snow = new Snow({
    count: 260,
    seed: 11,
    speed: 0.8,
    landY: (f) => WALL_BASE + 10 + f.z * 140,
  });

  // 窗里的人。一轮的时间线（秒）：
  // 从右边墙后走进来停在窗前 → 灯闪几下 → 大闪，人没了 → 再闪一下 → 大闪中间
  // 亮起的那一下，人出现在左边那扇窗里，大闪结束人就没了 → 空等一会儿，重来。
  // 走路全程连续，只有消失和左窗闪现是凭空的。
  const ENTER = 6; // 入场走路的时长
  const OFF_X = 1400; // 墙后，窗格里完全看不见
  const STAND_X = 1150;
  const BIG = [10.1, 13.1]; // 大闪的起点
  const BIG_DARK = [[0, 0.12], [0.3, 0.7]]; // 大闪：灭、亮一下、再灭
  const LEFT = [BIG[1] + BIG_DARK[0][1], BIG[1] + BIG_DARK[1][1]]; // 左窗的人：第二次大闪中间灯一亮就出现，大闪结束时消失
  const SMALL = [8.3, BIG[0] + 1.8]; // 小闪
  const SMALL_LEN = 0.1;
  const CYCLE = 18.3; // 到点重新入场
  const START = standing && !still ? ENTER : 0; // 时间线从这一刻起播

  const inBig = (c, i) => BIG_DARK.some(([a, b]) => c >= BIG[i] + a && c < BIG[i] + b);

  function intensity(t) {
    const c = t % CYCLE;
    if (inBig(c, 0) || inBig(c, 1)) return 0.12;
    if (SMALL.some((s) => c >= s && c < s + SMALL_LEN)) return 0.8;
    return 1;
  }

  const sway = (t) => Math.sin(t * 0.5) * 3 + Math.sin(t * 1.7) * 1;

  // 返回 { x, bob } 或 null
  function person(t) {
    const c = t % CYCLE;
    if (c < ENTER) {
      // 减速走到窗前：起步时还在墙后，所以从全速开始；晃动随站定逐渐加进来，不会跳
      const u = c / ENTER;
      const e = 1 - (1 - u) * (1 - u);
      const speed = 1 - u;
      return { x: OFF_X + (STAND_X - OFF_X) * e + sway(t) * e, bob: -Math.abs(Math.sin(c * 5.2)) * 4 * speed };
    }
    // 大闪第二次灭灯时消失
    if (c < BIG[0] + BIG_DARK[1][0]) return { x: STAND_X + sway(t), bob: 0 };
    return null;
  }

  const leftPerson = (t) => {
    const c = t % CYCLE;
    return c >= LEFT[0] && c < LEFT[1];
  };

  // 人影：头和肩，(x, y) 为头顶下方的头心
  function drawFigure(c, x, y, k, color) {
    c.fillStyle = color;
    c.beginPath();
    c.ellipse(x, y, 21 * k, 26 * k, 0, 0, Math.PI * 2);
    c.fill();
    c.beginPath();
    c.moveTo(x - 10 * k, y + 20 * k);
    c.lineTo(x + 10 * k, y + 20 * k);
    c.quadraticCurveTo(x + 52 * k, y + 34 * k, x + 56 * k, y + 68 * k);
    c.lineTo(x + 62 * k, 560);
    c.lineTo(x - 62 * k, 560);
    c.lineTo(x - 56 * k, y + 68 * k);
    c.quadraticCurveTo(x - 52 * k, y + 34 * k, x - 10 * k, y + 20 * k);
    c.fill();
  }

  function lightSpill(l, I) {
    // 窗格投到雪地上的光斑：上沿投得更远、更宽
    const by = WIN.y + WIN.h;
    const proj = (px, py) => {
      const k = (by - py) / WIN.h;
      return [BULB.x + (px - BULB.x) * (1 + k * 0.9), WALL_BASE + 6 + (by - py) * 0.48];
    };
    l.fillStyle = `rgba(${lamp()},${0.32 * I})`;
    for (const [x, y, w, h] of PANES) {
      const pts = [proj(x, y + h), proj(x + w, y + h), proj(x + w, y), proj(x, y)];
      l.beginPath();
      pts.forEach(([px, py], i) => (i ? l.lineTo(px, py) : l.moveTo(px, py)));
      l.closePath();
      l.fill();
    }
  }

  function drawInterior(c, t, I) {
    c.save();
    c.beginPath();
    for (const [x, y, w, h] of PANES) c.rect(x, y, w, h);
    c.clip();

    const g = c.createRadialGradient(BULB.x, BULB.y, 0, BULB.x, BULB.y, 420);
    g.addColorStop(0, "rgb(255,232,176)");
    g.addColorStop(0.18, "rgb(250,196,118)");
    g.addColorStop(0.6, "rgb(176,108,48)");
    g.addColorStop(1, "rgb(96,56,24)");
    c.fillStyle = g;
    c.fillRect(WIN.x, WIN.y, WIN.w, WIN.h);

    // 屋里的东西：墙上镜框、炕柜、柜上的瓶子
    c.fillStyle = "rgba(70,40,16,0.8)";
    c.fillRect(1018, 340, 66, 50);
    c.fillStyle = "rgba(200,140,70,0.6)";
    c.fillRect(1026, 347, 50, 36);
    c.fillStyle = "rgba(60,34,14,0.9)";
    c.fillRect(914, 456, 402, 42);
    c.fillRect(1030, 432, 10, 24);
    c.fillRect(1046, 440, 14, 16);

    // 人影
    const p = figures && (still ? (lampState(t, leftAt) === "figure" ? { x: STAND_X, bob: 0 } : null) : person(t));
    if (p) drawFigure(c, p.x, 352 + p.bob, 1, "rgba(52,28,12,0.93)");

    // 上排玻璃蒙着塑料布，中间往下坠
    c.fillStyle = "rgba(40,20,6,0.35)";
    c.fillRect(WIN.x, 210, WIN.w, 78);
    c.fillStyle = "rgba(255,226,180,0.16)";
    c.fillRect(WIN.x, 210, WIN.w, 78);
    c.strokeStyle = "rgba(120,70,30,0.5)";
    c.lineWidth = 5;
    c.beginPath();
    c.moveTo(914, 222);
    c.quadraticCurveTo(1115, 262, 1316, 220);
    c.stroke();

    // 右格挂着半边窗帘
    for (let x = 1240; x < 1316; x += 12) {
      const fold = 0.35 + 0.25 * Math.sin(x * 0.55);
      c.fillStyle = `rgba(90,50,20,${fold})`;
      c.fillRect(x, 302, 7, 196);
    }

    c.drawImage(frost, 0, 0, W, H);

    // 左格贴着红窗花
    c.save();
    c.translate(952, 372);
    c.fillStyle = "rgb(190,24,14)";
    c.beginPath();
    c.arc(0, 0, 30, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = "rgb(230,150,80)";
    for (let k = 0; k < 8; k++) {
      c.rotate(Math.PI / 4);
      c.beginPath();
      c.ellipse(0, -17, 4, 8, 0, 0, Math.PI * 2);
      c.fill();
    }
    c.beginPath();
    c.arc(0, 0, 6, 0, Math.PI * 2);
    c.fill();
    c.restore();

    c.restore();

    // 灯一暗，玻璃整体压暗
    if (I < 1) {
      c.fillStyle = `rgba(0,0,0,${1 - I})`;
      for (const [x, y, w, h] of PANES) c.fillRect(x, y, w, h);
    }
  }

  function drawSecondWindow(c, t, I) {
    const panes = [[0, 352, 78, 198], [92, 352, 80, 198]];
    for (const [x, y, w, h] of panes) {
      const g = c.createRadialGradient(130, 380, 0, 130, 380, 260);
      g.addColorStop(0, "rgb(210,150,86)");
      g.addColorStop(1, "rgb(84,50,22)");
      c.fillStyle = g;
      c.fillRect(x, y, w, h);
    }
    // 左窗里的人：贴得更近，比右窗的人大一圈，颜色更黑
    if (figures && !still && leftPerson(t)) {
      c.save();
      c.beginPath();
      for (const [x, y, w, h] of panes) c.rect(x, y, w, h);
      c.clip();
      drawFigure(c, 138, 402, 1.2, "rgba(18,8,2,0.97)");
      c.restore();
    }
    c.fillStyle = "rgba(60,34,14,0.75)";
    c.fillRect(0, 352, 40, 198);
    c.beginPath();
    c.moveTo(92, 352);
    c.quadraticCurveTo(130, 420, 120, 550);
    c.lineTo(92, 550);
    c.fill();
    c.fillStyle = `rgba(0,0,0,${0.25 + (1 - I) * 0.6})`; // 跟着主灯一起闪
    c.fillRect(0, 352, 172, 198);
  }

  return {
    id: "cover",
    label: "夜窗",
    snow,
    showTitle: true,
    timeline: { CYCLE, person, leftPerson, intensity }, // 调试用

    get red() {
      return red;
    },
    set red(v) {
      red = v;
    },

    // 点了开始：窗灯闪一下，人影消失（只对 still 有用）
    leave() {
      if (leftAt == null) leftAt = now;
    },
    get left() {
      return leftAt != null;
    },

    update(dt, t) {
      snow.update(dt, t, 18 + 20 * Math.sin(t * 0.11));
    },

    flakeLight(x, y) {
      const d = Math.hypot(x - 1115, (y - 360) * 1.2);
      const k = clamp(1 - d / 520);
      if (k > 0.05) return { tone: red > 0.5 ? 0 : 1, gain: 0.35 + 0.75 * k };
      return { tone: 2, gain: 0.36 };
    },

    draw(c, time) {
      const t = time + START;
      now = t;
      const I = !figures ? 1 : still ? (lampState(t, leftAt) === "dark" ? 0.12 : 1) : intensity(t);
      const LAMP = lamp();

      // —— 反照率 ——
      // 房檐上的积雪
      c.fillStyle = "rgb(150,148,165)";
      c.beginPath();
      c.moveTo(0, 0);
      c.lineTo(W, 0);
      for (let x = W; x >= 0; x -= 16) c.lineTo(x, 92 + 14 * noise1(x / 60, 2));
      c.fill();
      c.fillStyle = "rgb(30,24,22)";
      c.fillRect(0, 100, W, 24);
      for (let x = 0; x < W; x += 16) {
        const y = 92 + 14 * noise1(x / 60, 2);
        c.fillStyle = "rgb(150,148,165)";
        c.fillRect(x, y - 4, 16, 104 - y);
      }

      // 墙
      c.drawImage(bricks, 0, 124 * (bricks.height / H), bricks.width, (WALL_BASE - 124) * (bricks.height / H), 0, 124, W, WALL_BASE - 124);

      // 门：棉门帘与两条春联
      if (door) {
        c.fillStyle = "rgb(28,20,16)";
        c.fillRect(410, 320, 172, WALL_BASE - 320);
        c.fillStyle = "rgb(62,42,36)";
        c.fillRect(424, 336, 144, WALL_BASE - 342);
        c.fillStyle = "rgb(40,26,22)";
        for (let y = 360; y < WALL_BASE; y += 44) c.fillRect(424, y, 144, 4);
        c.fillStyle = "rgb(150,18,12)";
        c.fillRect(380, 340, 22, 360);
        c.fillRect(590, 340, 22, 360);
      }

      // 窗框、窗台
      c.fillStyle = "rgb(44,30,20)";
      c.fillRect(WIN.x, WIN.y, WIN.w, WIN.h);
      c.fillRect(-20, 336, 206, 230);
      c.fillStyle = "rgb(62,52,46)";
      c.fillRect(886, 512, 458, 12);
      c.fillRect(-20, 566, 214, 10);

      // 窗台和窗楣上的雪
      c.fillStyle = "rgb(214,210,224)";
      c.beginPath();
      c.moveTo(888, 514);
      for (let x = 888; x <= 1342; x += 10) c.lineTo(x, 504 - 8 * noise1(x / 40, 6) - 4 * Math.sin(((x - 888) / 454) * Math.PI));
      c.lineTo(1342, 514);
      c.fill();
      c.fillRect(896, 186, 438, 10);
      c.fillRect(-20, 560, 210, 8);

      // 冰溜子
      c.fillStyle = "rgb(190,196,216)";
      for (const ic of icicles) {
        c.beginPath();
        c.moveTo(ic.x - ic.w / 2, 124);
        c.lineTo(ic.x + ic.w / 2, 124);
        c.lineTo(ic.x, 124 + ic.len);
        c.fill();
      }

      // 院子里的雪，贴墙处堆起来
      c.save();
      c.beginPath();
      c.moveTo(0, H);
      for (let x = 0; x <= W; x += 12) c.lineTo(x, WALL_BASE - 14 * noise1(x / 90, 4) - 6);
      c.lineTo(W, H);
      c.clip();
      c.drawImage(snowTex, 0, 0, W, H);
      c.restore();

      // 柴火垛
      c.fillStyle = "rgb(40,30,24)";
      c.fillRect(1424, 630, 260, 160);
      for (const lg of logs) {
        c.fillStyle = "rgb(84,64,50)";
        c.beginPath();
        c.arc(lg.x, lg.y, lg.rr, 0, Math.PI * 2);
        c.fill();
        c.fillStyle = "rgb(56,42,32)";
        c.beginPath();
        c.arc(lg.x, lg.y, lg.rr * 0.45, 0, Math.PI * 2);
        c.fill();
      }
      c.fillStyle = "rgb(200,198,214)";
      c.beginPath();
      c.moveTo(1416, 640);
      for (let x = 1416; x <= W; x += 12) c.lineTo(x, 622 - 10 * noise1(x / 50, 7));
      c.lineTo(W, 646);
      c.fill();

      // —— 光照 ——
      applyLight(c, "rgb(14,12,17)", (l) => {
        glow(l, 1115, 354, 440, LAMP, 0.42 * I);
        glow(l, 1115, 420, 300, LAMP, 0.55 * I);
        glow(l, 90, 450, 320, LAMP, 0.32 * I);
        if (door) glow(l, 496, 780, 90, LAMP, 0.25 * I);
        lightSpill(l, I);
        if (moon) glow(l, moon.x, moon.y, moon.r, "150,160,200", moon.alpha, true);
      });

      // —— 自发光 ——
      drawInterior(c, t, I);
      drawSecondWindow(c, t, I);
      // 灯变红：窗玻璃整体乘一层红
      if (red > 0) {
        c.globalCompositeOperation = "multiply";
        c.fillStyle = `rgb(255,${Math.round(lerp(255, 66, red))},${Math.round(lerp(255, 46, red))})`;
        c.fillRect(WIN.x, WIN.y, WIN.w, WIN.h);
        c.fillRect(0, 352, 172, 198);
        c.globalCompositeOperation = "source-over";
      }
      if (door) {
        c.fillStyle = `rgba(${LAMP},${0.55 * I})`;
        c.fillRect(424, WALL_BASE - 6, 144, 4);
      }

      c.globalCompositeOperation = "lighter";
      glow(c, 1115, 354, 300, LAMP, 0.08 * I);
      c.globalCompositeOperation = "source-over";
    },

    overlay(o, t) {
      if (this.showTitle) drawCoverTitle(o, t);
    },
  };
}
