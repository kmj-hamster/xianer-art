// 文本演出引擎：按拍推进，画面正中逐行出字，可推动场景参数（明暗、镜头、天色），最后可出标题。
// 文字用 12px 像素字体画在抖动分辨率上，按 Bayer 顺序逐像素显出、消去，四周描暗边。
//
// 每一拍是一个对象，几项可以同时出现：
//   text: "…"                       出一行字（两次 clear 之间的几行作为一组，整组居中，出新行时旧行不动）
//   inline: true                    和 text 同用：不换行，隔一个空格接在上一段后面（整行一开始就排好位置，旧字不动）
//   inline: "tight"                 同上，但紧贴上一段，读起来是一句话
//   clear: true                     已有的字消去
//   textIn: 秒                      和 text 同用：这段字显出的时长，默认 0.5 秒（先快后慢）
//   sweep: true                     和 text 同用：不按 Bayer 顺序显出，而是一道边从左往右匀速扫过去，扫过的地方露出（宣传片字卡）
//   bare: true                      和 text 同用：这一行不垫暗底、不描暗边，纯黑底上的光字（宣传片字卡）
//   tween: { 参数名: [目标值, 秒] }   参数平滑过渡到目标值；第三项写 "now" 时起手快、收尾慢，一进入本拍就明显变化；写 "in" 时前慢后快
//   title: { text, credit, button, buttonAt }  出大标题、细线下一行小字署名（可省）和按钮（按钮完全出现后，buttonRect() 给出可点击的范围）；
//                                   buttonAt：标题出现后多少秒按钮开始出现，默认标题和细线走完后稍停
//                                   和 lock 同用时，标题到按钮出全之前点击一律不理
//                                   只写 text 时是电影片名那样的两个字：放在画面正中，没有细线、署名和按钮
//   auto: 秒                        上一拍的过渡都走完后，等这么久自动进入本拍；不写则等玩家点击
//   lock: true                      本拍的过渡不能被点击跳过，过渡期间的点击一律不理
//   early: true                     本拍的背景过渡不挡点击：字出全就出提示三角，点击直接进下一拍，背景过渡接着走完。
//                                   连点也不会让背景过渡跳完（点击只让字出全）
//   settle: 秒                      本拍的背景过渡走到这么多秒就算走完（锁定也到此为止）：出提示三角、可以点击，剩下的一点接着在后台走完。
//                                   给起手快、收尾慢的过渡用，画面看着停了箭头就到
//   （停顿都放在点击之后：要停就在下一拍写 lock 和 wait 过渡，先出三角，点了再停）
//   cue: "…"                        进入本拍时调用 onCue(名字)，给声音等外部效果踩点
//   beat: 秒 / at: 秒                本拍由场景按声音的拍点或时刻调用 enter() 进入（含义由场景定），不等点击也不按 auto；
//                                   等它的时候点击一律不理，也不出提示三角
//
// 构造时的选项 skip: false：过渡中的点击一律不理（默认点击会让过渡直接走完）

import { clamp, makeCanvas, smooth } from "./lib.js";
import { BAYER, COLORS, LEVELS } from "./render.js";

