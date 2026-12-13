// CRT 显示器壳子：在 body 里搭好游戏同款的屏幕（1712×963）和特效层，返回放内容的 .screen-content。
// 缩放：整块 1760×1030 的设计尺寸按窗口等比缩放（--fit），屏幕外是黑条。
// 质感台（texturePanel: true）：左下角一个“质感台”按钮，打开后可以叠加试验中的效果、改弧面玻璃的强度；设置存在本浏览器，
// 别的页面（CG 联播）的壳子也读同一份设置。
import "../styles/tokens.css";
import "./crt.css";
import "./film.css";
import "./dev.css";
import { installGrain } from "./crt-grain.js";
import { installWarp } from "./crt-warp.js";
import { mountTexturePanel } from "./texture-panel.js";

export function mountShell({ texturePanel = false } = {}) {
  const stage = document.createElement("div");
  stage.className = "stage";
  stage.innerHTML = `
    <div class="screen">
      <div class="screen-content"></div>
      <div class="crt-layer crt-lift"></div>
      <div class="crt-layer crt-grain"><i></i></div>
      <div class="crt-layer scanlines"></div>
      <div class="crt-layer vignette"></div>
      <div class="crt-layer glare"></div>
      <div class="crt-layer refresh"></div>
    </div>`;
  document.body.prepend(stage);
  const screen = stage.querySelector(".screen");

  const fit = () => {
    const s = Math.min(window.innerWidth / 1760, window.innerHeight / 1030);
    stage.style.setProperty("--fit", String(s));
  };
  window.addEventListener("resize", fit);
  fit();

  installGrain(stage);
  installWarp(screen);
  // 质感台的设置（叠加效果、弧面玻璃强度）在每个页面都生效；按钮和面板只在要的页面出现
  const panel = mountTexturePanel({ hidden: !texturePanel });

  return { stage, screen, content: stage.querySelector(".screen-content"), panel };
}
