// 正常开机和停电重启共用硬件自检，从硬盘引导后再分流。
// lead：换成自检画面后，第一行字出来前空一下；dot：行尾的点一个一个出的间隔；tick：数字往上数时每隔多久刷新一次（毫秒）
export const BOOT = { lead: 200, dot: 250, tick: 40 };

// 开机自检：仿 2000 年前后的终端。逐行出：
// text 先出；count 时接着从 0 数到 count（unit 为单位，数完再接 end），用时 ms；dots 时行尾逐个出几个点，再接 then；
// after 为这一行出完后停多久。整段约 7 秒（见 bootMs）
const POST = [
  { text: "TS-2000 System BIOS    Rev. 2.04", after: 400 },
  { text: "Memory Test: ", count: 65536, increment: 1024, unit: "K", end: " OK", ms: 800, after: 200 },
  { text: "Primary Master: IDE Hard Disk", after: 500 },
  { text: "Booting from C:", after: 450 },
  { text: "", after: 150 },
];

export const BOOT_SCRIPT = [
  ...POST,
  { text: "Loading system files: ", count: 100, unit: "%", end: "", ms: 1200, after: 250 },
  { text: "Initializing audio", dots: 3, then: " OK", after: 250 },
  { text: "Starting TS-2000", dots: 3, then: "", after: 600 },
  { text: "System ready.", after: 550 },
];

export const RECOVERY_SCRIPT = [
  ...POST,
  { text: "WARNING: System was not shut down properly.", after: 550 },
  { text: "Checking file system on drive C", dots: 3, then: " OK", after: 250 },
  { text: "Verifying case data: ", count: 100, unit: "%", end: " OK", ms: 1200, after: 250 },
  { text: "Restoring last session", dots: 3, then: " OK", after: 600 },
];

// 自检画面从出现到开始淡出的时长
export const bootMs = (script = BOOT_SCRIPT) => BOOT.lead + script.reduce((a, x) => a + (x.ms || 0) + (x.dots || 0) * BOOT.dot + x.after, 0);

// 开机实录的绝对时间（毫秒）。指定倍速时保留原有的 420 ms 收尾。
export const BOOT_AUDIO = { duration: 8523, light: 500, focus: 1500, fade: 7100 };
export const bootOffset = speed => speed ? Math.max(0, BOOT_AUDIO.duration - (bootMs() + 420) / speed) : 0;
export const bootSpeed = (start, script) => bootMs(script) / Math.max(1, BOOT_AUDIO.fade - start);
