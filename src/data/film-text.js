// 开场、回忆、结局演出的字幕与标题画面文字。场景文件按这里的拍子播放；tools/export-texts.mjs 也从这里导出。
// 每一拍：text 一行字；clear 消去旧字；tween 背景参数渐变；auto 秒后自动推进；lock 连点也跳不过；cue 音效。

// 开场第一段：请神（黑屏 → 一支蜡烛 → 供桌）。鼓见 src/audio/opening-drums.js。
// beat: 秒   不等点击：上一拍进入后至少过这么多秒，落在鼓的下一个拍点上（第一拍从起调开始算起）
// at: 秒     请神那一段鼓放到这一刻进入（自动段，点击一律不理）
// 场景自己读的几项：candle 点亮第几支边上的蜡烛（从左到右），flare 火苗蹿高、抖得最急，still 鼓停、火苗定住，
// red 红光第几档（1 拿 / 2 命 / 3 填），black 黑屏
// 一行的上下半句：点击出上半句，下半句隔一会儿自己落在拍点上（上半句进入后至少 1.5 秒的第一个拍点，实际隔 1.5～2.1 秒）；下半句出全才接受下一次点击
export const SUMMON_HALF_GAP = 1.5;
export const SUMMON_BLACK_HOLD = 3; // 黑屏后停这么久，自己淡入下一段
export const SUMMON_SCRIPT = [
  // 前 3.5 秒黑屏不出字（前 3 秒只有摇铃），之后的第一个拍点出第一句（约 3.57 秒，鼓进来后的第二拍）
  { text: "日落西山黑了天，", beat: 3.5 },
  { text: "家家户户把门关。", inline: "tight", beat: SUMMON_HALF_GAP },
  { text: "鸟奔山林有去处，" },
  // 下半句一出，画面正中同时亮起一支蜡烛
  { text: "虎要归山得安然。", inline: "tight", beat: SUMMON_HALF_GAP, tween: { candle: [1, 1.2] } },
  // 点击：前两行先消去，屏幕空了再出新的一行
  { clear: true },
  { text: "左手拿起文王鼓，", auto: 0.2 },
  { text: "右手拿起武王鞭。", inline: "tight", beat: SUMMON_HALF_GAP },
  // 点击：烛光变亮照出供桌（起手快、收尾慢，连点跳不过），同时出上半句
  { text: "鞭要一打鼓就响，", tween: { light: [1, 2.4, "now"] }, lock: true },
  { text: "鼓要一响请神仙。", inline: "tight", beat: SUMMON_HALF_GAP },
  // 点击：字消去，在鼓的下一拍上进请神，之后全自动
  { clear: true, cue: "summon" },
  { text: "一请胡家断生死，", at: 1.131, textIn: 0.5 },
  { text: "二请常蟒闹人间。", inline: "tight", at: 3.3, textIn: 0.5, candle: 1 },
  { text: "三请黄家开山道，", at: 5.15, textIn: 0.5, candle: 2 },
  { text: "四请烟魂下九泉。", inline: "tight", at: 6.7, textIn: 0.5, candle: 3 },
  { text: "神兵难除心中恶，", at: 8, textIn: 0.4, candle: 4 },
  { text: "欠下血债", inline: "tight", at: 9.1, textIn: 0.25, flare: true },
  // 鼓停后空一拍出“拿”
  { at: 10.1, still: true },
  { text: "拿", inline: "tight", at: 10.665, textIn: 0.15, red: 1 },
  { text: "命", inline: "tight", at: 11.565, textIn: 0.15, red: 2 },
  { text: "填。", inline: "tight", at: 12.465, textIn: 0.15, red: 3 },
  // 黑屏后自己接院门（summon.js 的 onTurn），不等点击：写 turn，黑屏时不算“等待点击”，光标不出小手
  { at: 13.765, black: true, turn: true },
];

// 开场第二段：院门（不挂灯笼）
export const INTRO_SCRIPT = [
  { text: "1999年12月22日", auto: 1 },
  { text: "方圆县关家大院发生惨案" },
  // 一次点击：旧字消去、背景淡入，走完后自动出下一组的第一行
  { clear: true, tween: { fade: [1, 2.6] } },
  { text: "现场共发现十四具遗体，", auto: 0.2 },
  { text: "以及多段录音。" },
];

