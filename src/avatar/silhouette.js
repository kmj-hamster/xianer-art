// The transparent line art often ends at the sides of the image. Treat those
// edges as part of the outline, rather than expecting two strokes on every row.
export function silhouetteFromAlpha(rgba, width, height, { rowFill = true, backgroundSeeds = [], radius = 2 } = {}) {
  const count = width * height;
  const ink = new Uint8Array(count);
  for (let i = 0; i < count; i++) ink[i] = rgba[i * 4 + 3] >= 32 ? 1 : 0;

  // Bridge small antialiased gaps before finding the background. The expansion
  // is deliberately small so that it does not join separate nearby shapes.
  const barrier = new Uint8Array(count);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    if (!ink[y * width + x]) continue;
    for (let dy = -radius; dy <= radius; dy++) for (let dx = -radius; dx <= radius; dx++) {
      if (dx * dx + dy * dy > radius * radius) continue;
      const xx = x + dx, yy = y + dy;
      if (xx >= 0 && xx < width && yy >= 0 && yy < height) barrier[yy * width + xx] = 1;
    }
  }

  // The background is connected to the top of the image. In particular, do
  // not seed the bottom or side edges: they can lie inside a cropped torso.
  const outside = new Uint8Array(count), queue = new Int32Array(count);
  let head = 0, tail = 0;
  const add = i => { if (!barrier[i] && !outside[i]) { outside[i] = 1; queue[tail++] = i; } };
  for (let x = 0; x < width; x++) add(x);
  for (const [x, y] of backgroundSeeds) {
    const px = Math.max(0, Math.min(width - 1, Math.floor(x * width)));
    const py = Math.max(0, Math.min(height - 1, Math.floor(y * height)));
    add(py * width + px);
  }
  while (head < tail) {
    const i = queue[head++], x = i % width, y = (i / width) | 0;
    if (x) add(i - 1);
    if (x + 1 < width) add(i + 1);
    if (y) add(i - width);
    if (y + 1 < height) add(i + width);
  }

  const result = new Uint8ClampedArray(count * 4);
  for (let y = 0; y < height; y++) {
    // Retain the original row fill as a fallback for open or disconnected art.
    let left = width, right = -1;
    for (let x = 0; x < width; x++) if (ink[y * width + x]) { left = Math.min(left, x); right = x; }
    for (let x = 0; x < width; x++) {
      const i = y * width + x, p = i * 4;
      result[p] = result[p + 1] = result[p + 2] = 255;
      result[p + 3] = !outside[i] || (rowFill && x >= left && x <= right) ? 255 : 0;
    }
  }
  return result;
}
