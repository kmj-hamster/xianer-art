import { defineConfig } from "vite";

// 三个页面：首页（CRT 壳子 + 质感台）、Steam 素材、CG 联播
export default defineConfig({
  base: "./",
  build: {
    target: "es2022", // 页面脚本用了顶层 await（等字体载入）
    assetsInlineLimit: 0,
    rollupOptions: { input: ["index.html", "steam.html", "cg.html"] },
  },
});