// 开场第三段：落雪的村口
export const INSTRUMENT_SCRIPT = [
  { text: "为了调查此案，", auto: 1.2 },
  { text: "市公安局启用了一台机器……" },
];

// 结局：破晓。除了开头第一行和每组的第一行，每行都等玩家点击
export const ENDING_TITLE_WAIT = 2; // 铃声那句点掉后停这么久出标题“仙儿”（天一直不变亮）
export const ENDING_TITLE_HOLD = 2; // 标题出全后停这么久，然后片尾的手风琴响起、天开始变亮、片尾字幕就在这片天上滚起来（不转黑屏）
export const DAWN_SCRIPT = [
  // 纯黑屏
  { text: "录音097", auto: 1 },
  { text: "时间 T34  地点 后院" },
  // 点击：旧字消去、背景淡入（连点也跳不过），之后自动出字
  { clear: true, tween: { fade: [1, 2.4] }, lock: true },
  { text: "[有人放声痛哭。]", auto: 0.2 },
  { clear: true },
  { text: "[酒瓶滚落在地上。]", auto: 0 },
  { text: "[有人倒下了。]" },
  // 镜头上升，天色更暗，连点也跳不过
  { clear: true, tween: { cam: [1, 2.4], sky: [-1, 2.4] }, lock: true },
  // 呼吸声消失时天亮回来一点
  { text: "[呼吸声渐渐消失。]", auto: 0.5, tween: { sky: [-0.5, 2.5] }, lock: true },
  { text: "[只剩下寒风在四周回荡。]" },
  // 点击后字消去，停 4 秒才出铃声这句，连点也跳不过
  { clear: true, tween: { wait: [0, 4] }, lock: true },
  // 铃声：天不变亮（从这起到片名都停在呼吸声那时的夜色里，开滚字幕才慢慢亮，2026-12-06）。字出全就能点
  { text: "[很久之后，传来一阵轻轻的铃铛声。]", auto: 0, cue: "bell" },
  // 点击后字消去，停 2 秒在夜色里出标题“仙儿”（浅色字），出全后再停 2 秒；
  // 之后由主程序起片尾的手风琴（只响一遍）、片尾字幕在这片天上滚起来，片名跟着往上走，天在滚动中慢慢亮到最白
  { clear: true, tween: { wait: [2, ENDING_TITLE_WAIT] }, lock: true },
  { title: { text: "仙儿" }, auto: 0, lock: true },
  { tween: { wait: [1, ENDING_TITLE_HOLD] }, auto: 0, lock: true },
];

// 片尾字幕：在破晓的白天上从下往上滚（片名“仙儿”用破晓最后出的标题，这里的 title 只在测试页单放字幕时用）。role 是一栏的抬头（暗一档的小字），names 是名字；columns 分几列排；logo 在名字下面放老鼠帽图标
// 支持者名单先占位
const SUPPORTERS = Array.from({ length: 36 }, (_, i) => `支持者${String(i + 1).padStart(2, "0")}（占位）`);
export const STAFF_ROLL = [
  { title: "仙儿" },
  { role: "游戏制作", names: ["老鼠帽工作室"] }, // 2026-12-08 挪到最前，只写名字；图标放在最后一栏
  { role: "剧本", names: ["仓鼠"] },
  { role: "手风琴演奏", names: ["张可凡"], note: "曲目《三套车》" }, // note：名字下面再写一行小字（2026-12-08）
  // 用到的字体：界面、录音和演出的像素字体（缝合像素字体），数字和英文的终端字体（VT323），书信的手写体（平方上上谦体，平方造字 × 北半川；2026-12-11 替换 851 手写杂书体），稿纸抬头的宋体（思源宋体）
  { role: "字体", names: ["缝合像素字体　TakWolf", "VT323　Peter Hull", "平方上上谦体　平方造字 × 北半川", "思源宋体　Adobe"], small: true }, // small：名字用小字（36，和抬头一样大；2026-12-08），字体排在支持者前面
  { role: "支持者名单", names: SUPPORTERS, columns: 3 },
  // 最后一栏：没有抬头，老鼠帽图标，下面写“老鼠帽工作室”
  { names: ["老鼠帽工作室"], logo: true },
];

