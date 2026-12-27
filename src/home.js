// 首页：游戏的 CRT 显示器壳子，里面是入口菜单；左下角是质感台。
// 屏幕里的字、线都用游戏的设计 token（src/styles/tokens.css），看到的质感就是游戏里的质感。
import { mountShell } from "./shell/shell.js";
import "./home.css";

const { content } = mountShell({ texturePanel: true });
content.innerHTML = `
  <div class="home">
    <div class="home-title">仙儿</div>
    <div class="home-sub">SOLSTICE '99</div>
    <div class="home-rule"></div>
    <nav class="home-menu">
      <a href="./title.html">&gt; 黑底封面</a>
      <a href="./room.html">&gt; 3D 分析室</a>
      <a href="./desk-capsule.html">&gt; 3D 桌面胶囊图</a>
      <a href="./shrine-capsule.html">&gt; 雪野小庙胶囊图</a>
      <a href="./capsule.html">&gt; CRT 胶囊图</a>
      <a href="./steam.html">&gt; Steam 宣传图</a>
      <a href="./store.html#upload">&gt; Steam 商店预览</a>
      <a href="./avatar.html">&gt; 头像编辑</a>
      <a href="./cg.html">&gt; CG 联播</a>
      <a href="./cg-convert.html">&gt; 图片转 CG 风格</a>
      <a href="./backup.html">&gt; 方案与图片备份</a>
    </nav>
    <div class="home-note">左下角“质感台”：叠加试验中的画面效果（设置在 CG 联播页也生效）</div>
  </div>`;
