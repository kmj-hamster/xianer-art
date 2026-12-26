// Six skies, deep night to dawn; skyFor picks one for the investigation stage.
// Colours are sRGB. The same window light illuminates the wall, keys and lamp.
const night = [
  //       sky        fog        snow       window    side   fill   ceiling  street  flakes  wind  visibility  fall speed (default 1)
  ["深夜", "#060b13", "#1d2c39", "#182633", "#8ca3ae", .39,   .09,    500,    .83,    570,   .24,  1],
  ["夜雪", "#03060b", "#101925", "#0d1620", "#8198a3", .078,  .027,   135,    .48,    600,   .36,  .58],
  ["风雪", "#030509", "#0d1420", "#0a111a", "#7b919b", .048,  .019,    86,    .34,   1200,   .56,  .40],
  ["暗夜", "#020305", "#080d14", "#060a10", "#758799", .010,  .003,     0,    0,     1800,   .62,  .49,  1.265],
  // The overhead stays off. Only the snow outside returns light to the room.
  ["将晓", "#081329", "#1e3353", "#192e4e", "#708da0", .43,   .080,     0,    0,      630,   .38,  1],
  ["破晓", "#102445", "#385684", "#304d79", "#839fb4", .96,   .165,     0,    0,      230,   .17,  1],
].map(([name, zenith, mist, snow, light, intensity, fill, ceiling, lamp, flakes, wind, snowVisibility, fallSpeed = 1], i) => ({
  name, zenith, mist, snow, light, intensity, fill, ceiling, lamp, flakes, wind, snowVisibility, fallSpeed,
  dawn: Math.max(0, (i - 3) * .5),
}));

// Deep night remains available for previews. Stages 2–3 share the storm,
// and stages 5–6 hold first light until the memories have played.
const STAGE_SKY = [1, 2, 2, 3, 4, 4];
export const skyFor = (tier, closed = false) => closed ? night.length - 1 : STAGE_SKY[tier] ?? STAGE_SKY[0];

// Only the flakes advance in steps. Sample absolute time so a missed
// frame doesn't slow the wind or shift the phase of the next gust.
const SNOW_FPS = 10;
const SNOW_PACE = .5;
export const snowTimeAt = seconds => Math.floor(seconds * SNOW_FPS) / SNOW_FPS * SNOW_PACE;

export function weatherFor(progress) {
  const tier = Math.floor(progress);
  // Keep a real stretch of darkness at T22–T26, even if the player has
  // already read extra tapes when unlocking this tier. Dawn starts late.
  const t = tier === 3 ? Math.max(0, (progress - 3.5) * 2) ** 4 : progress - tier;
  const a = night[tier] ?? night[0];
  return blendWeather(a, night[tier+1] ?? a, t);
}

// A timed fade starts at the last rendered sky. It need not start on a
// preset, and it must not inherit the investigation's delay before dawn.
export function blendWeather(a, b, t) {
  if (t <= 0) return a;
  if (t >= 1) return b;
  const mix = (x,y) => x + (y-x)*t;
  const sky = { ...a };
  for (const key of Object.keys(a)) {
    if (key === "name") continue;
    if (typeof a[key] === "number") sky[key] = mix(a[key],b[key]);
    else sky[key] = "#" + [1,3,5].map(j=>{
      const channel = color => parseInt(color.slice(j,j+2),16);
      return Math.round(mix(channel(a[key]),channel(b[key]))).toString(16).padStart(2,"0");
    }).join("");
  }
  sky.flakes = Math.round(sky.flakes);
  return sky;
}

// Intermediate skies interpolate between stages, so one buffer covers every snowfall.
export const MAX_FLAKES = Math.max(...night.map(sky => sky.flakes));
