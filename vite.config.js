import { defineConfig } from "vite";

// 工作台与三个 Steam 商店模拟页面均可独立打开。
export default defineConfig({
  base: "./",
  build: {
    target: "es2022", // 页面脚本用了顶层 await（等字体载入）
    assetsInlineLimit: 0,
    rollupOptions: { input: ["index.html", "steam.html", "cg.html", "title.html", "room.html", "capsule.html", "desk-capsule.html", "shrine-capsule.html", "store.html", "steam1.html", "steam2.html"] },
  },
});
