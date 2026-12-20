// 商店页预览的交互：上方的视频截图播放器（预告片在前，接着是截图）、点截图看大图、愿望单等按钮只在本页切换状态
import "./store-nav.js";
import trailer from "./media/trailer.mp4";
import poster from "./media/trailer-poster.jpg";
import shot1 from "./media/shot1.jpg";
import shot2 from "./media/shot2.jpg";
import shot3 from "./media/shot3.jpg";
import shot4 from "./media/shot4.jpg";
import shot5 from "./media/shot5.jpg";
import shot6 from "./media/shot6.jpg";
// 缩略图单独导出：界面截图只取显像管玻璃以内，不带外壳和圆角黑边，缩到 116×65 的两倍
import thumbTrailer from "./media/thumb-trailer.jpg";
import thumb1 from "./media/thumb-shot1.jpg";
import thumb2 from "./media/thumb-shot2.jpg";
import thumb3 from "./media/thumb-shot3.jpg";
import thumb4 from "./media/thumb-shot4.jpg";
import thumb5 from "./media/thumb-shot5.jpg";
import thumb6 from "./media/thumb-shot6.jpg";

const ITEMS = [
  { kind: "movie", src: trailer, thumb: thumbTrailer },
  // 截图顺序：离开屏幕回书桌、地图、奖章、遇害者名单（选头像）、录音，案情概要稿纸放最后
  ...[[shot2, thumb2], [shot3, thumb3], [shot5, thumb5], [shot6, thumb6], [shot4, thumb4], [shot1, thumb1]].map(([src, thumb]) => ({ kind: "image", src, thumb })),
];
const SHOTS = ITEMS.filter((x) => x.kind === "image");
const AUTO_MS = 5000; // 截图自动轮播的间隔（Steam 上没人动的时候会自己往后翻）
const VISIBLE = 5; // 缩略图条一屏放得下几张（116 宽 + 4 间距，600 宽）

const $ = (id) => document.getElementById(id);
const player = $("player");
const strip = $("strip");
const handle = $("handle");
let current = -1;
let auto = true; // 玩家动过播放器后不再自动翻
let timer = null;
let offset = 0;

strip.innerHTML = ITEMS.map((x, i) => `<div class="thumb${x.kind === "movie" ? " movie" : ""}" data-i="${i}"><img src="${x.thumb}" alt="" loading="lazy"></div>`).join("");

function scrollStrip(to) {
  offset = Math.max(0, Math.min(ITEMS.length - VISIBLE, to));
  strip.style.transform = `translateX(${-offset * 120}px)`;
  const track = handle.parentElement.clientWidth;
  const w = (track * VISIBLE) / ITEMS.length;
  handle.style.width = `${w}px`;
  handle.style.left = `${((track - w) * offset) / Math.max(1, ITEMS.length - VISIBLE)}px`;
}

function show(i, { user = false } = {}) {
  if (user) auto = false;
  clearTimeout(timer);
  current = (i + ITEMS.length) % ITEMS.length;
  const it = ITEMS[current];
  if (it.kind === "movie") {
    player.innerHTML = `<video src="${it.src}" poster="${poster}" controls autoplay muted playsinline preload="metadata"></video>`;
    player.querySelector("video").addEventListener("ended", () => auto && show(current + 1));
  } else {
    player.innerHTML = `<img src="${it.src}" alt="截图">`;
    player.querySelector("img").addEventListener("click", () => openLightbox(SHOTS.indexOf(it)));
    if (auto) timer = setTimeout(() => show(current + 1), AUTO_MS);
  }
  for (const t of strip.children) t.classList.toggle("on", Number(t.dataset.i) === current);
  if (current < offset || current >= offset + VISIBLE) scrollStrip(current - (current < offset ? 0 : VISIBLE - 1));
}

strip.addEventListener("click", (e) => {
  const t = e.target.closest(".thumb");
  if (t) show(Number(t.dataset.i), { user: true });
});
$("slider").addEventListener("click", (e) => {
  const a = e.target.closest("[data-strip]");
  if (a) scrollStrip(offset + Number(a.dataset.strip) * VISIBLE);
});
player.addEventListener("pointerdown", () => {
  auto = false;
  clearTimeout(timer);
});

// —— 大图 ——
const box = $("lightbox");
const lbImg = $("lb-img");
let lb = 0;
function openLightbox(k) {
  lb = (k + SHOTS.length) % SHOTS.length;
  lbImg.src = SHOTS[lb].src;
  $("lb-count").textContent = `${lb + 1} / ${SHOTS.length}`;
  box.hidden = false;
}
box.addEventListener("click", (e) => {
  const a = e.target.closest("[data-lb]");
  if (a?.dataset.lb === "close" || e.target === box) box.hidden = true;
  else if (a) openLightbox(lb + Number(a.dataset.lb));
});
document.addEventListener("keydown", (e) => {
  if (box.hidden) return;
  if (e.key === "Escape") box.hidden = true;
  if (e.key === "ArrowLeft") openLightbox(lb - 1);
  if (e.key === "ArrowRight") openLightbox(lb + 1);
});

// —— 愿望单、关注、忽略：只在本页切换 ——
const wishes = [$("wish"), $("wish2")];
let wished = false;
for (const b of wishes) {
  b.addEventListener("click", () => {
    wished = !wished;
    for (const w of wishes) {
      w.classList.toggle("done", wished);
      w.textContent = wished ? "已在愿望单中" : "添加至您的愿望单";
    }
  });
}
for (const [id, on, off] of [["follow", "已关注", "关注"], ["ignore", "已忽略", "忽略"]]) {
  const b = $(id);
  b.addEventListener("click", () => {
    const done = !b.classList.contains("done");
    b.classList.toggle("done", done);
    b.textContent = done ? on : off;
  });
}

scrollStrip(0);
show(0);
