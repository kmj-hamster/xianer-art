// Six skies, deep night to dawn; skyFor picks one for the investigation stage.
// Colours are sRGB. The same window light illuminates the wall, keys and lamp.
const night = [
  //       sky        fog        snow       window    side   fill   ceiling  street  flakes  wind
  ["深夜", "#060b13", "#1d2c39", "#182633", "#8ca3ae", .39,   .09,    500,    .83,    570,   .24],
  ["夜雪", "#03060b", "#101925", "#0d1620", "#8198a3", .078,  .027,   105,    .48,    970,   .36],
  ["风雪", "#020406", "#090f17", "#070c12", "#758a92", .027,  .012,    35,    .24,   1600,   .56],
  ["暗夜", "#010102", "#020305", "#020304", "#758799", .002,  .001,     0,    0,     2070,   .62],
  // The overhead stays off. Only the snow outside returns light to the room.
  ["将晓", "#081329", "#1e3353", "#192e4e", "#708da0", .43,   .080,     0,    0,      630,   .38],
  ["破晓", "#102445", "#385684", "#304d79", "#839fb4", .96,   .165,     0,    0,      230,   .17],
];

// The sky for an investigation stage (tier 0–5 in core/config.js): stages
// 4 and 5 share the dark night, stage 6 is first light, and dawn breaks once
// the closing report is filed and its memories have played.
const STAGE_SKY = [0, 1, 2, 3, 3, 4];
export const skyFor = (tier, closed = false) => closed ? night.length - 1 : STAGE_SKY[tier] ?? 0;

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
  const a = night[tier] ?? night[0], b = night[tier+1] ?? a;
  const mix = (x,y) => x + (y-x)*t;
  const [name, zenith, mist, snow, light, intensity, fill, ceiling, lamp, count, wind] = a.map((value,i)=>{
    if (!i || !t) return value;
    if (typeof value === "number") return mix(value,b[i]);
    return "#" + [1,3,5].map(j=>{
      const channel = color => parseInt(color.slice(j,j+2),16);
      return Math.round(mix(channel(value),channel(b[i]))).toString(16).padStart(2,"0");
    }).join("");
  });
  const flakes = Math.round(count);
  // Frost catches the sky before enough light reaches the desk.
  const dawn = tier < 3 ? 0 : Math.min(1, (tier + t - 3) * .5);
  return { name, zenith, mist, snow, light, intensity, fill, ceiling, lamp, flakes, wind, dawn };
}