const PX = 4; // 与抖动渲染的像素大小一致
const TW = 416;
const TH = 228;
const LINE_GAP = 22; // 行距（抖动像素）
const TEXT_SPACING = 1; // 正文字与字之间多空出的抖动像素：数字（如 1999）在 12px 下挨得太紧，会粘成一团
const INLINE_GAP = "　"; // 同一行分段之间的全角空格，正好让相邻两段的暗底接上
// 字幕显出（2026-12-04 加快）：默认 0.5 秒（原 0.9），并且先快后慢——半程就已显出约 3/4 的点，
// 认不出字的稀疏点阵一闪而过，剩下的时间只是把笔画补齐。写了 textIn 的拍（跟音乐卡点的）总时长不变，也按这个曲线走
const TEXT_IN = 0.5;
export const textReveal = (t) => 1 - (1 - t) ** 2;
const TEXT_OUT = 1.2;
const SWEEP_EDGE = 6; // 从左往右扫出的字：扫过的边缘这么宽（抖动像素）一段按 Bayer 半露
const TITLE_IN = 1.6;
const RULE_IN = 1.4; // 标题下的暖色细线从中间向两边铺开
const BUTTON_IN = 0.6;
const BUTTON_DELAY = 0.4;
const CREDIT_IN = 1.2; // 署名在细线铺开时显出
const TITLE_SPACING = 14; // 标题两字之间多空出的抖动像素
const BUTTON_SPACING = 2; // 结尾按钮字间多空出的抖动像素，比正文松一点
const HI = Math.round(LEVELS * 0.86);
const TEXT_COLOR = COLORS[2][HI];
const CUE_COLOR = COLORS[0][HI];
// 结尾在亮白的天上：标题用深暖褐（像雪地上的墨），一道窗灯色细线像天边第一缕光
const TITLE_INK = COLORS[1][2];
const BUTTON_PLATE = COLORS[2][LEVELS - 1]; // 按钮底板：不抖动的平涂雪白，挡住背后的抖动纹，细笔画才看得清
const RULE_COLOR = COLORS[1][Math.round(LEVELS * 0.55)];
const BG = [12, 4, 4];

// 正文的可读性处理，文字方案测试页（art/text-test.html）可切换；默认即游戏当前效果（2026-10-26 定为 B+D）
//   bright：正文用浅色最亮一档，比背景任何亮点都亮
//   ring：暗描边的范围，"4" 上下左右各 1 像素，"8" 加上四个斜角，"2" 向外 2 像素
//   plate：每行字后垫一条平涂暗底
export const textStyle = { bright: true, ring: "4", plate: true };
const RINGS = {
  4: [[-1, 0], [1, 0], [0, -1], [0, 1]],
  8: [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, -1], [-1, 1], [1, 1]],
  2: [],
};
for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) if ((dx || dy) && dx * dx + dy * dy <= 5) RINGS[2].push([dx, dy]);

// 一段文字在抖动分辨率上的点阵，水平居中；spacing 为字与字之间额外的间距；pts 为扁平的 x, y 序列。
// range 为 [起, 止) 时只取这几个字：同一行分段出字时，各段的位置都按整行排
// 字先放大 SS 倍画，再取每个点阵格子正中的一点。直接按 12px 画时，浏览器会把笔画边缘抗锯齿成半透明，
// 按半透明取点就会把笔画之间 1 像素的空隙填死，复杂的字粘成一团（如“遗”“段”“录”）；放大后格子中心不受边缘影响，取到的正是字体原本的点阵
const SS = 4;

// rough：按修复粘连之前的老办法取点（直接按原大小画，抗锯齿的半透明边按阈值算进笔画）。
// 笔画会粗一点、挤一点，像老显像管上糊开的大字；只给片尾的大标题“仙儿”用，正文仍按上面的办法
function textMask(text, size, spacing = 0, range = null, { rough = false } = {}) {
  const ss = rough ? 1 : SS;
  const h = size + 8;
  const c = makeCanvas(TW * ss, h * ss).getContext("2d", { willReadFrequently: true });
  c.font = `${size * ss}px "Fusion Pixel"`;
  c.textAlign = "left";
  c.textBaseline = rough ? "middle" : "alphabetic";
  c.fillStyle = "#fff";
  const chars = [...text];
  const widths = chars.map((ch) => c.measureText(ch).width / ss);
  let x = Math.round(TW / 2 - (widths.reduce((a, b) => a + b, 0) + spacing * (chars.length - 1)) / 2);
  // 基线放在整数像素上，字形落在点阵格子上；位置同原来按 middle 对齐 h / 2
  const base = rough ? h / 2 : Math.round(h / 2 + size * 0.32);
  chars.forEach((ch, i) => {
    if (!range || (i >= range[0] && i < range[1])) c.fillText(ch, rough ? x : Math.round(x) * ss, base * ss);
    x += widths[i] + spacing;
  });
  const BW = TW * ss;
  const d = c.getImageData(0, 0, BW, h * ss).data;
  const pts = [];
  let x0 = TW;
  let x1 = 0;
  let y0 = h;
  let y1 = 0;
  const mid = ss >> 1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < TW; x++) {
      if (d[((y * ss + mid) * BW + x * ss + mid) * 4 + 3] <= 127) continue;
      pts.push(x, y);
      x0 = Math.min(x0, x);
      x1 = Math.max(x1, x);
      y0 = Math.min(y0, y);
      y1 = Math.max(y1, y);
    }
  }
  return { pts, h, box: [x0, y0, x1, y1] };
}

