// 落雪：村口电线杆上一盏路灯，雪越积越厚，慢慢埋住栅栏。
// 雪地上会一个接一个出现脚印，却看不见走路的人。

import { H, Snow, W, applyLight, clamp, fbm, glow, noise1, rng, texture } from "../lib.js";

const COL = 8; // 积雪高度图的列宽
const NCOL = Math.ceil(W / COL) + 1;
const GROUND = 790;
const LAMP = { x: 1140, y: 222 };
const LAMP_RGB = "255,190,120";

// footprints：是否出现脚印；pace：落雪快慢（下落速度与风一起按比例缩放）
export function createSnowfall({ footprints = true, pace = 1 } = {}) {
  const r = rng(41);
  let heights;
  let prints;
  let walker;

  function reset() {
    heights = new Float32Array(NCOL);
    for (let i = 0; i < NCOL; i++) heights[i] = 10 + 14 * noise1(i / 12, 31);
    prints = [];
    walker = { x: -60, dir: 1, step: 0, wait: 4 };
  }
  reset();

  const surface = (x) => {
    const i = clamp(x / COL, 0, NCOL - 1.001);
    const i0 = Math.floor(i);
    return GROUND - (heights[i0] + (heights[i0 + 1] - heights[i0]) * (i - i0));
  };

  const snowTex = texture((x, y) => {
    const v = 200 + 40 * (fbm(x / 160, y / 20, 32) - 0.5);
    return [v * 0.95, v * 0.95, v];
  });

  const houses = [
    { x: 40, w: 300, y: 560, roof: 34 },
    { x: 420, w: 380, y: 572, roof: 40, win: 610 },
    { x: 1380, w: 320, y: 556, roof: 36 },
  ];
  const smoke = [];
  const posts = [];
  for (let x = 20; x < W; x += 86 + r() * 10) posts.push({ x, h: 110 + r() * 14 });

  const snow = new Snow({
    count: 640,
    seed: 3,
    speed: pace,
    landY: (f) => (f.z > 0.55 ? surface(f.x) : 610 + f.z * 200),
    onLand(f) {
      if (f.z <= 0.55) return;
      const i = Math.round(f.x / COL);
      if (i < 0 || i >= NCOL) return;
      heights[i] = Math.min(190, heights[i] + 0.9);
    },
  });

  // 积雪会塌：比邻列高出太多就分一些过去
  function settle() {
    for (let k = 0; k < 2; k++) {
      for (let i = 1; i < NCOL - 1; i++) {
        for (const j of [i - 1, i + 1]) {
          const d = heights[i] - heights[j];
          if (d > 5) {
            heights[i] -= d * 0.25;
            heights[j] += d * 0.25;
          }
        }
      }
    }
  }

  function walk(dt) {
    for (const p of prints) p.age += dt;
    while (prints.length && prints[0].age > 90) prints.shift();
    if (walker.wait > 0) {
      walker.wait -= dt;
      return;
    }
    walker.step -= dt;
    if (walker.step > 0) return;
    walker.step = 0.72;
    walker.x += walker.dir * 46;
    const left = prints.length % 2 === 0;
    prints.push({ x: walker.x, depth: 46 + (left ? -9 : 9) + Math.sin(walker.x / 260) * 10, age: 0, dir: walker.dir });
    if (walker.x > W + 60 || walker.x < -60) {
      walker.dir *= -1;
      walker.wait = 14;
    }
  }

  function inCone(x, y) {
    if (y < LAMP.y) return 0;
    const dy = y - LAMP.y;
    const half = 30 + dy * 0.42;
    const k = 1 - Math.abs(x - LAMP.x) / half;
    return k > 0 ? Math.min(1, k * 1.8) * (1 - clamp(dy / 760) * 0.6) : 0;
  }

  return {
    id: "snow",
    label: "落雪",
    snow,
    gain: 1.4,

    reset() {
      reset();
    },

    update(dt, t) {
      const wind = pace * (30 * Math.sin(t * 0.13) + 90 * Math.max(0, noise1(t * 0.18, 2) - 0.45));
      snow.update(dt, t, wind);
      settle();
      if (footprints) walk(dt);
      if (r() < dt * 3) smoke.push({ x: 0, y: 0, age: 0, s: 0.6 + r() * 0.6 });
      for (const s of smoke) {
        s.age += dt;
        s.y -= 26 * dt;
        s.x += (wind * 0.5 + 6) * dt;
      }
      while (smoke.length && smoke[0].age > 9) smoke.shift();
    },

    flakeLight(x, y) {
      const k = inCone(x, y);
      if (k > 0.05) return { tone: 1, gain: 0.45 + 0.7 * k };
      return { tone: 2, gain: 0.4 };
    },

    draw(c, t) {
      // —— 反照率 ——
      // 雪夜的天不是全黑，贴着地平线泛一点灰
      const sky = c.createLinearGradient(0, 260, 0, 600);
      sky.addColorStop(0, "rgb(0,0,0)");
      sky.addColorStop(1, "rgb(120,114,140)");
      c.fillStyle = sky;
      c.fillRect(0, 260, W, 340);

      // 远处的平房：黑墙，屋顶一层雪，烟囱冒烟
      for (const h of houses) {
        c.fillStyle = "rgb(26,22,24)";
        c.fillRect(h.x, h.y, h.w, 700 - h.y);
        c.fillStyle = "rgb(190,190,206)";
        c.beginPath();
        c.moveTo(h.x - 14, h.y + 4);
        c.lineTo(h.x + 20, h.y - h.roof);
        c.lineTo(h.x + h.w - 20, h.y - h.roof);
        c.lineTo(h.x + h.w + 14, h.y + 4);
        c.fill();
        c.fillStyle = "rgb(40,34,34)";
        c.fillRect(h.x + h.w * 0.72, h.y - h.roof - 34, 18, 36);
      }
      c.fillStyle = "rgba(170,166,180,0.35)";
      const chim = houses[1];
      for (const s of smoke) {
        const rad = 8 + s.age * 7 * s.s;
        c.globalAlpha = clamp(1 - s.age / 9) * 0.5;
        c.beginPath();
        c.arc(chim.x + chim.w * 0.72 + 9 + s.x, chim.y - chim.roof - 40 + s.y, rad, 0, Math.PI * 2);
        c.fill();
      }
      c.globalAlpha = 1;

      // 电线杆、横担、电线
      c.fillStyle = "rgb(50,40,36)";
      c.fillRect(1232, 80, 18, 760);
      c.fillRect(1176, 124, 132, 10);
      c.fillRect(1140, 196, 94, 8);
      c.strokeStyle = "rgb(70,60,60)";
      c.lineWidth = 3;
      for (const [x1, y1, x2, y2, sag] of [[1180, 128, -20, 250, 90], [1304, 128, W + 20, 210, 50], [1240, 128, -20, 300, 120]]) {
        c.beginPath();
        c.moveTo(x1, y1);
        c.quadraticCurveTo((x1 + x2) / 2, (y1 + y2) / 2 + sag, x2, y2);
        c.stroke();
      }
      c.fillStyle = "rgb(200,198,214)";
      c.fillRect(1230, 72, 22, 8);
      c.fillRect(1174, 118, 136, 6);

      // 栅栏
      c.fillStyle = "rgb(56,44,38)";
      for (const p of posts) c.fillRect(p.x, 820 - p.h, 12, p.h);
      c.fillRect(0, 728, W, 8);
      c.fillRect(0, 778, W, 8);
      c.fillStyle = "rgb(200,198,214)";
      for (const p of posts) c.fillRect(p.x - 2, 820 - p.h - 6, 16, 7);
      c.fillRect(0, 724, W, 4);

      // 积雪
      c.save();
      c.beginPath();
      c.moveTo(0, H);
      for (let i = 0; i < NCOL; i++) c.lineTo(i * COL, GROUND - heights[i]);
      c.lineTo(W, H);
      c.closePath();
      c.clip();
      c.drawImage(snowTex, 0, 0, W, H);
      // 脚印：踩下去的暗坑，被新雪慢慢填平
      for (const p of prints) {
        const a = 0.75 * Math.exp(-p.age / 40);
        c.fillStyle = `rgba(30,28,36,${a})`;
        c.beginPath();
        c.ellipse(p.x, surface(p.x) + p.depth, 10, 4, p.dir * 0.08, 0, Math.PI * 2);
        c.fill();
      }
      c.restore();
      c.strokeStyle = "rgb(235,234,246)";
      c.lineWidth = 4;
      c.beginPath();
      for (let i = 0; i < NCOL; i++) c.lineTo(i * COL, GROUND - heights[i] + 2);
      c.stroke();

      // —— 光照：雪夜有一层灰白的天光，加路灯一束 ——
      applyLight(c, "rgb(84,80,98)", (l) => {
        l.save();
        l.beginPath();
        l.moveTo(LAMP.x - 14, LAMP.y);
        l.lineTo(LAMP.x + 14, LAMP.y);
        l.lineTo(LAMP.x + 360, H);
        l.lineTo(LAMP.x - 360, H);
        l.closePath();
        l.clip();
        glow(l, LAMP.x, LAMP.y, 720, LAMP_RGB, 0.55);
        l.restore();
        glow(l, LAMP.x, 820, 360, LAMP_RGB, 0.45);
        glow(l, LAMP.x, LAMP.y, 160, LAMP_RGB, 0.5);
      });

      // —— 自发光 ——
      c.fillStyle = "rgb(60,44,30)";
      c.fillRect(LAMP.x - 22, LAMP.y - 22, 44, 12);
      c.fillStyle = "rgb(255,226,170)";
      c.beginPath();
      c.ellipse(LAMP.x, LAMP.y - 6, 10, 6, 0, 0, Math.PI * 2);
      c.fill();
      const win = houses[1];
      c.fillStyle = "rgb(210,140,70)";
      c.fillRect(win.win, win.y + 40, 34, 26);
      c.fillStyle = "rgb(60,30,10)";
      c.fillRect(win.win + 15, win.y + 40, 4, 26);

      c.globalCompositeOperation = "lighter";
      // 光柱：空气里飘着雪，灯光本身看得见
      const beam = c.createLinearGradient(0, LAMP.y, 0, 830);
      beam.addColorStop(0, `rgba(${LAMP_RGB},0.16)`);
      beam.addColorStop(1, `rgba(${LAMP_RGB},0.03)`);
      c.fillStyle = beam;
      c.beginPath();
      c.moveTo(LAMP.x - 12, LAMP.y);
      c.lineTo(LAMP.x + 12, LAMP.y);
      c.lineTo(LAMP.x + 260, 830);
      c.lineTo(LAMP.x - 260, 830);
      c.fill();
      glow(c, LAMP.x, LAMP.y, 120, LAMP_RGB, 0.35);
      c.globalCompositeOperation = "source-over";
    },
  };
}
