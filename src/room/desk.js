import * as T from "three";
import { LAMP_OFF, LAMP_ON, box, group, keyboard, plane, tube, workstation } from "./computer.js";
import { computerPlastic, dark, mat, steel, texture } from "./materials.js";
import { roomSurfaces } from "./surface.js";
import { taskLamp } from "./task-lamp.js";
import { tabletop } from "./wood.js";
import { winterPane } from "./window.js";

// The standby page stores coverage only. The glass shader lights it.
// The 12 px pixel font, enlarged without smoothing so it stays a raster.
function pixelText(c,text,cx,y,scale,gap) {
  const small=document.createElement("canvas");
  small.width=text.length*(12+gap); small.height=16;
  const s=small.getContext("2d");
  s.font='12px "Fusion Pixel", monospace'; s.fillStyle="#fff"; s.textBaseline="top";
  [...text].forEach((k,i)=>s.fillText(k,i*(12+gap)+gap/2,2));
  // Snap the font's soft edges to whole pixels.
  const data=s.getImageData(0,0,small.width,small.height);
  for(let i=3;i<data.data.length;i+=4) data.data[i]=data.data[i]>110?255:0;
  s.putImageData(data,0,0);
  c.imageSmoothingEnabled=false;
  c.drawImage(small,Math.round(cx-small.width*scale/2),y,small.width*scale,small.height*scale);
  c.imageSmoothingEnabled=true;
}
function standby(c,w,h) {
  const page=document.createElement("canvas");
  page.width=w; page.height=h;
  const g=page.getContext("2d");
  g.fillStyle="#fff"; g.textAlign="center"; g.textBaseline="alphabetic";
  // Sized to stay legible from the desk, where the glass is a few hundred
  // pixels wide.
  const base=Math.round(h*.5);
  g.font='240px "VT323", monospace';
  g.letterSpacing="26px";
  g.fillText("TS-2000",w/2+13,base);
  g.letterSpacing="0px";
  g.globalAlpha=.18;
  g.fillRect(w/2-230,base+44,460,3);
  g.globalAlpha=1;
  pixelText(g,"沙盘推演系统",w/2,base+86,5,10);
  const cursor=[Math.round(w/2-14),base+228,28,6];

  // Pack the beam, lateral bleed and broad scatter into RGB once. The
  // two blurs are independent of the room bloom and cost no extra passes.
  c.save();
  c.fillStyle="#000"; c.fillRect(0,0,w,h);
  c.globalCompositeOperation="lighter";
  g.globalCompositeOperation="source-in";
  for(const [color,blur,offset] of [["#f00",0,0],["#0f0",3,3],["#00f",17,0]]){
    g.fillStyle=color;
    g.fillRect(0,0,w,h);
    c.filter=blur ? `blur(${blur}px)` : "none";
    c.globalAlpha=offset ? .5 : 1;
    c.drawImage(page,-offset,0);
    if(offset) c.drawImage(page,offset,0);
  }
  c.restore();
  return cursor;
}
// The glass texture. userData.cursor is the blinking cursor's box in UV
// (x0, y0, x1, y1, y up), drawn by the glass shader (computer.js).
function monitor() {
  let cursor;
  const map=texture(1712,963,(c,w,h)=>{ cursor=standby(c,w,h); });
  map.colorSpace=T.NoColorSpace;
  const [x,y,cw,ch]=cursor, {width:w,height:h}=map.image;
  map.userData.cursor=[x/w,1-(y+ch)/h,(x+cw)/w,1-y/h];
  return map;
}

// Frost forms in the cold bottom seam. Combine fine granular ice with
// irregular connected patches, leaving the sight line to the lamp clear.
function frost(w,h) {
  let seed=7524;
  const rand=()=>(seed=seed*16807%2147483647)/2147483647;
  const grain=new Float32Array(256*256);
  for(let i=0;i<grain.length;i++) grain[i]=rand();
  const at=(x,y)=>grain[(x&255)+((y&255)<<8)];
  function noise(x,y) {
    const i=Math.floor(x),j=Math.floor(y);
    const dx=x-i,dy=y-j;
    return (at(i,j)*(1-dx)+at(i+1,j)*dx)*(1-dy)+(at(i,j+1)*(1-dx)+at(i+1,j+1)*dx)*dy;
  }
  // Data texture keeps the distortion and condensation channels intact
  // even where the frost coverage in alpha is zero.
  const data=new Uint8ClampedArray(w*h*4);
  for(let y=0;y<h;y++) for(let x=0;x<w;x++) {
    const edge=Math.min(x,w-x,y,(h-y)*.56);
    const n=noise(x*.018,y*.022)*.5+noise(x*.065,y*.051)*.26+
      noise(x*.16,y*.2)*.16+rand()*.08;
    const crust=Math.min(1,Math.max(0,n*3.2-.84-edge*.028));
    const fog=Math.exp(-edge*.039);
    const i=((h-1-y)*w+x)*4;
    const cloud=noise(x*.008,y*.006)*.54+n*.3+noise(x*.092,y*.008)*.16;
    data[i]=255*noise(x*.067,y*.05);
    data[i+1]=255*(.33+.75*(cloud-.5)+.49*Math.exp(-edge*.018));
    data[i+2]=255*noise(x*.05+76,y*.053);
    data[i+3]=(crust*crust*155+fog*55)*(.38+rand()*.62);
  }
  const film=new T.DataTexture(new Uint8Array(data.buffer),w,h);
  film.magFilter=T.LinearFilter;
  film.minFilter=T.LinearMipmapLinearFilter;
  film.generateMipmaps=true;
  film.needsUpdate=true;
  return film;
}

