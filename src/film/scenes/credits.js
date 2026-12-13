// 片尾字幕：从画面下边往上滚。
// 游戏里接在破晓后面（under：破晓场景）：不转黑屏，就在破晓的白天上滚——破晓照常画（雪接着下），
// 正中的片名“仙儿”就是破晓最后出的那个标题，跟着字幕一起往上走；天在开滚时还是夜色，滚动中慢慢亮到最白（under.brighten），之后一直亮着。
// 字的颜色跟着天色走（under.ink()）：天暗时浅色，天亮后换成和片名同一种深暖褐（像雪地上的墨），抬头浅一档，不加微光；
// 老鼠帽图标在最后、天已经全亮时才出来，用墨褐线稿（studio-logo-ink.png）。
// 没有 under 时（测试页直接跳到字幕）：黑底红字，先滚片名“仙儿”，和界面同一套像素字、红色和微光。
// 一栏一栏：抬头是小字，名字是大字（手风琴演奏的名字下面再一行小字写曲目；字体声明的名字也是小字）；支持者名单分三列，排在字体后面。第一栏是“游戏制作 老鼠帽工作室”（只有字）；
// 最后一栏没有抬头：老鼠帽图标，下面写“老鼠帽工作室”（2026-12-08）。
// 最后一栏（老鼠帽图标和下面的“老鼠帽工作室”）滚到画面正中就停住（2026-12-08；12-06 起曾是整个滚出画面才停）。
// 这一栏前面的空留得够大（LOGO_GAP），停住时上一栏（支持者名单）已经整个走出上边，画面上只有这一栏，
// 下方闪一个小三角、上面写“点击继续”，光标换小手，点一下交给主程序转白、接书信（onDone）；停下之前点击不理。滚动按 4 像素一档跳，像老机器的硬件卷轴。

import logoUrl from "../../../assets/ui/studio-logo.png?url";
// 白天上的图标：同一张老鼠帽换成墨褐线稿（线条和字同色，帽脸浅米色），亮红在白天上发怪
import logoInkUrl from "../../../assets/ui/studio-logo-ink.png?url";
import { STAFF_ROLL } from "../../data/film-text.js";
import { W, H, smooth } from "../lib.js";
import { COLORS } from "../render.js";

const RED = "#ff4a3d";
const RED_DIM = "#c04236";
const GLOW = "#8c2a22";
// 每秒滚多少设计像素（2026-12-06 放慢到原来的 60%，2026-12-08 再放慢到 0.9，又放慢到 0.4）：
// 天抬亮的时刻不变（LIFT_A 38 秒抬完），支持者名单的抬头滚到画面上方约五分之一处时，天正好抬成一片平的亮色
const SPEED = 164 * 0.4;
const STEP = 4; // 滚动一档的像素，和抖动画面一个像素同大
const LOGO = 160;
const BLOCK_GAP = 240; // 两栏之间的空
const rgb = (c) => `rgb(${c[0]},${c[1]},${c[2]})`;
// 白天上的墨色：名字和破晓片名同色，抬头浅一档
const INK = { name: rgb(COLORS[1][2]) };
const PHOSPHOR = { name: RED, role: RED_DIM };
const SKY_UP = 25; // 开滚后天从夜色亮到最白的秒数（字幕约 62 秒滚完，图标出来前天已经全亮）
// 天亮后亮部分两步抬亮（交给渲染器，见 render.js 的 lift；2026-12-08）：
// LIFT_A 秒（从开滚算）里把亮天的中灰点一颗颗换成亮色——支持者名单滚到时背后已是一片平的亮色，字好读；暗角同时褪掉（纯白上一圈椭圆的暗边出戏）。
// 最后再慢慢变白（亮色换成最白，最多换 LIFT_B_MAX）：从字幕快滚完前 LIFT_B[0] 秒起，到停住后 LIFT_B[1] 秒，不在字还多的时候一下子亮得晃眼
const LIFT_A = [24, 38]; // 2026-12-08 字体挪到支持者前面、滚得更慢，支持者晚到约 8 秒，跟着往后推；之后再放慢滚动时这里不动
const LIFT_B = [4, 10];
const LIFT_B_MAX = 0.5;
// 字号都取像素字 12px 的整数倍，一个字的像素正好落在整像素上，笔画边缘不糊：名字 48（4 倍，一个字点 = 画面一个抖动像素），
// 抬头、支持者和字体声明 36（3 倍），工作室 60（5 倍）
const NAME = 48;
const NAME_LINE = 68;
const SMALL = 36; // small 栏（字体声明）的名字
const SMALL_LINE = 56;
const STUDIO = 60;
// 最后一栏（图标、空 36、“老鼠帽工作室”）的高；它前面的空：停在正中时，上面一栏的字（连描边、微光）已经走出画面上边
const LOGO_BLOCK = LOGO + 36 + STUDIO;
const LOGO_GAP = Math.ceil((H - LOGO_BLOCK) / 2) + 48;
// 在天上的字四周描一圈 1 个字点宽的边（天亮时是亮色、天暗时是暗色），把字边上天空的抖动点盖掉，字不会被颗粒吃掉、看着脏
const RING = [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, -1], [-1, 1], [1, 1]];
const HINT = "点击继续"; // 停住后小三角上面的字
const HINT_SIZE = 36;
// 停住后“点击继续”和小三角淡入：HINT_IN 秒里分 HINT_STEPS 档变浓（一档一档跳，和滚动一样是老机器的味道）
const HINT_IN = 1;
const HINT_STEPS = 6;

