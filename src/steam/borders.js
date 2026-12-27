// 四周边框的几种样式。都用整像素的 fillRect 画，线是硬边的，和游戏的界面框一样。
// o：{ style, color, lineW 线宽, gap 两道线的间距 / 点距, inset 离画面边缘, unit 特效像素倍数 }
// 加新样式：在 STYLES 里加一项 { label, draw(g, box, o) }，box 是外框的 { x, y, w, h }。

// 一个空心矩形：四条边各一块实心
function rect(g, x, y, w, h, t) {
  g.fillRect(x, y, w, t);
  g.fillRect(x, y + h - t, w, t);
  g.fillRect(x, y + t, t, h - 2 * t);
  g.fillRect(x + w - t, y + t, t, h - 2 * t);
}

// 2px 一格的棋盘点阵（游戏弹窗的硬边投影、压暗遮罩用的那种）
function dotPattern(g, color, cell) {
  const c = document.createElement("canvas");
  c.width = c.height = cell * 2;
  const pg = c.getContext("2d");
  pg.fillStyle = color;
  pg.fillRect(0, 0, cell, cell);
  pg.fillRect(cell, cell, cell, cell);
  return g.createPattern(c, "repeat");
}

export const STYLES = {
  none: { label: "无边框", draw() {} },

  single: {
    label: "单线",
    draw(g, b, o) {
      rect(g, b.x, b.y, b.w, b.h, o.lineW);
    },
  },

  roundedMat: {
    label: "圆角内窗实色外框",
    draw(g, b, o) {
      // 外框铺满画布，内窗留出圆角；只填充框，保留内窗里的原画。
      const w = g.canvas.width, h = g.canvas.height;
      const inset = Math.max(0, o.inset + o.lineW);
      const iw = Math.max(0, w - inset * 2), ih = Math.max(0, h - inset * 2);
      g.beginPath();
      g.rect(0, 0, w, h);
      if (iw > 0 && ih > 0) {
        const radius = Math.min(iw / 2, ih / 2, Math.max(o.lineW * 2, Math.min(w, h) * .04));
        g.roundRect(inset, inset, iw, ih, radius);
      }
      g.fill('evenodd');
    },
  },

  // 参考《死亡游戏调查报告》：外面一道粗线，里面隔一点再一道细线
  double: {
    label: "双线（外粗内细）",
    draw(g, b, o) {
      const thin = Math.max(1, Math.round(o.lineW / 3));
      rect(g, b.x, b.y, b.w, b.h, o.lineW);
      const d = o.lineW + o.gap;
      rect(g, b.x + d, b.y + d, b.w - 2 * d, b.h - 2 * d, thin);
    },
  },

  // 游戏的弹窗：实线框，右下方错开一块暗红棋盘点阵的硬边投影（不模糊、不发光）
  window: {
    label: "游戏弹窗（硬边投影）",
    draw(g, b, o) {
      const sh = Math.max(4, o.gap * 1.5);
      const w = b.w - sh;
      const h = b.h - sh;
      g.save();
      g.fillStyle = dotPattern(g, "#6a2019", Math.max(1, Math.round(2 * o.unit)));
      g.fillRect(b.x + w, b.y + sh, sh, h); // 右边一条
      g.fillRect(b.x + sh, b.y + h, w, sh); // 下边一条
      g.restore();
      rect(g, b.x, b.y, w, h, o.lineW);
    },
  },

  // 游戏里分隔用的虚线
  dashed: {
    label: "虚线",
    draw(g, b, o) {
      const t = o.lineW;
      const dash = t * 3;
      const step = dash + t * 2;
      for (let x = b.x; x < b.x + b.w; x += step) {
        const len = Math.min(dash, b.x + b.w - x);
        g.fillRect(x, b.y, len, t);
        g.fillRect(x, b.y + b.h - t, len, t);
      }
      for (let y = b.y; y < b.y + b.h; y += step) {
        const len = Math.min(dash, b.y + b.h - y);
        g.fillRect(b.x, y, t, len);
        g.fillRect(b.x + b.w - t, y, t, len);
      }
    },
  },

  // 只画四个角：取景框 / 档案角标
  corners: {
    label: "四角括号",
    draw(g, b, o) {
      const t = o.lineW;
      const L = Math.round(Math.min(b.w, b.h) * 0.12);
      const corner = (x, y, sx, sy) => {
        g.fillRect(sx > 0 ? x : x - L, sy > 0 ? y : y - t, L, t);
        g.fillRect(sx > 0 ? x : x - t, sy > 0 ? y : y - L, t, L);
      };
      corner(b.x, b.y, 1, 1);
      corner(b.x + b.w, b.y, -1, 1);
      corner(b.x, b.y + b.h, 1, -1);
      corner(b.x + b.w, b.y + b.h, -1, -1);
    },
  },

  // 一圈点阵带，里面一道细实线
  dots: {
    label: "点阵框",
    draw(g, b, o) {
      const band = o.lineW * 3;
      g.save();
      g.fillStyle = dotPattern(g, g.fillStyle, Math.max(1, Math.round(o.gap / 3)));
      rect(g, b.x, b.y, b.w, b.h, band);
      g.restore();
      const thin = Math.max(1, Math.round(o.lineW / 2));
      rect(g, b.x + band + o.gap, b.y + band + o.gap, b.w - 2 * (band + o.gap), b.h - 2 * (band + o.gap), thin);
    },
  },
};

export function drawBorder(g, w, h, o) {
  const style = STYLES[o.style] || STYLES.none;
  const box = { x: o.inset, y: o.inset, w: w - 2 * o.inset, h: h - 2 * o.inset };
  g.save();
  g.fillStyle = o.color;
  style.draw(g, box, o);
  g.restore();
}
