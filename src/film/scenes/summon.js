// 开场第一段：请神。黑屏起调，请神词随鼓一行行出来；画面正中亮起一支蜡烛，再照出供桌：
// 中间一支点着的蜡烛，左右各两支没点的，后面是香炉、两盘供果和一张脸看不清的照片。
// 之后全自动，跟着鼓走：火苗的跳动和摆动随鼓渐渐加快，每落一个半句点亮一支边上的蜡烛（从左到右），
// “欠下血债”火苗蹿高、抖得最急；鼓停后火苗不停，拿、命、填三下单敲，烛光一下比一下红，
// 火苗在红光里越摆越慢、慢慢落回，最重一声落下时整屏黑掉。黑 3 秒后自己接下一段（onTurn），不等点击。
// 画面上的鼓点都读 drums.now()（声音的时钟），不靠画面计时，掉帧也不会和鼓错开。
// 画法：反照率 → 乘烛光的光照图（每帧按烛火重算）→ 叠火苗。

import { Cutscene } from "../cutscene.js";
import { SUMMON_BLACK_HOLD, SUMMON_SCRIPT as SCRIPT } from "../../data/film-text.js";
import { H, W, applyLight, clamp, fbm, glow, lerp, makeCanvas, noise1, noise2, smooth, texture } from "../lib.js";
import { SUMMON_HITS, beatAtOrAfter, beatAtOrBefore, lastHit } from "../summon-time.js";

const STEPS_PER_SEC = 12; // 明暗、颜色的过渡按档跳变
const CX = W / 2;
// 字在画面正中，整张供桌往上挪 DY：火苗都露在字的上方（三行字的暗底从 y≈332 起），照片在最上面
const DY = -130;
const MAIN_TOP = 400; // 蜡烛顶（挪动前的坐标）
const SIDE_TOP = 450;
const MAIN = { x: CX, flameY: MAIN_TOP - 16 + DY }; // 正中那支：火苗中心，火苗底挨着烛芯
const SIDES = [532, 682, 982, 1132]; // 边上四支，从左到右点亮
const SIDE_FLAME_Y = SIDE_TOP - 16 + DY;
const START_WAIT = 6; // 鼓还在下载、解码时最多等这么久（网络慢时），之后不出声也照样开演；取不到鼓时不等
const IGNITE = 0.25; // 一支蜡烛从点着到火苗长足
const RED_IN = 0.8; // 每一敲红光到位的时长（起手快、收尾慢）

const WARM = [255, 168, 88];
const RED = [255, 46, 26];
const mix = (a, b, u) => a.map((v, i) => Math.round(lerp(v, b[i], u))).join(",");
const stepped = (t) => Math.floor(t * STEPS_PER_SEC) / STEPS_PER_SEC;
const easeNow = (u) => 1 - (1 - clamp(u)) ** 4;

// 剧本里各拍在请神那段的时刻
const atOf = (key) => SCRIPT.filter((b) => b[key] !== undefined).map((b) => b.at);
const CANDLE_AT = atOf("candle");
const RED_AT = atOf("red");
const FLARE_AT = atOf("flare")[0];
const STILL_AT = atOf("still")[0];
const BLACK_AT = atOf("black")[0];

// 红光到了第几档（0～3，档与档之间按起手快、收尾慢过渡）
export function redLevel(st) {
  let v = 0;
  RED_AT.forEach((at, k) => {
    if (st >= at) v = k + easeNow((stepped(st) - at) / RED_IN);
  });
  return v;
}

const ROLL_AT = SUMMON_HITS[0].t; // 请神里第一句那一下：从这起鼓转成单击
const STRIKES = [STILL_AT, ...RED_AT]; // 鼓停那一下和拿、命、填

// 火苗摆动的快慢（每秒摆过的噪声格数）：循环里慢悠悠；请神的单击越催越紧，摆得也越来越快；
// 鼓停后不立刻停，红光里越摆越慢，直到黑屏
export function swayRate(st) {
  if (st === null || st < ROLL_AT) return 3.5;
  if (st < FLARE_AT) return lerp(3.5, 9, smooth(ROLL_AT, FLARE_AT, st));
  if (st < STILL_AT) return 9;
  return lerp(9, 1.2, smooth(STILL_AT, BLACK_AT, st));
}

// “欠下血债”火苗蹿高（0～1）：一下就蹿上去，鼓停后慢慢落回
export function flareAmount(st) {
  if (st === null || st < FLARE_AT) return 0;
  if (st < STILL_AT) return clamp((st - FLARE_AT) / 0.2);
  return 1 - smooth(STILL_AT, STILL_AT + 2.4, st);
}