// 由场景按声音进入的拍
const external = (b) => Boolean(b) && (b.beat !== undefined || b.at !== undefined);

export class Cutscene {
  // textY：文字组中心在画面高度上的位置（0 顶、1 底）
  // whiteCue：等待点击的小三角用字的颜色（白），画面本身偏红、红三角看不清的页用
  constructor(script, params = {}, { textY = 0.5, skip = true, whiteCue = false } = {}) {
    this.script = script;
    this.initial = params;
    this.skip = skip;
    this.whiteCue = whiteCue;

    // 组由行组成，行由一到几段组成；this.lines 每项是一段
    this.lines = [];
    let group = [];
    const groups = [group];
    for (const b of script) {
      if (b.clear && group.length) groups.push((group = []));
      if (!b.text) continue;
      if (b.inline && group.length) group[group.length - 1].push(b);
      else group.push([b]);
    }
    for (const g of groups) {
      g.forEach((run, i) => {
        const gap = (k) => (k === 0 || run[k].inline === "tight" ? "" : INLINE_GAP);
        const text = run.map((b, k) => gap(k) + b.text).join("");
        let from = 0;
        for (const [k, b] of run.entries()) {
          from += gap(k).length;
          const n = [...b.text].length;
          const part = textMask(text, 12, TEXT_SPACING, [from, from + n]);
          const top = Math.round(TH * textY - part.h / 2 + (i - (g.length - 1) / 2) * LINE_GAP);
          this.lines.push({ beat: b, ...part, top, inDur: b.textIn ?? TEXT_IN, prev: k ? this.lines[this.lines.length - 1] : null, born: null, gone: null });
          from += n;
        }
      });
    }

    const t = script.find((b) => b.title)?.title;
    if (t) {
      const main = textMask(t.text, 36, TITLE_SPACING, null, { rough: true }); // 大标题保留修复粘连之前的样子
      if (!t.button) {
        // 只有片名：字形的上下正中放在画面正中
        main.top = Math.round(TH / 2 - (main.box[1] + main.box[3] + 1) / 2);
        this.titleParts = { main, rule: null, credit: null, button: null, buttonAt: 0 };
        this.titleTotal = TITLE_IN;
      } else {
        main.top = Math.round(TH / 2 - main.h / 2 - 18);
        const credit = t.credit ? textMask(t.credit, 12, 2) : null;
        if (credit) main.top -= 10; // 多一行署名，整组往上挪一点
        const rule = { y: main.top + main.box[3] + 9, half: Math.round((main.box[2] - main.box[0]) / 2) + 20 };
        if (credit) credit.top = rule.y + 9 - credit.box[1];
        const button = textMask(t.button, 12, BUTTON_SPACING);
        button.top = credit ? credit.top + credit.box[3] + 22 : rule.y + 20;
        const buttonAt = t.buttonAt ?? TITLE_IN + RULE_IN + BUTTON_DELAY;
        this.titleParts = { main, rule, credit, button, buttonAt };
        this.titleTotal = buttonAt + BUTTON_IN;
      }
    }

    this.layer = makeCanvas(TW, TH);
    this.lctx = this.layer.getContext("2d");
    this.img = this.lctx.createImageData(TW, TH);
    this.reset();
  }

  reset() {
    this.clock = 0;
    this.step = 0;
    this.idleSince = 0;
    this.tweens = {};
    this.titleBorn = null;
    this.lockedUntil = 0;
    this.readySince = null; // 这一拍可以点击的时刻：提示三角从这一刻起亮、闪
    this.leaving = false; // 换页途中：不再出提示三角
    for (const l of this.lines) l.born = l.gone = null;
  }

