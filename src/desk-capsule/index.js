import { mountEditor } from "../capsule-editor.js";
import { createStudio, defaults, layouts } from "./scene.js";

// 只有标题这一组可以直接复用 3D 底图。每种尺寸单独存储改动过的参数。
const groups = {
  "标题排版": [
    ["titleX", "水平位置", .55, .9, .001],
    ["titleY", "垂直位置", .2, .58, .001],
    ["width", "标题宽度", .18, .48, .001],
    ["gap", "两行间距", .29, .53, .001],
  ],
  "灯光与质感": [
    ["light", "暖黄主光", 0, 1200, 1],
    ["signal", "屏幕亮度", 0, 1.5, .01],
    ["exposure", "曝光", .5, 1.6, .01],
    ["grain", "颗粒", 0, .08, .001],
    ["dither", "网点", 0, 1, .01],
    ["vignette", "暗角", 0, 1, .01],
  ],
  "相机": [
    ["x", "左右", -55, 0, .1],
    ["y", "高度", 10, 45, .1],
    ["z", "距离", 55, 115, .1],
    ["aimX", "取景左右", 0, 35, .1],
    ["aimY", "取景高低", 5, 28, .01],
    ["fov", "视场角", 18, 45, .05],
  ],
  "桌面摆放": [
    ["keyX", "键盘左右", -20, 20, .1],
    ["keyZ", "键盘前后", 11, 22, .05],
    ["keyAngle", "键盘旋转", -.4, .4, .001],
    ["back", "屏幕后移", 0, 6, .1],
  ],
};

mountEditor({
  id: "desk", groups, layouts, defaults, createStudio,
  errorMessage: "无法生成预览，请检查浏览器的 WebGL 2 支持和本地素材。",
});
