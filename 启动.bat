@echo off
chcp 65001 >nul
rem 仙儿美术工作台：双击启动（Windows）。第一次运行会先安装依赖，之后自动打开浏览器；关掉这个窗口就停止。
rem 本文件必须是 CRLF 换行（.gitattributes 里设了原样保存），LF 换行时 cmd 会把中文行切错。
rem 测试用：启动.bat --check 只检查 Node.js 和依赖，不启动网页。
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo 没有找到 Node.js。请先到 https://nodejs.org/ 下载安装（选 LTS 版本），装好后再双击本文件。
  pause
  exit /b 1
)
if not exist node_modules\three\package.json (
  echo 正在安装依赖，请稍等……
  call npm install
  if errorlevel 1 (
    echo 安装依赖失败，请把上面的报错截图发给程序。
    pause
    exit /b 1
  )
)
if "%~1"=="--check" (
  echo 检查通过：Node.js 和依赖都在。
  exit /b 0
)
echo 正在启动，浏览器会自动打开。用完关掉这个窗口即可。
call npx vite --open
pause
