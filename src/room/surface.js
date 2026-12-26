import * as T from "three";

// Orthographic wear masks for the fixed front panels. Project the assembled
// parts (in cm) so a deposit can cross from a button recess onto the surround.
// R: dirt trapped in joints, G: exposed ridges, B: finger polish.
const masks=new Map();
function panelMask(front){
  const {root,opening}=front;
  root.updateWorldMatrix(true,true);
  const local=root.matrixWorld.clone().invert();
  const span=48;
  if(!masks.has(root.name)){
    const canvas=document.createElement("canvas");
    canvas.width=canvas.height=960;
    const c=canvas.getContext("2d"), scale=canvas.width/span;
    c.fillRect(0,0,canvas.width,canvas.height);
    c.setTransform(scale,0,0,-scale,canvas.width/2,canvas.height/2+front.y*scale);
    c.globalCompositeOperation="lighter";
    function outline(x,y,w,h,r,button=false){
      c.beginPath();
      c.roundRect(x-w/2,y-h/2,w,h,r);
      for(const [width,red] of [[.76,19],[.39,39],[.18,75]]){
        c.lineWidth=width;
        c.strokeStyle="rgb("+red+",0,0)";
        c.stroke();
      }
      c.lineWidth=.095;
      c.strokeStyle="#00ed00";
      c.stroke();
      if(button){
        const radius=Math.max(w*.52,h*.86);
        const touch=c.createRadialGradient(x,y,0,x,y,radius);
        touch.addColorStop(0,"#0000ff");
        touch.addColorStop(1,"#000000");
        c.fillStyle=touch;
        c.fillRect(x-radius,y-radius,2*radius,2*radius);
      }
    }
    if(opening) outline(0,opening.y,opening.width,opening.height,opening.corner);
    root.traverse(obj=>{
      if(!obj.isMesh || !obj.material.isMeshStandardMaterial || obj.material.alphaTest) return;
      const geo=obj.geometry;
      if(!geo.boundingBox) geo.computeBoundingBox();
      const bounds=geo.boundingBox.clone().applyMatrix4(new T.Matrix4().multiplyMatrices(local,obj.matrixWorld));
      if(bounds.max.z<front.z-.01) return;
      const {x,y}=bounds.getCenter(new T.Vector3());
      const {x:w,y:h}=bounds.getSize(new T.Vector3());
      if(w<.08 || h<.08) return;
      const button=!obj.material.map && w<4 && h>.5;
      outline(x,y,w,h,.08,button);
    });
    const map=new T.CanvasTexture(canvas);
    map.anisotropy=4;
    masks.set(root.name,map);
  }
  const projection=new T.Matrix4().makeScale(1/span,1/span,1);
  projection.setPosition(.5,.5-front.y/span,-front.z);
  return {map:masks.get(root.name),projection:projection.multiply(local),bezel:!!opening};
}

// One repeatable tile in object space, stored as data (no sRGB decoding).
// R pores, G abrasion, B broad mottling, A plaster / paint chips.
function stock(){
  const size=512, data=new Uint8ClampedArray(size*size*4);
  let seed=19991224;
  const rand=()=>(seed=seed*16807%2147483647)/2147483647;
  const field=Float32Array.from({length:size*size},rand);
  const at=(x,y)=>field[(x&511)+((y&511)<<9)];
  function noise(x,y,s) {
    const i=x>>s,j=y>>s,k=1<<s;
    let a=(x%k)/k,b=(y%k)/k;
    a*=a*(3-2*a); b*=b*(3-2*b);
    const next=(n)=>(n+1)%(size>>s);
    return (1-b)*((1-a)*at(i,j)+a*at(next(i),j))+b*((1-a)*at(i,next(j))+a*at(next(i),next(j)));
  }
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const i=(y*size+x)*4;
    data[i]=rand()*255;
    data[i+1]=104*rand()+80*noise(x,y,2);
    data[i+2]=135*noise(x,y,6)+70*noise(y,x,4)+50*noise(x,y,3);
    data[i+3]=103*noise(y,x,3)+77*noise(x,y,2)+75*rand();
  }
  for(let i=0;i<150;i++){
    const x=rand()*size,y=rand()*size,slope=rand()-.5,n=3+rand()**4*80;
    for(let j=0;j<n;j++)data[4*(((y+j*slope)&511)*size+((x+j)&511))+1]=244;
  }
  const tex=new T.DataTexture(new Uint8Array(data.buffer),size,size);
  tex.wrapS=tex.wrapT=T.RepeatWrapping;
  tex.magFilter=T.LinearFilter;
  tex.minFilter=T.LinearMipmapLinearFilter;
  tex.generateMipmaps=true;
  tex.needsUpdate=true;
  return tex;
}

