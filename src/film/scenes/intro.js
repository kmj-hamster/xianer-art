// 文本演出：以院门为背景（不挂灯笼）。开场背景几乎全黑，文字一行行出现在画面正中；
// 点击推进下一拍——出新字，或让背景淡入并换一组字。雪照常下。
// 背景明暗交给渲染器的 fade：亮度先乘 fade 再抖动，所以变亮时像素按 Bayer 顺序一颗颗点亮。

import { Cutscene } from "../cutscene.js";
import { INTRO_SCRIPT as SCRIPT } from "../../data/film-text.js";
import { createLantern } from "./lantern.js";

const DARK = 0.1; // 开场背景亮度：几乎全黑
const STEPS_PER_SEC = 12; // 背景明暗按这个频率跳档，像老游戏的调色板渐变

export function createIntro() {
  const bg = createLantern({ withLanterns: false });
  const cs = new Cutscene(SCRIPT, { fade: DARK });

  return {
    id: "intro",
    label: "演出",
    cutscene: cs, // 光标：出提示三角时换小手（film/player.js）
    snow: bg.snow,

    get fade() {
      return cs.get("fade", STEPS_PER_SEC);
    },

    reset() {
      cs.reset();
    },

    // 最后一行出完、等待点击：再点一下即结束演出
    get done() {
      return cs.finished;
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