// 在天上写一行字（中线 x、基线 base）：左边对齐到整像素，先描一圈边再写字，不加微光
function skyText(o, str, size, x, base, colorOf, kind) {
  const left = Math.round(x - o.measureText(str).width / 2);
  const px = size / 12;
  o.save();
  o.textAlign = "left";
  o.shadowColor = "transparent";
  o.fillStyle = colorOf("halo");
  for (const [ox, oy] of RING) o.fillText(str, left + ox * px, base + oy * px);
  o.fillStyle = colorOf(kind);
  o.fillText(str, left, base);
  o.restore();
}

// 排版：每项 { y, draw(o, y) }，y 为这一项顶边离字幕开头的距离
// onSky：在破晓的天上（不画片名，片名是破晓的；不加微光）。colorOf(“name”|“role”)：画的时候取颜色（在天上时跟着天色变）
function layout(logo, onSky, colorOf) {
  const items = [];
  let y = 0;
  let logoTop = null;
  const text = (str, size, kind, x = W / 2, blur = 6) => {
    const top = y;
    items.push({
      y: top,
      h: size,
      draw(o, dy) {
        o.font = `${size}px "Fusion Pixel"`;
        if (!onSky) {
          o.fillStyle = colorOf(kind);
          o.shadowColor = GLOW;
          o.shadowBlur = blur;
          o.fillText(str, x, dy + top + size);
          return;
        }
        skyText(o, str, size, x, dy + top + size, colorOf, kind);
      },
    });
  };
  for (const block of STAFF_ROLL) {
    if (block.title) {
      if (onSky) continue; // 片名用破晓最后出的那个，第一栏从画面下边接着进来
      text(block.title, 128, "name", W / 2, 20);
      y += 128 + 300;
      continue;
    }
    if (block.role) {
      text(block.role, 36, "role");
      y += 36 + 44;
    }
    // 图标栏：先画图标，名字写在图标下面；前面的空加大到 LOGO_GAP
    if (block.logo) {
      y += LOGO_GAP - BLOCK_GAP;
      logoTop = y;
      const top = y;
      items.push({
        y: top,
        h: LOGO,
        draw(o, dy) {
          if (!logo.complete || !logo.naturalWidth) return;
          o.shadowColor = onSky ? "transparent" : "rgba(255,74,61,0.35)";
          o.shadowBlur = onSky ? 0 : 6;
          o.imageSmoothingEnabled = false;
          o.drawImage(logo, Math.round(W / 2 - LOGO / 2), dy + top, LOGO, LOGO);
        },
      });
      y = top + LOGO + 36;
    }
    const cols = block.columns ?? 1;
    const colW = 540;
    block.names.forEach((name, i) => {
      const col = i % cols;
      const x = W / 2 + (col - (cols - 1) / 2) * colW;
      text(name, cols > 1 ? 36 : block.logo ? STUDIO : block.small ? SMALL : NAME, "name", x);
      if (col === cols - 1 || i === block.names.length - 1) y += cols > 1 ? 64 : block.logo ? 80 : block.small ? SMALL_LINE : NAME_LINE;
    });
    // 名字下面的小字（手风琴演奏下面写曲目），和抬头一样大、一样颜色
    if (block.note) {
      y += 8;
      text(block.note, 36, "role");
      y += 36 + 24;
    }
    y += BLOCK_GAP;
  }
  const height = y - BLOCK_GAP;
  return { items, height, logoTop };
}

