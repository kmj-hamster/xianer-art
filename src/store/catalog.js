import "./store-nav.js";
import { capsuleURL } from "./capsules.js";
import shot from "./media/shot3.jpg";

// 顺序对应 catalog.webp 的 3×5 格和 catalog-scenes.webp 的 4×4 格。
const games = [
  ["Northwake", "侦探 悬疑 探索", "2027-01-16", "在失踪船员留下的航海日志里，寻找灯塔熄灭的原因。"],
  ["纸月", "动作 武侠 剧情丰富", "2026-12-12", "一把纸剑，一条穿过江南的复仇之路。", 68, 25],
  ["Last Shift", "模拟 侦探 悬疑", "2027-02-02", "午夜的最后一班出租车上，每一位乘客都指向同一个地址。"],
  ["落日来信", "剧情丰富 视觉小说 解谜", "2027-01-23", "在小镇的末班列车停运之前，替陌生人送完七封信。"],
  ["Deep Static", "冒险 探索 生存", "2026-11-09", "沿着深海的无线电杂音，潜入一艘本不该存在的沉船。", 58, 40],
  ["Wickwood", "休闲 模拟 探索", "2027-03-12", "在蘑菇林里开一间魔药铺，照顾来访的小动物。"],
  ["夜行档案", "侦探 推理 解谜", "2026-12-08", "对照相片与口供，从档案室里找出消失的第九个人。", 38, 10],
  ["Frostline", "冒险 生存 探索", "2027-01-08", "暴雪将至，在冰川深处找到失联的队友。"],
  ["Moth Motel", "悬疑 推理 探索", "2027-03-25", "调查公路尽头的汽车旅馆，拼出旅客们最后的行程。"],
  ["Brassfall", "解谜 冒险 独立", "2026-12-04", "成为最后一台修理机器人，重启沉睡的机械城。", 76],
  ["潮声", "视觉小说 剧情丰富 休闲", "2027-02-18", "回到海岛上的旧家，收集一段被潮水带走的记忆。"],
  ["Void Run", "竞速 动作 科幻", "2026-11-21", "穿越霓虹高架，在城市上空刷新圈速。", 98, 50],
  ["Little Vale", "模拟 休闲 像素图形", "2026-12-15", "和邻居们一起重建农场，迎接山谷里的第一个丰收节。", 48, 20],
  ["雾山客栈", "悬疑 解谜 推理", "2027-04-01", "客栈里只剩九个人，账簿上却记着十个名字。"],
  ["Hush", "恐怖 悬疑 独立", "2027-02-12", "屏息穿过寂静的走廊，每一次脚步声都会改变房间。"],
  ["仙儿：冬至悬案", "推理 侦探 解谜 剧情丰富 悬疑 像素图形", "2027-01", "1999 年，东北县城。操作复古终端，查询窃听记录，查明冬至雪夜十四人的死因。", null, 0, true],
].map(([name, tags, date, text, price, discount = 0, art], id) => ({
  id, name, tags: tags.split(" "), date, text, price, discount, art,
  label: art ? "2027 年第一季度" : date.replace(/-(\d+)-(\d+)/, " 年 $1 月 $2 日"),
  cost: price ? Math.round(price * (100 - discount)) / 100 : Infinity,
}));

const $ = id => document.getElementById(id);
const list = $("games");
const preview = $("preview");
let blind = false, grid = false;
let order = [0, 1, 8, 6, 15, 3, 4, 7, 2, 13, 12, 10, 14, 9, 11, 5].map(i => games[i]);

// 留出图集接缝，缩小到 120×45 也不会带出邻图的像素。
function cover(game) {
  if (game.art) return `<img class="capsule" data-capsule="small" src="${capsuleURL("small")}" alt="">`;
  const x = 5 + (game.id % 3) * 525;
  const y = [6, 209, 409, 607, 803][Math.floor(game.id / 3)];
  return `<span class="capsule sheet" style="background-position:${100*x/(1576-515)}% ${100*y/(998-194)}%"></span>`;
}

function priceOf(g) {
  if (!g.price) return '<span class="soon">即将推出</span>';
  const deal = g.discount ? `<b>-${g.discount}%</b><s>¥ ${g.price.toFixed(2)}</s>` : "";
  return `<span class="price">${deal}<span>¥ ${g.cost.toFixed(2)}</span></span>`;
}

function details(g) {
  const scene = g.art ? `<img src="${shot}" alt="案情沙盘">` :
    `<span class="scene" style="background-position:${g.id % 4 * 100/3}% ${Math.floor(g.id/4) * 100/3}%"></span>`;
  return `<h2>${g.name}</h2>
    <div class="release">发行日期　${g.label}</div>
    <div class="keywords">${g.tags.map(t => `<span>${t}</span>`).join("")}</div>
    ${g.art ? `<img data-capsule="header" src="${capsuleURL("header")}" alt="">` : cover(g)}
    ${scene}<p>${g.text}</p>`;
}

function select(row) {
  if (!preview || blind || grid || !row || row.classList.contains("active")) return;
  list.querySelector(".active")?.classList.remove("active");
  row.classList.add("active");
  preview.innerHTML = details(games[row.dataset.id]);
}

