#!/bin/bash
# 仙儿美术工作台：双击启动（macOS）。第一次运行会先安装依赖，之后自动打开浏览器；关掉这个终端窗口就停止。
# 第一次双击如果提示“无法打开”：右键本文件 → 打开 → 再点“打开”。
cd "$(dirname "$0")" || exit 1
if ! command -v node >/dev/null 2>&1; then
  echo "没有找到 Node.js。请先到 https://nodejs.org/ 下载安装（选 LTS 版本），装好后再双击本文件。"
  read -r -n 1 -p "按任意键关闭"
  exit 1
fi
if [ ! -f node_modules/three/package.json ] || [ ! -x node_modules/.bin/vite ]; then
  echo "正在安装依赖，请稍等……"
  if ! npm install; then
    echo "安装依赖失败，请把上面的报错截图发给程序。"
    read -r -n 1 -p "按任意键关闭"
    exit 1
  fi
fi
echo "正在启动，浏览器会自动打开。用完关掉这个窗口即可。"
npx vite --open
