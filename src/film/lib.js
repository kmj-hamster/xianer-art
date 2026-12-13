// 美术测试：通用小工具。场景一律在 1664×910 的世界坐标里作画。

export const W = 1664;
export const H = 910;

export const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, v) => {
  const t = clamp((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};

export function makeCanvas(w, h) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c;
}

// 可复现的随机数
export function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return (s >>> 0) / 4294967296;
  };
}

function hash2(x, y, s) {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(s + 1, 982451653);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export function noise2(x, y, s = 0) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const a = hash2(xi, yi, s);
  const b = hash2(xi + 1, yi, s);
  const c = hash2(xi, yi + 1, s);
  const d = hash2(xi + 1, yi + 1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

export const noise1 = (x, s = 0) => noise2(x, 0.5, s);

export function fbm(x, y, s = 0, oct = 4) {
  let f = 0;
  let amp = 0.5;
  let fr = 1;
  let norm = 0;
  for (let i = 0; i < oct; i++) {
    f += amp * noise2(x * fr, y * fr, s + i * 17);
    norm += amp;
    fr *= 2;
    amp *= 0.5;
  }
  return f / norm;
}

// 逐像素生成一张纹理（四分之一分辨率，够低分辨率取样用），fn(x, y) 返回 [r, g, b, a]，坐标为世界坐标
export function texture(fn, scale = 0.25) {
  const w = Math.round(W * scale);
  const h = Math.round(H * scale);
  const c = makeCanvas(w, h);
  const ctx = c.getContext("2d");
  const img = ctx.createImageData(w, h);
  const d = img.data;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const [r, g, b, a = 255] = fn(x / scale, y / scale);
      const i = (y * w + x) * 4;
      d[i] = r;
      d[i + 1] = g;
      d[i + 2] = b;
      d[i + 3] = a;
    }
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

// 光照：先画反照率，再整体乘一张光照图。light(lctx) 在世界坐标里往光照图上加光。
const lightCanvases = new WeakMap();
export function applyLight(ctx, ambient, light) {
  const src = ctx.canvas;
  let lc = lightCanvases.get(src);
  if (!lc || lc.width !== src.width || lc.height !== src.height) {
    lc = makeCanvas(src.width, src.height);
    lightCanvases.set(src, lc);
  }
  const l = lc.getContext("2d");
  l.setTransform(1, 0, 0, 1, 0, 0);
  l.globalCompositeOperation = "source-over";
  l.fillStyle = ambient;
  l.fillRect(0, 0, lc.width, lc.height);
  l.setTransform(ctx.getTransform());
  l.globalCompositeOperation = "lighter";
  light(l);
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalCompositeOperation = "multiply";
  ctx.drawImage(lc, 0, 0);
  ctx.restore();
}

// 径向光晕。flat 为真时衰减更平缓，适合当照明用
export function glow(ctx, x, y, r, color, alpha, flat = false) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, `rgba(${color},${alpha})`);
  if (flat) {
    g.addColorStop(0.25, `rgba(${color},${alpha * 0.72})`);
    g.addColorStop(0.6, `rgba(${color},${alpha * 0.26})`);
  } else {
    g.addColorStop(0.35, `rgba(${color},${alpha * 0.45})`);
  }
  g.addColorStop(1, `rgba(${color},0)`);
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
}

// 雪花。z 为远近（0 远 1 近），落点由场景决定。
export class Snow {
  constructor({ count, seed = 1, speed = 1, landY = () => H + 20, onLand = null }) {
    this.r = rng(seed);
    this.speed = speed;
    this.landY = landY;
    this.onLand = onLand;
    this.flakes = [];
    for (let i = 0; i < count; i++) this.flakes.push(this.spawn(true));
  }

  spawn(anywhere) {
    const r = this.r;
    const z = Math.pow(r(), 1.6);
    return { x: r() * (W + 400) - 200, y: anywhere ? r() * H : -20 - r() * 60, z, ph: r() * 10, sw: 0.5 + r() };
  }

  update(dt, t, wind) {
    for (let i = 0; i < this.flakes.length; i++) {
      const f = this.flakes[i];
      const k = 0.35 + 0.65 * f.z;
      f.y += (34 + 120 * f.z) * this.speed * dt;
      f.x += (wind * k + Math.sin(t * 1.3 * f.sw + f.ph) * 22 * k) * dt;
      if (f.x < -220) f.x += W + 440;
      if (f.x > W + 220) f.x -= W + 440;
      if (f.y >= this.landY(f)) {
        if (this.onLand) this.onLand(f);
        this.flakes[i] = this.spawn(false);
      }
    }
  }
}