// 尾声的信：片尾字幕停住后点一下转白，白褪成桌上的一张稿纸，信一段一段写出来；落款前、按钮前各停 1.5 秒；最后一张纸上出“收起信件”，点了回封面（封面已换夏日）。
// 日期（右对齐）自己写出来；点一下写称呼（顶格），之后每点一下写一段正文；最后一段带着落款一起写。写不下时下一段换一张新信纸
export const LETTER = [
  { date: "2015年4月8日" },
  { salute: "专家你好：" },
  { text: "我是老刘。都多长时间没联系了，我跟局里打听，才知道你搬南方去了。手机啥的我也整不明白，就给你写封信，也不知道你啥时候能收到。" },
  { text: "前几天清明节，我去给小虎上坟。那天没下雨，天特别蓝。雪一直在化，地上都淌泥浆了。我给小虎那块地擦干净，放上水果点心。刚把酒浇上，旁边过来一个人。" },
  { text: "来了个穿校服的女孩，手里还拿着一束花。她一开口就叫刘大队长，吓我一跳。" },
  { text: "我说我退休了，喊我刘大爷就行。我问她是不是小虎的亲戚，她说不是，但了解人家的事儿，还问我关家大院在哪。我说，干脆开车带你过去吧。" },
  { text: "半个钟头就到了。还是那块地，没盖新房子，草长得挺高。我闻着有人烧香，小庙旁边围了几个人。" },
  { text: "你肯定记得，就是后院那个小庙，不知道谁把它修好了。当时推土机开进来，别的都拆了，结果一到庙前就熄火。换了机器，试了好几天，都不好使，他们不敢再挖了。" },
  { text: "女孩过去跟烧香的人聊天。他们说，这里供了仙儿，治病消灾，睡不好就拜拜，贼灵。有人说是一个仙儿，有人说是一家三口。" },
  { text: "一个老太太说的特有把握，说方圆县之前有个女大仙，救的人太多，自己走得早，就埋在这儿。不是坏人，拜拜能咋的？" },
  { text: "她还说，白天刚上完坟，中午拿完药，回来一走一过，上几根香，求人家保佑保佑。有用没用？就这么着呗，就那么过呗。" },
  { text: "女孩问我，真的假的？我说我不知道。她接着问，老太太哪句话说对了？我说，最后一句话说的挺对，不管发生啥，日子都得过。" },
  { text: "专家，回来之后我就想到你了。你比我年轻，爱刨根问底。当时不管是人还是仙儿，都让你查的明明白白。不像我，年纪一大，各种事儿都记不清。" },
  { text: "专家，这几天湖面都化开了。你在南方肯定暖和，但东北也快入春了。有空记得回来，我请你吃饭。那女孩也说想见你，问你知不知道地宫的事儿。" },
  { text: "回来瞅瞅吧。不用写信，你人在就行。", sign: "老刘" },
];
export const LETTER_BUTTON = "收起信件"; // 只在最后一张纸上出
export const LETTER_HEAD = "方圆县公安局稿纸"; // 稿纸的抬头（褪色的红色宋体）
// 一段里的几行字（日期、称呼、正文、落款，有哪样算哪样）
export const letterLines = (p) => [p.date, p.salute, p.text, p.sign].filter(Boolean);

// 标题画面
export const COVER_TEXT = { title: "仙儿", start: "> 开始游戏" };

