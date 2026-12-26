import * as T from "three";
import { APERTURE, GLASS_DEPTH } from "./computer.js";
import { buildDesk } from "./desk.js";
import { caseNote } from "./case-note.js";
import { caseNoteText, CASE_NOTE, LETTER_HEAD } from "../data/case-note.js";
import { BOOT_AUDIO } from "../data/boot-text.js";
import { blendWeather, weatherFor } from "./night.js";
import { deskLook } from "./look.js";
import { createPost } from "./post.js";
import { roomFrame, inLampArea } from "../ui/viewport.js";
import "../styles/letter.css";
import "./room.css";

// Screen shot: the camera faces the glass square on, so the 2D screen laid
// over it only needs a scale and a shift, and its text stays sharp. The 2D
// screen fills SCREEN_SHARE of the original 16:9 frame height. Taller frames
// show more of the chin by sliding the camera down parallel to the glass.
export const SCREEN_SHARE = .93;
const DESK_FOV = 41, SCREEN_FOV = 35;
const PUSH = 820, PULL = 900;
const SKY_FADE_MS = 2400;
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
export async function openRoom(progress, { signal, onLost, onSound, lampOn = true, onLamp, lampRise, caseNoteRead = false, onCaseNoteRead, hidden = false, warmFocus = false, expand = true, look = deskLook } = {}) {
  const root = document.createElement("div");
  root.className = "night-room";
  root.dataset.shot = "desk";
  root.innerHTML = '<div class="night-frame"><canvas></canvas></div>';
  const canvas = root.querySelector("canvas");
  const deskLabels={
    paper:"先点击键盘左侧稿纸阅读案情概要",
    tower:"点击左侧红灯闪烁的主机开机",
    booting:"电脑正在启动",
    ready:"点击键盘左侧稿纸阅读案情概要，点击显示器或按回车进入推演",
  };
  let startup = root.dataset.startup = "ready", phaseAt = 0;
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
  let renderer, frame = 0, last = 0, built = null, shot = "desk", motion = null, closed = false;
  let current = progress, sky = weatherFor(progress), skyFade = null;
  let display, glass, tower, note, entering = null, powered = true, bootClock = null, shown = false;
  let lampLevel = Number(lampOn), lampFade = null;
  const glowColor = new T.Color(STANDBY_RED);
  let glowLevel = FOCUS_SPILL, glowFade = null;
  let pointer = null;
  let post, reading = 0, daylight = 0, dawnAt = null, restarting = false;
  const lampEnabled = () => powered && !restarting;
  const labelDesk = () => canvas.setAttribute("aria-label", powered
    ? (lampEnabled() ? "点击右侧台灯开关灯，" : "") + deskLabels[startup]
    : "停电中，等待主机红灯闪烁");
  labelDesk();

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

  function applyWeather(next) {
    sky = next;
    scene.background.set(sky.zenith);
    daylight = Math.min(1, sky.fill*4 + sky.lamp*.5);
    built?.setWeather(sky);
  }

  function setProgress(p) {
    if (closed || p === current) return;
    const next = weatherFor(p);
    // The focused housing stays visible during unlock. Start from the last
    // drawn light, even if a second change interrupts the first one.
    const fade = shot === "screen" && root.classList.contains("visible") && powered && !reduced.matches;
    skyFade = fade ? { from: sky, to: next, at: null } : null;
    dawnAt = shown && p > current && next.dawn > 0 && !reduced.matches ? 0 : null;
    current = p;
    if (!fade) applyWeather(next);
    // Coalesce with leave()'s first frame instead of rendering the old
    // camera synchronously in the click handler.
    last = -Infinity;
    wake();
  }

  function build() {
    scene.background = new T.Color();
    applyWeather(sky);
    built = buildDesk(scene,sky,look);
    note = caseNote(desk);
    scene.add(note.group);
    built.power(powered);
    built.computer(startup === "ready" || startup === "booting");
    display = scene.getObjectByName("CRT / 17 inch");
    tower = scene.getObjectByName("PC tower");
    glass = scene.getObjectByName("Convex glass");
    scene.updateMatrixWorld(true);
    // Face the glass along its normal, from the distance that gives the
    // chosen share of the frame height.
    const center = glass.localToWorld(vec(0,0,GLASS_DEPTH));
    const normal = vec(0,0,1).transformDirection(glass.matrixWorld);
    const d = APERTURE.height/(2*SCREEN_SHARE*Math.tan(T.MathUtils.degToRad(SCREEN_FOV/2)));
    focus.position.copy(center).addScaledVector(normal,d);
    focus.lookAt(center);
    focus.updateProjectionMatrix();
    focus.updateMatrixWorld(true);
    // Bake each fixed shadow once. Only a change of light direction needs
    // another pass, not the 12 cube faces of the two CRT lights.
    scene.traverse(obj => {
      if (obj.isLight && obj.castShadow) {
        obj.shadow.autoUpdate = false;
        obj.shadow.needsUpdate = true;
      }
    });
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

  // The room and computer have separate power switches.
  function setStartup(next) {
    startup = root.dataset.startup = next;
    // Start the sequence on the first rendered frame, even on a slow GPU.
    phaseAt = null;
    built.computer(next === "ready");
    if (next === "booting") built.towerBlink(true);
    glass.material.userData.startup.value.set(next === "ready" ? 1 : 0,0);
    aim();
    labelDesk();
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
        aim();
        queueMicrotask(done.resolve);
      }
    }
    if (phaseAt === null && shot === "desk") phaseAt = time;
    const elapsed = phaseAt === null ? 0 : time-phaseAt;
    if (startup === "tower" && powered) built.towerBlink(shot === "desk" && elapsed%1100 < 620);
    const tube = glass.material.userData.startup.value;
    if (bootClock) {
      const ms = bootClock.now();
      if (ms >= BOOT_AUDIO.light) {
        if (!glass.material.userData.power.value) built.computer(true);
        // Three quick pulses, then steady before the camera moves. Leave the CRT glow alone.
        const sinceLight = ms - BOOT_AUDIO.light;
        built.peripheralLeds(reduced.matches || sinceLight >= 840 || sinceLight % 280 < 140);
        tube.y = reduced.matches ? 0 : 1-T.MathUtils.smoothstep(ms,BOOT_AUDIO.light+90,BOOT_AUDIO.focus);
      }
    }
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
    let skyMix = 1;
    if (skyFade) {
      skyFade.at ??= time;
      skyMix = reduced.matches ? 1 : T.MathUtils.smoothstep(time-skyFade.at,0,SKY_FADE_MS);
      applyWeather(blendWeather(skyFade.from, skyFade.to, skyMix));
      if (skyMix === 1) skyFade = null;
    }
    if (lampFade) {
      const ms = Math.max(0,time-lampFade.at);
      // A shot may supply its own light curve (1 means settled). The rocker moves only once.
      const k = lampOn && lampRise && !reduced.matches ? lampRise(ms) : T.MathUtils.smoothstep(ms,0,lampOn ? 105 : 155);
      lampLevel = T.MathUtils.lerp(lampFade.from,Number(lampOn),k);
      if (k === 1) lampFade = null;
    }
    // Turning off the lamp should never boost the CRT. The focused
    // bezel still follows the brightness of the 2D picture.
    const spill = DESK_SPILL*(tube.x+1.8*tube.y);
    built.glow(glowColor,T.MathUtils.lerp(glowLevel*BEZEL_GAIN,spill,wide));
    built.setLamp(lampLevel,lampOn,wide);
    note.lamp.value = powered ? lampLevel : 0;
    // Only the initial reading prompt glints, even if a resumed save lacks the read flag.
    note.highlight.value = powered && startup === "paper" && !caseNoteRead
      ? .12 + (reduced.matches ? 0 : .014*Math.sin(time*.0015)) : 0;
    // On power return, keep reflected lamplight from making the sheet look like a second prompt.
    note.mesh.material.color.setScalar(restarting ? 1 - .8 * wide * (1 - reading) : 1);
    if (dawnAt !== null) {
      if (!dawnAt && shot === "desk") dawnAt = time;
      const k = dawnAt ? T.MathUtils.smoothstep(time-dawnAt,0,4800) : 0;
      // The initial morning dimming must not cut the old light on frame one.
      built.morningLight(T.MathUtils.lerp(1,k,skyMix));
      if (k === 1) dawnAt = null;
    }
    // Keep the room's dither and grain in hand, with a finer pass for handwriting.
    const amount = wide*T.MathUtils.lerp(1,.62,reading);
    // A wide frame can still see the window beside the focused monitor.
    built.prepare(renderer,camera,camera.fov>SCREEN_FOV || camera.aspect>16/9,time/1000);
    post.draw(scene,camera,reduced.matches?0:time,look.bypass?0:amount,daylight*(powered?1:.15),glass.material.userData.power.value?glass:null);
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
    if (motion || glowFade || lampFade || skyFade || dawnAt || (shot !== "screen" && shown)) frame = requestAnimationFrame(tick);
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
    if (!up && !caseNoteRead) {
      caseNoteRead = true;
      onCaseNoteRead?.();
      if (startup === "paper") setStartup("tower");
    }
    const text=caseNoteText.replace(CASE_NOTE.crossed,CASE_NOTE.crossed+"（已划掉）");
    if (up) canvas.setAttribute("aria-label",text+"。点击或按 Esc 放回稿纸");
    else labelDesk();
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
    build();
    // resize() draws once. Use that pass to warm the direct-to-canvas
    // shaders at the glass, then cache the usual postprocessed desk shot.
    // No fly(), shot change, power sequence or input callbacks during preload.
    pose(warmFocus ? focus : desk);
    const centeredFocus = focus.position.clone();
    const frameBox = canvas.parentElement;
    const resize = () => {
      const size = roomFrame(innerWidth,innerHeight,devicePixelRatio,expand);
      frameBox.style.width = size.width + "px";
      frameBox.style.height = size.height + "px";
      // Keep rect() and the rendered glass aligned, including when resized mid-push.
      focus.position.copy(centeredFocus);
      focus.translateY(-size.focusRise * APERTURE.height / SCREEN_SHARE);
      focus.updateMatrixWorld(true);
      if (camera.fov === SCREEN_FOV) camera.position.copy(focus.position);
      // Keep fov as the animation/lighting parameter, including mid-flight resizes.
      for (const lens of [camera, focus]) {
        lens.aspect = size.aspect;
        lens.zoom = size.zoom;
        lens.updateProjectionMatrix();
      }
      renderer.setSize(size.bufferWidth,size.bufferHeight,false);
      post.resize(size.bufferWidth,size.bufferHeight);
      redraw();
    };
    resize();
    pose(desk);
    // Update the glass projection before main.js measures it in fit().
    listen(window,"resize",resize,{capture:true});
    listen(canvas,"webglcontextlost",e => { e.preventDefault(); onLost?.(); });
    draw(performance.now());
    if (signal?.aborted) { cleanup(); return null; }
    if (!hidden) show();
  } catch (error) {
    cleanup();
    throw error;
  }

  const ray = new T.Raycaster();
  // The original 16:9 desk frame leaves a strip between the CRT and the mouse.
  // Include the empty space inside the folding arm, even in the dark.
  const hit = e => {
    if (shot !== "desk") return null;
    const r = canvas.getBoundingClientRect();
    const x = (e.clientX-r.left)/r.width, y = (e.clientY-r.top)/r.height;
    if (inLampArea(x,y,camera.aspect)) return "lamp";
    ray.setFromCamera({x:x*2-1,y:1-y*2},camera);
    if (ray.intersectObject(built.lampBody,true).some(h => !h.object.material.transparent)) return "lamp";
    if (!powered || !entering || startup === "booting") return null;
    if (ray.intersectObject(note.mesh,false).length) return "paper";
    if (startup === "tower" && powered && ray.intersectObject(tower,true).some(h=>!h.object.material.transparent)) return "tower";
    if (startup !== "ready") return null;
    return ray.intersectObject(display,true).length ? "screen" : null;
  };
  function aim() {
    canvas.classList.toggle("hot",shown && (shot === "paper" || !!(pointer && hit(pointer))));
  }
  function setLamp(on) {
    if (lampOn === on) return;
    lampOn = on;
    lampFade = {at:performance.now(),from:lampLevel};
    wake();
  }
  function restoreDesk({lampOn: on, caseNoteRead: read}) {
    caseNoteRead = read;
    lampOn = on;
    lampLevel = Number(on);
    lampFade = null;
    // While hidden, requireStartup() or the first frame of show() will
    // draw the restored state. Avoid drawing a lit CRT just before startup.
    if (shown || !warmFocus) redraw();
  }
  const enter = (target = "screen") => {
    if (shot !== "desk" || !entering || startup !== (target === "tower" ? "tower" : "ready")) return;
    if (target === "tower") setStartup("booting");
    const resolve = entering;
    entering = null;
    resolve(target);
  };
  // Track the mouse from before the desk appears, so a resting pointer turns
  // into a hand as soon as the thing under it becomes clickable.
  listen(window,"pointermove",e => { pointer = e; aim(); },{passive:true,capture:true});
  listen(canvas,"click",e => {
    if (shot === "paper") return readNote(false);
    const target=hit(e);
    if (target === "lamp") {
      // 来电只恢复主机待机灯，直到重启完成前按台灯仍只响开关声。
      const enabled = lampEnabled();
      if (enabled) setLamp(!lampOn);
      onLamp?.(lampOn, enabled);
    }
    if (target === "paper") {
      onSound?.("page");
      readNote(true);
    }
    if (target === "tower" || target === "screen") enter(target);
  });
  listen(root,"contextmenu",e => e.preventDefault());
  // 桌前不认按键（2026-12-18）：收起纸条、推近显示器都要用鼠标点

  return {
    root,
    // Workbench shortcuts use the same camera, lamp and startup transitions.
    get lampOn() { return lampOn; },
    get lampEnabled() { return lampEnabled(); },
    enter,
    readNote,
    previewPower(mode) {
      const off = mode === "off", recovery = mode === "return";
      restarting = off || recovery;
      caseNoteRead = mode !== "start";
      if (restarting || !caseNoteRead) {
        lampOn = !caseNoteRead;
        lampLevel = Number(lampOn);
        lampFade = null;
      }
      setStartup(off || recovery ? "tower" : caseNoteRead ? "ready" : "paper");
      this.setPower(!off);
      wake();
    },
    restoreDesk,
    setLamp,
    requireStartup(readFirst = true) {
      restarting = !readFirst;
      setStartup(readFirst && !caseNoteRead ? "paper" : "tower");
      redraw();
    },
    // Restore the standby page only once the 2D screen covers the tube.
    finishStartup() {
      restarting = false;
      if (startup === "booting") setStartup("ready");
    },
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
    // Resolves with the clicked device, or false if the visit is cancelled.
    wait(abort) {
      return new Promise(resolve => {
        if (abort?.aborted || closed) return resolve(false);
        entering = resolve;
        aim();
        abort?.addEventListener("abort",() => {
          if (entering === resolve) { entering = null; resolve(false); }
        },{once:true});
      });
    },
    // Push in to the screen; the caller fades the 2D screen in over the
    // standby page on arrival, and out before leave().
    async focus(clock) {
      if (clock) {
        bootClock = clock;
        await new Promise(resolve => setTimeout(resolve,Math.max(0,BOOT_AUDIO.focus-clock.now())));
        if (closed) return;
        built.computer(true);
        glass.material.userData.startup.value.y = 0;
        bootClock = null;
      }
      await fly(focus,PUSH,"screen");
    },
    leave() {
      glow(STANDBY_RED,FOCUS_SPILL);
      return fly(desk,PULL,"desk");
    },
    // Power cut: the tube and lamps go dark. Only the window stays lit.
    setPower(on) {
      powered = on;
      if (shot !== "paper") labelDesk();
      built?.power(on);
      aim();
      redraw();
    },
    setProgress,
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
