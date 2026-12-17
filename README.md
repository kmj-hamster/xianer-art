# 仙儿 · 美术工作台（xianer-art）

这套工作台可以独立运行。只需拿到本目录和 Node.js，所有模型、着色器、字体和头像都随工程提供。

1. 设计 Steam 宣传图（各种尺寸的胶囊图、库图、图标）
2. 查看和改进游戏里的 CG 画面
3. 预览 3D 分析室，调整 3D 桌面胶囊图和 CRT 胶囊图并导出 PNG

页面都带游戏的 CRT 显示器质感（红磷光、扫描线、颗粒、暗角、弧面玻璃），和游戏里看到的一样。

## 运行

需要 [Node.js](https://nodejs.org/) 18 或更新版本（选 LTS 版本安装）。

**双击启动**：Windows 双击 `启动.bat`，Mac 双击 `启动.command`（第一次如果提示无法打开：右键 → 打开 → 再点“打开”）。
第一次会先自动安装依赖，之后浏览器自动打开首页；用完关掉那个黑色窗口就停止。

也可以在终端里手动运行：

```bash
npm install
npm run dev
```

然后浏览器打开终端里显示的地址（一般是 http://localhost:5173 ）。改了代码保存后，页面会自动刷新。

`npm run build` 会把六个页面打包成静态网页，放在 `dist/` 下，可以直接放到任何网页服务器上。

## 六个页面

| 页面 | 文件 | 用途 |
|---|---|---|
| 首页 | `index.html` → `src/home.js` | 游戏的 CRT 显示器壳子。左下角“质感台”可以叠加试验中的画面效果（发糊、色差、重影、泛光、斑驳、信号故障）和调弧面玻璃的强度。设置存在浏览器里，CG 联播页也会用上。“复制数值”可以把结果发回给程序。 |
| 3D 分析室 | [room.html](./room.html) | 真实 3D 书桌、台灯、雪景和镜头切换，屏幕内是静态 UI 样张。 |
| 3D 桌面胶囊图 | [desk-capsule.html](./desk-capsule.html) | 调整桌面机位、灯光、键盘和磷光标题，按 S 下载 PNG。 |
| CRT 胶囊图 | [capsule.html](./capsule.html) | 直接改 HTML 中的构图和着色参数，按 S 下载 PNG。 |
| Steam 宣传图 | `steam.html` → `src/steam/` | 左边选尺寸、调文字、边框、特效，右边预览；“导出当前 PNG”导出的就是预览这张图，尺寸正好是 Steam 要求的。 |
| CG 联播 | `cg.html` → `src/cg/` | 游戏里 20 张 CG（去掉了文字），每张停 8 秒，用游戏同款的像素淡入淡出依次播放。右侧控制台可以点选某一张，写着快捷键：← → 换一张，空格 轮播开关，P 定格，R 重来，S 保存 PNG（CG 原画 1664×910），H 隐藏控制台（截图用）。换张时左下角会写出这张画面在哪个源文件里。 |

## 3D 分析室

[《仙儿》3D 设计原则与实现](./设计师素材/3D设计原则.md) 说明了光源分工、材质做旧、像素网点、镜头衔接与验收方法。调整场景前可先看这份说明。

从首页点 **3D 分析室**。请使用支持 WebGL 2 的浏览器，通过启动脚本或 Vite 访问。默认深夜开灯。

- 点击显示器或按 Enter 推近镜头。点击实体边框、屏幕外侧或按 Esc 回到书桌。
- 点击右侧台灯切换照明。点击键盘左侧稿纸拿起，点击任意处或按 Esc 放回。
- 在书桌视角按 1 至 6 依次预览深夜、夜雪、风雪、暗夜、将晓、破晓。可直接访问 `room.html?sky=5&lamp=off` 查看破晓关灯效果，网址里的 sky 为 0 至 5。
- 聚焦后的“疑点记录”是静态排版，底部菜单只作展示。修改 `room.html` 的 `#sample` 模板和样式即可替换，内容区为 1712 × 963。未接入案件推进、录音、存档或后台服务。

场景源码在 `src/room/`。调镜头和交互看 `index.js`，模型和照明看 `computer.js`、`desk.js`、`task-lamp.js`，冬夜和窗景看 `night.js`、`window.js`、`yard.js`，颗粒、网点与调色看 `look.js` 和 `post.js`。桌面稿纸的字在 `src/data/case-note.js`，使用 `assets/fonts/` 下的两个 WOFF 字体子集。修改场景源码也会影响胶囊图。只改宣传图时，桌面取景在 `src/desk-capsule/`，显像管特写在 `capsule.html`。

## 3D 桌面胶囊图

从首页点 **3D 桌面胶囊图**，使用支持 WebGL 2 的浏览器。这组图用《仙儿》已有素材摆拍。我们把分析室的 CRT 显示器、键盘和旧木桌搬到独立场景，重新摆放、打光，分别为三个尺寸取景。左边的头像和录音波形交代查案方式，右边留给片名。

**必须保留游戏的低保真渲染。** 道具、机位、打光、屏幕内容和标题都可以改。成图要保留粗像素、明暗网点、细颗粒和显像管的磷光。暖黄主光只照亮手边的键帽和木纹，让人感觉正在深夜伏案查案。不要为了提高清晰度把桌面改成光滑写实的高清渲染。具体做法见 [3D 设计原则第 7 节](./设计师素材/3D设计原则.md#7-3d-桌面胶囊图)。

| 键 | 取景 | 导出 PNG |
|---|---|---|
| 1 | [页头胶囊](./desk-capsule.html?size=header) | `header_desk_920x430.png` |
| 2 | [主胶囊](./desk-capsule.html?size=main) | `main_desk_1232x706.png` |
| 3 | [小胶囊](./desk-capsule.html?size=small) | `small_desk_462x174.png` |

- 点击尺寸或按 **1 / 2 / 3** 切换取景。按 **S**、点击预览图或点“导出 PNG”下载当前画面。原尺寸和适应窗口只改变显示比例。
- 调节标题位置、宽度和行距，或展开相机、桌面摆放、灯光与质感面板。每种尺寸的改动分别存在当前浏览器，点“恢复默认”清除当前尺寸的调整。
- [scene.js](./src/desk-capsule/scene.js) 里的 `layouts` 保存三套机位和排版，`defaults` 给出键盘、灯光和后处理初值。改完默认值后，如果预览仍有本机调整，先恢复默认。
- **换屏幕内容**时，面板里的“屏幕亮度”只改变发光强度。换头像、改波形或重画整张屏幕，请改 [artwork.js](./src/desk-capsule/artwork.js) 的 `loadArtwork` 和 `drawSignal`。右侧标题由 `printTitle` 单独合成。
- **备选道具**还有一只蓝边红牡丹搪瓷缸，模型在游戏仓库 `xianer-html/src/room/mug.js`（`enamelMug`）。暂时没找到合适的摆放位置，当前三张图都不放。工作台没有随附这个模型，默认导出无需游戏仓库。

## CRT 胶囊图

从首页点 **CRT 胶囊图**。默认显示红蓝倒影边框和四头像＋文字。可以直接点击画面下方的两处白字，或使用以下快捷键。

- **B** 在红蓝倒影和关灯之间切换，保留内容。
- **C** 依次切换四头像＋文字、四头像＋仙儿、纯文字，保留边框。
- **1 / 2 / 3** 切尺寸。**S** 或点击图片导出当前组合的 PNG。

三种内容与两种边框任意组合，共六种方案。切换方案保留尺寸。白字只在预览页显示，缩放窗口不影响输出分辨率。修改 HTML 后保存，刷新即可重绘。

| 键 | 预览地址 | 输出 |
|---|---|---|
| 1 | `capsule.html?size=header` | 头图 920 × 430 |
| 2 | `capsule.html?size=main` | 主宣传图 1232 × 706 |
| 3 | `capsule.html?size=small` | 小胶囊 462 × 174 |

**交给 Codex 调整时，直接指定根目录的 `capsule.html`**。开头的设计参数控制三张图，后面的代码负责在关灯场景中实时合成。原有 `steam.html` 保留为通用平面设计工具。

- `cast` 引用 `设计师素材/头像/1088px/` 的四张透明线稿，顺序是陈雪、李小云、关占山、关山岗。后两人水平翻转。可调中心 x、顶边 y、大小 scale 和翻转 flip。
- `design` 调标题、副标题、字间距、线性 RGB、光晕和窗光。打开 `layouts` 可按尺寸分别改两行字的位置和大小，参数依次为中心 x、中心 y、宽、高，均按玻璃开口比例填写。四头像＋仙儿版只调 `singleWidth`，字高按原字形比例计算，整行在玻璃中央对齐。
- `textDesign` 和 `textSignal` 控制纯文字版的大号红字、暖白副标题、两侧短线和各尺寸的字距、宽度与加粗量。三版共用 `design.title`，带副标题的两版共用 `design.subtitle`。
- `castSignal` 负责线稿层次、遮罩和像素字，`mountCast` 负责屏幕发光、扫描线，`renderSet` 调用 Three.js 场景和游戏后处理。`studioRig` 控制红蓝灯光、按键和窗格倒影，`nightRig` 保持关灯场景。要换整张屏幕设计，从 `castSignal` 入手。
- 页面渲染完成后，在浏览器控制台调用 `exportPNG("main")` 可直接下载指定规格。`window.capsule.header.canvas` 等对象可供自动化截图或批量导出。

### 现成边框与样图

[设计师素材/CRT胶囊图](./设计师素材/CRT胶囊图/) 内保留三种规格的原始 PNG。**关灯版**和**旧版**分别保留原始暗壳和早期亮壳。[纯文字成图](./设计师素材/CRT胶囊图/纯文字成图/) 内的 `studio_text` 和 `night_text` 对应两种边框。**四人成图**内的 `studio_cast` 是带窗格倒影的亮版，`crt_cast` 是关灯版。同目录的 `studio_title` 和 `night_title` 保留四人剪影，文字只显示「仙儿」。透明外壳或玻璃叠层应放在自制画面的上方。

| 文件名标记 | 用途 | 预览地址 |
|---|---|---|
| `blank` | 空屏，含深色玻璃 | `capsule.html?mode=blank` |
| `frame` | 屏幕区域透明，只留机壳 | `capsule.html?mode=frame` |
| `overlay` | 半透明玻璃，带反光与边缘暗影 | `capsule.html?mode=overlay` |
| `cast` | 四人剪影和标题成图 | `capsule.html` |
| `title` | 四人剪影＋单行「仙儿」 | `capsule.html?mode=title&bezel=night&size=small` |
| `text` | 纯文字成图 | `capsule.html?mode=text` |

在网址中使用 `bezel=studio` 或 `bezel=night` 指定边框，例如 `capsule.html?bezel=night&mode=text&size=small`。空屏、透明外壳与叠层默认使用关灯版，只支持 B 切换边框。要导出亮版叠层，可打开 `capsule.html?mode=overlay&bezel=studio&size=main`。导出的文件进入浏览器下载目录，素材目录内的原图不会自动改写。

## Steam 宣传图（`src/steam/`）

- `presets.js`：所有尺寸和 Steam 的要求。库大横幅（Library Hero）锁定成不带字，并显示 860×380 的安全区；库 Logo 锁定成透明底、无边框。
- `compose.js`：合成一张图的全过程：底色 → **drawContent()（留给你画别的内容）** → 边框 → 标题 → 泛光 → 整体亮度 → CRT 特效 → 弧面玻璃和色差。特效的默认值都取自游戏。
- `borders.js`：边框样式。加一种新边框：在 `STYLES` 里加一项。
- `steam.js`：左侧面板。加一个控件：在 `CONTROLS` 里加一行，路径对应 `compose.js` 里 `DEFAULTS` 的设置项。

标题用游戏的像素字体（缝合像素 12px），按整数倍放大，所以笔画是方方正正的像素块。“版式”一组（标题大小、位置、边框内缩）每种尺寸各存一份，其余设置所有尺寸共用。

“复制设置”会得到一段 JSON，发回来程序就能照着还原；“粘贴设置”可以读入别人发来的设置。

## CG（`src/film/`）

CG 是代码实时画出来的，不是图片：

1. 场景先在 1664×910 的画布上画出光影（反照率 × 光照 + 自发光）。
2. 缩成 416×228（一个像素 = 4×4）。
3. 按 Bayer 8×8 有序抖动量化到 24 级色阶。
4. 叠上辉光。

- `src/film/scenes/`：每个场景一个文件（封面 `cover.js`、请神 `summon.js`、破晓 `dawn.js`、回忆 `backstory.js` 等）。改画面就改这里。
- `src/film/render.js`：抖动、色阶（`TONES`）、辉光。
- `src/film/lib.js`：画布、噪声、光照等通用工具。
- `src/cg/list.js`：联播的清单，每张停在剧本的哪一拍。
- `src/data/film-text.js`：演出的文字剧本。联播里不显示字，但场景按剧本推进，不要删。

**这份 CG 代码是从游戏仓库（xianer-html，提交 cdc3cc1）原样拷过来的**，路径和游戏里一致（`src/film/…`）。改好的文件发回来，程序直接覆盖进游戏就能用。

## 其他目录

- `设计师素材/`：头像线稿 PNG（136px 游戏尺寸、1088px 高清）、主字体、《视觉规范.md》（配色、特效参数、CG 清单）。
- `src/shell/`：CRT 显示器壳子（`crt.css`、弧面玻璃 `crt-warp.js`、颗粒 `crt-grain.js`）、演出层样式 `film.css`、质感台 `texture-panel.js`。
- `src/styles/tokens.css`：游戏的颜色、字号、字体定义。改色只改这里。
- `assets/fonts/`：缝合像素字体（Fusion Pixel，OFL 授权）、VT323（OFL 授权）。
- `assets/ui/`：工作室图标（片尾用）。
