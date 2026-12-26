// Adapted from lofi-test. Desk surface is y=0, dimensions in centimetres.
import * as T from 'three'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import {mergeGeometries,mergeVertices,toCreasedNormals} from 'three/addons/utils/BufferGeometryUtils.js'
import {computerPlastic,texture,black,dark,rubber,trim,footprint} from './materials.js'

// Positive z points towards the seated viewer.
export function group(parent,name,x=0,y=0,z=0,angle=0){
  const g=new T.Group()
  g.name=name;g.position.set(x,y,z);g.rotation.y=angle
  parent.add(g);return g
}
export function mesh(p,geo,m,x,y,z){
  const o=new T.Mesh(geo,m)
  o.position.set(x,y,z);p.add(o)
  o.castShadow=o.receiveShadow=!m.transparent
  return o
}
const boxes=new Map()
export function box(p,m,x,y,z,w,h,d,r=0,n=2){
  const key=[w,h,d,r,n].join(',')
  if(!boxes.has(key)) boxes.set(key,r?mergeVertices(new RoundedBoxGeometry(w,h,d,n,r)):new T.BoxGeometry(w,h,d))
  return mesh(p,boxes.get(key),m,x,y,z)
}
export function drum(p,m,x,y,z,r,h,base=r,n=32){
  return mesh(p,new T.CylinderGeometry(r,base,h,n),m,x,y,z)
}
export function tube(p,m,r,points,steps=32,sides=8){
  const curve=new T.CatmullRomCurve3(points.map(a=>new T.Vector3(...a)))
  return mesh(p,new T.TubeGeometry(curve,steps,r,sides,false),m,0,0,0)
}
export function plane(p,m,x,y,z,w,h,flat=false){
  const o=mesh(p,new T.PlaneGeometry(w,h),m,x,y,z)
  o.castShadow=false
  if(flat)o.rotation.x=-Math.PI/2
  return o
}
export function contact(p,x,z,w,h,radius=0,y=.04){
  const m=new T.MeshBasicMaterial({map:footprint(w,h,radius),transparent:true,opacity:.92,depthWrite:false})
  return plane(p,m,x,y,z,w+8,h+8,true)
}
const legends=new Map()
function label(p,name,x,y,z,w,h,flat=false){
  if(!legends.has(name)){
    const map=texture(128,64,c=>{
      c.fillStyle='#282824'
      c.textAlign='center';c.font='bold 48px monospace'
      c.fillText(name,64,49,125)
    })
    legends.set(name,new T.MeshStandardMaterial({map,alphaTest:.28}))
  }
  return plane(p,legends.get(name),x,y,z,w,h,flat)
}
export const LAMP_ON=0xff5924, LAMP_OFF=0x24140f
// The tower can blink on its own while the rest of the computer is off.
const indicator=()=>new T.MeshBasicMaterial({color:LAMP_ON})

// Optional illuminated lens for capsule artwork only.
function monitorIndicator(controls){
  box(controls,black,12,0,.16,1.12,.57,.12,.05)
  const lens=texture(96,36,c=>{
    c.scale(1,.375)
    const core=c.createRadialGradient(48,43,6,48,48,62)
    core.addColorStop(0,"#fffafa")
    core.addColorStop(.57,"#ffb689")
    core.addColorStop(.83,"#cc6446")
    core.addColorStop(1,"#752e26")
    c.fillStyle=core
    c.fillRect(0,0,96,96)
    c.fillStyle="#fff6"
    c.fillRect(12,12,70,6)
  })
  const led=box(controls,new T.MeshBasicMaterial({color:LAMP_ON,map:lens}),12,0,.24,.74,.28,.1,.035)
  led.name="Power lamp"
  const haze=texture(64,64,c=>{
    const falloff=c.createRadialGradient(32,32,0,32,32,32)
    falloff.addColorStop(0,"#ff552a")
    falloff.addColorStop(.45,"#ff301955")
    falloff.addColorStop(1,"#ff301900")
    c.fillStyle=falloff
    c.fillRect(0,0,64,64)
  })
  const glow=new T.MeshBasicMaterial({map:haze,transparent:true,opacity:.18,
    blending:T.AdditiveBlending,depthWrite:false})
  plane(led,glow,0,0,.055,2.1,1.3).name="Power lamp glow"
}

