// 破晓：凌晨天将亮，大院的一堵墙，满地雪，墙下一座倒塌的小砖砌胡仙庙（原像路边的土地庙；剧情里庙塌了，砖散了一地。不写字、不画胡仙）。
// 文本演出：黑屏出录音编号 → 背景淡入，哭声、酒瓶 → 镜头升过墙头只剩天空、天色更暗，雪还在下 →
// 呼吸声消失时亮回一点 → 铃铛声时不变亮（2026-12-06）→ 铃声那句出全即可点击，停 2 秒在夜色里出片名“仙儿”（浅色字），
// 再停 2 秒调用 onEnd：主程序起片尾的手风琴，不转场、直接在这片天上滚片尾字幕（credits.js 的 under，片名跟着字幕往上走），
// 字幕滚动的过程中天慢慢亮到最白（brighten）；片名和字幕的颜色跟着天色从浅色换成墨色（ink）。
// 天空是自发光，按 sky 参数换色调：-1 深夜，0 夜色，1 破晓（地平线发暖），2 天亮（冷白）。
// 镜头用 cam 参数把整个画面往下推，cam = 1 时墙头落在画面底边。

import { Cutscene } from "../cutscene.js";
import { DAWN_SCRIPT as SCRIPT } from "../../data/film-text.js";
import { H, Snow, W, applyLight, fbm, lerp, noise1, noise2, rng, smooth, texture } from "../lib.js";
import { COLORS, LEVELS } from "../render.js";

const WALL_TOP = 340;
const GROUND = 770;
const CAM_MAX = 680; // 镜头升起的高度：升到顶时墙头和墙头积雪整个落到画面下边以外，只剩天空
const SKY_TOP = -CAM_MAX - 60;
const SX = 1010; // 小庙中线
const SNOW = "rgb(214,212,228)";

const STEPS_PER_SEC = 12; // 背景淡入按这个频率跳档，与演出场景一致

// 天色：顶、中、地平线三档，按 sky -1 → 0 → 1 → 2 插值
const SKY = [
  [[1, 1, 3], [4, 4, 8], [12, 11, 18]], // 深夜：镜头升过墙头时更暗
  [[4, 4, 8], [12, 12, 20], [30, 28, 42]],
  [[40, 38, 54], [92, 74, 80], [176, 114, 76]],
  [[168, 168, 192], [206, 206, 224], [246, 200, 124]], // 天亮：通体冷白，只有地平线留一点暖，抖动成零星的暖色点
];
const AMBIENT = [[30, 30, 40], [52, 52, 68], [130, 112, 108], [215, 215, 230]];

// stops[0] 对应 sky = -1
function mix(stops, s) {
  const x = Math.min(Math.max(s + 1, 0), stops.length - 1);
  const i = Math.min(Math.floor(x), stops.length - 2);
  const u = x - i;
  const a = stops[i];
  const b = stops[i + 1];
  return a.map((v, k) => Math.round(lerp(v, b[k], u)));
}
const rgb = (c) => `rgb(${c[0]},${c[1]},${c[2]})`;

// 片名、片尾字幕的颜色：天暗时是浅色（雪色最亮一档），天亮到白时换成深暖褐的墨色（像雪地上的墨）。
// 换色挤在 sky 1.15～1.45 这一小段里（这时天是中间调，两种颜色都看得清），不会有一长段字和天一样灰
// halo：字四周描的一圈边，和字反着来（浅字描暗边、墨字描亮边），盖掉字边上天空的抖动点
const PALE = { name: COLORS[2][LEVELS - 1], role: COLORS[2][Math.round(LEVELS * 0.72)], halo: [12, 4, 4] };
// 2026-12-08 墨色压深一档半（名字 2 → 0、抬头 5 → 3），天抬亮之后字更醒目；halo 正好是抬亮后天空的那档亮色，天抬亮后几乎看不出描边
const INK = { name: COLORS[1][0], role: COLORS[1][3], halo: COLORS[2][Math.round(LEVELS * 0.86)] };
const mixRgb = (a, b, u) => a.map((v, i) => Math.round(v + (b[i] - v) * u));
function inkAt(s) {
  const u = smooth(1.15, 1.45, s);
  return { name: mixRgb(PALE.name, INK.name, u), role: mixRgb(PALE.role, INK.role, u), halo: mixRgb(PALE.halo, INK.halo, u) };
}

