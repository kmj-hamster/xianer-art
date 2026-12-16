import * as T from "three";
import { APERTURE, GLASS_DEPTH } from "./computer.js";
import { buildDesk } from "./desk.js";
import { caseNote } from "./case-note.js";
import { caseNoteText, CASE_NOTE, LETTER_HEAD } from "../data/case-note.js";
import { weatherFor } from "./night.js";
import { deskLook } from "./look.js";
import { createPost } from "./post.js";
import "../styles/letter.css";
import "./room.css";

// Screen shot: the camera faces the glass square on, so the 2D screen laid
// over it only needs a scale and a shift, and its text stays sharp. The 2D
// screen fills SCREEN_SHARE of the frame height, centred so the same strip of
// bezel shows above and below (the nameplate on the chin is mostly cut off).
// SCREEN_RISE (cm) would lift it to show more of the chin.
export const SCREEN_SHARE = .93;
const SCREEN_RISE = 0;
const DESK_FOV = 41, SCREEN_FOV = 35;
const PUSH = 820, PULL = 900;
const STANDBY_RED = 0xff6045;
const DESK_SPILL = .105;
const FOCUS_SPILL = .24;
const BEZEL_GAIN = .52;

function dispose(scene) {
  const resources = new Set();
  scene.traverse(obj => {
    if (obj.isLight && obj.shadow) resources.add(obj.shadow);
    if (!obj.isMesh && !obj.isPoints) return;
    resources.add(obj.geometry);
    resources.add(obj.material);
    for (const value of Object.values(obj.material)) if (value?.isTexture) resources.add(value);
  });
  for (const resource of resources) resource.dispose();
}

const vec = (...a) => new T.Vector3(...a);

