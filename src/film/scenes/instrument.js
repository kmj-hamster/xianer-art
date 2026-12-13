// 开场第二段：落雪的村口（路灯、平房、栅栏，雪越积越厚），交代“仪器”的来历。
// 第一行随画面淡入后自动出现，点击出第二行；演完再点一下结束。

import { Cutscene } from "../cutscene.js";
import { INSTRUMENT_SCRIPT as SCRIPT } from "../../data/film-text.js";
import { createSnowfall } from "./snowfall.js";


export function createInstrument() {
  // 主流程里不要脚印，雪也下得慢一些
  const bg = createSnowfall({ footprints: false, pace: 0.6 });
  const cs = new Cutscene(SCRIPT);

  return {
    id: "instrument",
    label: "仪器",
    cutscene: cs, // 光标：出提示三角时换小手（film/player.js）
    snow: bg.snow,
    gain: bg.gain,

    get done() {
      return cs.finished;
    },

    reset() {
      cs.reset();
      bg.reset();
    },

    click() {
      cs.click();
    },

    // 换页开始：不再出提示三角
    leave() {
      cs.leave();
    },

    update(dt, t) {
      bg.update(dt, t);
      cs.update(dt);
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
}
