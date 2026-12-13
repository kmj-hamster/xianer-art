// 显像管玻璃的弯曲（2026-12-02）：整块屏幕（游戏画面连同扫描线、暗角等 CRT 层）加一道 SVG 位移滤镜，做轻微的桶形畸变——
// 越靠边越往里收，四角收进去露出外面的黑，边缘微微鼓起，像隔着一块弧面玻璃；红、蓝两色收得比绿色多一点、少一点，
// 越靠边错开越明显（色散），中间基本看不出来。位移图开机时按公式画一次（四分之一分辨率，滤镜里拉伸平滑），之后不再重画。
// 弯过的直线不出台阶：每帧取样 SAMPLES 次、彼此错开几分之一像素再平均（见下面 SAMPLES）。
// 只改画面，不改点击位置：看到的位置比实际点击位置往中间偏，四角最多约 21px，四边中点 6～10px，中间几乎为零。
// 强度可在质感台（开发用）的“玻璃弯曲”里实时试。
// 关掉 CRT（质感台的开关，:root[data-crt="off"]）时不加。

const SVG_NS = "http://www.w3.org/2000/svg";
export const SCREEN_W = 1712;
export const SCREEN_H = 963;
// 弯曲强度：屏幕坐标归一到 [-1, 1]，取样点 = 输出点 ×（1 + WARP × r²）。四角约收进 WARP × 屏宽（≈ 21px），四边中点约 WARP × 半屏宽（左右 ≈ 10px，上下 ≈ 6px）。2026-12-02 在质感台试定 0.012
export const WARP = 0.012;
// 色散：红色按 1 + CHROMA 倍、蓝色按 1 − CHROMA 倍的弯曲取样，0 为不做（2026-12-02 定为不做：边上的小字发虚）
export const CHROMA = 0;
// 多点取样：位移滤镜按整像素取样（最近邻），弯过的直线是一段段平的、到某处突然跳一格（折线感，按钮外框、地图外框最明显）。
// 于是同一张画面取样 SAMPLES 次，每次的取样点沿对角线错开几分之一像素（3 次为 −1/3、0、+1/3），再平均——
// 等于给取样做了抗锯齿：一格的跳变拆成多级的渐变，横线、竖线都变成平滑的斜坡。对角线错开是因为横线只看纵向、竖线只看横向，
// 一条对角线就够两头用，4 次的效果和 4×4 = 16 次几乎一样，3 次肉眼看不出和 4 次的区别。1 为不做（只取一次）。
// 2026-12-03 在 Electron 里截图比过，定 3：2 倍分辨率整窗在 120Hz 屏上 3 次仍满 120fps，4 次掉到 86～109fps
export const SAMPLES = 3;
// 柔化：弯曲之后整屏再糊 SOFTEN 像素（高斯模糊的标准差）。原先（0.35）是为了抹台阶，实测几乎看不出作用；台阶改由多点取样解决后不再需要，0 为不做
export const SOFTEN = 0;
const MAP_W = 428; // 位移图的分辨率（屏幕的四分之一）
const MAP_H = 241;

// 位移图：R 为横向、G 为纵向取样偏移，0.5（128）为不动；scale 是偏移 ±0.5 对应的像素数（与 jitter 无关，几张图共用）。
// jitter：整张图再加的取样偏移（像素，横纵相同），多点取样时每张错开一点
export function warpMap(warp = WARP, width = MAP_W, height = MAP_H, jitter = 0) {
  const maxX = (SCREEN_W / 2) * warp * 2; // 四角（r² = 2）的横向偏移
  const maxY = (SCREEN_H / 2) * warp * 2;
  const scale = Math.max(1, Math.ceil(Math.max(maxX, maxY) * 2 * 1.05));
  const data = new Uint8ClampedArray(width * height * 4);
  for (let j = 0; j < height; j++) {
    const ny = ((j + 0.5) / height) * 2 - 1;
    for (let i = 0; i < width; i++) {
      const nx = ((i + 0.5) / width) * 2 - 1;
      const r2 = nx * nx + ny * ny;
      const dx = nx * (SCREEN_W / 2) * warp * r2 + jitter;
      const dy = ny * (SCREEN_H / 2) * warp * r2 + jitter;
      const k = (j * width + i) * 4;
      data[k] = Math.round((0.5 + dx / scale) * 255);
      data[k + 1] = Math.round((0.5 + dy / scale) * 255);
      data[k + 2] = 128;
      data[k + 3] = 255;
    }
  }
  return { data, width, height, scale };
}

