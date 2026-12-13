// 红灯笼：院门门楼两侧各挂一盏，静止不动。灯笼是场景里唯一的光。

import { H, Snow, W, applyLight, fbm, glow, lerp, noise1, noise2, rng, smooth, texture } from "../lib.js";

const HANGS = [
  { x: 438, y: 300 },
  { x: 1226, y: 300 },
];
const RX = 170;
const RY = 140;
const BODY_Y = 72 + RY; // 挂点到灯笼中心
const RED = "255,64,40";

const gust = (t) => (noise1(t * 0.22, 3) - 0.5) * 2;

// withLanterns 为假时不挂灯笼（演出用），院门改由雪夜的天光照亮
// lanternScale 缩放灯笼；haze 为真时灯光更红，院里飘一层慢慢移动的红雾（回忆演出用）
export function createLantern({ withLanterns = true, lanternScale = 1, haze = false } = {}) {
  const r = rng(23);

  // 红雾：透明度遮罩，左右接得上，可以循环平移
  const fog = haze
    ? texture((x, y) => {
        const n = (px) => fbm(px / 300, y / 110, 51, 4);
        const f = lerp(n(x), n(x - W), smooth(W * 0.75, W, x));
        const a = smooth(0.38, 0.72, f) * (0.35 + 0.65 * smooth(120, 760, y));
        return [255, 46, 30, a * 255];
      })
    : null;

  const bricks = texture((x, y) => {
    const row = Math.floor(y / 24);
    const bx = (x + (row % 2) * 25) / 50;
    const fx = bx - Math.floor(bx);
    const fy = y / 24 - row;
    const mortar = fx < 0.07 || fy < 0.13;
    const v = mortar ? 60 : 130 * (0.8 + 0.35 * noise2(Math.floor(bx) * 2.3, row * 1.9, 5));
    return [v, v * 0.85, v * 0.8];
  });

  const snowTex = texture((x, y) => {
    const v = 195 + 50 * (fbm(x / 140, y / 22, 6) - 0.5);
    return [v * 0.95, v * 0.95, v];
  });

  // 墙后一棵光秃的树，枝上压着雪
  const branches = [];
  (function grow(x, y, ang, len, w, depth) {
    const x2 = x + Math.cos(ang) * len;
    const y2 = y + Math.sin(ang) * len;
    branches.push({ x, y, x2, y2, w });
    if (depth === 0) return;
    const n = depth > 3 ? 2 : 2 + (r() < 0.4 ? 1 : 0);
    for (let i = 0; i < n; i++) {
      const a = ang + (r() - 0.5) * 1.3 + (i - (n - 1) / 2) * 0.5;
      grow(x2, y2, a, len * (0.62 + r() * 0.18), w * 0.66, depth - 1);
    }
  })(190, 470, -Math.PI / 2 - 0.08, 150, 22, 6);

  const icicles = [];
  for (let x = 440; x < 1226; x += 14 + r() * 30) icicles.push({ x, len: 10 + Math.pow(r(), 2) * 60, w: 5 + r() * 5 });

  const snow = new Snow({ count: 320, seed: 5, speed: 0.9, landY: (f) => 840 + f.z * 70 });

  const lanterns = withLanterns ? HANGS.map((h) => ({ ...h, cx: h.x, cy: h.y + BODY_Y * lanternScale })) : [];
  const ambient = haze ? "rgb(26,12,14)" : withLanterns ? "rgb(16,14,20)" : "rgb(96,90,112)";

  function drawLantern(c, L) {
    c.save();
    c.translate(L.x, L.y);
    c.scale(lanternScale, lanternScale);

    c.strokeStyle = "rgb(110,70,34)";
    c.lineWidth = 4;
    c.beginPath();
    c.moveTo(0, 0);
    c.lineTo(0, 50);
    c.stroke();

    const capTop = 50;
    const cy = BODY_Y;
    c.fillStyle = "rgb(150,96,36)";
    c.fillRect(-58, capTop, 116, 22);
    c.fillStyle = "rgb(214,150,64)";
    c.fillRect(-58, capTop + 4, 116, 5);

    const g = c.createRadialGradient(0, cy + 10, 0, 0, cy, RX * 1.05);
    g.addColorStop(0, "rgb(255,92,60)");
    g.addColorStop(0.45, "rgb(236,42,24)");
    g.addColorStop(1, "rgb(104,10,6)");
    c.fillStyle = g;
    c.beginPath();
    c.ellipse(0, cy, RX, RY, 0, 0, Math.PI * 2);
    c.fill();

    // 竹骨：一圈圈经线
    c.strokeStyle = "rgba(80,4,2,0.55)";
    c.lineWidth = 5;
    for (let k = 1; k <= 4; k++) {
      c.beginPath();
      c.ellipse(0, cy, RX * Math.sin((k / 5) * (Math.PI / 2)), RY, 0, 0, Math.PI * 2);
      c.stroke();
    }

    c.fillStyle = "rgb(150,96,36)";
    c.fillRect(-58, cy + RY - 10, 116, 22);
    c.fillStyle = "rgb(214,150,64)";
    c.fillRect(-58, cy + RY + 4, 116, 5);

    // 流苏
    c.translate(0, cy + RY + 12);
    c.fillStyle = "rgb(214,150,64)";
    c.beginPath();
    c.arc(0, 16, 9, 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = "rgb(200,26,16)";
    c.lineWidth = 3;
    for (let i = 0; i < 13; i++) {
      const u = i / 12 - 0.5;
      c.beginPath();
      c.moveTo(u * 30, 26);
      c.quadraticCurveTo(u * 40, 80, u * 50, 140 + Math.abs(u) * -12);
      c.stroke();
    }
    c.restore();
  }

  return {
    id: "lantern",
    label: "灯笼",
    snow,

    update(dt, t) {
      snow.update(dt, t, 25 + 70 * gust(t));
    },

    flakeLight(x, y) {
      let k = 0;
      for (const L of lanterns) k = Math.max(k, 1 - Math.hypot(x - L.cx, y - L.cy) / 480);
      if (k > 0.05) return { tone: 0, gain: 0.35 + 0.8 * k };
      return { tone: 2, gain: 0.34 };
    },

    draw(c, t = 0) {
      // —— 反照率 ——
      // 墙后的树
      c.strokeStyle = "rgb(60,48,44)";
      c.lineCap = "round";
      for (const b of branches) {
        c.lineWidth = b.w;
        c.beginPath();
        c.moveTo(b.x, b.y);
        c.lineTo(b.x2, b.y2);
        c.stroke();
      }
      c.strokeStyle = "rgb(200,198,215)";
      for (const b of branches) {
        if (b.w < 3) continue;
        c.lineWidth = b.w * 0.45;
        c.beginPath();
        c.moveTo(b.x, b.y - b.w * 0.45);
        c.lineTo(b.x2, b.y2 - b.w * 0.45);
        c.stroke();
      }

      // 院墙与墙头雪
      const wallTop = 466;
      c.drawImage(bricks, 0, wallTop * (bricks.height / H), bricks.width, (850 - wallTop) * (bricks.height / H), 0, wallTop, W, 850 - wallTop);
      c.fillStyle = "rgb(44,38,36)";
      c.fillRect(0, wallTop - 14, W, 16);
      c.fillStyle = "rgb(205,202,218)";
      c.beginPath();
      c.moveTo(0, wallTop - 10);
      for (let x = 0; x <= W; x += 14) c.lineTo(x, wallTop - 24 - 9 * noise1(x / 50, 12));
      c.lineTo(W, wallTop - 10);
      c.fill();

      // 门楼：屋面、积雪、椽头
      c.fillStyle = "rgb(36,30,32)";
      c.beginPath();
      c.moveTo(540, 170);
      c.lineTo(1124, 170);
      c.lineTo(1234, 292);
      c.lineTo(430, 292);
      c.fill();
      c.fillStyle = "rgb(210,206,222)";
      c.beginPath();
      c.moveTo(520, 158);
      c.lineTo(1144, 158);
      for (let x = 1234; x >= 430; x -= 12) c.lineTo(x, 268 + 14 * noise1(x / 40, 13));
      c.fill();
      c.fillStyle = "rgb(30,22,20)";
      c.fillRect(430, 290, 804, 24);
      c.fillStyle = "rgb(70,50,40)";
      for (let x = 440; x < 1226; x += 26) c.fillRect(x, 294, 14, 14);
      c.fillStyle = "rgb(190,196,216)";
      for (const ic of icicles) {
        c.beginPath();
        c.moveTo(ic.x - ic.w / 2, 314);
        c.lineTo(ic.x + ic.w / 2, 314);
        c.lineTo(ic.x, 314 + ic.len);
        c.fill();
      }

      // 门柱、门楣、两扇红门
      c.fillStyle = "rgb(60,30,22)";
      c.fillRect(600, 314, 64, 536);
      c.fillRect(1000, 314, 64, 536);
      c.fillRect(600, 314, 464, 56);
      c.fillStyle = "rgb(120,26,18)";
      c.fillRect(664, 370, 336, 480);
      c.fillStyle = "rgb(40,10,8)";
      c.fillRect(829, 370, 6, 480);
      c.fillStyle = "rgb(170,120,56)";
      for (let row = 0; row < 7; row++) {
        for (let col = 0; col < 3; col++) {
          for (const base of [690, 862]) {
            c.beginPath();
            c.arc(base + col * 54, 400 + row * 62, 6, 0, Math.PI * 2);
            c.fill();
          }
        }
      }
      c.strokeStyle = "rgb(190,140,60)";
      c.lineWidth = 5;
      for (const x of [806, 858]) {
        c.beginPath();
        c.arc(x, 610, 14, 0, Math.PI * 2);
        c.stroke();
      }

      // 春联、横批、门上的斗方
      c.font = '36px "Fusion Pixel"';
      c.textAlign = "center";
      c.textBaseline = "middle";
      const strip = (x, y, w, h, text, vertical) => {
        c.fillStyle = "rgb(200,30,18)";
        c.fillRect(x, y, w, h);
        c.fillStyle = "rgb(40,8,4)";
        [...text].forEach((ch, i) => {
          const n = text.length;
          if (vertical) c.fillText(ch, x + w / 2, y + (h / n) * (i + 0.5));
          else c.fillText(ch, x + (w / n) * (i + 0.5), y + h / 2 + 2);
        });
      };
      strip(610, 392, 44, 420, "天增岁月人增寿", true);
      strip(1010, 392, 44, 420, "春满乾坤福满门", true);
      strip(712, 324, 240, 40, "四季平安", false);
      for (const x of [748, 916]) {
        c.save();
        c.translate(x, 520);
        c.rotate(Math.PI / 4);
        c.fillStyle = "rgb(200,30,18)";
        c.fillRect(-38, -38, 76, 76);
        c.restore();
        c.fillStyle = "rgb(40,8,4)";
        c.font = '48px "Fusion Pixel"';
        c.fillText("福", x, 522);
      }

      // 地上的雪和门槛石
      c.save();
      c.beginPath();
      c.moveTo(0, H);
      for (let x = 0; x <= W; x += 12) c.lineTo(x, 846 - 10 * noise1(x / 70, 14));
      c.lineTo(W, H);
      c.clip();
      c.drawImage(snowTex, 0, 0, W, H);
      c.restore();
      c.fillStyle = "rgb(70,62,60)";
      c.fillRect(640, 846, 384, 20);
      c.fillStyle = "rgb(210,206,222)";
      c.fillRect(640, 840, 384, 8);

      // —— 光照：只有两盏灯笼 ——
      applyLight(c, ambient, (l) => {
        for (const L of lanterns) {
          glow(l, L.cx, L.cy, haze ? 560 : 640, RED, haze ? 0.8 : 0.95, true);
          glow(l, L.cx, L.cy + 40, 260, "255,110,70", 0.4);
        }
      });

      // —— 自发光 ——
      // 雾在灯笼后面：灯笼始终是画面里最亮的东西
      if (fog) {
        const dx = (t * 14) % W;
        c.globalCompositeOperation = "lighter";
        c.globalAlpha = 0.15;
        c.drawImage(fog, dx, 0, W, H);
        c.drawImage(fog, dx - W, 0, W, H);
        c.globalAlpha = 1;
        c.globalCompositeOperation = "source-over";
      }
      for (const L of lanterns) drawLantern(c, L);
      c.globalCompositeOperation = "lighter";
      for (const L of lanterns) glow(c, L.cx, L.cy, 300, RED, haze ? 0.16 : 0.12);
      c.globalCompositeOperation = "source-over";
    },
  };
}
