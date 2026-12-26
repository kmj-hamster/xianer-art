// 屏幕上的动态颗粒（.crt-grain）：开机时生成一张 256×256 的噪点图。
// 灰度平方后多数偏暗、少数亮点，带一点暖色；动画只挪位置（见 crt.css 的 crt-grain），不重画。
export function grainDataUrl(random = Math.random) {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const ctx = c.getContext("2d");
  const img = ctx.createImageData(256, 256);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = random() ** 2 * 255;
    img.data[i] = v;
    img.data[i + 1] = v * 0.86;
    img.data[i + 2] = v * 0.8;
    img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return c.toDataURL();
}

export function installGrain(root = document) {
  // 曲面画面和玻璃余边共用同一张颗粒图。
  const tiles = root.querySelectorAll(".crt-grain > i");
  if (!tiles.length) return;
  const image = `url(${grainDataUrl()})`;
  for (const tile of tiles) tile.style.backgroundImage = image;
}