// 第 i 张（共 n 张）的错开量：把一个像素等分成 n 段，取各段中点，以 0 为中心
export function jitterOf(i, n) {
  return (i + 0.5) / n - 0.5;
}

function mapUrl(warp, jitter = 0) {
  const { data, width, height, scale } = warpMap(warp, MAP_W, MAP_H, jitter);
  const c = document.createElement("canvas");
  c.width = width;
  c.height = height;
  c.getContext("2d").putImageData(new ImageData(data, width, height), 0, 0);
  return { url: c.toDataURL(), scale };
}

// 每次取样一张位移图（maps[i].url），按 scale 取样 maps.length 次再平均（逐张累进：前 i 张的平均 × i/(i+1) + 第 i+1 张 × 1/(i+1)）。
// 色散时三个通道各按自己的强度这样取一遍，再用“滤色”叠回一张（画面本身不透明，三张各只留一个通道，滤色就是拼起来）
function filterMarkup(maps, scale, chroma, soften) {
  const keep = (r, g, b) => `${r} 0 0 0 0  0 ${g} 0 0 0  0 0 ${b} 0 0  0 0 0 1 0`;
  const box = `x="0" y="0" width="${SCREEN_W}" height="${SCREEN_H}"`;
  const images = maps.map((url, i) => `<feImage href="${url}" result="map${i}" ${box} preserveAspectRatio="none"/>`).join("\n      ");
  const shift = (name, s) => {
    const one = (i) => `<feDisplacementMap in="SourceGraphic" in2="map${i}" scale="${s.toFixed(2)}" xChannelSelector="R" yChannelSelector="G" result="${name}${i}"/>`;
    let out = one(0);
    let prev = `${name}0`;
    for (let i = 1; i < maps.length; i++) {
      const res = i === maps.length - 1 ? name : `${name}a${i}`;
      out += one(i) + `<feComposite in="${prev}" in2="${name}${i}" operator="arithmetic" k1="0" k2="${(i / (i + 1)).toFixed(4)}" k3="${(1 / (i + 1)).toFixed(4)}" k4="0" result="${res}"/>`;
      prev = res;
    }
    if (maps.length === 1) out = out.replace(`result="${name}0"`, `result="${name}"`);
    return out;
  };
  const blur = soften > 0 ? `<feGaussianBlur stdDeviation="${soften}"/>` : "";
  const head = `<filter id="crt-warp" filterUnits="userSpaceOnUse" primitiveUnits="userSpaceOnUse" ${box} color-interpolation-filters="sRGB">
      ${images}`;
  if (!chroma) {
    return `${head}
      ${shift("out", scale)}
      ${blur}
    </filter>`;
  }
  return `${head}
      ${shift("wr", scale * (1 + chroma))}
      ${shift("wg", scale)}
      ${shift("wb", scale * (1 - chroma))}
      <feColorMatrix in="wr" type="matrix" values="${keep(1, 0, 0)}" result="r"/>
      <feColorMatrix in="wg" type="matrix" values="${keep(0, 1, 0)}" result="g"/>
      <feColorMatrix in="wb" type="matrix" values="${keep(0, 0, 1)}" result="b"/>
      <feBlend in="r" in2="g" mode="screen" result="rg"/>
      <feBlend in="rg" in2="b" mode="screen"/>
      ${blur}
    </filter>`;
}

let host = null;

// 换强度：重画位移图、重建滤镜（质感台调参时用；正式版只在开机时按 WARP、CHROMA 建一次）
export function setWarp(warp = WARP, chroma = CHROMA, soften = SOFTEN, samples = SAMPLES) {
  if (!host) return;
  const n = Math.max(1, Math.round(samples));
  const made = Array.from({ length: n }, (_, i) => mapUrl(warp, n > 1 ? jitterOf(i, n) : 0));
  host.innerHTML = filterMarkup(made.map((m) => m.url), made[0].scale, chroma, soften);
}

// 开机时调用一次：放好滤镜，给屏幕加 .warp（crt.css 里按它挂滤镜）
export function installWarp(screenEl = document.querySelector(".screen")) {
  if (!screenEl || host) return;
  host = document.createElementNS(SVG_NS, "svg");
  host.setAttribute("width", "0");
  host.setAttribute("height", "0");
  host.setAttribute("aria-hidden", "true");
  host.style.position = "absolute";
  document.body.appendChild(host);
  setWarp();
  screenEl.classList.add("warp");
}
