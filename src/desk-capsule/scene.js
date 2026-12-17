import * as T from "three";
import { lamp } from "../room/computer.js";
import { buildDesk } from "../room/desk.js";
import { weatherFor } from "../room/night.js";
import { deskLook } from "../room/look.js";
import { createPost } from "../room/post.js";
import { drawSignal, loadArtwork, printTitle } from "./artwork.js";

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

export function defaults(size) {
  return {
    ...layouts[size],
    keyX: -3.8, keyZ: 20.95, keyAngle: -.108,
    light: 603, signal: 1, exposure: deskLook.exposure,
    grain: .026, dither: .97, vignette: .52,
  };
}

export async function createStudio(canvas) {
  const art = await loadArtwork();
  const scene = new T.Scene();
  const sky = weatherFor(0);
  const look = { ...deskLook, shades: 9, wear: 1.26 };
  const desk = buildDesk(scene, sky, look);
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
  // 键盘灯和机箱灯共用材质，单独降低键盘灯的亮度。
  keyboard.traverse(part => {
    if (part.material === lamp) {
      part.material = lamp.clone();
      part.material.color.multiplyScalar(.39);
    }
  });

  const task = scene.children.find(o => o.isSpotLight);
  task.color.setHex(0xffc571);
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
  let lastSignal;

  // 固定后处理时间。标题单独合成，排字时复用上次渲染的 3D 底图。
  return function render(settings, titleOnly = false) {
    const { w, h, x, y, z, aimX, aimY, fov, back, keyX, keyZ, keyAngle,
      light, signal, exposure, grain, dither, vignette } = settings;
    if (!titleOnly) {
      if (signal !== lastSignal) {
        drawSignal(glass.material.map, art.faces, signal);
        lastSignal = signal;
      }
      Object.assign(look, { pixelSize: w < 500 ? 2 : 4, exposure, grain, dither, vignette });
      task.intensity = light;
      monitor.position.z = monitorZ - back;
      keyboard.position.set(keyX, 0, keyZ);
      keyboard.rotation.y = keyAngle;
      camera.fov = fov;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      camera.position.set(x, y, z - back);
      camera.lookAt(aimX, aimY, -back);
      camera.updateMatrixWorld();

      if (renderer.domElement.width !== w * 2 || renderer.domElement.height !== h * 2) {
        renderer.setSize(w * 2, h * 2, false);
        post.resize(w * 2, h * 2);
      }
      scene.updateMatrixWorld(true);
      renderer.shadowMap.needsUpdate = true;
      desk.prepare(renderer, camera, false, 3.5);
      post.draw(scene, camera, 3500, 1, Math.min(1, sky.fill * 4 + sky.lamp * .5), glass);
    }
    printTitle(canvas, renderer.domElement, art, settings);
  };
}
