// 设计尺寸 1760×1030 里的屏幕 1712×963。封面、演出和二维回退画面按 16:9 居中留边。
// 分析室扩展相机视野，入座时由 main.js 将同一块界面对齐三维玻璃开口。
// 手机横屏仍走紧凑模式（见下）。外壳与屏幕的尺寸同 crt.css 的 .stage 与 .screen
export const DESIGN_W = 1760;
export const DESIGN_H = 1030;
export const SCREEN_W = 1712;
export const SCREEN_H = 963; // 16:9：16:9 全屏时没有黑条（原 950，2026-12-02 加高 13）
export const COMPACT = 0.5; // 按原样缩放后不到这个倍数（手机横屏）就进入紧凑模式
export const MAX_WIDE = 320; // 屏幕最多加宽多少（设计像素）；手机紧凑模式下加出来的宽度给右侧面板
// 紧凑模式下左右至少各留这么宽的外壳（CSS 像素），与 iPhone 横屏的安全区（59）相当，盖得住灵动岛；iOS 主屏幕版转屏后
// 安全区有时读出来是 0（或晚一步才更新），没有这道底线时界面会铺到刘海下面
export const MIN_SIDE = 60;

// 桌面端扩展相机视野，保留完整的 16:9 取景。超出布景范围才留边。
const ASPECT = SCREEN_W / SCREEN_H;
export function roomFrame(width, height, dpr = 1, expand = true) {
  const compact = Math.min(width / DESIGN_W, height / DESIGN_H) < COMPACT;
  const aspect = expand && !compact ? Math.max(4 / 3, Math.min(32 / 9, width / height)) : ASPECT;
  const h = Math.min(height, width / aspect);
  const w = h * aspect;
  const zoom = Math.min(1, aspect / ASPECT);
  // 桌面全景仍居中。聚焦时将新增高度按上 35%、下 65% 分配，位移以原 16:9 取景高度为单位。
  const focusRise = .15 * (1 / zoom - 1);
  // 维持 1080p 的总像素预算，宽屏和高屏都不额外提高渲染负担。
  const scale = Math.min(dpr, Math.sqrt(1920 * 1080 / (w * h)));
  return {
    width: w, height: h, aspect, zoom, focusRise,
    bufferWidth: Math.max(1, Math.round(w * scale)), bufferHeight: Math.max(1, Math.round(h * scale)),
  };
}

// 将全画布的归一化坐标换回原构图，供台灯的扩大点击区使用。模型射线仍按全画布投射。
export function inLampArea(x, y, aspect) {
  const u = .5 + (x - .5) * Math.max(1, aspect / ASPECT);
  const v = .5 + (y - .5) * Math.max(1, ASPECT / aspect);
  return u >= .705 && u <= .87 && v >= .22 && v <= .695;
}

// 玻璃比 .screen 左右各宽 19px，上下各高 12px，圆角 24px。
// 换回设计坐标，越过玻璃边缘即为可点击的外壳。
export function isDeskMargin(rect, x, y) {
  const radius = 24;
  const dx = Math.max(rect.left - x, x - rect.right) * SCREEN_W / rect.width;
  const dy = Math.max(rect.top - y, y - rect.bottom) * SCREEN_H / rect.height;
  return Math.max(0, dx + radius - 19) ** 2 + Math.max(0, dy + radius - 12) ** 2 > radius ** 2;
}

// 紧凑模式：屏幕（1712×963，在外壳里居中）上下贴满窗口，左右贴到安全区为止（至少留 MIN_SIDE）；
// 外壳只剩两侧安全区（刘海、灵动岛）里露出的一条。屏幕比窗口窄时向两侧加宽（wide），
// 比 1712×963 更长的手机不留黑边。界面再另行放大字号（见 ui.css 的 [data-compact]）。
export function viewportFit(width, height, safe = { left: 0, right: 0 }) {
  const full = Math.min(width / DESIGN_W, height / DESIGN_H);
  if (full >= COMPACT) {
    // 屏幕（不是外壳）按比例放到最大，居中（屏幕在外壳里本来就上下居中）；其余全是黑条
    const scale = Math.min(width / SCREEN_W, height / SCREEN_H);
    return { scale, compact: false, wide: 0, side: 0, shiftX: 0, shiftY: 0, extraX: 0, extraY: 0 };
  }
  const left = Math.max(safe.left, MIN_SIDE);
  const right = Math.max(safe.right, MIN_SIDE);
  const room = width - left - right;
  const scale = Math.min(room / SCREEN_W, height / SCREEN_H);
  const wide = Math.min(MAX_WIDE, Math.max(0, room / scale - SCREEN_W));
  const shiftX = (left - right) / 2;
  const shiftY = 0;
  return {
    scale,
    compact: true,
    wide,
    side: 0,
    shiftX,
    shiftY,
    extraX: Math.max(0, (width / 2 + Math.abs(shiftX)) / scale - DESIGN_W / 2 - wide / 2),
    extraY: Math.max(0, (height / 2 + shiftY) / scale - DESIGN_H / 2),
  };
}