export function createCredits({ onDone, under = null } = {}) {
  const logo = typeof Image === "undefined" ? {} : Object.assign(new Image(), { src: under ? logoInkUrl : logoUrl });
  const colorOf = under?.ink ? (kind) => rgb(under.ink()[kind]) : (kind) => PHOSPHOR[kind];
  const { items, height, logoTop } = layout(logo, Boolean(under), colorOf);
  // 停在哪：最后一栏（图标和“老鼠帽工作室”）的中线到画面中线；没有图标栏时整个滚出画面
  const stopAt = Math.round((logoTop == null ? H + height + 24 : H / 2 + logoTop + LOGO_BLOCK / 2) / STEP) * STEP;
  const rollEnd = stopAt / SPEED;
  let t = 0;
  let done = false;
  under?.brighten?.(2, SKY_UP);
  const scrollNow = () => Math.min(stopAt, Math.floor((t * SPEED) / STEP) * STEP);

  return {
    id: "credits",
    label: "片尾字幕",
    // 破晓的雪、明暗照旧
    get snow() {
      return under?.snow;
    },
    get fade() {
      return under?.fade ?? 1;
    },
    // 天亮后亮部抬亮（见上面 LIFT_A、LIFT_B）；没有破晓垫底时（测试页的黑底红字）不抬
    get lift() {
      if (!under) return 0;
      const a = smooth(LIFT_A[0], LIFT_A[1], t);
      const b = smooth(rollEnd - LIFT_B[0], rollEnd + LIFT_B[1], t) * LIFT_B_MAX;
      return a + b;
    },
    // 屏幕暗角的浓淡（播放器写到 --film-vignette，见 crt.css）：天抬亮时跟着褪掉
    get vignette() {
      return under ? 1 - smooth(LIFT_A[0], LIFT_A[1], t) : 1;
    },
    flakeLight(x, y) {
      return under?.flakeLight ? under.flakeLight(x, y) : { tone: 2, gain: 0.6 };
    },

    reset() {
      t = 0;
      done = false;
    },

    // 滚动时不认点击、光标是箭头；停住后光标换小手，点一下转白接书信（只交一次）
    get stopped() {
      return t >= rollEnd;
    },
    get hand() {
      return this.stopped && !done;
    },
    click() {
      if (!this.stopped || done) return;
      done = true;
      onDone?.();
    },

    // ft：播放器的画面时间（换上字幕时不归零，破晓接着它原来的走）
    update(dt, ft) {
      t += dt;
      under?.update(dt, ft);
    },

    draw(c, ft) {
      if (under) return under.draw(c, ft);
      c.fillStyle = "#000";
      c.fillRect(0, 0, W, H);
    },

    overlay(o, ft) {
      const scroll = scrollNow();
      const base = H - scroll;
      // 破晓的片名：整层跟着往上走（一档 4 像素，正好是片名点阵的一格）
      if (under) {
        o.save();
        o.translate(0, -scroll);
        under.overlay(o, ft);
        o.restore();
      }
      o.save();
      o.textAlign = "center";
      o.textBaseline = "alphabetic";
      for (const it of items) {
        const top = base + it.y;
        if (top > H || top + it.h + 40 < 0) continue;
        it.draw(o, base);
      }
      o.restore();
      // 停住后：画面下方一个闪烁的小三角（和演出里等点击的提示一样），亮半秒、灭半秒；上面一直写着“点击继续”。两样一起淡入（HINT_IN）
      if (this.hand) {
        const x = W / 2;
        const y = H - 96;
        const alpha = Math.min(HINT_STEPS, Math.floor(((t - rollEnd) / HINT_IN) * HINT_STEPS) + 1) / HINT_STEPS;
        o.save();
        o.globalAlpha = alpha;
        o.font = `${HINT_SIZE}px "Fusion Pixel"`;
        o.textBaseline = "alphabetic";
        const hintBase = y - 28;
        if (under) skyText(o, HINT, HINT_SIZE, x, hintBase, colorOf, "name");
        else {
          o.textAlign = "center";
          o.fillStyle = RED;
          o.shadowColor = GLOW;
          o.shadowBlur = 6;
          o.fillText(HINT, x, hintBase);
        }
        o.restore();
        if (Math.floor((t - rollEnd) / 0.5) % 2 === 0) {
          o.save();
          o.globalAlpha = alpha;
          o.fillStyle = under ? (under.ink ? colorOf("name") : INK.name) : RED;
          for (let r = 0; r < 3; r++) o.fillRect(x - (2 - r) * 4 - 2, y + r * 4, (2 - r) * 8 + 4, 4);
          o.restore();
        }
      }
    },

    debug: { rollEnd, height, stopAt }, // 测试页用
  };
}