  // stepsPerSec > 0 时按档跳变，像老游戏的调色板渐变
  get(key, stepsPerSec = 0) {
    const tw = this.tweens[key];
    if (!tw) return this.initial[key];
    if (tw.dur === 0) return tw.to;
    const time = stepsPerSec ? Math.floor(this.clock * stepsPerSec) / stepsPerSec : this.clock;
    const u = clamp((time - tw.start) / tw.dur);
    const k = tw.ease === "now" ? 1 - (1 - u) ** 4 : tw.ease === "in" ? u ** 2.4 : smooth(0, 1, u);
    return tw.from + (tw.to - tw.from) * k;
  }

  next() {
    const b = this.script[this.step++];
    this.readySince = null;
    if (b.cue) this.onCue?.(b.cue);
    if (b.clear) for (const l of this.lines) if (l.born !== null && l.gone === null) l.gone = this.clock;
    if (b.text) this.lines.find((l) => l.beat === b).born = this.clock;
    for (const [key, [to, dur, ease]] of Object.entries(b.tween ?? {})) {
      this.tweens[key] = { from: this.get(key), to, start: this.clock, dur, ease, settle: Math.min(dur, b.settle ?? dur), keep: Boolean(b.early) };
    }
    if (b.title) this.titleBorn = this.clock;
    if (b.lock) {
      const durs = Object.values(b.tween ?? {}).map(([, dur]) => Math.min(dur, b.settle ?? dur));
      this.lockedUntil = this.clock + Math.max(b.clear ? TEXT_OUT : 0, b.title ? this.titleTotal : 0, ...durs);
    }
  }

  busy() {
    const c = this.clock;
    return this.textBusy() || Object.values(this.tweens).some((tw) => tw.dur > 0 && c - tw.start < tw.settle);
  }

  // 只看字和标题：还在显出或消去
  textBusy() {
    const c = this.clock;
    return (
      this.lines.some((l) => (l.born !== null && c - l.born < l.inDur) || (l.gone !== null && c - l.gone < TEXT_OUT)) ||
      (this.titleBorn !== null && c - this.titleBorn < this.titleTotal)
    );
  }

  // 可以点击进下一拍：过渡都走完；上一拍写了 early 时只等字出全
  ready() {
    return this.script[this.step - 1]?.early ? !this.textBusy() : !this.busy();
  }

  // 剧本全部演完，过渡也都走完
  get finished() {
    return this.step >= this.script.length && !this.busy();
  }

  // 结尾按钮在输出画布上的范围 [x, y, w, h]（设计像素）；按钮还没完全出现时为 null
  buttonRect() {
    if (!this.titleParts?.button || this.titleBorn === null || this.clock - this.titleBorn < this.titleTotal) return null;
    const { button } = this.titleParts;
    const [x0, y0, x1, y1] = button.box;
    return [(x0 - 9) * PX, (button.top + y0 - 5) * PX, (x1 - x0 + 19) * PX, (y1 - y0 + 11) * PX];
  }

  // 还在过渡就直接走完
  finish() {
    const c = this.clock;
    for (const l of this.lines) {
      if (l.born !== null) l.born = Math.min(l.born, c - l.inDur);
      if (l.gone !== null) l.gone = Math.min(l.gone, c - TEXT_OUT);
    }
    for (const tw of Object.values(this.tweens)) {
      if (tw.keep || c - tw.start >= tw.settle) continue; // early 拍的背景过渡、已算走完在后台收尾的都不跳
      tw.from = tw.to;
      tw.dur = 0;
    }
    if (this.titleBorn !== null) this.titleBorn = Math.min(this.titleBorn, c - this.titleTotal);
  }

  // 正在出等待点击的提示三角（不管这半秒是亮是灭）：光标换小手
  get prompting() {
    const nextBeat = this.script[this.step];
    const waiting = nextBeat ? nextBeat.auto === undefined && !external(nextBeat) : !this.titleParts && !this.script.at(-1)?.turn;
    return waiting && !this.leaving && this.step > 0 && this.ready();
  }