// 回忆演出（结案报告归档后播放），一页一组：神帽（三页）、顶棚（两页）、地窖（两页）、棉袄（两页）、除夕、东屋。inline 接在上一行后面，隔一个空格（tight 紧贴）
const BACKSTORY_SHIFT = 2.4; // 灯变红、画面褪色的全程：起手很快，点下去画面立刻有反应，之后慢慢收尾
const BACKSTORY_SETTLE = 1.5; // 走到这里画面已变了约 98%，看着已经停了：此时就出箭头、可以点，剩下的在后台走完
const BACKSTORY_HAT_IN = 5; // 第一页神帽从黑里显出来的秒数（前慢后快）
const BACKSTORY_HAT_HOLD = 2; // 神帽显全后停这么久再出第一行字
const BACKSTORY_HOLD = 2; // 棉袄血字打完、点击之后字再停住的秒数，之后自动换页
// 页尾写 turn: true 的一拍：点击进入后停 wait 秒（点击跳不过），演完自动换页，不用再点
export const BACKSTORY_SCRIPT = {
  // 黑底上神帽慢慢显出来，前慢后快（连点也跳不过，光标是箭头），显全后停 2 秒再出字（这 2 秒里点击直接出字）
  black: [
    { tween: { fade: [1, BACKSTORY_HAT_IN, "in"] }, auto: 0, lock: true },
    { text: "关小仙、孙利文，", auto: BACKSTORY_HAT_HOLD },
    // 点击后停 1 秒（点击不理）再出第二行
    { tween: { wait: [1, 1] }, lock: true },
    { text: "相识于1978年。", auto: 0 },
  ],

  // 神帽还有两页（同一顶神帽，换页时只消去字、背景不重画；一屏最多三行）
  black2: [
    { text: "起初，关小仙在文艺汇演出名。", auto: 1.2 },
    { text: "孙利文擅长手风琴，私下与她合演，" },
    { text: "两人逐渐熟识。" },
  ],

  black3: [
    { text: "关家视其为家丑，使孙利文入狱。", auto: 1.2 },
    { text: "出狱后，二人流浪于方圆县周边，" },
    { text: "出马看事，以维持生计。" },
  ],

  // 顶棚分两页（同一个顶棚，换页时只消去字）
  ceiling: [
    { text: "1992年春天，", auto: 1.2 },
    { text: "二人治愈了病重的李小云，" },
    { text: "但回绝了她的拜师请求。" },
  ],

  ceiling2: [
    { text: "尽管如此，", auto: 1.2 },
    { text: "二人仍对小云定期探望，" },
    { text: "承诺为她筹钱上学。" },
  ],

  // 地窖分三页（同一个雪夜窗户）：前两页不变色
  window: [
    { text: "1994年冬至，关小仙返回家中，", auto: 1.2 },
    { text: "向家人要回部分香火钱，" },
    { text: "供给小云上学。" },
  ],

  window2: [
    { text: "此举激怒了家人，", auto: 1.2 },
    { text: "家人决定为其断香。" },
  ],

  // 第三页只有最后一句（窒息身亡）灯变红、画面变暗：一点击就开始，起手快收尾慢，这几拍不能跳过；1.5 秒出箭头
  window3: [
    { text: "关小仙被灌下烈酒，", auto: 1.2 },
    { text: "捆绑双手，投进地窖，" },
    { text: "最终窒息身亡。", tween: { red: [1, BACKSTORY_SHIFT, "now"], fade: [0.6, BACKSTORY_SHIFT, "now"] }, lock: true, settle: BACKSTORY_SETTLE },
  ],

  coat: [
    { text: "她去世时所穿棉袄，", auto: 1.2 },
    { text: "上有数个用血写的文字，" },
    { text: "小云" },
    { text: "学医多救人", inline: true },
    { text: "别学妈", inline: true },
    // 血字打完出提示三角；点击后字停 2 秒（点击不理），然后自动换页
    { tween: { wait: [1, BACKSTORY_HOLD] }, lock: true, turn: true },
  ],

  // 还是那件棉袄，换一段字
  coat2: [
    { text: "李小云未能等到“师父”归来，", auto: 1.2 },
    { text: "自学帮兵，与人搭伙看事，" },
    { text: "寻找关小仙的行踪。" },
  ],

  // 第三行不分页：一点击背景就开始褪成黑白，起手快收尾慢；1.5 秒出箭头
  gate: [
    { text: "1995年除夕，", auto: 1.2 },
    { text: "孙利文来到关家大院寻找恋人，" },
    { text: "遭关山峰杀害。", tween: { mono: [1, BACKSTORY_SHIFT, "now"] }, lock: true, settle: BACKSTORY_SETTLE },
  ],

  room: [
    { text: "关家人将这两具遗体埋在院内，", auto: 1.2 },
    { text: "直至1999年冬至，" },
    { text: "随后引发了" },
    // 稍停一下，不用点击
    { text: "一系列事件。", inline: "tight", auto: 0.7 },
  ],
};