// onCue(名字)：演到带 cue 的那一拍时调用（铃声那一句为 "bell"）；onEnd：剧本演完（片名停够）时调用一次
export function createDawn({ onCue, onEnd } = {}) {
  const cs = new Cutscene(SCRIPT, { cam: 0, sky: 0, fade: 0, wait: 0 }); // wait 只用来占住时间（等铃声、停顿）
  cs.onCue = onCue;
  cs.titleColor = () => inkAt(cs.get("sky")).name;

  const bricks = texture((x, y) => {
    const row = Math.floor(y / 26);
    const bx = (x + (row % 2) * 27) / 54;
    const fx = bx - Math.floor(bx);
    const fy = y / 26 - row;
    const mortar = fx < 0.07 || fy < 0.12;
    // 红砖墙：偏红，归到红磷光色调，和雪、天空、青砖小庙分开
    const v = mortar ? 60 : 170 * (0.8 + 0.35 * noise2(Math.floor(bx) * 2.9, row * 2.1, 41));
    return [v, v * 0.36, v * 0.3];
  });

  const snowTex = texture((x, y) => {
    const v = 196 + 46 * (fbm(x / 150, y / 22, 43) - 0.5);
    return [v * 0.95, v * 0.95, v];
  });

  // 墙头积雪的上沿，也是天空的下沿
  const cap = [];
  for (let x = 0; x <= W; x += 12) cap.push([x, WALL_TOP - 26 - 10 * noise1(x / 50, 21)]);

  let lastD = 0;
  let ended = false;
  const camOffset = () => cs.get("cam") * CAM_MAX;

  const snow = new Snow({
    count: 420,
    seed: 9,
    speed: 0.75,
    landY: (f) => Math.min(H + 20, GROUND + camOffset() - 10 + f.z * 120),
  });

  // 倒塌的胡仙庙：台基还在，庙身只剩一截参差的断墙（砖一层层断开），神龛的拱塌了只剩下半截黑洞；
  // 屋面整片滑落、斜靠在断墙右边，正脊断下来躺在左边地上；台基前后堆着一摊碎砖，
  // 更多的砖散在雪地上、半埋在雪里；小香炉翻倒在一边。砖块的摆放用固定种子算一次
  const HEAP = 62; // 碎砖堆最高处
  const ruin = (() => {
    const r = rng(731);
    const course = 13;
    // 断墙上沿：每半块砖一列，左高右低，高度落在砖缝上
    const tops = [];
    for (let x = SX - 82; x < SX + 82; x += 13) {
      const u = (x - (SX - 82)) / 164;
      const h = 118 - 70 * u + 34 * (noise1(x / 20, 47) - 0.5) + (r() - 0.5) * 18;
      tops.push([x, 768 - Math.max(course * 2, Math.round(h / course) * course)]);
    }
    // 碎砖堆：贴着台基前沿和两侧，越靠中间堆得越高
    const heap = [];
    for (let i = 0; i < 44; i++) {
      const dx = (r() + r() + r() - 1.5) * 170;
      const top = 806 - HEAP * Math.exp(-(((dx + 20) / 110) ** 2));
      heap.push({ x: SX + dx, y: top + 6 + r() * (806 - top), a: (r() - 0.5) * 1.4, tone: 0.42 + r() * 0.3, snow: r() < 0.5 });
    }
    heap.sort((p, q) => p.y - q.y);
    // 散在雪地上的砖：离庙远一些，有的半埋
    const loose = [];
    for (let i = 0; i < 12; i++) {
      const side = r() < 0.5 ? -1 : 1;
      loose.push({ x: SX + side * (170 + r() * 160), y: 800 + r() * 24, a: (r() - 0.5) * 2.4, tone: 0.4 + r() * 0.3, buried: r() < 0.4 });
    }
    return { tops, heap, loose };
  })();

  // 一块砖：青灰砖面、深色砖缝描边，上面落一层雪
  function brick(c, { x, y, a, tone, snow }, w = 34, h = 15) {
    c.save();
    c.translate(x, y);
    c.rotate(a);
    c.fillStyle = "rgb(56,52,60)";
    c.fillRect(-w / 2 - 2, -h / 2 - 2, w + 4, h + 4);
    const v = Math.round(124 * tone);
    c.fillStyle = `rgb(${v},${Math.round(v * 0.97)},${Math.round(v * 1.05)})`;
    c.fillRect(-w / 2, -h / 2, w, h);
    if (snow) {
      c.fillStyle = SNOW;
      c.fillRect(-w / 2, -h / 2 - 4, w, 5);
    }
    c.restore();
  }

  function drawShrine(c) {
    // 两级台基，上一级右前角磕掉一块
    c.fillStyle = "rgb(96,86,84)";
    c.fillRect(SX - 112, 784, 224, 18);
    c.beginPath();
    c.moveTo(SX - 98, 768);
    c.lineTo(SX + 72, 768);
    c.lineTo(SX + 84, 776);
    c.lineTo(SX + 98, 774);
    c.lineTo(SX + 98, 786);
    c.lineTo(SX - 98, 786);
    c.fill();

    // 断墙：青砖庙身只剩下半截，上沿一层层断开
    const wall = [[SX - 82, 768]];
    for (const [x, y] of ruin.tops) wall.push([x, y], [x + 13, y]);
    wall.push([SX + 82, 768]);
    c.save();
    c.beginPath();
    wall.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
    c.closePath();
    c.fillStyle = "rgb(124,120,130)";
    c.fill();
    c.clip();
    c.fillStyle = "rgb(64,60,68)";
    for (let y = 612, row = 0; y < 768; y += 13, row++) {
      c.fillRect(SX - 82, y, 164, 2);
      for (let x = SX - 82 + (row % 2) * 13; x < SX + 82; x += 26) c.fillRect(x, y, 2, 13);
    }
    // 神龛的拱塌了：只剩下半截黑洞，上沿也是断的
    c.fillStyle = "rgb(14,10,10)";
    c.fillRect(SX - 34, 704, 68, 64);
    c.restore();

    // 滑落的屋面：整片斜靠在断墙右边，下沿戳在雪地里，左头断开
    c.save();
    c.translate(SX + 118, 742);
    c.rotate(0.52);
    c.fillStyle = "rgb(52,44,46)";
    c.beginPath();
    c.moveTo(-70, -30);
    c.lineTo(-58, -22);
    c.lineTo(-74, -8);
    c.lineTo(-62, 4);
    c.lineTo(-76, 26);
    c.lineTo(96, 26);
    c.lineTo(76, -30);
    c.fill();
    c.fillStyle = "rgb(36,30,32)";
    for (let k = -5; k <= 7; k++) c.fillRect(k * 12, -30, 3, 56);
    c.fillStyle = "rgb(40,34,36)";
    c.fillRect(-76, 22, 172, 9);
    c.fillStyle = SNOW;
    c.beginPath();
    c.moveTo(-70, -30);
    for (let x = -70; x <= 76; x += 8) c.lineTo(x, -34 - 5 * noise1(x / 14, 48));
    c.lineTo(76, -26);
    c.lineTo(-66, -24);
    c.fill();
    c.restore();

    // 断下来的正脊，脊头还翘着，躺在左边地上
    c.save();
    c.translate(SX - 168, 800);
    c.rotate(-0.12);
    c.fillStyle = "rgb(62,52,54)";
    c.fillRect(-58, -8, 92, 15);
    c.beginPath();
    c.moveTo(-50, -8);
    c.lineTo(-78, -24);
    c.lineTo(-68, 2);
    c.fill();
    c.fillStyle = SNOW;
    c.fillRect(-56, -12, 88, 4);
    c.restore();

    // 碎砖堆、散砖
    for (const b of ruin.heap) brick(c, b);
    for (const b of ruin.loose) {
      brick(c, { ...b, snow: !b.buried });
      if (b.buried) {
        c.fillStyle = SNOW;
        c.beginPath();
        c.ellipse(b.x, b.y + 5, 26, 8, 0, 0, Math.PI * 2);
        c.fill();
      }
    }

    // 翻倒的小香炉
    c.save();
    c.translate(SX - 96, 794);
    c.rotate(1.25);
    c.fillStyle = "rgb(92,82,76)";
    c.fillRect(-18, -9, 36, 18);
    c.fillRect(-22, -11, 44, 5);
    c.restore();

    // 庙上的雪：断墙上沿、台阶、碎砖堆上一层薄雪，地上一圈
    c.fillStyle = SNOW;
    for (const [x, y] of ruin.tops) c.fillRect(x, y - 4, 13, 5);
    c.fillRect(SX - 112, 780, 224, 5);
    c.fillRect(SX - 98, 764, 170, 5);
    c.beginPath();
    c.ellipse(SX, 812, 230, 12, 0, 0, Math.PI * 2);
    c.fill();
    // 碎砖堆顶上东一块西一块的雪
    for (let x = SX - 160; x <= SX + 120; x += 22) {
      if (noise1(x / 9, 49) < 0.45) continue;
      const top = 806 - HEAP * Math.exp(-(((x - SX + 20) / 110) ** 2));
      c.fillRect(x, top + 2, 18, 6);
    }
  }

  return {
    id: "dawn",
    label: "破晓",
    snow,
    cutscene: cs, // 调试用

    reset() {
      cs.reset();
      lastD = 0;
      ended = false;
    },

    click() {
      cs.click();
    },

    // 换页开始：不再出提示三角
    leave() {
      cs.leave();
    },

    // 眼下片名、字幕该用的颜色 { name, role }（[r, g, b]），跟着天色变
    ink() {
      return inkAt(cs.get("sky"));
    },

    // 片尾字幕开滚时：天在 sec 秒内慢慢亮到 to（之后一直亮着）
    brighten(to, sec) {
      cs.tweens.sky = { from: cs.get("sky"), to, start: cs.clock, dur: sec, settle: sec, keep: true };
    },

    update(dt, t) {
      cs.update(dt);
      if (!ended && cs.finished) {
        ended = true;
        onEnd?.();
      }
      // 镜头上升时画面整体下移，近处的雪移得多、远处的少
      const D = camOffset();
      const dD = D - lastD;
      lastD = D;
      if (dD) for (const f of snow.flakes) f.y += dD * (0.25 + 0.75 * f.z);
      snow.update(dt, t, 20 + 25 * Math.sin(t * 0.1));
    },

    // 开场黑屏时整个画面（含雪）都压暗，由渲染器按 fade 逐像素点亮
    get fade() {
      return cs.get("fade", STEPS_PER_SEC);
    },

    // 天越亮雪越显灰：天亮后雪花画成暗一档的颜色，压在亮天上才看得见；黑屏时雪也不见
    flakeLight() {
      const s = cs.get("sky");
      return { tone: 2, gain: this.fade * (s <= 1 ? 0.42 + 0.25 * Math.max(s, -0.8) : 0.67 - 0.3 * (s - 1)) };
    },

    draw(c) {
      const s = cs.get("sky");
      c.save();
      c.translate(0, camOffset());

      // —— 反照率 ——
      c.drawImage(bricks, 0, WALL_TOP * (bricks.height / H), bricks.width, (GROUND - WALL_TOP) * (bricks.height / H), 0, WALL_TOP, W, GROUND - WALL_TOP);
      c.fillStyle = "rgb(70,62,62)";
      c.fillRect(0, WALL_TOP - 14, W, 16);
      c.fillStyle = SNOW;
      c.beginPath();
      c.moveTo(0, WALL_TOP - 8);
      for (const [x, y] of cap) c.lineTo(x, y);
      c.lineTo(W, WALL_TOP - 8);
      c.fill();

      c.save();
      c.beginPath();
      c.moveTo(0, H);
      for (let x = 0; x <= W; x += 12) c.lineTo(x, GROUND - 12 * noise1(x / 80, 46) - 4);
      c.lineTo(W, H);
      c.clip();
      c.drawImage(snowTex, 0, 0, W, H);
      c.restore();

      // 小庙放大一些，以台基底边为基准
      c.save();
      c.translate(SX, 802);
      c.scale(1.35, 1.35);
      c.translate(-SX, -802);
      drawShrine(c);
      c.restore();

      // —— 光照：只有天光 ——
      applyLight(c, rgb(mix(AMBIENT, s)), () => {});

      // —— 天空（自发光），只填在墙头积雪上沿以上 ——
      const [top, mid, bot] = [0, 1, 2].map((k) => mix(SKY.map((st) => st[k]), s));
      c.beginPath();
      c.moveTo(0, SKY_TOP);
      c.lineTo(W, SKY_TOP);
      for (let i = cap.length - 1; i >= 0; i--) c.lineTo(cap[i][0], cap[i][1]);
      c.closePath();
      const g = c.createLinearGradient(0, SKY_TOP, 0, WALL_TOP);
      g.addColorStop(0, rgb(top));
      g.addColorStop(0.6, rgb(mid));
      g.addColorStop(1, rgb(bot));
      c.fillStyle = g;
      c.fill();

      c.restore();
    },

    overlay(o, t) {
      cs.overlay(o, t);
    },

    // “返回标题”按钮的范围（设计像素），完全出现后才有
    buttonRect() {
      return cs.buttonRect();
    },
  };
}