  // 现在点击有没有用：锁定的过渡中、等声音进入的拍上点击一律不理
  get clickable() {
    return this.clock >= this.lockedUntil && !external(this.script[this.step]);
  }

  // 点击：锁定的过渡中不理；其他过渡中则走完；等待自动的那一拍可以点击提前
  click() {
    if (this.clock < this.lockedUntil || external(this.script[this.step])) return;
    if (this.ready()) {
      if (this.step < this.script.length) this.next();
    } else if (this.skip) this.finish();
  }

  // 场景按声音进入下一拍（写了 beat / at 的拍）
  enter() {
    if (this.step < this.script.length) this.next();
  }

  // 换页开始时调用：之后不再出提示三角
  leave() {
    this.leaving = true;
  }

  // 同一场景换页：画面不动，只把已出的字按 Bayer 顺序消去。返回消去要用的秒数
  clearText() {
    this.leaving = true;
    for (const l of this.lines) if (l.born !== null && l.gone === null) l.gone = this.clock;
    return TEXT_OUT;
  }

  update(dt) {
    this.clock += dt;
    if (!this.ready()) this.readySince = null;
    else this.readySince ??= this.clock;
    if (this.busy()) {
      this.idleSince = null;
      return;
    }
    if (this.idleSince === null) this.idleSince = this.clock;
    const b = this.script[this.step];
    if (b && b.auto !== undefined && !external(b) && this.clock - this.idleSince >= b.auto) this.next();
  }

