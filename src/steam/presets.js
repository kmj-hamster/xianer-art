// Steam 素材的尺寸清单（Steamworks 商店页、库的要求）。
// force：这一尺寸必须遵守的设置，盖在面板设置之上（比如库大横幅不能有字、库 Logo 必须透明底）。
// safe：要显示的安全区 [宽, 高]（居中），只是参考线，不进导出图。
export const PRESETS = [
  { group: "商店页（必须）", id: "header", label: "Header Capsule 页头胶囊图", w: 920, h: 430,
    note: "商店页顶部、“为你推荐”、特惠位。图上只能有游戏名。" },
  { id: "small", label: "Small Capsule 小胶囊图", w: 462, h: 174,
    note: "搜索和列表里的小图。Logo 要几乎占满，缩小后还要看得清。", text: { titleH: 0.62, maxW: 0.9 } },
  { id: "main", label: "Main Capsule 主胶囊图", w: 1232, h: 706,
    note: "首页大轮播。主视觉加 Logo。" },
  { id: "vertical", label: "Vertical Capsule 竖版胶囊图", w: 748, h: 896,
    note: "季节特卖期间首页用。" },
  { id: "background", label: "Page Background 页面背景", w: 1438, h: 810,
    note: "可选。画面要低调、偏暗。不传的话会用最后一张截图生成。" },
  { group: "库（必须）", id: "lib-capsule", label: "Library Capsule 库竖版封面", w: 600, h: 900,
    note: "必须有 Logo，可以加副标题，别的字都不行。" },
  { id: "lib-header", label: "Library Header 库横版头图", w: 920, h: 430,
    note: "不传就用商店的 Header Capsule。" },
  { id: "lib-hero", label: "Library Hero 库大横幅", w: 3840, h: 1240,
    note: "不能有任何文字。人脸等关键内容放在中间 860×380 的安全区里。", safe: [860, 380], force: { showText: false } },
  { id: "lib-logo", label: "Library Logo 库 Logo", w: 1280, h: 720,
    note: "透明底，只放游戏 Logo。", force: { bg: "transparent", border: "none" }, text: { titleH: 0.5, maxW: 0.9 } },
  { id: "icon", label: "Shortcut Icon 快捷方式图标", w: 256, h: 256,
    note: "桌面快捷方式用（也可以 512×512）。App Icon（184×184）会从它自动生成。", text: { titleH: 0.5, maxW: 0.86 } },
  { id: "icon-512", label: "Shortcut Icon 512", w: 512, h: 512,
    note: "快捷方式图标的大尺寸版本。", text: { titleH: 0.5, maxW: 0.86 } },
];
