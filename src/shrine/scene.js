// 移植自 xianer-html/tools/capsule.js，保留原版小胡仙庙、积雪、背光和 CG 的 Bayer 抖动。
import { Renderer } from "../film/render.js";
import { applyLight, fbm, glow, makeCanvas, noise1, rng } from "../film/lib.js";

const CH = 860;
const HORIZON = 600;
const BASE = 792;
const SNOW = "rgb(214,212,228)";

function tex(fn, w, h, scale) {
  const c = makeCanvas(Math.round(w * scale), Math.round(h * scale));
  const ctx = c.getContext("2d");
  const img = ctx.createImageData(c.width, c.height);
  for (let y = 0; y < c.height; y++) {
    for (let x = 0; x < c.width; x++) {
      const [r, g, b, a = 255] = fn(x / scale, y / scale);
      img.data.set([r, g, b, a], (y * c.width + x) * 4);
    }
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

// 小庙：原画坐标（中线 x = 0，台基底边 y = 802），形状和破晓里塌之前那座相同。
// 颜色直接按夜里背光的样子给（不再打光）：庙身暗，朝天的积雪亮一些
const P = {
  base: "rgb(30,27,28)",
  body: "rgb(40,38,46)",
  joint: "rgb(22,20,26)",
  arch: "rgb(58,56,66)",
  niche: "rgb(4,2,2)",
  burner: "rgb(38,34,32)",
  roof: "rgb(24,20,22)",
  tiles: "rgb(14,12,12)",
  eave: "rgb(18,15,16)",
  ridge: "rgb(26,22,24)",
  snow: "rgb(108,106,122)",
  snowLow: "rgb(84,82,96)",
};

function drawShrine(c) {
  // 两级台基
  c.fillStyle = P.base;
  c.fillRect(-112, 784, 224, 18);
  c.fillRect(-98, 768, 196, 18);

  // 青砖庙身
  c.fillStyle = P.body;
  c.fillRect(-82, 618, 164, 152);
  c.fillStyle = P.joint;
  for (let y = 618, row = 0; y < 768; y += 13, row++) {
    c.fillRect(-82, y, 164, 2);
    for (let x = -82 + (row % 2) * 13; x < 82; x += 26) c.fillRect(x, y, 2, 13);
  }
  // 背光一侧
  c.fillStyle = "rgba(0,0,0,0.4)";
  c.fillRect(56, 618, 26, 150);

  // 拱形神龛，里面黑着
  c.strokeStyle = P.arch;
  c.lineWidth = 6;
  c.fillStyle = P.niche;
  c.beginPath();
  c.moveTo(-34, 768);
  c.lineTo(-34, 692);
  c.arc(0, 692, 34, Math.PI, 0);
  c.lineTo(34, 768);
  c.closePath();
  c.fill();
  c.stroke();

  // 小香炉，不点香
  c.fillStyle = P.burner;
  c.fillRect(-18, 750, 36, 18);
  c.fillRect(-22, 748, 44, 5);

  // 屋面、檐口、正脊和翘起的脊头
  c.fillStyle = P.roof;
  c.beginPath();
  c.moveTo(-118, 622);
  c.lineTo(118, 622);
  c.lineTo(86, 566);
  c.lineTo(-86, 566);
  c.fill();
  c.fillStyle = P.tiles;
  for (let k = -9; k <= 9; k++) {
    c.beginPath();
    c.moveTo(k * 9.5, 566);
    c.lineTo(k * 13, 622);
    c.lineTo(k * 13 + 3, 622);
    c.lineTo(k * 9.5 + 3, 566);
    c.fill();
  }
  c.fillStyle = P.eave;
  c.fillRect(-122, 616, 244, 10);

  // 庙上的雪：屋面上半、脊上（亮）；檐口、台阶、香炉沿（暗一档）
  c.fillStyle = P.snow;
  c.beginPath();
  c.moveTo(-90, 562);
  c.lineTo(90, 562);
  c.lineTo(100, 582);
  for (let x = 100; x >= -100; x -= 8) c.lineTo(x, 582 + 6 * noise1((x + 1010) / 22, 45));
  c.closePath();
  c.fill();
  // 正脊和翘起的脊头画在积雪上面：深色剪影立在暖色的天上，一看就是庙；脊上一道薄雪
  c.fillStyle = P.ridge;
  c.fillRect(-92, 550, 184, 14);
  for (const d of [-1, 1]) {
    c.beginPath();
    c.moveTo(d * 80, 550);
    c.lineTo(d * 120, 522);
    c.lineTo(d * 112, 538);
    c.lineTo(d * 98, 564);
    c.lineTo(d * 80, 564);
    c.fill();
  }
  c.fillStyle = P.snow;
  c.fillRect(-84, 546, 168, 5);
  c.fillStyle = P.snowLow;
  c.fillRect(-122, 612, 244, 5);
  c.fillRect(-112, 780, 224, 5);
  c.fillRect(-98, 764, 196, 5);
  c.fillRect(-22, 744, 44, 5);
}

function createScene({ w, h, shrineX, scale: SCALE, light }) {
  // 以画面高度定比例，按不同宽高比延伸雪野，让三种取景里的小庙都保持原形。
  const CW = CH * w / h;
  const SX = CW * shrineX;
  // 雪野：远处细、近处粗，横着拉长的纹
  const snowTex = tex((x, y) => {
    const d = Math.min(1, Math.max(0, (y - HORIZON) / (CH - HORIZON)));
    const v = 196 + 46 * (fbm(x / (120 + 200 * d), y / (10 + 30 * d), 43) - 0.5);
    return [v * 0.95, v * 0.95, v];
  }, CW, CH, 0.25);

  // 落雪：坐标为输出像素，只有零星几片
  const fr = rng(11);
  const flakes = [];
  for (let i = 0; i < Math.round(55 * CW / 1840); i++) flakes.push({ x: fr() * w, y: fr() * h * 0.8, z: Math.pow(fr(), 1.8) * 0.85 });

  const ground = (x) => HORIZON - 4 * noise1(x / 200, 46) - 2;

  return {
    snow: { flakes },
    flakeLight() {
      return { tone: 2, gain: 0.42 };
    },

    draw(c) {
      // 雪野和小庙画在单独一层上打光，再叠到天空（自发光）上
      const fg = makeCanvas(c.canvas.width, c.canvas.height);
      const f = fg.getContext("2d");
      f.setTransform(c.getTransform());

      // —— 反照率：雪野、小庙 ——
      f.save();
      f.beginPath();
      f.moveTo(0, CH);
      for (let x = 0; x <= CW; x += 12) f.lineTo(x, ground(x));
      f.lineTo(CW, ground(CW));
      f.lineTo(CW, CH);
      f.clip();
      f.drawImage(snowTex, 0, 0, CW, CH);
      f.restore();

      // 庙脚一圈积雪，压住台基
      f.fillStyle = SNOW;
      f.beginPath();
      f.ellipse(SX, BASE + 2, 150 * SCALE, 14 * SCALE, 0, 0, Math.PI * 2);
      f.fill();

      // —— 光照：夜里的天光，地平线一带被暖色的天映得发暖 ——
      const shape = makeCanvas(fg.width, fg.height);
      shape.getContext("2d").drawImage(fg, 0, 0);
      applyLight(f, "rgb(10,10,12)", (l) => {
        // 雪野：近处暗，往地平线越来越亮（被天映着）
        const gl = l.createLinearGradient(0, HORIZON, 0, CH);
        gl.addColorStop(0, "rgb(64,60,64)");
        gl.addColorStop(0.18, "rgb(26,24,30)");
        gl.addColorStop(0.45, "rgb(6,6,8)");
        gl.addColorStop(1, "rgb(0,0,0)");
        l.fillStyle = gl;
        l.fillRect(0, HORIZON - 4, CW, CH);
        glow(l, SX - 60, HORIZON + 10, 700, "255,190,120", 0.28 * light, true);
      });
      // 打光会把透明处也填上光色：按原来的形状裁回去
      f.setTransform(1, 0, 0, 1, 0, 0);
      f.globalCompositeOperation = "destination-in";
      f.drawImage(shape, 0, 0);
      f.globalCompositeOperation = "source-over";
      f.setTransform(c.getTransform());
      f.translate(SX, BASE);
      f.scale(SCALE, SCALE);
      f.translate(0, -802);
      drawShrine(f);

      // —— 天空（自发光）：天顶近黑，往地平线渐暖，暖光在庙后最亮 ——
      const g = c.createLinearGradient(0, 0, 0, HORIZON);
      g.addColorStop(0, "rgb(3,2,4)");
      g.addColorStop(0.6, "rgb(8,6,8)");
      g.addColorStop(0.85, "rgb(18,12,12)");
      g.addColorStop(1, "rgb(46,30,24)");
      c.fillStyle = g;
      c.fillRect(0, -10, CW, HORIZON + 20);
      const hg = c.createRadialGradient(SX, HORIZON - 150, 0, SX, HORIZON - 150, 520); // 光晕在庙身后：屋顶和脊头成剪影
      hg.addColorStop(0, `rgba(210,146,84,${0.6 * light})`);
      hg.addColorStop(1, "rgba(200,140,80,0)");
      c.fillStyle = hg;
      c.fillRect(0, -10, CW, HORIZON + 20);

      c.save();
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.drawImage(fg, 0, 0);
      c.restore();
    },
  };
}

export function paintSnow(settings) {
  const { w, h, px } = settings;
  const out = makeCanvas(w, h);
  const renderer = new Renderer(out, makeCanvas(1, 1));
  renderer.setMode("dither", w, h, px);
  const scene = createScene(settings);
  const ctx = renderer.sctx;
  const scale = h / (CH * px);
  ctx.scale(scale, scale);
  scene.draw(ctx);
  renderer.drawPixels(ctx.getImageData(0, 0, renderer.cols, renderer.rows).data, scene);
  return out;
}