  overlay(o, t) {
    const px = this.img.data;
    px.fill(0);
    const put = (x, y, col) => {
      if (x < 0 || y < 0 || x >= TW || y >= TH) return;
      const i = (y * TW + x) * 4;
      px[i] = col[0];
      px[i + 1] = col[1];
      px[i + 2] = col[2];
      px[i + 3] = 255;
    };
    // 每批点先描暗边（ring 为偏移表，null 不描）再上色
    const draw = (shown, col, ring = null, ringCol = BG) => {
      for (let k = 0; ring && k < shown.length; k += 2) {
        for (const [dx, dy] of ring) put(shown[k] + dx, shown[k + 1] + dy, ringCol);
      }
      for (let k = 0; k < shown.length; k += 2) put(shown[k], shown[k + 1], col);
    };
    // span 为 [左, 右] 时按从左往右扫出：p 为扫到的进度
    const dissolve = (pts, top, p, span = null) => {
      const shown = [];
      if (p <= 0) return shown;
      const reach = span && p * (span[1] - span[0] + 1 + SWEEP_EDGE);
      for (let k = 0; k < pts.length; k += 2) {
        const x = pts[k];
        const y = top + pts[k + 1];
        const v = span ? (reach - (x - span[0])) / SWEEP_EDGE : p;
        if (BAYER[(y & 7) * 8 + (x & 7)] < v) shown.push(x, y);
      }
      return shown;
    };

    const textColor = textStyle.bright ? COLORS[2][LEVELS - 1] : TEXT_COLOR;
    const shown = this.lines.filter((l) => l.born !== null).map((l) => {
      let p = textReveal(clamp((this.clock - l.born) / l.inDur));
      if (l.beat.sweep) p = clamp((this.clock - l.born) / l.inDur); // 扫出：匀速
      if (l.gone !== null) p = Math.min(p, 1 - clamp((this.clock - l.gone) / TEXT_OUT));
      // 扫出的一行：暗底和字按同一道边露出（暗底比字左右各宽 6）
      const span = l.beat.sweep && l.gone === null ? [l.box[0] - 6, l.box[2] + 6] : null;
      return { l, p, span };
    });
    // 先铺完所有暗底再写字：同一行紧贴的两段，后一段的暗底不能盖住前一段的字。
    // 同一行的后一段，暗底从前一段的字尾接起，一行就是连贯的一整条
    if (textStyle.plate) {
      for (const { l, p, span } of shown) {
        if (l.beat.bare) continue;
        const [x0, y0, x1, y1] = l.box;
        const left = l.prev ? l.prev.box[2] : x0 - 6;
        const plate = [];
        for (let y = y0 - 3; y <= y1 + 3; y++) for (let x = left; x <= x1 + 6; x++) plate.push(x, y);
        draw(dissolve(plate, l.top, p, span), BG);
      }
    }
    for (const { l, p, span } of shown) draw(dissolve(l.pts, l.top, p, span), textColor, l.beat.bare ? null : RINGS[textStyle.ring]);

    if (this.titleBorn !== null) {
      const { main } = this.titleParts;
      const age = this.clock - this.titleBorn;
      // 标题：深色字压在亮天上，不用描边；场景可以给 titleColor()，按画面换色（破晓：天暗时浅色，天亮后墨色）
      draw(dissolve(main.pts, main.top, clamp(age / TITLE_IN)), this.titleColor?.() ?? TITLE_INK);
    }
    if (this.titleBorn !== null && this.titleParts.button) {
      const { rule, credit, button, buttonAt } = this.titleParts;
      const age = this.clock - this.titleBorn;
      // 暖色细线：从中间向两边铺开，两端渐稀
      const rp = smooth(0, 1, (age - TITLE_IN) / RULE_IN);
      const reach = Math.round(rule.half * rp);
      for (let dx = -reach; dx <= reach; dx++) {
        const x = TW / 2 + dx;
        const edge = Math.abs(dx) / rule.half;
        if (BAYER[(rule.y & 7) * 8 + (x & 7)] < 1.15 - edge) put(x, rule.y, RULE_COLOR);
      }
      // 署名：和标题同色的小字。“鼠”“帽”这类字笔画只隔 1 像素，抖动的天色会钻进笔画缝里，
      // 所以四周垫一圈平涂雪白（和按钮底板同色），压在亮天上几乎看不出，笔画缝是干净的
      if (credit) draw(dissolve(credit.pts, credit.top, clamp((age - TITLE_IN) / CREDIT_IN)), TITLE_INK, RINGS[2], BUTTON_PLATE);
      // 按钮：平涂雪白底板、墨色细框和墨色字，像一张贴上去的纸签
      const bp = clamp((age - buttonAt) / BUTTON_IN);
      const [x0, y0, x1, y1] = button.box;
      const plate = [];
      const frame = [];
      for (let y = y0 - 5; y <= y1 + 5; y++) {
        for (let x = x0 - 9; x <= x1 + 9; x++) {
          const edge = y === y0 - 5 || y === y1 + 5 || x === x0 - 9 || x === x1 + 9;
          (edge ? frame : plate).push(x, y);
        }
      }
      draw(dissolve(plate, button.top, bp), BUTTON_PLATE);
      draw(dissolve(frame, button.top, bp), TITLE_INK);
      draw(dissolve(button.pts, button.top, bp), TITLE_INK);
    }

    // 等待点击的提示：最后一行字下方闪烁的小三角，一可以点击就亮，从这一刻起亮半秒、灭半秒。
    // 没有标题的剧本演完后也提示，点击即结束；页尾写了 turn（演完自己换页）的不提示；换页途中不提示
    const lit = this.readySince !== null && Math.floor((this.clock - this.readySince) / 0.5) % 2 === 0;
    if (this.prompting && lit) {
      const visible = this.lines.filter((l) => l.born !== null && l.gone === null);
      const y0 = visible.length ? visible[visible.length - 1].top + visible[visible.length - 1].h + 6 : Math.round(TH * 0.72);
      for (let r = 0; r < 3; r++) for (let x = -2 + r; x <= 2 - r; x++) put(TW / 2 + x, y0 + r, this.whiteCue ? textColor : CUE_COLOR);
    }

    this.lctx.putImageData(this.img, 0, 0);
    o.save();
    o.imageSmoothingEnabled = false;
    o.drawImage(this.layer, 0, 0, TW * PX, TH * PX);
    o.restore();
  }
}