// The picture on the glass is the standby page, a still; the tube keeps it
// alive: a faint flicker, a slow rolling refresh band, fine grain and the
// blinking cursor (screen.userData.cursor). userData.time is the clock in
// seconds, set by the room on every frame it draws. userData.power at 0 turns
// the tube off: near-black glass, a trace of sheen from the window.
function phosphor(screen){
  const m=new T.MeshBasicMaterial({map:screen})
  const time={value:0}, power={value:1}
  const printing={value:false}
  m.onBeforeRender=renderer=>{printing.value=renderer.getRenderTarget()!==null}
  const cursor={value:new T.Vector4(...(screen.userData.cursor??[0,0,0,0]))}
  m.userData.time=time
  m.userData.power=power
  // Standby lettering and the brief warm wash when the tube starts.
  m.userData.startup={value:new T.Vector2(1,0)}
  m.userData.windowLight={value:0}
  m.userData.taskLight={value:0}
  m.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,{uTime:time,uCursor:cursor,uPower:power,uStartup:m.userData.startup,uPrinting:printing,uWindowLight:m.userData.windowLight,uTaskLight:m.userData.taskLight})
    // Refract the sightline through 4.5 mm of glass to the phosphor.
    // The mesh is unscaled. Transform the view ray back into tube space.
    const layers='varying vec2 vBeamUv, vGlance;\n'
    shader.vertexShader=layers+shader.vertexShader.replace('#include <project_vertex>',`
      #include <project_vertex>
      vec3 ray=normalize((vec4(mvPosition.xyz,0.)*modelViewMatrix).xyz);
      vec3 inside=refract(ray,normal,1./1.5);
      vBeamUv=vMapUv+inside.xy*(.45/max(.5,-dot(inside,normal)))/vec2(${APERTURE.width},${APERTURE.height});
      vGlance=ray.xy;
    `)
    shader.fragmentShader=layers+shader.fragmentShader
      .replace('void main() {',`
        uniform float uTime, uPower, uWindowLight, uTaskLight;
        uniform vec2 uStartup;
        uniform bool uPrinting;
        uniform vec4 uCursor;
        float crtHash(vec2 p){
          vec3 q=fract(p.xyx*vec3(.1031,.1030,.0973));
          q+=dot(q,q.yzx+33.33);
          return fract((q.x+q.y)*q.z);
        }
        void main() {`)
      .replace('#include <map_fragment>',`
        vec2 crtUv=vBeamUv;
        vec3 masks=texture2D(map,crtUv).rgb;
        float blink=step(.45,fract(uTime*.85));
        vec2 inBox=step(uCursor.xy,crtUv)*step(crtUv,uCursor.zw);
        float cursorLight=inBox.x*inBox.y*blink;
        float roll=fract(crtUv.y*.85+uTime*.09);
        float band=smoothstep(.0,.05,roll)*(1.-smoothstep(.05,.16,roll));
        float flicker=1.+.014*sin(uTime*52.)+.009*sin(uTime*17.3);
        // Stable phosphor grains under a much weaker 12 Hz signal noise.
        vec2 cell=floor(crtUv*vec2(428.,241.));
        float coating=crtHash(cell)-.5;
        float grain=crtHash(cell+floor(uTime*12.)*vec2(17.,31.))-.5;
        float title=smoothstep(.46,.5,crtUv.y);
        masks*=uStartup.x;
        float patches=sin(crtUv.x*47.+sin(crtUv.y*29.))*sin(crtUv.y*39.-crtUv.x*23.);
        float phosphorGain=1.+.24*coating+.05*grain+.055*patches;
        // Fade unresolved raster lines before they alias on the coarse
        // room grid. Thin Chinese strokes keep more of their light.
        float row=crtUv.y*108.;
        float resolved=1.-smoothstep(.34,.57,fwidth(row));
        float scan=1.-mix(.065,.43,title)*resolved*cos(row*6.2831853);
        // Preserve the one-pixel counters in the subtitle when its mask
        // is minified. Keep the hairline above it at its original weight.
        float subtitle=1.-smoothstep(.42,.45,crtUv.y);
        float coverage=mix(masks.r,masks.r*masks.r,.72*subtitle);
        vec3 beam=vec3(.71,.127,.082)*coverage*scan*phosphorGain;
        beam+=(vec3(.087,.007,.003)*masks.g+vec3(.036,.0018,.001)*masks.b)*mix(.22,1.,title);
        beam+=vec3(.9,.37,.28)*cursorLight*uStartup.x;
        beam*=flicker*(1.+.07*band);
        float dark=1.-smoothstep(.012,.085,beam.r);
        vec2 lens=vMapUv-.5;
        float scatter=exp(-dot(lens,lens)*5.5);
        float base=(.50+.50*scatter)*(1.+1.14*coating+.52*grain+.16*band);
        vec3 tube=vec3(.0093,.0012,.0012)*scatter*scatter+vec3(.0058,.0038,.0029)*base*dark;
        tube+=beam*(1.-.38*dot(lens,lens));
        tube+=vec3(.42,.135,.078)*uStartup.y*(.34+.66*scatter)*scan*(1.+.12*coating);
        // Reflections ride the outer face as the viewer moves in.
        lens+=vGlance*vec2(.065,.11);
        float bow=lens.x+.29*lens.y*lens.y-.06*lens.y;
        float pane=smoothstep(.30,.36,bow)*(1.-smoothstep(.44,.50,bow));
        float sill=smoothstep(-.01,.055,lens.y-.31*(bow-.3));
        float sheen=smoothstep(.12,.52,lens.x)*smoothstep(-.24,.45,lens.y);
        vec3 reflection=vec3(.004,.009,.015)*uWindowLight*
          (.56*sheen+.54*pane*sill*(.82-lens.y))*(1.+.4*coating);
        vec2 streak=vec2(bow-.434,lens.y-.13+.4*(bow-.434))*vec2(10.,16.);
        reflection+=vec3(.015,.009,.004)*exp(-dot(streak,streak))*uTaskLight*(1.+.4*coating);
        vec2 edge=min(vMapUv,1.-vMapUv)*vec2(1.78,1.);
        float lip=smoothstep(.0,.042,min(edge.x,edge.y));
        diffuseColor.rgb=(mix(vec3(.001),tube,uPower)+reflection)*mix(.32,1.,lip);`)
      // The room is opaque. Reserve its otherwise unused inverse alpha for
      // the print pass so only the lit glyphs change their pixel treatment.
      .replace('#include <opaque_fragment>',`
        #include <opaque_fragment>
        if(uPrinting) gl_FragColor.a=1.-uPower*mix(.26,1.,title)*smoothstep(.01,.45,masks.r);
      `)
  }
  return m
}
// The glass opening is 16:9, the same shape as the 2D investigation screen,
// so the DOM screen can sit exactly in it. APERTURE is the visible opening in
// centimetres, centred SCREEN_Y above the chassis centre; the 2D screen is
// aligned to it GLASS_DEPTH in front of the glass edge (see index.js).
export const APERTURE={width:40,height:22.5}
const SCREEN_Y=1.3, GLASS_Z=16.57
export const GLASS_DEPTH=.6
export function workstation(root,screen,{monitorLamp=false}={}){
  const {ivory,bisque,grey}=computerPlastic
  const g=group(root,'CRT / 17 inch',0,0,-16,0)
  contact(g,0,1,30,24)
  box(g,rubber,0,.44,1,29,.86,23,.08,1)
  box(g,grey,0,1.35,1,30,1.22,24,.18,1)
  box(g,bisque,0,2.16,0,29.8,.46,25.5,.08,1)
  drum(g,dark,0,2.92,0,10,1.12,11,12)
  box(g,bisque,0,3.79,0,18,1.7,18,.12,1)
  const shell=group(g,'Tilting chassis',0,19.6,0)
  shell.rotation.x=-.065
  box(shell,bisque,0,-.4,-8,38,26,26,.36,1)
  box(shell,dark,0,0,3.7,44.95,30,1)
  box(shell,ivory,0,0,10,45.3,30.4,12,.23,1)
  for(let side of [-1,1]){
    for(let i=0;i<17;i++)box(shell,dark,side*18.99,5,-16+i,0.05,8,.39)
    for(let i=0;i<7;i++)box(shell,grey,side*22.66,6,6+i,0.04,9,.39)
  }
  // Each lip steps out towards the player. The innermost cut retains
  // the original visible radius and aperture, including the bevel inset.
  function rim(path,w,h,y,r){
    const a=w/2,b=y-h/2,t=y+h/2
    path.moveTo(-a+r,b);path.lineTo(a-r,b);path.quadraticCurveTo(a,b,a,b+r)
    path.lineTo(a,t-r);path.quadraticCurveTo(a,t,a-r,t);path.lineTo(-a+r,t)
    path.quadraticCurveTo(-a,t,-a,t-r);path.lineTo(-a,b+r);path.quadraticCurveTo(-a,b,-a+r,b)
  }
  function surround(material,w,h,outer,gap,corner,front,bevel){
    const frame=new T.Shape(), cut=new T.Path()
    rim(frame,w-2*bevel,h-2*bevel,0,outer)
    const pad=2*(gap+bevel)
    rim(cut,APERTURE.width+pad,APERTURE.height+pad,SCREEN_Y,corner)
    frame.holes.push(cut)
    const ring=toCreasedNormals(new T.ExtrudeGeometry(frame,{
      depth:front-15.98-bevel,bevelSize:bevel,bevelThickness:bevel,bevelSegments:1,curveSegments:8
    }),.52)
    const uv=ring.attributes.uv
    for(let i=0;i<uv.count;i++)uv.setXY(i,.5+uv.getX(i)/46,.5+uv.getY(i)/31)
    mesh(shell,ring,material,0,0,15.98)
    return {y:SCREEN_Y,width:APERTURE.width+2*gap,height:APERTURE.height+2*gap,corner}
  }
  // At 93% screen coverage there's only 8.5 mm vertically for the seal,
  // bevel and casing. Keep the dark gasket narrow on all four sides.
  surround(black,42.8,26.2,1.2,0,.8,17.45,.035)
  surround(trim,43,26.4,.42,.085,.62,17.54,.04)
  const front=17.72
  const opening=surround(ivory,45.3,30.4,.26,.19,.48,front,.085)
  box(shell,black,0,SCREEN_Y,16,41.5,24.5,1)
  // Leave glass behind the inner lip even at the pinched corners. UV 0..1
  // spans exactly the visible aperture, the same area as the 2D screen.
  const hx=APERTURE.width/2, hy=APERTURE.height/2
  const face=new T.PlaneGeometry(APERTURE.width+1.2,APERTURE.height+1.2,96,54)
  const pos=face.attributes.position
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i)/hx,y=pos.getY(i)/hy
    face.attributes.uv.setXY(i,.5+x*.5,.5+y*.5)
    pos.setZ(i,1.52*(1-x*x*.55-y*y*.45))
    pos.setXY(i,hx*x*(1-.01*y*y),hy*y*(1-.015*x*x))
  }
  face.computeVertexNormals()
  mesh(shell,face,phosphor(screen),0,SCREEN_Y,GLASS_Z).name='Convex glass'
  const controls=group(shell,'CRT controls',0,-12.1,front)
  box(controls,dark,0,0,.01,43.6,2.69,.06)
  box(controls,bisque,0,0,.07,43.34,2.48,.14,.045,1)
  box(controls,rubber,16,0,.16,3.94,1.58,.12)
  box(controls,ivory,16,0,.36,3.58,1.25,.38,.08,1)
  if(monitorLamp) monitorIndicator(controls)
  box(controls,dark,2.1,0,.17,8.22,1.14,.12)
  for(let i=0;i<5;i++)box(controls,grey,-1+i*1.55,0,.32,1.23,.81,.45,.05,1)
  for(let i=0;i<16;i++)box(controls,trim,-19+i*.54,0,.16,.13,1.16,.08)
  const tower=group(root,'PC tower',-36.5,0,-20,.045)
  contact(tower,0,1,18.9,41)
  box(tower,computerPlastic.metal,0,20,0,18.6,40,39,.12,1)
  box(tower,dark,0,20,18.8,18.77,39.9,.66)
  const fascia=box(tower,ivory,0,20,20.35,18.9,40,2.4,.16,1)
  // Full-width optical bay, blank face plates, then a 3½ inch drive.
  box(tower,black,0,30,21.58,16.5,17.83,.16)
  for(let i=0;i<4;i++)box(tower,[bisque,ivory,ivory,grey][i],0,36.6-i*4.4,21.75,16.19,4.2,.53,.065,1)
  box(tower,dark,0,37.14,22.04,15.34,2.25,.12)
  box(tower,bisque,0,37.14,22.15,15.05,2.02,.23,.055,1)
  label(tower,"COMPACT",-5.35,37.26,22.275,2.33,.58)
  label(tower,"disc",-5.35,36.91,22.275,2.33,.69)
  for(let i=0;i<3;i++)box(tower,trim,4+i*.44,37.13,22.27,.19,.63,.025).rotation.z=-.42
  box(tower,dark,5.89,35.24,22.04,2.37,.75,.15)
  box(tower,grey,5.89,35.24,22.21,2.05,.55,.26)
  for(const [x,r] of [[-6.69,.3],[3.66,.092]])drum(tower,black,x,35.23,22.07,r,.16).rotation.x=Math.PI/2
  box(tower,trim,-4.95,35.24,22.06,1.25,.3,.14)
  box(tower,dark,0,23.4,22.04,11.87,3.62,.14)
  box(tower,bisque,0,23.4,22.14,11.56,3.35,.19,.06,1)
  box(tower,black,0,23.88,22.26,10.36,.46,.12)
  box(tower,black,0,23.61,22.26,2.45,.65,.12)
  box(tower,grey,4.06,22.51,22.43,1.48,.77,.54,.04,1)
  box(tower,dark,-4.57,22.6,22.27,.79,.28,.09)
  box(tower,dark,0,16.67,21.59,16.5,4.25,.18)
  box(tower,bisque,0,16.66,21.82,16.2,3.96,.42,.08,1)
  box(tower,black,4.87,16.66,22.08,3.68,2.97,.19)
  box(tower,ivory,4.87,16.66,22.32,3.2,2.44,.58,.09,1)
  box(tower,grey,1.2,16.24,22.14,.88,.86,.31,.06,1)
  label(tower,"RESET",1.2,17.29,22.05,1.7,.57)
  label(tower,"POWER",-5.6,17.5,22.05,1.74,.6)
  label(tower,"HDD",-3.6,17.5,22.05,1.35,.61)
  for(let i=0;i<2;i++){
    box(tower,dark,-5.6+i*2,16.7,22.05,1.38,.68,.18)
    const led=box(tower,i?trim:indicator(),-5.6+i*2,16.7,22.18,.88,.29,.12)
    if(!i)led.name='Tower lamp'
  }
  box(tower,black,0,7.39,21.58,15.8,10.67,.13)
  const louvres=bisque.clone()
  louvres.color.multiplyScalar(.71)
  for(let i=0;i<15;i++){
    const slat=box(tower,louvres,0,2.34+i*.72,21.92,15.88,.39,.77,.04,1)
    slat.rotation.x=.24
  }
  for(const x of [-5.3,0,5.3])box(tower,trim,x,7.39,21.7,.19,10.67,.13)
  // Front projections for the wear masks, in each housing's own axes.
  fascia.geometry.computeBoundingBox()
  return [
    {root:shell,y:0,z:front,opening},
    {root:tower,y:fascia.position.y,z:fascia.position.z+fascia.geometry.boundingBox.max.z}
  ]
}
// The key skirt flares below the typing surface. Keep a tiny flat bevel
// around the legend, then a sharp change of normal at the shoulder.
function keycap(w){
  const positions=[],indices=[],uv=[],occlusion=[]
  // Keep the skirt in shade up to the bevel. At desk resolution a bright
  // shoulder otherwise reads as part of the top when the lamp comes on.
  for(const [y,inset,ao] of [[.99,0,.12],[1.3,.03,.18],[2.11,.2,.36],[2.16,.25,1]]){
    const a=w/2-inset,b=.88-inset,r=.07
    for(const [x,z] of [[-a+r,b],[a-r,b],[a,b-r],[a,-b+r],[a-r,-b],[-a+r,-b],[-a,-b+r],[-a,b-r]]){
      positions.push(x,y,z)
      uv.push(.5+x/w,.5-z/1.8)
      occlusion.push(ao,ao,ao)
    }
  }
  for(let i=0;i<24;i++){
    const j=i%8===7?i-7:i+1
    indices.push(i,j,i+8,j,j+8,i+8)
  }
  for(let i=25;i<31;i++)indices.push(24,i,i+1)
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  g.setAttribute('color',new T.Float32BufferAttribute(occlusion,3))
  g.setIndex(indices)
  return toCreasedNormals(g,.25)
}

