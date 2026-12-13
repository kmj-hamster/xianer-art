// 演出播放器：在游戏界面之上播放抖动画面的场景（封面、开场、结局），并负责像素感的淡入淡出。
// 淡入淡出是一张盖住整块屏幕的遮罩：按 Bayer 顺序一格一格变黑或变透明，画面和游戏界面都适用。
// 淡入淡出由定时器推进：浏览器节流动画帧时也按时完成。

import { BAYER, Renderer } from "./render.js";

const W = 1664;
const H = 910;
const PX = 4; // 遮罩一格与抖动画面的一个像素同大
const MW = W / PX;
const MH = Math.ceil(H / PX);
const FPS = 30;
const FADE_STEPS_PER_SEC = 12; // 遮罩按档跳变，像老游戏的调色板渐变
const BG = [12, 4, 4];

function el(tag, cls, w, h) {
  const e = document.createElement(tag);
  e.className = cls;
  if (w) {
    e.width = w;
    e.height = h;
  }
  return e;
}

export class FilmPlayer {
  // host：屏幕外壳 .screen，播放层与遮罩都放在 CRT 特效层之下
  constructor(host) {
    this.root = el("div", "film");
    this.out = el("canvas", "film-out", W, H);
    this.bloom = el("canvas", "film-bloom", MW, MH);
    this.root.append(this.out, this.bloom);
    this.mask = el("canvas", "film-mask", MW, MH);
    this.mctx = this.mask.getContext("2d");
    this.mimg = this.mctx.createImageData(MW, MH);
    host.append(this.root, this.mask);

    this.renderer = new Renderer(this.out, this.bloom);
    this.scene = null;
    this.t = 0;
    this.cover = 0; // 遮罩覆盖率：0 透明，1 全黑
    this.fading = null;
    this.onClick = null;
    this.onKey = null;
    this.setCover(0);

    this.root.addEventListener("click", (e) => {
      const r = this.out.getBoundingClientRect();
      this.onClick?.((e.clientX - r.left) * (W / r.width), (e.clientY - r.top) * (H / r.height));
    });

    let last = performance.now();
    const tick = (now) => {
      requestAnimationFrame(tick);
      const dt = Math.min(0.25, (now - last) / 1000);
      if (dt < 1 / FPS) return;
      last = now;
      this.step(dt);
    };
    requestAnimationFrame(tick);
  }

  get active() {
    return this.root.classList.contains("on");
  }

  // 放一个场景；scene 为 null 时只留一块透明挡板（转场时挡住下面的点击）
  // keepTime：接着上一页的画面时间走（同一场景换页，背景的动静不跳）
  show(scene, { keepTime = false } = {}) {
    this.scene = scene;
    if (!keepTime) this.t = 0;
    this.root.classList.add("on");
    this.root.classList.toggle("scene", Boolean(scene)); // 有场景时两侧用屏幕底色盖住，透明挡板仍透明
    this.root.dataset.scene = scene?.id ?? ""; // 正在放哪个场景，给 CSS 按场景调特效层（如通关封面不走刷新光带）
    if (scene) this.step(0);
    else {
      this.clearFrame(); // 揭开遮罩前清掉旧场景，透明挡板不能保留上一帧
      this.root.classList.remove("hand"); // 透明挡板没有可点的东西，不留上一场景的小手（step 不再更新它）
    }
  }

  // 屏幕暗角的浓淡（场景给 scene.vignette，0～1）写到 .screen 的 --film-vignette 上，crt.css 按它调暗角；没有场景时回到 1
  setVignette(v) {
    if (v === this.vignette) return;
    this.vignette = v;
    this.root.parentElement?.style.setProperty("--film-vignette", String(Math.round(v * 1000) / 1000));
  }

  hide() {
    this.setVignette(1);
    this.scene = null;
    this.root.classList.remove("on", "scene", "hand");
    this.root.dataset.scene = "";
    this.clearFrame();
  }

  clearFrame() {
    for (const canvas of [this.out, this.bloom]) {
      canvas.getContext("2d").clearRect(0, 0, canvas.width, canvas.height);
    }
  }

  step(dt) {
    if (!this.scene) return;
    this.t += dt;
    this.scene.update(dt, this.t);
    // 光标平时是箭头；封面（scene.hand）和演出里出了等待点击的提示三角时换小手
    this.root.classList.toggle("hand", Boolean(this.scene.hand || this.scene.cutscene?.prompting));
    this.setVignette(this.scene.vignette ?? 1);
    this.renderer.frame(this.scene, this.t);
  }

  setCover(v) {
    this.cover = v;
    const d = this.mimg.data;
    for (let y = 0; y < MH; y++) {
      for (let x = 0; x < MW; x++) {
        const i = (y * MW + x) * 4;
        d[i] = BG[0];
        d[i + 1] = BG[1];
        d[i + 2] = BG[2];
        d[i + 3] = BAYER[(y & 7) * 8 + (x & 7)] < v ? 255 : 0;
      }
    }
    this.mctx.putImageData(this.mimg, 0, 0);
  }

  // 遮罩在 sec 秒内过渡到 to（0 透明、1 全黑），按档跳变；返回过渡完成的 Promise
  fadeTo(to, sec) {
    if (this.fading) clearInterval(this.fading);
    const from = this.cover;
    if (sec <= 0 || from === to) {
      this.setCover(to);
      return Promise.resolve();
    }
    const t0 = performance.now();
    return new Promise((done) => {
      this.fading = setInterval(() => {
        const u = Math.min(1, (performance.now() - t0) / 1000 / sec);
        const stepped = u >= 1 ? 1 : Math.floor(u * sec * FADE_STEPS_PER_SEC) / (sec * FADE_STEPS_PER_SEC);
        this.setCover(from + (to - from) * stepped);
        if (u >= 1) {
          clearInterval(this.fading);
          this.fading = null;
          done();
        }
      }, 1000 / FPS);
    });
  }
}