function render() {
  const shown = order.filter(matches);
  if (!preview) {
    const q = $("query").value.trim();
    $("search-title").textContent = q ? `“${q}”的搜索结果` : "所有产品";
    $("count").textContent = `找到 ${shown.length} 个匹配的结果。`;
    const sort = {
      name: (a,b) => a.name.localeCompare(b.name, "zh-CN"),
      cheap: (a,b) => a.cost - b.cost,
      date: (a,b) => b.date.localeCompare(a.date),
    }[$("sort").value];
    if (sort) shown.sort(sort);
  }
  list.innerHTML = shown.map((g,i) => {
    const title = `<span class="title">${g.name}</span>`;
    const meta = `<span class="platform" aria-label="Windows"></span>`;
    const date = `<span class="date">${g.label}</span>`;
    const review = g.price ? '<span class="reviews" title="好评">＋</span>' : "<span></span>";
    const info = preview
      ? `<span class="summary">${title}${meta}<span class="genres">${g.tags.join("，")}</span></span>${g.price ? priceOf(g) : date}`
      : `<span class="summary">${title}${meta}</span>${date}${review}${priceOf(g)}`;
    const label = blind ? `商品 ${i+1}` : g.name;
    const tag = g.art ? 'a' : 'button';
    return `<${tag} class="game" data-id="${g.id}" aria-label="${label}" ${g.art ? 'href="./store.html"' : ""}>
      ${cover(g)}${grid ? "" : info}</${tag}>`;
  }).join("") || '<p class="empty">没有匹配的结果，请尝试其他关键词或清除筛选条件。</p>';
  if (preview) {
    preview.hidden = grid || blind;
    select(list.firstElementChild);
  }
}

function matches(game) {
  if (preview) {
    switch ($("charts").querySelector('[aria-pressed="true"]').dataset.chart) {
      case "upcoming": return !game.price;
      case "sale": return game.discount > 0;
      default: return !!game.price;
    }
  }
  const q = $("query").value.trim().toLowerCase();
  const tags = [...$("genres").querySelectorAll(":checked")].map(el => el.value);
  return [game.name,...game.tags].some(word => word.toLowerCase().includes(q))
    && tags.every(t => game.tags.includes(t))
    && (!$("soon").checked || !game.price) && (!$("sale").checked || game.discount > 0);
}

list.addEventListener("mouseover", e => select(e.target.closest(".game")));
list.addEventListener("focusin", e => select(e.target.closest(".game")));
list.addEventListener("click", e => {
  const row = e.target.closest("button.game");
  if (!row) return;
  $("info").innerHTML = details(games[row.dataset.id]);
  $("details").showModal();
});

$("blind").onclick = () => {
  blind = !blind;
  $("blind").setAttribute("aria-pressed", blind);
  $("blind").textContent = blind ? "显示名称" : "隐藏名称";
  document.body.classList.toggle("blind", blind);
  render();
};
$("shuffle").onclick = () => {
  if (!preview) $("sort").value = "default";
  for (let i=order.length-1; i>0; i--) {
    const j = Math.floor(Math.random()*(i+1));
    [order[i],order[j]] = [order[j],order[i]];
  }
  render();
};

if (preview) {
  const feature = $("featured");
  function showMain() {
    if (location.hash !== "#featured") return;
    feature.open = true;
    feature.scrollIntoView({ block: "nearest" });
  }
  showMain();
  window.addEventListener("hashchange", showMain);
  $("charts").onclick = e => {
    const chart = e.target.dataset.chart;
    if (!chart) return;
    for (const tab of $("charts").children) tab.setAttribute("aria-pressed", tab.dataset.chart === chart);
    if (chart === "new") order.sort((a,b) => b.date.localeCompare(a.date));
    if (chart === "top") order.sort((a,b) => b.id - a.id);
    render();
  };
  $("grid").onclick = () => {
    grid = !grid;
    $("grid").textContent = grid ? "列表视图" : "网格视图";
    $("grid").setAttribute("aria-pressed", grid);
    $("dimensions").textContent = grid ? "小胶囊 231 × 87" : "小胶囊 184 × 69";
    list.classList.toggle("grid", grid);
    render();
  };
} else {
  const tags = ["推理","侦探","解谜","悬疑","剧情丰富","冒险","探索","模拟","休闲","像素图形","视觉小说","动作"];
  $("genres").innerHTML = tags.map(t => `<label><input type="checkbox" value="${t}">${t}<small>${games.filter(g => g.tags.includes(t)).length}</small></label>`).join("");
  $("query").value = new URLSearchParams(location.search).get("q") ?? "";
  $("query").oninput = $("sort").onchange = render;
  document.querySelector(".filters").onchange = e => {
    if (e.target.id === "soon" && e.target.checked) $("sale").checked = false;
    if (e.target.id === "sale" && e.target.checked) $("soon").checked = false;
    render();
  };
  $("clear").onclick = () => {
    document.querySelectorAll(".filters input").forEach(el => el.checked = false);
    $("query").value = "";
    $("sort").value = "default";
    render();
  };
}
render();
