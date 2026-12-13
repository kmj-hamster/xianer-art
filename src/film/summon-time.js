// 开场请神的鼓在时间上的样子（照 tools/gen-opening-drums.mjs 生成鼓时用的数）：拍点、请神那段每一下单击落在哪。
// 声音（src/audio/opening-drums.js）和画面（scenes/summon.js）都按这里对拍。

export const BEAT = 0.5653; // 一拍：鼓点1的拍长
export const LOOP_AT = 3; // 起调开始后这一刻，鼓点1循环从头起播（起调是 3 秒纯摇铃，铃按循环的拍子摇，鼓从这里直接接上，不淡入）

// 拍点：循环开头起每拍一个；返回不早于 time 的第一个拍点
export function beatAtOrAfter(time) {
  return LOOP_AT + Math.max(0, Math.ceil((time - LOOP_AT - 1e-6) / BEAT)) * BEAT;
}

// 不晚于 time 的最近一个拍点；循环还没开始时为 null
export function beatAtOrBefore(time) {
  if (time < LOOP_AT) return null;
  return LOOP_AT + Math.floor((time - LOOP_AT + 1e-6) / BEAT) * BEAT;
}

// 请神那一段（从这段开头算，秒）：每半句落在一下重击上，重击之间是越催越紧的单击，STOP 戛然停住
export const SUMMON_HEADS = [2 * BEAT, 3.3, 5.15, 6.7, 8.0, 9.1];
export const SUMMON_STOP = 10.1;
const IOI = [[SUMMON_HEADS[0], 0.284], [SUMMON_HEADS[4], 0.15], [SUMMON_STOP, 0.085]];

function ioiAt(t) {
  for (let k = 1; k < IOI.length; k++) {
    const [t0, a] = IOI[k - 1];
    const [t1, b] = IOI[k];
    if (t <= t1) return a * (b / a) ** ((t - t0) / (t1 - t0));
  }
  return IOI[IOI.length - 1][1];
}

// 一段里的单击：间隔照 ioiAt 越来越短，整段正好铺满，下一段开头那一下落在下一个半句上
function segmentHits(a, b) {
  let n = 0;
  for (let t = a; t < b - 1e-6; t += ioiAt(t)) n++;
  const raw = [];
  for (let k = 0, t = a; k < n; k++, t += ioiAt(t)) raw.push(t);
  const scale = (b - a) / (raw.length > 1 ? raw[raw.length - 1] + ioiAt(raw[raw.length - 1]) - a : b - a);
  return raw.map((t) => a + (t - a) * scale);
}

// 请神那段从第一句到戛然停住的每一下：{ t, head }，head 为半句落下的那一下重击
export const SUMMON_HITS = (() => {
  const bounds = [...SUMMON_HEADS, SUMMON_STOP];
  const hits = [];
  for (let s = 0; s < SUMMON_HEADS.length; s++) {
    segmentHits(bounds[s], bounds[s + 1]).forEach((t, j) => hits.push({ t, head: j === 0 }));
  }
  hits.push({ t: SUMMON_STOP, head: true });
  return hits;
})();

// hits 里不晚于 t 的最后一下；没有时为 null
export function lastHit(hits, t) {
  let found = null;
  for (const h of hits) {
    if (h.t > t) break;
    found = h;
  }
  return found;
}
