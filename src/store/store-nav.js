import { mountCapsules } from "./capsules.js";
import "./workbench.css";

const views = [
  ["store", "商品详情"],
  ["steam1", "搜索结果"],
  ["steam2", "热门即将推出"],
];
const path = location.pathname.split("/").pop().replace(/\.html$/, "");
const links = views.map(([page, label]) =>
  `<a href="./${page}.html" ${path === page ? 'aria-current="page"' : ""}>${label}</a>`
).join("");

document.getElementById("store-header").innerHTML = `
  <div class="art-tools">
    <div class="art-bar">
      <a href="./index.html">← 工作台</a>
      <strong>Steam 商店预览</strong>
      <nav aria-label="切换模拟页面">${links}</nav>
      <button id="art-toggle" aria-controls="art-panel" aria-expanded="false">上传胶囊图 <span id="art-count"></span></button>
    </div>
    <section id="art-panel" aria-label="胶囊图管理" hidden></section>
  </div>
  <div class="global">
    <div class="global-in">
      <a class="logo" href="./steam2.html">商店页<span>预览</span></a>
      <nav class="global-nav"><a class="on" href="./steam2.html">商店</a><span>社区</span><span>关于</span><span>客服</span></nav>
      <div class="global-right"><span class="install">安装客户端</span><span>登录</span> | <span>语言</span></div>
    </div>
  </div>`;

document.querySelector(".store-nav").innerHTML = `
  <a href="./steam2.html">您的商店</a><a href="./steam2.html">新鲜推荐</a><a href="./steam1.html">类别</a>
  <span>点数商店</span><span>新闻</span><span>实验室</span>
  <form class="search" action="./steam1.html" role="search">
    <input type="search" name="q" placeholder="搜索" aria-label="搜索游戏">
    <button aria-label="搜索"></button>
  </form>`;

mountCapsules();
