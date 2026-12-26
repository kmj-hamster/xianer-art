// 主游戏自检演出，预览使用无声时钟。
import { BOOT, BOOT_AUDIO, bootSpeed } from "../data/boot-text.js";
const wait = ms => new Promise(resolve => setTimeout(resolve,ms));
export async function runBoot(fx, clock, script, speed) {
  const stage = fx.closest(".stage");
  const box = fx.querySelector(".pc-lines");
  const cursor = document.createElement("span");
  cursor.className = "pc-cursor";
  cursor.textContent = "_";
  const start = clock.now();
  const rate = speed ?? bootSpeed(start, script);
  let at = BOOT.lead;
  const lines = script.map(step => {
    const line = document.createElement("div");
    const text = document.createElement("span");
    line.append(text);
    const begin = at;
    at += (step.ms ?? 0) + (step.dots ?? 0) * BOOT.dot + step.after;
    return { step, begin, line, text };
  });
  fx.querySelector(".pc-boot").classList.add("on");
  while (true) {
    const now = clock.now();
    const elapsed = (now - start) * rate;
    for (const { step, begin, line, text } of lines) {
      if (elapsed < begin) break;
      if (!line.parentNode) {
        box.append(line);
        line.append(cursor);
      }
      const t = elapsed - begin;
      let value = step.text;
      if (step.count) {
        const u = Math.min(1, t / step.ms);
        const increment = step.increment ?? 1;
        value += Math.floor(step.count * u / increment) * increment + step.unit + (u === 1 ? step.end : "");
      } else if (step.dots) {
        const n = Math.min(step.dots, Math.floor(t / BOOT.dot));
        value += ".".repeat(n) + (n === step.dots ? step.then : "");
      }
      if (text.textContent !== value) text.textContent = value;
    }
    if (now >= clock.duration) break;
    if (now > BOOT_AUDIO.fade) {
      fx.style.opacity = (clock.duration - now) / (clock.duration - BOOT_AUDIO.fade);
      stage?.style.setProperty("--boot-cover", fx.style.opacity);
    }
    await wait(Math.min(BOOT.tick, clock.duration - now));
  }
  stage?.style.removeProperty("--boot-cover");
}
