import * as T from "three";
import { box, contact, drum, group, mesh, tube } from "./computer.js";
import { black, dark, mat, steel, texture } from "./materials.js";

// A folded steel shade. The last two facets at each end are the clipped
// corners of the pressing. Separate the lining from the rolled outer lip.
function shell(parent,material,bottom,top) {
  function ring([y,x,z,r]) {
    return [[-x+r,y,z],[x-r,y,z],[x,y,z-r],[x,y,-z+r],
      [x-r,y,-z],[-x+r,y,-z],[-x,y,-z+r],[-x,y,z-r]];
  }
  const a=ring(bottom), b=ring(top), vertices=[];
  for(let i=0;i<8;i++){
    const j=(i+1)%8;
    vertices.push(...a[i],...a[j],...b[j],...a[i],...b[j],...b[i]);
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute("position",new T.Float32BufferAttribute(vertices,3));
  const uv=[];
  for(let i=0;i<vertices.length;i+=3) uv.push(.5+vertices[i]/15,vertices[i+1]/2.4);
  geometry.setAttribute("uv",new T.Float32BufferAttribute(uv,2));
  geometry.computeVertexNormals();
  return mesh(parent,geometry,material,0,0,0);
}

export function taskLamp(scene,surfaces) {
  const body=group(scene,"办公台灯",36.4,0,-5.4);
  const paint=surfaces.age(mat(0x405c50,null,.56),"paint");
  const edge=surfaces.age(mat(0x597066,null,.43),"metal");
  const iron=surfaces.age(mat(0x494b44,null,.49),"metal");
  const ivory=mat(0xe0cca2,undefined,.36);
  contact(body,0,0,12.5,10,.6);
  box(body,black,0,.37,0,12.3,.68,9.8,.18,1);
  box(body,paint,0,1.12,0,12.7,1.04,10.2,.32,1);
  box(body,edge,0,1.6,0,12.1,.12,9.6,.06,1);
  box(body,paint,0,1.76,0,11.95,.27,9.5,.12,1);
  box(body,black,-1.7,1.95,2.3,3.3,.27,3.15,.11,1);
  const rocker=box(body,ivory,-1.7,2.18,2.3,2.67,.65,2.55,.1,1);
  for(let i=0;i<5;i++) box(body,iron,1.1+i*.5,1.91,2.35,.16,.08,2.6);
  const bracket=group(body,"折臂",0,0,-1.45);
  box(bracket,iron,1,2.8,-1.6,3.5,1.9,3.6,.14,1);
  const foot=[1,4], elbow=[6.1,13.6], neck=[-1,26.7];
  function arm([x,y],[u,v],z) {
    const bar=box(bracket,iron,(x+u)/2,(y+v)/2,z,1.05,Math.hypot(u-x,v-y),.51,.07,1);
    bar.rotation.z=Math.atan2(x-u,v-y);
  }
  for(const z of [-2.7,-.5]){
    arm(foot,elbow,z);
    arm(elbow,neck,z);
  }
  for(const [x,y] of [foot,elbow,neck]){
    drum(bracket,dark,x,y,-1.6,1.18,3.2,1.18,12).rotation.x=Math.PI/2;
    drum(bracket,steel,x,y,.1,.82,.35,.82,12).rotation.x=Math.PI/2;
    drum(bracket,iron,x,y,.37,.5,.21,.5,6).rotation.x=Math.PI/2;
    box(bracket,black,x,y,.49,.67,.11,.04).rotation.z=.48;
  }
  tube(body,black,.15,[[0,1,-5],[0,.35,-8],[-3,.23,-13],[-6,.23,-22],[-8,-1,-35]]);
  tube(bracket,black,.16,[[1,3,-1.6],[5,10,-1.6],[7.45,14,-1.6],[4,20.1,-1.6],[-1,26,-1.6]],20);
  box(bracket,iron,-2,26.7,1.1,2.3,1.65,5.4,.12,1);
  const hood=group(body,"搪瓷灯罩",-3.5,24,2.9,-.12);
  hood.rotation.order="YXZ";
  hood.rotation.x=-.285;
  hood.rotation.z=-.155;
  const lip=[0,7.25,4.25,.66], shoulder=[.52,7.16,4.16,.61], top=[4.6,5,2.36,.42];
  shell(hood,edge,lip,shoulder);
  shell(hood,paint,shoulder,top);
  box(hood,paint,0,4.66,0,9.98,.24,4.68,.2,1);
  box(hood,iron,0,4.95,0,5.2,.45,2.6,.14,1);
  for(let i=-4;i<=4;i++){
    const slit=box(hood,black,i*.73,3.64,2.82,.33,.94,.09);
    slit.rotation.x=-.415;
  }
  // A recessed reflector under the hood hides the hot filament.
  const liner=mat(0xddd0ac);
  liner.side=T.BackSide;
  liner.emissiveMap=texture(128,32,c=>{
    const glow=c.createRadialGradient(62,26,2,62,26,66);
    glow.addColorStop(0,"#fff4d7");
    glow.addColorStop(.38,"#edc48b");
    glow.addColorStop(.8,"#b27b47");
    glow.addColorStop(1,"#75462b");
    c.fillStyle=glow;
    c.fillRect(0,0,128,32);
  });
  shell(hood,liner,[.05,7.04,4.04,.56],[2.4,5.84,3,.48]);
  const core=mat(0xf6e7c9);
  box(hood,core,0,2.26,0,11.5,.22,5.8,.1,1);
  const seam=mat(0xb69e72);
  shell(hood,seam,lip,[.05,7.04,4.04,.56]);

  // Fixed aim and cached shadows. A broad, dim bounce from the desk
  // reaches the green wall behind the lamp, outside the spot cone.
  const task=new T.SpotLight(0xffc17a,0,81,.92,.74,2);
  task.position.set(31.5,23,-2);
  task.target.position.set(15,0,14);
  task.castShadow=true;
  task.shadow.mapSize.set(512,512);
  Object.assign(task.shadow,{normalBias:.055,bias:-.0003,radius:3});
  const spill=new T.PointLight(0xffb973,0,62);
  spill.position.set(30,19,-23);
  scene.add(task,task.target,spill);
  function light(level,on,crt) {
    rocker.rotation.x=on ? .22 : -.22;
    task.intensity=650*level;
    spill.intensity=126*level;
    // Glancing reflections off the enamel and hinge edges help locate
    // the unlit switch by the CRT alone. Both disappear in a power cut.
    const glint=crt*(1-level);
    paint.emissive.setRGB(.007*level+.021*glint,.011*level+.018*glint,.006*level+.014*glint);
    iron.emissive.setRGB(.008*level+.028*glint,.004*level+.021*glint,.002*level+.017*glint);
    edge.emissive.setRGB(.015*level+.041*glint,.009*level+.034*glint,.003*level+.028*glint);
    ivory.emissive.setRGB(.038*level+.078*glint,.020*level+.056*glint,.008*level+.033*glint);
    liner.emissive.setHex(0xffbf79).multiplyScalar(.95*level);
    core.emissive.setHex(0xffca87).multiplyScalar(.72*level);
    seam.emissive.setHex(0xffab5d).multiplyScalar(.31*level);
  }
  return {body,light};
}