// 静物：墙、照片、供桌、香炉、供果、五支蜡烛（反照率，没有光）
function paintAltar() {
  const canvas = makeCanvas(W / 2, Math.ceil(H / 2));
  const c = canvas.getContext("2d");
  c.scale(canvas.width / W, canvas.height / H);

  const wall = texture((x, y) => {
    const v = 76 + 30 * (fbm(x / 140, y / 110, 201) - 0.5) + 12 * (noise2(x / 8, y / 8, 202) - 0.5);
    return [v, v * 0.88, v * 0.76];
  });
  const wood = texture((x, y) => {
    const v = 92 + 30 * (fbm(x / 180, y / 10, 203) - 0.5) + 10 * (noise2(x / 5, y / 5, 204) - 0.5);
    return [v, v * 0.6, v * 0.36];
  });
  c.drawImage(wall, 0, 0, W, H);
  c.translate(0, DY);

  // 照片：黑框，里面一个人的上半身，脸糊成一团，看不出五官
  const [px, py, pw, ph] = [767, 166, 130, 160];
  c.fillStyle = "rgb(30,22,18)";
  c.fillRect(px, py, pw, ph);
  const face = makeCanvas(10, 13);
  const f = face.getContext("2d");
  f.fillStyle = "rgb(150,146,138)";
  f.fillRect(0, 0, 10, 13);
  f.fillStyle = "rgb(52,48,46)";
  f.beginPath();
  f.ellipse(5, 13, 5.5, 3.6, 0, 0, Math.PI * 2); // 肩膀
  f.fill();
  f.beginPath();
  f.ellipse(5, 5.2, 2.8, 3.4, 0, 0, Math.PI * 2); // 头发
  f.fill();
  f.fillStyle = "rgb(178,170,160)";
  f.beginPath();
  f.ellipse(5, 6, 2.3, 2.8, 0, 0, Math.PI * 2); // 脸
  f.fill();
  c.imageSmoothingEnabled = true;
  c.drawImage(face, px + 14, py + 14, pw - 28, ph - 28);
  // 照片上的灰和划痕
  for (let y = py + 14; y < py + ph - 14; y += 4) {
    for (let x = px + 14; x < px + pw - 14; x += 4) {
      const n = noise2(x / 6, y / 6, 205);
      if (n > 0.7) {
        c.fillStyle = `rgba(40,36,32,${(n - 0.7) * 1.6})`;
        c.fillRect(x, y, 4, 4);
      }
    }
  }
  // 框顶系着一朵黑布花
  c.fillStyle = "rgb(16,12,12)";
  c.beginPath();
  c.ellipse(px + pw / 2 - 16, py + 4, 16, 10, -0.4, 0, Math.PI * 2);
  c.ellipse(px + pw / 2 + 16, py + 4, 16, 10, 0.4, 0, Math.PI * 2);
  c.fill();

  // 供桌：旧木八仙桌，桌面、前沿、桌围板和腿
  c.save();
  c.beginPath();
  c.moveTo(330, 560);
  c.lineTo(1334, 560);
  c.lineTo(1380, 600);
  c.lineTo(284, 600);
  c.closePath();
  c.clip();
  c.drawImage(wood, 0, 0, W, H);
  c.restore();
  c.fillStyle = "rgb(122,74,40)";
  c.fillRect(284, 600, 1096, 16);
  c.fillStyle = "rgb(58,34,20)";
  c.fillRect(300, 616, 1064, 110);
  c.strokeStyle = "rgb(92,56,30)";
  c.lineWidth = 6;
  for (const [x, w] of [[330, 300], [682, 300], [1034, 300]]) c.strokeRect(x, 636, w, 70);
  c.fillStyle = "rgb(48,28,16)";
  c.fillRect(300, 726, 34, H);
  c.fillRect(1330, 726, 34, H);

  // 两盘供果：左边苹果，右边橘子，摞成小塔
  const plate = (x, tone) => {
    c.fillStyle = "rgb(178,172,160)";
    c.beginPath();
    c.ellipse(x, 566, 66, 12, 0, 0, Math.PI * 2);
    c.fill();
    for (const [dx, dy] of [[-38, 0], [0, 0], [38, 0], [-19, -30], [19, -30], [0, -60]]) {
      c.fillStyle = `rgb(${tone.map((v) => Math.round(v * (0.9 + 0.2 * noise1(dx + dy, 206)))).join(",")})`;
      c.beginPath();
      c.arc(x + dx, 548 + dy, 19, 0, Math.PI * 2);
      c.fill();
    }
  };
  plate(607, [168, 40, 30]);
  plate(1057, [206, 116, 40]);

  // 香炉：三足铜炉，两只耳，插三支香（香头另画，会发光）
  c.fillStyle = "rgb(96,72,40)";
  c.fillRect(780, 556, 14, 14);
  c.fillRect(870, 556, 14, 14);
  c.beginPath();
  c.moveTo(764, 500);
  c.lineTo(900, 500);
  c.quadraticCurveTo(900, 562, 832, 562);
  c.quadraticCurveTo(764, 562, 764, 500);
  c.fill();
  c.fillStyle = "rgb(124,96,54)";
  c.beginPath();
  c.ellipse(832, 500, 72, 11, 0, 0, Math.PI * 2);
  c.fill();
  c.fillRect(748, 482, 14, 22);
  c.fillRect(902, 482, 14, 22);
  c.fillStyle = "rgb(120,48,36)";
  for (const x of [804, 832, 860]) c.fillRect(x - 3, 442, 6, 60);

  // 蜡烛：锡烛台、红蜡烛，烛芯朝上
  const candle = (x, top, base, w, standW) => {
    c.fillStyle = "rgb(110,104,92)";
    c.beginPath();
    c.ellipse(x, base, standW, 8, 0, 0, Math.PI * 2);
    c.fill();
    c.fillRect(x - 8, base - 50, 16, 50);
    c.beginPath();
    c.ellipse(x, base - 50, standW * 0.75, 6, 0, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = "rgb(150,32,24)";
    c.fillRect(x - w / 2, top, w, base - 50 - top);
    c.fillStyle = "rgb(30,20,16)";
    c.fillRect(x - 2, top - 8, 4, 8);
  };
  candle(MAIN.x, MAIN_TOP, 594, 28, 40);
  for (const x of SIDES) candle(x, SIDE_TOP, 594, 22, 26);
  return canvas;
}

// 火苗：外焰、内芯，tip 为火苗尖的横向摆动，size 为大小（0 不画）
function flame(c, x, y, size, tip, red, alpha) {
  if (size <= 0 || alpha <= 0) return;
  const outer = mix([255, 150, 50], [255, 40, 24], red);
  const core = mix([255, 238, 196], [255, 150, 120], red);
  const h = 22 * size;
  c.fillStyle = `rgba(${outer},${alpha})`;
  c.beginPath();
  c.moveTo(x - 9 * size, y + h * 0.35);
  c.quadraticCurveTo(x - 11 * size, y - h * 0.4, x + tip, y - h * 1.2);
  c.quadraticCurveTo(x + 11 * size, y - h * 0.4, x + 9 * size, y + h * 0.35);
  c.quadraticCurveTo(x, y + h * 0.8, x - 9 * size, y + h * 0.35);
  c.fill();
  c.fillStyle = `rgba(${core},${alpha})`;
  c.beginPath();
  c.ellipse(x + tip * 0.3, y + h * 0.1, 4 * size, 10 * size, 0, 0, Math.PI * 2);
  c.fill();
}

export function createSummon({ drums }) {
  const altar = paintAltar();
  const cs = new Cutscene(SCRIPT, { candle: 0, light: 0 }, { skip: false });
  let enteredAt = 0; // 上一拍进入的时刻（声音时间线）；第一拍从起调开始算起
  let due = null; // 写了 beat 的下一拍要落的拍点
  let waited = 0;
  let turned = false;

  cs.onCue = (name) => {
    if (name === "summon") drums.summon();
  };

  const enter = (now) => {
    cs.enter();
    enteredAt = now;
    due = null;
  };

  // 请神那段到了几秒；还没进时为 null
  const summonTime = () => drums.summonTime();

  // 火苗随鼓跳：循环里（和请神开头那两拍）每拍轻轻一下；请神的单击每一下跳一下，起初和循环里差不多轻，
  // 到“欠下血债”才跳到最大，半句落下的重击更大；鼓停后不再随鼓跳，鼓停、拿、命、填各一下，
  // 其间火光还在轻轻晃，越晃越轻，直到黑屏
  function pulse(now, st) {
    if (st !== null && st >= STILL_AT) {
      const fade = 1 - smooth(STILL_AT, BLACK_AT, st);
      const strike = STRIKES.filter((at) => st >= at).at(-1);
      return 0.12 * fade * (noise1(phase * 0.9, 214) - 0.5) * 2 + 0.25 * Math.exp(-(st - strike) / 0.15);
    }
    if (st !== null && st >= ROLL_AT) {
      const ramp = smooth(ROLL_AT, FLARE_AT, st);
      const h = lastHit(SUMMON_HITS, st);
      return (h.head ? 0.1 + 0.22 * ramp : 0.05 + 0.07 * ramp) * Math.exp(-(st - h.t) / 0.09);
    }
    const b = beatAtOrBefore(now);
    return b === null ? 0 : 0.08 * Math.exp(-(now - b) / 0.12);
  }
  let phase = 0; // 火苗摆动走到哪：按 swayRate 一帧帧累加，快慢变化时不跳

  const scene = {
    id: "summon",
    label: "请神",
    cutscene: cs, // 调试用

    reset() {
      cs.reset();
      enteredAt = 0;
      due = null;
      turned = false;
      phase = 0;
    },

    // 黑屏后过了 SUMMON_BLACK_HOLD 秒：演完，调用 onTurn 自己接下一段，不等点击
    get done() {
      const st = summonTime();
      return st !== null && st >= BLACK_AT + SUMMON_BLACK_HOLD;
    },

    click() {
      const step = cs.step;
      cs.click();
      if (cs.step !== step) enteredAt = drums.now() ?? 0;
    },

    leave() {
      cs.leave();
      drums.stop(1.5);
    },

    update(dt) {
      if (!drums.started) {
        waited += dt;
        if (drums.loaded || waited >= START_WAIT) drums.start();
        else return;
      }
      const step = cs.step;
      cs.update(dt);
      const now = drums.now();
      phase += dt * swayRate(summonTime());
      if (cs.step !== step) enteredAt = now; // auto 进入的拍（清屏后自己出的上半句）也记下时刻
      // 写了 beat / at 的拍按声音进入；掉帧时一帧里补进好几拍
      for (let guard = 0; guard < SCRIPT.length; guard++) {
        const b = SCRIPT[cs.step];
        if (!b) break;
        if (b.beat !== undefined) {
          due ??= beatAtOrAfter(enteredAt + b.beat);
          if (now < due) break;
          enter(now);
        } else if (b.at !== undefined) {
          const st = summonTime();
          if (st === null || st < b.at) break;
          enter(now);
        } else break;
      }
      if (!turned && scene.done) {
        turned = true;
        scene.onTurn?.();
      }
    },

    draw(c, t) {
      const now = drums.now();
      if (now === null) return;
      const st = summonTime();
      if (st !== null && st >= BLACK_AT) return;

      const appear = cs.get("candle", STEPS_PER_SEC);
      if (appear <= 0) return;
      const reveal = cs.get("light", STEPS_PER_SEC);
      const red = st === null ? 0 : redLevel(st);
      const hue = clamp(red);
      const boost = 1 + 0.3 * clamp(red - 1) + 0.45 * clamp(red - 2);
      const flick = 1 + pulse(now, st);
      const flare = flareAmount(st);
      const sway = (k) => noise1(phase + k * 7, 210) - 0.5;
      const lit = SIDES.map((_, k) => (st === null || CANDLE_AT[k] === undefined ? 0 : clamp((stepped(st) - CANDLE_AT[k]) / IGNITE)));
      const light = mix(WARM, RED, hue);

      c.drawImage(altar, 0, 0, W, H);
      applyLight(c, "rgb(3,2,2)", (l) => {
        const r = lerp(150, 950, reveal) * (1 + 0.2 * clamp(red - 1) + 0.2 * clamp(red - 2));
        glow(l, MAIN.x, MAIN.flameY, r, light, Math.min(1, 0.85 * appear * flick * boost), true);
        SIDES.forEach((x, k) => {
          if (lit[k] > 0) glow(l, x, SIDE_FLAME_Y, 420 * (1 + 0.2 * clamp(red - 1)), light, Math.min(1, 0.34 * lit[k] * flick * boost), true);
        });
      });

      // 填：整个场景泛红，暗处也透出红
      if (red > 2) {
        c.save();
        c.globalCompositeOperation = "lighter";
        c.fillStyle = `rgba(120,10,6,${0.32 * clamp(red - 2)})`;
        c.fillRect(0, 0, W, H);
        c.restore();
      }

      // 香头：供桌照出来后才看得见的三个小红点
      if (reveal > 0) {
        c.fillStyle = `rgba(255,70,40,${reveal})`;
        for (const x of [804, 860]) c.fillRect(x - 3, 436 + DY, 6, 6);
      }

      const grow = (1 + 0.35 * flare) * (1 + 0.48 * (flick - 1));
      flame(c, MAIN.x, MAIN.flameY, grow, sway(0) * 10, hue, appear);
      SIDES.forEach((x, k) => flame(c, x, SIDE_FLAME_Y, lit[k] * 0.8 * grow, sway(k + 1) * 8, hue, 1));

      c.save();
      c.globalCompositeOperation = "lighter";
      glow(c, MAIN.x, MAIN.flameY, 90, light, 0.3 * appear * flick);
      SIDES.forEach((x, k) => lit[k] > 0 && glow(c, x, SIDE_FLAME_Y, 60, light, 0.25 * lit[k] * flick));
      c.restore();
    },

    // 黑屏后字也一起没了
    overlay(o, t) {
      const st = summonTime();
      if (st === null || st < BLACK_AT) cs.overlay(o, t);
    },
  };
  return scene;
}
