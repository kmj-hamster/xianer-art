import * as T from "three";
import { buildDesk } from "../room/desk.js";
import { weatherFor } from "../room/night.js";
import { deskLook } from "../room/look.js";
import { createPost } from "../room/post.js";
import { drawSignal, loadArtwork, printTitle } from "./artwork.js";
import { PRESETS } from "../steam/presets.js";

// 坐标单位为厘米。相机、瞄准点随显示器后移，键盘仍以桌面为基准。
// 标题中心按画面宽高计算，字号与行距分别相对画面宽度和主标题宽度。
export const layouts = {
  header: {
    label: "页头胶囊", w: 920, h: 430,
    x: -27, y: 21.4, z: 78, aimX: 18.2, aimY: 11.94, fov: 26.1, back: 1.8,
    titleX: .777, titleY: .367, width: .350, gap: .386,
  },
  main: {
    label: "主胶囊", w: 1232, h: 706,
    x: -31, y: 24, z: 81, aimX: 17.2, aimY: 12.72, fov: 29.25, back: 1.9,
    titleX: .780, titleY: .375, width: .348, gap: .395,
  },
  small: {
    label: "小胶囊", w: 462, h: 174,
    x: -24, y: 21.4, z: 75, aimX: 19.5, aimY: 11.98, fov: 26.6, back: 1.8,
    titleX: .773, titleY: .343, width: .359, gap: .372,
  },
};

// 沿用宣传图清单，保留前三个尺寸原有的参数和存档键。
for (const preset of PRESETS) {
  if (layouts[preset.id]) continue;
  const tall = preset.h > preset.w;
  const square = preset.h === preset.w;
  const base = preset.id === 'lib-header' ? layouts.header : layouts.main;
  // 保持原有横向视野，竖幅需要更宽的纵向视角才能看到完整场景。
  const fittedFov = Math.min(85, 2 * Math.atan(Math.tan(base.fov * Math.PI / 360) * (base.w / base.h) / (preset.w / preset.h)) * 180 / Math.PI);
  layouts[preset.id] = {
    ...base, label: preset.label, w: preset.w, h: preset.h,
    ...(tall ? { fov: fittedFov, aimX: 12, titleX: .68, titleY: .23, width: .45 } : {}),
    ...(square ? { fov: fittedFov, aimX: 13, titleX: .70, titleY: .29, width: .42 } : {}),
  };
}

export function defaults(size) {
  return {
    ...layouts[size],
    keyX: -3.8, keyZ: 20.95, keyAngle: -.108,
    showTitle: size !== 'lib-hero', showKeyboard: true,
    light: 603, lightHue: 0, signal: 1, exposure: deskLook.exposure,
    grain: .026, dither: .97, vignette: .52,
  };
}

export async function createStudio(canvas) {
  const art = await loadArtwork();
  const scene = new T.Scene();
  const sky = weatherFor(0);
  const look = { ...deskLook, shades: 9, wear: 1.26 };
  const desk = buildDesk(scene, sky, look, { monitorLamp: true });
  const find = name => scene.getObjectByName(name);
  const monitor = find("CRT / 17 inch");
  const glass = find("Convex glass");
  const keyboard = find("Keyboard");
  const monitorZ = monitor.position.z;

  // 只在这个场景收起机箱、鼠标、灯具、窗和桌上的线缆。保留桌灯的光源。
  for (const name of ["PC tower", "Mouse pad", "办公台灯", "窗"]) find(name).visible = false;
  for (const part of find("桌面").children) {
    if (part.geometry?.type === "TubeGeometry") part.visible = false;
  }
  desk.power(true);
  desk.glow(new T.Color(0xff6045), .086);
  desk.setLamp(.66, true, 1);
  keyboard.scale.setScalar(.93);
  find("Keyboard lamp").material.color.multiplyScalar(.39);

  const task = scene.children.find(o => o.isSpotLight);
  task.color.setHex(0xffc571);
  const taskColor = task.color.clone();
  const taskHsl = taskColor.getHSL({});
  task.angle = 1.01;
  task.penumbra = .83;
  task.position.set(-3, 25, 31.7);
  task.target.position.set(8, 4, 11.7);
  function fill(color, intensity, range, x, y, z) {
    const light = new T.PointLight(color, intensity, range);
    light.position.set(x, y, z);
    scene.add(light);
  }
  fill(0xffdb9f, 255, 92, -9.5, 18, 53);
  fill(0xffd39e, 132, 93, -30, 29, 20);
  fill(0xffb968, 61, 46, 21, 14, 14);

  const camera = new T.PerspectiveCamera(26, 1, .5, 6800);
  const renderer = new T.WebGLRenderer({ antialias: true, alpha: false, preserveDrawingBuffer: true });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;
  const post = createPost(renderer, look);
  let lastSignal, lastScreenImage;

  // 固定后处理时间。标题单独合成，排字时复用上次渲染的 3D 底图。
  return function render(settings, titleOnly = false) {
    const { w, h, x, y, z, aimX, aimY, fov, back, keyX, keyZ, keyAngle,
      light, signal, exposure, grain, dither, vignette } = settings;
    if (!titleOnly) {
      if (signal !== lastSignal || settings.screenImage !== lastScreenImage) {
        drawSignal(glass.material.map, art.faces, signal, settings.screenImage);
        lastSignal = signal;
        lastScreenImage = settings.screenImage;
      }
      Object.assign(look, { pixelSize: w < 500 ? 2 : 4, exposure, grain, dither, vignette });
      task.intensity = light;
      task.color.setHSL(((taskHsl.h + (settings.lightHue || 0) / 360) % 1 + 1) % 1, taskHsl.s, taskHsl.l);
      monitor.position.z = monitorZ - back;
      keyboard.position.set(keyX, 0, keyZ);
      keyboard.rotation.y = keyAngle;
      keyboard.visible = settings.showKeyboard !== false;
      camera.fov = fov;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      camera.position.set(x, y, z - back);
      camera.lookAt(aimX, aimY, -back);
      camera.updateMatrixWorld();

      // 大尺寸限制内部渲染分辨率，避免超过设备纹理上限；最终导出仍为指定尺寸。
      const maxSize = Math.min(4096, renderer.capabilities.maxTextureSize, renderer.getContext().getParameter(renderer.getContext().MAX_RENDERBUFFER_SIZE));
      const factor = Math.min(2, maxSize / Math.max(w, h));
      const renderW = Math.max(1, Math.floor(w * factor)), renderH = Math.max(1, Math.floor(h * factor));
      if (renderer.domElement.width !== renderW || renderer.domElement.height !== renderH) {
        renderer.setSize(renderW, renderH, false);
        post.resize(renderW, renderH);
      }
      scene.updateMatrixWorld(true);
      renderer.shadowMap.needsUpdate = true;
      desk.prepare(renderer, camera, false, 3.5);
      post.draw(scene, camera, 3500, 1, Math.min(1, sky.fill * 4 + sky.lamp * .5), glass);
    }
    printTitle(canvas, renderer.domElement, art, settings);
  };
}