const materials={
  plaster:[41,.6,.44,.059],
  paint:[28,.46,.65,.045],
  metal:[14,.23,.26,.04],
  plastic:[12,.28,.14,.026],
};

// Hard surfaces use centimetres, so small keys and full-width panels share
// the same grain size. World offsets break repetition across adjacent parts.
const properties=`
  #ifdef ROOM_PANEL
    uniform sampler2D panelMask;
    varying vec3 panelPos;
  #endif
  uniform sampler2D stock;
  uniform float wear;
  uniform vec4 surface;
  varying vec3 place,axis;
  vec4 sampleStock(vec3 p){
    vec3 k=axis*axis;
    k*=k;
    k/=max(.0001,k.x+k.y+k.z);
    return texture2D(stock,p.yz)*k.x+texture2D(stock,p.xz)*k.y+texture2D(stock,p.xy)*k.z;
  }
`;
const weather=`
  vec3 cm=place/surface.x;
  vec4 mid=sampleStock(cm), large=sampleStock(cm*.27+.31);
  float pore=mid.r-.5, dust=large.b-.5;
  float chip=smoothstep(.62,.74,mid.a*.53+large.b*.33+mid.b*.14);
  float scratch=smoothstep(.71,.93,mid.g);
  float spots=mid.b+mid.a+large.b-1.5;
  float vertical=texture2D(stock,vec2(cm.x+cm.z,cm.y*.09)).b;
  float stain=smoothstep(.53,.8,vertical)*(.5+dust)*(1.-abs(axis.y));
  float chipped=surface.z*chip;
  vec3 aged=diffuseColor.rgb*(1.+surface.y*(spots*.91+pore*.52-stain));
  aged*=mix(vec3(1.),vec3(.82,.70,.51),chip*.74);
  aged*=1.-scratch*.27;
  #ifdef ROOM_PAINT
    aged=mix(aged,vec3(.27,.23,.17)*(.77+pore*.39),chipped);
  #endif
  #ifdef ROOM_PLASTER
    aged*=1.-.32*smoothstep(.22,.52,spots+stain*.53);
    float fissure=place.x-31.-(place.y-35.)*.27-2.*mid.b-.76*mid.a;
    aged*=1.-.63*(1.-smoothstep(.028,.13,abs(fissure)))*smoothstep(33.,40.,place.y);
  #endif
  #ifdef ROOM_PLASTIC
    // Group the oxidation into broken patches which survive the desk's
    // coarse grid. The existing seams and ridges still locate the wear.
    float oxidation=smoothstep(.48,.77,large.b+mid.b*.24);
    aged*=vec3(1.-.13*oxidation,1.-.19*oxidation,1.-.32*oxidation);
    // Dust settles on upper faces. Finger polished surfaces retain the
    // mould texture at the edges but have smoother islands in the middle.
    float polished=1.-step(.54,roughness);
    aged*=1.-.14*max(axis.y,0.)*(1.-polished)*smoothstep(.36,.86,mid.b);
  #endif
  #ifdef ROOM_PANEL
    vec3 mask=texture2D(panelMask,panelPos.xy).rgb*step(-.2,panelPos.z)*abs(axis.z);
    float deposit=mask.r*clamp(.74+2.2*spots+1.18*pore,0.,1.65);
    float nick=mask.g*smoothstep(.43,.69,mid.a+spots*.56+scratch*.45);
    float touch=mask.b*smoothstep(.24,.64,mid.b+.25*spots);
    aged*=1.-min(.68,deposit)*vec3(.85,.94,1.)-.15*touch;
    aged+=vec3(.51,.44,.36)*nick;
  #endif
  diffuseColor.rgb=mix(diffuseColor.rgb,aged,wear);
  float relief=(pore*.45+spots*.63-chipped*.74-scratch*.48)*wear;
  #ifdef ROOM_PANEL
    relief+=wear*(deposit*.29-nick*.64);
  #endif
`;

