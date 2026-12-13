// 游戏里所有 CG（演出画面）的关键帧：每张先把场景快进到剧本的某一拍，再接着实时播（雪、火光照常动）。
// 演出文字、标题、提示三角都画在场景的 overlay 里，textless() 去掉它，只留画面。
// 想改哪张画面，改 file 那一栏写的源文件（src/film/scenes/…），开发服务器会自动刷新。
import { createCover } from "../film/scenes/cover.js";
import { createSummer } from "../film/scenes/summer.js";
import { createSummon } from "../film/scenes/summon.js";
import { createIntro } from "../film/scenes/intro.js";
import { createInstrument } from "../film/scenes/instrument.js";
import { BACKSTORY } from "../film/scenes/backstory.js";
import { createDawn } from "../film/scenes/dawn.js";
import { createCredits } from "../film/scenes/credits.js";

export const DT = 1 / 30;

// 请神的鼓：只要时钟，不出声。now() 是起鼓后的秒数，summonTime() 是“请神”那段开始后的秒数
function silentDrums() {
  const d = {
    started: false,
    loaded: true,
    t: 0,
    s0: null,
    start() { d.started = true; },
    stop() {},
    summon() { d.s0 = d.t; },
    now() { return d.started ? d.t : null; },
    summonTime() { return d.s0 === null ? null : d.t - d.s0; },
  };
  return d;
}
// 快进完以后鼓的时钟停住（scene.hold）：请神全程跟着鼓走，时钟再走就会接着点蜡烛、最后黑屏；停住后火苗照样摆
function summon() {
  const drums = silentDrums();
  const scene = createSummon({ drums });
  const update = scene.update;
  scene.update = (dt, t) => {
    if (drums.started && !scene.hold) drums.t += dt;
    update(dt, t);
  };
  return scene;
}

// 回忆第 i 页（同一场景的后几页要接着前一页生成）
function backstory(i) {
  return () => {
    let k = i;
    while (k > 0 && BACKSTORY[k].samePlace) k--;
    let s = BACKSTORY[k]();
    for (let j = k + 1; j <= i; j++) s = BACKSTORY[j](s);
    return s;
  };
}

// 片尾天亮：破晓演完，接上片尾字幕（字幕不画），天亮到最白
function daylight() {
  const dawn = createDawn();
  ff(dawn, { step: Infinity });
  return createCredits({ under: dawn });
}

// step：快进到剧本前 step 拍都已进入、过渡走完（Infinity 为演完）；after：再走这么多秒（不点击）。
// 请神：第 3 拍点亮正中蜡烛、第 7 拍照亮供桌，第 11～14 拍依次点亮边上四支，第 15 拍火苗蹿高，第 17～19 拍三下红光，之后黑屏
const S = "src/film/scenes/";
export const CGS = [
  { group: "开场 · 请神", label: "请神 · 一支蜡烛", file: S + "summon.js", make: summon, opts: { step: 4, after: 1.2 } },
  { group: "开场 · 请神", label: "请神 · 供桌照亮", file: S + "summon.js", make: summon, opts: { step: 9, after: 0.3 } },
  { group: "开场 · 请神", label: "请神 · 五支烛全亮", file: S + "summon.js", make: summon, opts: { step: 15, after: 0.6 } },
  { group: "开场 · 请神", label: "请神 · 火苗蹿高", file: S + "summon.js", make: summon, opts: { step: 16, after: 0.25 } },
  { group: "开场 · 请神", label: "请神 · 红光最盛", file: S + "summon.js", make: summon, opts: { step: 20, after: 0.8 } },
  { group: "开场", label: "院门 · 雪夜", file: S + "intro.js → lantern.js", make: createIntro, opts: { step: 3 } },
  { group: "开场", label: "村口 · 落雪", file: S + "instrument.js → snowfall.js", make: createInstrument, opts: { step: Infinity, after: 20 } },
  { group: "开场", label: "封面 · 雪夜窗户", file: S + "cover.js", make: () => Object.assign(createCover({ standing: true }), { showTitle: false }), opts: { after: 6 } },
  { group: "回忆", label: "回忆 · 神帽", file: S + "hat.js", make: backstory(0), opts: { step: Infinity } },
  { group: "回忆", label: "回忆 · 顶棚", file: S + "backstory.js", make: backstory(3), opts: { step: Infinity } },
  { group: "回忆", label: "回忆 · 地窖窗", file: S + "backstory.js", make: backstory(5), opts: { step: Infinity } },
  { group: "回忆", label: "回忆 · 地窖窗（红）", file: S + "backstory.js", make: backstory(7), opts: { step: Infinity } },
  { group: "回忆", label: "回忆 · 棉袄", file: S + "backstory.js", make: backstory(8), opts: { step: 2 } },
  { group: "回忆", label: "回忆 · 除夕院门", file: S + "backstory.js → lantern.js", make: backstory(10), opts: { step: 1 } },
  { group: "回忆", label: "回忆 · 除夕院门（黑白）", file: S + "backstory.js → lantern.js", make: backstory(10), opts: { step: Infinity } },
  { group: "回忆", label: "回忆 · 东屋", file: S + "backstory.js", make: backstory(11), opts: { step: Infinity } },
  { group: "结局", label: "破晓 · 墙下小庙", file: S + "dawn.js", make: createDawn, opts: { step: 3 } },
  { group: "结局", label: "破晓 · 夜空", file: S + "dawn.js", make: createDawn, opts: { step: 9 } },
  { group: "结局", label: "片尾 · 天亮", file: S + "credits.js → dawn.js", make: daylight, opts: { after: 80 } },
  { group: "结局", label: "通关封面 · 夏日", file: S + "summer.js", make: () => createSummer({ cover: true }), opts: { after: 3 } },
];

// 快进：能点就点（只在过渡走完、可以点的时候点，不跳过渡），直到第 step 拍进入且过渡走完，再走 after 秒
export function ff(scene, { step = 0, after = 0 } = {}) {
  const cs = scene.cutscene;
  let t = 0;
  const go = () => {
    t += DT;
    scene.update(DT, t);
  };
  if (cs) {
    const target = Math.min(step, cs.script.length);
    for (let guard = 0; guard < 30 * 600; guard++) {
      if (cs.step >= target && !cs.busy()) break;
      if (cs.step < cs.script.length && cs.clickable && cs.ready()) scene.click();
      go();
    }
  }
  for (let i = 0; i < after / DT; i++) go();
  return scene;
}

// 生成第 i 张：快进好、去掉字
export function buildCg(i) {
  const cg = CGS[i];
  const scene = ff(cg.make(), cg.opts);
  scene.overlay = undefined;
  scene.click = () => {}; // 联播时点画面不推进演出
  scene.hold = true;
  return scene;
}