// Cross-sections along the ball mouse, with a dark chassis below the
// independent buttons and a break in the shell just before the palm rest.
function mouseBody(parent,plastic,polish){
  const rows=[[-5.4,2.36,2.33],[-5.13,2.85,2.62],[-4.4,3.06,2.77],
    [-1.8,3.15,3.14],[.65,3.23,3.35],[.86,3.25,3.25],[2.3,3.47,3.26],
    [3.35,3.5,3.09],[4.96,3.2,2.59],[5.97,2.49,2.03],[6.45,1.37,1.38],[6.57,.25,1.06]]
  const section=(parts,material,side=0,base=false)=>{
    const points=[],uv=[],index=[]
    for(const [z,w,h] of parts){
      const edge=h*.76
      const outline=base?[[0,.11],[w*.86,.11],[w*.98,.42],[w*.98,.89],[0,.89]]:
        [[side ? .052 : 0,.92],[w,.92],[w,edge],[w*.89,h*.934],[w*.7,h*.98],[side ? .052 : 0,h]]
      const path=side?outline.map(([x,y])=>[side*x,y]):outline.concat(outline.slice(1,-1).reverse().map(([x,y])=>[-x,y]))
      const n=path.length,start=points.length/3
      for(const [x,y] of path){points.push(x,y,z);uv.push(.5+x/7,(z+5.4)/12)}
      for(let j=0;j<n;j++){
        const a=start+j,b=start+(j+1)%n
        if(start)index.push(a-n,b-n,a,b-n,b,a)
        if(j>0&&j<n-1){
          if(!start)index.push(start,a+1,a)
          if(start===(parts.length-1)*n)index.push(start,a,a+1)
        }
      }
    }
    if(side<0)index.reverse()
    const geo=new T.BufferGeometry()
    geo.setAttribute('position',new T.Float32BufferAttribute(points,3))
    geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
    geo.setIndex(index)
    mesh(parent,toCreasedNormals(geo,.72),material,0,0,0)
  }
  section(rows,rubber,0,true)
  section(rows.slice(5),plastic)
  for(const side of [-1,1])section(rows.slice(0,5),side<0?polish:plastic,side)
  box(parent,dark,0,1.65,-2.1,.22,1.55,5.1)
  tube(parent,trim,.32,[[0,1.44,-5.1],[0,1.42,-5.8],[.07,1.29,-6.55]],8)
}
export function keyboard(root){
  const {ivory,bisque,grey}=computerPlastic
  const k=group(root,'Keyboard',-2,0,17.4,-.028)
  contact(k,0,0,46.3,17.3)
  box(k,grey,0,.67,0,46,1.21,17,.09,1)
  const slope=group(k,'Keys',0,1.65,0)
  slope.rotation.x=.094
  box(slope,ivory,0,0,0,46.3,1.85,17.3,.13,1)
  // Leave a dark margin behind the raised caps at the seated viewing angle.
  for(const [x,w,back] of [[-7.6,29.9,-7.85],[10.85,5.7,-6.4],[18.55,8.1,-6.4]]){
    box(slope,black,x,.96,(7.3+back)/2,w,.25,7.3-back,.1,1)
  }
  const rows=['`1234567890-=B','TQWERTYUIOP[]','ASDFGHJKL;\'','ZXCVBNM,./','']
  // Worn keys still catch a broad highlight, without a bright specular stripe.
  const polished=ivory.clone(), polishedMod=bisque.clone()
  polished.roughness=.59
  polishedMod.roughness=.63
  const caps=new Map()
  function key(x,z,w,t,mod=false){
    const worn=w>10 || t==='ENTER' || (x>14 && /[0-9]/.test(t))
    const cap=mod ? (worn?polishedMod:bisque) : (worn?polished:ivory)
    if(!caps.has(cap))caps.set(cap,[])
    const tilt=.008*z
    caps.get(cap).push(keycap(w).translate(0,-2.16,0).rotateX(tilt).translate(x,2.16,z))
    if(t)label(slope,t,x,2.18,z,Math.min(w-.48,1.32),.66,true).rotation.x+=tilt
  }
  for(let j=0;j<5;j++){
    const z=-2.35+j*2.04
    let x=-21.86
    if(j===4){
      for(let [name,w] of [['CTRL',3],['ALT',2.6],['',14],['ALT',2.5],['FN',2.5],['CTRL',4.1]]){
        key(x+w/2,z,w-.16,name,w<9);x+=w
      }
    }else{
      const start=[0,0,2.65,3.68][j]
      if(start){key(x+start/2,z,start-.2,j===2?'CAPS':'SHIFT',true);x+=start}
      for(const [i,t] of [...rows[j]].entries()){
        const special=j===0&&t==='B'?'BS':j===1&&i===0?'TAB':null
        key(x+.95,z,1.76,special||t,!!special)
        x+=1.91
      }
      if(x<5.8)key((x+7.13)/2,z,7.13-x-.12,j===3?'SHIFT':j===2?'ENTER':'',true)
    }
    for(let i=0;i<4;i++)key(15.65+i*1.79,z,1.65,'789/456*123-0.++    '[j*4+i],i===3)
    for(let i=0;i<3;i++)if(j!==2&&(j!==3||i===1))key(9.03+i*1.82,z,1.66,'',true)
  }
  for(let i=0;i<14;i++)key(-21+i*2.08,-5.55,1.75,!i?'ESC':i===13?'PAUSE':'F'+i,true)
  for(const [material,parts] of caps){
    const finish=material.clone()
    finish.vertexColors=true
    // Cast onto the case, but use the baked skirt shading between keys.
    // Filtered lamp shadows span several pixels of a neighbouring key.
    mesh(slope,mergeGeometries(parts),finish,0,0,0).receiveShadow=false
  }
  for(let i=0;i<3;i++){
    const led=box(slope,i?dark:indicator(),16+i*1.8,1.12,-7,.91,.18,.35)
    if(!i)led.name='Keyboard lamp'
  }
  const pad=group(root,'Mouse pad',32,0,17.4,-.07)
  box(pad,rubber,0,.18,0,19,.35,22,.18)
  const m=group(pad,'Ball mouse',-.26,0,.3,-.11)
  contact(m,0,0,6.6,10.8,3,.4)
  const mousePolish=bisque.clone()
  mousePolish.roughness=.49
  mouseBody(m,bisque,mousePolish)
  tube(root,bisque,.21,[[32.9,1.32,11.55],[33.1,.68,8.25],[32,.45,6],[27,.34,3],[23.5,.3,1],[24.5,.32,-29],[10,.35,-37],[-29,3,-38]])
  tube(root,rubber,.23,[[-2,1.4,8],[-3,.44,4],[-12,.31,3],[-20,.42,1],[-20,.31,-31],[-29,2,-38]])
}