let shared;
export function roomSurfaces(){
  const tile=shared??=stock(), strength={value:1};
  const bezelShade={value:0};
  function age(material,kind,panel){
    material.defines={...material.defines,["ROOM_"+kind.toUpperCase()]:1};
    if(panel) material.defines.ROOM_PANEL=1;
    if(panel?.bezel) material.defines.ROOM_BEZEL=1;
    material.onBeforeCompile=shader=>{
      Object.assign(shader.uniforms,{stock:{value:tile},wear:strength,surface:{value:new T.Vector4(...materials[kind])}});
      if(panel){
        shader.uniforms.panelMask={value:panel.map};
        shader.uniforms.toPanel={value:panel.projection};
        shader.vertexShader="uniform mat4 toPanel; varying vec3 panelPos;\n"+shader.vertexShader;
      }
      // Soft close-up fill follows the recessed lip. Keep wear low-contrast
      // so the mould texture doesn't compete with the screen.
      if(panel?.bezel){
        shader.uniforms.bezelShade=bezelShade;
        shader.fragmentShader="uniform float bezelShade;\n"+shader.fragmentShader.replace("#include <opaque_fragment>",`
          vec3 plastic=mix(diffuse,diffuseColor.rgb,.38);
          vec3 housing=plastic*vec3(.033,.021,.020)*(.6+.4*abs(axis.z));
          housing+=.05*min(outgoingLight,vec3(.02));
          outgoingLight=mix(outgoingLight,housing,bezelShade);
          #include <opaque_fragment>
        `);
      }
      shader.vertexShader="varying vec3 place,axis;\n"+shader.vertexShader.replace("#include <begin_vertex>",`
        #include <begin_vertex>
        #ifdef ROOM_PANEL
          panelPos=(toPanel*modelMatrix*vec4(position,1.)).xyz;
        #endif
        place=position+modelMatrix[3].xyz;
        axis=normal;
      `);
      shader.fragmentShader=properties+shader.fragmentShader
        .replace("#include <map_fragment>","#include <map_fragment>\n"+weather)
        .replace("#include <roughnessmap_fragment>",`
          #include <roughnessmap_fragment>
          roughnessFactor=clamp(roughnessFactor+relief*.21+wear*(stain*.16+chipped*.22),.18,.99);
          #ifdef ROOM_PLASTIC
            roughnessFactor*=1.-polished*.33*smoothstep(.43,.66,mid.b)*min(1.,wear);
          #endif
          #ifdef ROOM_PANEL
            roughnessFactor=clamp(roughnessFactor+wear*(deposit*.36-touch*.49+nick*.12),.24,1.);
          #endif
        `)
        .replace("#include <normal_fragment_maps>",`
          #include <normal_fragment_maps>
          vec3 dx=dFdx(vViewPosition),dy=dFdy(vViewPosition);
          vec3 a=cross(normal,dy), b=cross(dx,normal);
          float det=dot(dx,a);
          vec3 slope=a*dFdx(relief)+b*dFdy(relief);
          normal=normalize(normal-sign(det)*surface.w*slope/max(.0001,abs(det)));
        `);
    };
    return material;
  }
  return {age,panelMask,strength,bezelShade,dispose(){
    tile.dispose();
    for(const map of masks.values()) map.dispose();
  }};
}
