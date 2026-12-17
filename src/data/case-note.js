export { LETTER_HEAD } from "./film-text.js";

// 分析室键盘左侧的案情概要。换行对应稿纸横格，被涂掉的字仍写在纸上。
export const CASE_NOTE = {
  title: "关家大院案情概要",
  paragraphs: [
    "12月23日，我队在方圆县关家大院现场共发现14具遗体：\n主屋5具、仓房5具、前院2具、后院2具。",
    "下屋窗户有疑似血迹，但屋内并未发现遗体。",
    "另外，东屋有跳大神出马仪式的残留物品，后院一具遗体\n上发现了萨满帽和腰铃。",
  ],
  crossed: "跳大神",
  sign: "刘军",
  date: "1999.12.24",
};
export const caseNoteText = [CASE_NOTE.title, ...CASE_NOTE.paragraphs, CASE_NOTE.sign, CASE_NOTE.date].join("\n");