// The analysis room stays mounted behind the 2D screen for the whole
// investigation. It only draws while the camera moves or the desk shot is
// up (for the snow). At the screen it sleeps once the reflected light settles.
// Returns null when aborted before it could be shown. hidden: build it (and
// compile its shaders) ahead of time without putting it on the page; show()
// fades it in later. The mechanical switch survives a rebuild or power cut.
export async function openRoom(progress, { signal, onLost, onSound, lampOn = true, onLamp, hidden = false, look = deskLook } = {}) {
  const root = document.createElement("div");
  root.className = "night-room";
  root.dataset.shot = "desk";
  root.innerHTML = '<div class="night-frame"><canvas></canvas></div>';
  const canvas = root.querySelector("canvas");
  const deskLabel="点击右侧台灯开关灯，点击键盘左侧稿纸阅读案情概要，点击显示器或按回车进入推演";
  canvas.setAttribute("aria-label",deskLabel);
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(DESK_FOV,16/9,.5,6800);
  // Fixed copy of the screen shot, so the 2D screen can be placed while the
  // real camera is still at the desk.
  const focus = new T.PerspectiveCamera(SCREEN_FOV,16/9,.5,6800);
  const desk = { position: vec(0,33,87.5), quaternion: new T.Quaternion(), fov: DESK_FOV };
  {
    const c = camera.clone();
    c.position.copy(desk.position);
    c.lookAt(0,13.5,0);
    desk.quaternion.copy(c.quaternion);
  }
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const listeners = new AbortController();
  const listen = (el, type, fn, opts) => el.addEventListener(type,fn,{signal:listeners.signal,...opts});
  let renderer, frame = 0, last = 0, built = null, current = -1, shot = "desk", motion = null, closed = false;
  let display, glass, note, entering = null, powered = true, blinking = false, shown = false;
  let lampLevel = Number(lampOn), lampFade = null;
  const glowColor = new T.Color(STANDBY_RED);
  let glowLevel = FOCUS_SPILL, glowFade = null;
  let post, reading = 0, daylight = 0, dawnAt = null;

  function cleanup() {
    if (closed) return;
    closed = true;
    // Nobody waits forever on a room that is gone.
    entering?.(false);
    entering = null;
    if (motion) queueMicrotask(motion.done.resolve);
    motion = null;
    cancelAnimationFrame(frame);
    listeners.abort();
    root.remove();
    built?.dispose();
    post?.dispose();
    dispose(scene);
    renderer?.dispose();
    renderer?.forceContextLoss();
  }

  function build(p) {
    if (built) {
      scene.remove(note.group);
      built.dispose();
      dispose(scene);
      scene.clear();
    }
    const sky = weatherFor(p);
    // Only ease in newly reached morning light. Loading a save or opening
    // the same desk again should immediately show the established light.
    dawnAt = shown && p > current && sky.dawn > 0 && !reduced.matches ? 0 : null;
    scene.background = new T.Color(sky.zenith);
    daylight = Math.min(1, sky.fill*4 + sky.lamp*.5);
    built = buildDesk(scene,sky,look);
    note ??= caseNote(desk);
    scene.add(note.group);
    built.power(powered);
    current = p;
    display = scene.getObjectByName("CRT / 17 inch");
    glass = scene.getObjectByName("Convex glass");
    scene.updateMatrixWorld(true);
    // Face the glass along its normal, from the distance that gives the
    // chosen share of the frame height.
    const center = glass.localToWorld(vec(0,0,GLASS_DEPTH));
    const normal = vec(0,0,1).transformDirection(glass.matrixWorld);
    const up = vec(0,1,0).transformDirection(glass.matrixWorld);
    const d = APERTURE.height/(2*SCREEN_SHARE*Math.tan(T.MathUtils.degToRad(SCREEN_FOV/2)));
    const target = center.clone().addScaledVector(up,-SCREEN_RISE);
    focus.position.copy(target).addScaledVector(normal,d);
    focus.lookAt(target);
    focus.updateProjectionMatrix();
    focus.updateMatrixWorld(true);
    renderer.shadowMap.needsUpdate = true;
  }

  function pose(p) {
    camera.position.copy(p.position);
    camera.quaternion.copy(p.quaternion);
    camera.fov = p.fov;
    camera.updateProjectionMatrix();
  }

  // Interpolate from the last displayed frame, including when another
  // brightness sample arrives before the previous fade has finished.
  function glow(color, level) {
    const target = new T.Color(color);
    const previous = glowFade?.to ?? glowLevel;
    if ((glowFade?.color ?? glowColor).equals(target) &&
        (previous === level || (level > 0 && previous > 0 && Math.abs(previous-level) < .002))) return;
    glowFade = { at: performance.now(), start: glowColor.clone(), color: target, from: glowLevel, to: level };
    wake();
  }

  function draw(time) {
    if (motion) {
      const t = motion.duration ? T.MathUtils.clamp((time-motion.at)/motion.duration,0,1) : 1;
      const k = t*t*t*(10+t*(-15+6*t));
      motion.apply(k);
      if (t === 1) {
        const done = motion.done;
        motion = null;
        shot = root.dataset.shot = done.shot;
        canvas.classList.toggle("hot",shot === "paper");
        queueMicrotask(done.resolve);
      }
    }
    if (blinking) built.light(time % 1100 < 550);
    glass.material.userData.time.value = time/1000;
    if (glowFade) {
      const f = glowFade;
      const k = reduced.matches || !powered ? 1 : T.MathUtils.smoothstep(time-f.at,0,260);
      glowColor.lerpColors(f.start,f.color,k);
      glowLevel = T.MathUtils.lerp(f.from,f.to,k);
      if (k === 1) glowFade = null;
    }
    // Ease back the broad desk bounce as the housing fills the frame.
    // Picking up the note changes the post effect, not the CRT light.
    const wide = T.MathUtils.smoothstep(camera.fov,SCREEN_FOV,DESK_FOV);
    if (lampFade) {
      const k = T.MathUtils.smoothstep(time-lampFade.at,0,lampOn ? 105 : 155);
      lampLevel = T.MathUtils.lerp(lampFade.from,Number(lampOn),k);
      if (k === 1) lampFade = null;
    }
    // Turning off the lamp should never boost the CRT. The focused
    // bezel still follows the brightness of the 2D picture.
    built.glow(glowColor,T.MathUtils.lerp(glowLevel*BEZEL_GAIN,DESK_SPILL,wide));
    built.setLamp(lampLevel,lampOn,wide);
    note.lamp.value = powered ? lampLevel : 0;
    if (dawnAt !== null) {
      if (!dawnAt && shot === "desk") dawnAt = time;
      const k = dawnAt ? T.MathUtils.smoothstep(time-dawnAt,0,4800) : 0;
      built.morningLight(k);
      if (k === 1) dawnAt = null;
    }
    const amount = wide*(1-reading);
    built.prepare(renderer,camera,camera.fov>SCREEN_FOV,time/1000);
    post.draw(scene,camera,reduced.matches?0:time,look.bypass?0:amount,daylight*(powered?1:.15),powered?glass:null);
  }

  // Desk, reading and brief changes in reflected light run at about 30 fps.
  function tick(now) {
    frame = 0;
    if (closed) return;
    try {
      if (motion || now-last >= 32) { draw(now); last = now; }
    } catch (error) {
      console.warn("分析室绘制失败", error);
      return;
    }
    if (motion || glowFade || lampFade || dawnAt || (shot !== "screen" && shown)) frame = requestAnimationFrame(tick);
  }
  function wake() {
    if (!frame && !closed && shown) frame = requestAnimationFrame(tick);
  }
  function show() {
    if (closed) return;
    root.style.visibility = "";
    if (!shown) {
      shown = true;
      document.body.append(root);
    }
    root.getBoundingClientRect();
    root.classList.add("visible");
    wake();
  }
  function redraw() {
    if (closed || !built) return;
    if (!frame) draw(performance.now());
  }

  function animate(duration, next, apply) {
    return new Promise(resolve => {
      motion = {
        apply, at: performance.now(), duration: reduced.matches ? 0 : duration,
        done: { shot: next, resolve },
      };
      shot = root.dataset.shot = "moving";
      canvas.classList.remove("hot");
      wake();
    });
  }

  function fly(to, duration, next) {
    const from = { position: camera.position.clone(), quaternion: camera.quaternion.clone(), fov: camera.fov };
    return animate(duration,next,k=>{
      camera.position.lerpVectors(from.position,to.position,k);
      camera.quaternion.slerpQuaternions(from.quaternion,to.quaternion,k);
      camera.fov = T.MathUtils.lerp(from.fov,to.fov,k);
      camera.updateProjectionMatrix();
    });
  }

  // Reading never resolves wait(): the same desk visit continues afterwards.
  function readNote(up) {
    const text=caseNoteText.replace(CASE_NOTE.crossed,CASE_NOTE.crossed+"（已划掉）");
    canvas.setAttribute("aria-label",up ? text+"。点击或按 Esc 放回稿纸" : deskLabel);
    return animate(up?570:430,up?"paper":"desk",k=>{
      reading=up?k:1-k;
      note.pose(reading);
    });
  }

  try {
    renderer = new T.WebGLRenderer({canvas, antialias:true, alpha:false});
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = T.PCFSoftShadowMap;
    renderer.shadowMap.autoUpdate = false;
    post = createPost(renderer,look);
    await Promise.allSettled([
      document.fonts.load('24px "Fusion Pixel"',"沙盘推演系统"), document.fonts.load('70px "VT323"'),
      document.fonts.load('44px "Qianti Letter"',caseNoteText), document.fonts.load('34px "Letter Head Song"',LETTER_HEAD),
    ]);
    if (signal?.aborted) { cleanup(); return null; }
    build(progress);
    pose(desk);
    const resize = () => {
      const units = Math.ceil(Math.min(120,devicePixelRatio*Math.min(innerWidth/16,innerHeight/9)));
      renderer.setSize(units*16,units*9,false);
      post.resize(units*16,units*9);
      redraw();
    };
    resize();
    listen(window,"resize",resize);
    listen(canvas,"webglcontextlost",e => { e.preventDefault(); onLost?.(); });
    draw(performance.now());
    if (signal?.aborted) { cleanup(); return null; }
    if (!hidden) show();
  } catch (error) {
    cleanup();
    throw error;
  }

  const ray = new T.Raycaster();
  // The fixed 16:9 desk frame leaves a strip between the CRT and the mouse.
  // Include the empty space inside the folding arm, even in the dark.
  const hit = e => {
    if (shot !== "desk") return null;
    const r = canvas.getBoundingClientRect();
    const x = (e.clientX-r.left)/r.width, y = (e.clientY-r.top)/r.height;
    if (powered && x >= .705 && x <= .87 && y >= .22 && y <= .695) return "lamp";
    ray.setFromCamera({x:x*2-1,y:1-y*2},camera);
    if (powered && ray.intersectObject(built.lampBody,true).some(h => !h.object.material.transparent)) return "lamp";
    if (!entering) return null;
    if (ray.intersectObject(note.mesh,false).length) return "paper";
    return ray.intersectObject(display,true).length ? "screen" : null;
  };
  function setLamp(on) {
    lampOn = on;
    lampLevel = Number(on);
    lampFade = null;
    redraw();
  }
  const enter = () => {
    if (shot !== "desk" || !entering) return;
    const resolve = entering;
    entering = null;
    resolve(true);
  };
  listen(canvas,"pointermove",e => canvas.classList.toggle("hot",shot === "paper" || !!hit(e)));
  listen(canvas,"click",e => {
    if (shot === "paper") return readNote(false);
    const target=hit(e);
    if (target === "lamp") {
      lampOn = !lampOn;
      lampFade = {at:performance.now(),from:lampLevel};
      onLamp?.(lampOn);
      wake();
    }
    if (target === "paper") {
      onSound?.("page");
      readNote(true);
    }
    if (target === "screen") enter();
  });
  listen(root,"contextmenu",e => e.preventDefault());
  listen(window,"keydown",e => {
    if (!entering || e.repeat || e.altKey || e.ctrlKey || e.metaKey) return;
    if (["Escape","Enter"," "].includes(e.key)) {
      e.preventDefault();
      if (shot === "paper") readNote(false);
      else enter();
    }
  });

  return {
    root,
    setLamp,
    get shot() { return shot; },
    get progress() { return current; },
    // Where the 2D screen goes in the screen shot, in CSS pixels.
    rect() {
      const r = canvas.getBoundingClientRect();
      const corner = (x,y) => glass.localToWorld(vec(x*APERTURE.width/2,y*APERTURE.height/2,GLASS_DEPTH)).project(focus);
      const a = corner(-1,1), b = corner(1,-1);
      const left = r.left+(a.x+1)/2*r.width, right = r.left+(b.x+1)/2*r.width;
      const top = r.top+(1-a.y)/2*r.height, bottom = r.top+(1-b.y)/2*r.height;
      return { left, top, width: right-left, height: bottom-top };
    },
    // At the desk: resolves true when the player clicks the monitor or
    // presses Enter, false if the signal aborts first.
    wait(abort) {
      return new Promise(resolve => {
        if (abort?.aborted || closed) return resolve(false);
        entering = resolve;
        abort?.addEventListener("abort",() => {
          if (entering === resolve) { entering = null; resolve(false); }
        },{once:true});
      });
    },
    // Push in to the screen; the caller fades the 2D screen in over the
    // standby page on arrival, and out before leave().
    focus() { return fly({ position: focus.position.clone(), quaternion: focus.quaternion.clone(), fov: SCREEN_FOV },PUSH,"screen"); },
    leave() {
      glow(STANDBY_RED,FOCUS_SPILL);
      return fly(desk,PULL,"desk");
    },
    // Power cut or shutdown: the tube and the lamps go dark (glow from the
    // window only). blink() then flashes the monitor's power lamp, until the
    // player clicks the monitor; blink(false) leaves it lit.
    setPower(on) {
      powered = on;
      blinking = false;
      built?.power(on);
      redraw();
    },
    blink(on) {
      blinking = on;
      if (!on) built?.light(true);
      wake();
    },
    // Rebuild the sky for a new stage (0–5, see night.js). Only while the 2D screen covers it.
    setProgress(p) {
      if (p === current) return;
      build(p);
      redraw();
      wake();
    },
    redraw,
    show,
    // CG (the memories, the ending) play full-window without the housing:
    // hide() takes the room off screen at once; show() fades it back in.
    hide() {
      root.classList.remove("visible");
      root.style.visibility = "hidden";
    },
    // Straight to the desk shot, without a camera move (to fade in from black).
    toDesk() {
      motion = null;
      pose(desk);
      shot = root.dataset.shot = "desk";
      redraw();
      wake();
    },
    glow,
    fadeOut() {
      root.classList.remove("visible");
      return new Promise(resolve => setTimeout(resolve,reduced.matches ? 0 : 260));
    },
    dispose: cleanup,
  };
}
