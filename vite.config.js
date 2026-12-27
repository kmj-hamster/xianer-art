import { defineConfig } from "vite";

// 首页、Steam 素材、CG 联播、3D 分析室、四人 CRT 胶囊图
export default defineConfig({
  base: "./",
  build: {
    target: "es2022", // 页面脚本用了顶层 await（等字体载入）
    assetsInlineLimit: 0,
    rollupOptions: { input: ["index.html", "backup.html", "steam.html", "cg.html", "cg-convert.html", "title.html", "room.html", "capsule.html", "desk-capsule.html", "avatar.html", "shrine-capsule.html", "store.html", "steam1.html", "steam2.html"] },
  },
});