export function buildDesk(scene,initialSky,look,workstationOptions) {
  const desk=group(scene,"桌面");
  tabletop(desk);
  const screen=monitor();
  const panels=workstation(desk,screen,workstationOptions);
  keyboard(desk);
  const glass=desk.getObjectByName("Convex glass");
  const surfaces=roomSurfaces();
  const readingLamp=taskLamp(scene,surfaces);
  // Keep library materials immutable. The two faceplates need separate
  // finishes since each has its own local projection.
  function dress(root,panel){
    const skins=new Map();
    root.traverse(obj=>{
      const m=obj.material;
      if(!m?.isMeshStandardMaterial||m.map||m.defines.ROOM_PANEL) return;
      if(!skins.has(m)) skins.set(m,surfaces.age(m.clone(),m===computerPlastic.metal?"metal":"plastic",panel));
      obj.material=skins.get(m);
    });
  }
  for(const panel of panels) dress(panel.root,surfaces.panelMask(panel));
  dress(desk);
  const green=surfaces.age(mat(0x465340,null,.7),"paint");
  const plaster=surfaces.age(mat(0x9c9a88,null,.96),"plaster");
  const frame=surfaces.age(mat(0x555247,null,.73),"paint");
  // Extended wall, wainscot and desk pedestal visible beyond the old 16:9 crop.
  box(scene,green,-96,-19,-44,300,108,4);
  box(scene,plaster,-96,84,-44,300,98,4);
  box(scene,green,-96,34.6,-41.8,300,1,.4);
  box(scene,frame,-96,-69,-41,300,8,2);
  box(scene,dark,-96,-75,54,300,4,200);
  box(desk,mat(0x301e14),-38,-38,-6,26,68,62,.3,1);
  const win=group(scene,"窗",54,0,0,-Math.PI/2);
  box(win,green,50,-17,0,200,56,6);
  box(win,frame,50,12,1,200,3,10,.09,1);
  box(win,dark,-14,13.67,1,58,.34,7);
  box(win,frame,-14,14.19,2.8,58,.8,4.7);
  box(win,plaster,50,107,0,200,28,6);
  for(const z of [-41,13,95,142]) {
    box(win,frame,z,53,0,4,81,6,.07,1);
    box(win,dark,z,53,1,5.2,81,1.1);
    box(win,green,z,53,3.2,3.8,81,1.3,.07,1);
    box(win,steel,z,53,3.9,.32,81,.2);
  }
  for(const y of [15,80,92]){
    box(win,frame,50,y,0,200,3,6,.08,1);
    box(win,dark,-14,y,1,51,3.65,.5);
    box(win,frame,-14,y,1.7,51,3.32,.8);
  }
  box(win,steel,14,34,4,2.6,10,1,.4);
  box(win,dark,14,35,5,1.5,6,1.4,.4);
  const pane=winterPane(frost(512,608),look);
  plane(win,pane.material,-14,47.5,0,54,65);
  plane(win,pane.material,54,47.5,0,82,65);
  const pipe=mat(0xb7a886);
  for(let i=0;i<13;i++) box(win,pipe,44+5*i,-14,7,3.8,42,9,1.8);
  tube(win,pipe,1.7,[[4,7,7],[33,7,7],[40,6,7],[46,3,7]]);
  // Desaturate diffuse bounce. Only the window-facing edges catch blue.
  const ambient=new T.HemisphereLight();
  // Snow reflected through the broad right pane. Unlike direct light this
  // reaches into the shade behind the monitor. No warm ceiling light at dawn.
  let sky, skyBounce;
  const skylight=new T.PointLight(0x91c5ef,0,109);
  skylight.position.set(43,36,11);
  scene.add(skylight);
  const side=new T.DirectionalLight();
  side.castShadow=true;
  Object.assign(side.shadow.camera,{left:-95,right:95,top:85,bottom:-85,near:1,far:250});
  side.shadow.mapSize.set(1024,1024); side.shadow.normalBias=.12; side.shadow.bias=-.0003;
  const overhead=new T.PointLight(0xffebc7,0,190);
  overhead.position.set(-42,83,44);
  // Keep the tube's spill near the housing and keys. The falloff radius
  // also sets the far plane for the cached shadows, so keep it fixed.
  const phosphor=[-11.5,11.5].map(x=>{
    const source=new T.PointLight(0xff6045,0,42);
    source.position.set(x,19.4,11.5);
    source.castShadow=true;
    source.shadow.mapSize.set(256,256);
    Object.assign(source.shadow,{normalBias:.055,bias:-.00045,radius:5,intensity:.42});
    return source;
  });
  // Weak spill from the lit room behind the typist catches the worn front edge.
  const bounce=new T.PointLight(0xffdfbc,0,77);
  bounce.position.set(-27,23,53);
  // The tower blinks both at startup and when power returns.
  scene.updateMatrixWorld(true);
  const towerLed=scene.getObjectByName("Tower lamp");
  const keyboardLed=scene.getObjectByName("Keyboard lamp");
  const halo=new T.PointLight(LAMP_ON,0,7,2);
  towerLed.getWorldPosition(halo.position).add(new T.Vector3(0,.4,1.6));
  scene.add(ambient,side,overhead,...phosphor,bounce,halo);
  const face=glass.material.userData;
  let powered=true, computerOn=true, lit=1;
  function spill() {
    for(const source of phosphor) source.intensity=face.power.value*238*lit;
  }
  function setLamp(level,on,wide){
    const output=powered ? level : 0;
    // Keep the rim legible in close-up, following the fading ceiling light.
    // At dawn suppress the right-hand window reflection early in the fade.
    const nightShade=powered ? .18+Math.min(.4,sky.ceiling*.003) : 0;
    const dawn=Math.min(1,sky.dawn*2);
    surfaces.bezelShade.value=(1-wide)*T.MathUtils.lerp(nightShade,1,1-(1-dawn)**3);
    // A little bounced lamplight keeps the paper and far keys visible.
    bounce.intensity=powered ? sky.ceiling*.22+20*wide+85*level : 0;
    readingLamp.light(output,on,face.power.value*lit);
    face.taskLight.value=output*wide;
  }
  // Only the window light changes direction. Keep the fixed lamps' cached
  // shadows and the computer's current power/boot state across stages.
  function setWeather(next) {
    sky=next;
    pane.setWeather(sky);
    const morning=sky.dawn**1.5;
    ambient.color.setHex(0x999792).lerp(new T.Color(0x98b4c5),morning);
    ambient.groundColor.setHex(0x393330).lerp(new T.Color(0x485760),morning);
    skyBounce=620*morning;
    skylight.intensity=skyBounce;
    side.color.set(sky.light);
    const position=new T.Vector3(100,42,14).lerp(new T.Vector3(100,62,-16),Math.min(1,sky.lamp*3));
    if(!side.position.equals(position)){
      side.position.copy(position);
      side.shadow.needsUpdate=true;
    }
    roomLight();
  }
  function morningLight(k) {
    // The sill catches light first, then the diffuse patch spreads indoors.
    side.intensity=sky.intensity*(.68+.32*k);
    face.windowLight.value=Math.min(1,side.intensity*2);
    ambient.intensity=sky.fill*(.55+.45*k);
    skylight.intensity=skyBounce*(.34+.66*k);
  }
  // Power cut: the tube, its red glow, the ceiling lamp and the indicator
  // lamps go out; only the light from the window is left.
  function power(on) {
    powered=on;
    computer(computerOn);
    roomLight();
  }
  function roomLight() {
    // Lose the surrounding building's spill at night. The streetlamp stays
    // visible, and shutting down at dawn doesn't dim the daylight.
    const blackout=!powered && sky.lamp>0;
    ambient.intensity=sky.fill*(blackout ? .37 : 1);
    side.intensity=sky.intensity*(blackout ? .76 : 1);
    face.windowLight.value=Math.min(1,side.intensity*2);
    overhead.intensity=powered?sky.ceiling:0;
  }
  function computer(on) {
    computerOn=on;
    const active=powered && on;
    face.power.value=Number(active);
    spill();
    peripheralLeds(active);
    towerLed.material.color.setHex(active?LAMP_ON:LAMP_OFF);
    halo.intensity=0;
  }
  function peripheralLeds(on) {
    keyboardLed.material.color.setHex(powered && computerOn && on ? LAMP_ON : LAMP_OFF);
  }
  function towerBlink(on) {
    towerLed.material.color.setHex(on?LAMP_ON:LAMP_OFF);
    halo.intensity=on?5:0;
  }
  // The light the picture casts: colour, and level 1 for the standby page.
  function glow(color,level) {
    lit=level;
    for(const source of phosphor) source.color.copy(color);
    spill();
  }
  function prepare(renderer,camera,visible,time) {
    surfaces.strength.value=look.wear;
    if(side.shadow.needsUpdate) renderer.shadowMap.needsUpdate=true;
    if(visible) pane.prepare(renderer,camera,face.power.value*lit,time);
  }
  function dispose(){pane.dispose();surfaces.dispose();}
  setWeather(initialSky);
  return {prepare,dispose,glass:screen,power,computer,peripheralLeds,towerBlink,glow,setLamp,setWeather,morningLight,lampBody:readingLamp.body};
}
