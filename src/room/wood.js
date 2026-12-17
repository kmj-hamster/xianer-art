import * as T from "three";
import { box } from "./computer.js";
import { texture } from "./materials.js";

// One continuous finish across the top, rolled lip and front face. Coordinates
// below are centimetres, with d=0 on the edge nearest the typist.
const width=106, depth=71, thickness=4, lip=31;
const clamp=x=>Math.max(0,Math.min(1,x));
// The letter is a close-up of the working area, away from the chipped lip.
export function finish(writing = false) {
  let seed=8297;
  const random=()=>(seed=seed*16807%2147483647)/2147483647;
  const grid=Float32Array.from({length:65536},()=>random()-.5);
  const at=(x,y)=>grid[(x&255)+((y&255)<<8)];
  function noise(x,y){
    const i=Math.floor(x),j=Math.floor(y);
    let u=x-i,v=y-j;
    u*=u*(3-2*u); v*=v*(3-2*v);
    return (at(i,j)*(1-u)+at(i+1,j)*u)*(1-v)+(at(i,j+1)*(1-u)+at(i+1,j+1)*u)*v;
  }

  const scale=writing?32:16;
  const w=writing?2048:width*scale,h=writing?1024:(depth+thickness)*scale;
  const surface=new Uint8ClampedArray(w*h*4);
  const map=texture(w,h,(c)=>{
    // Sparse, broken cuts in the varnish and a water mark left of the keyboard.
    c.strokeStyle="white";
    for(let i=0;i<(writing?420:750);i++){
      const x=random()*w,y=(1-random()**2)*h, a=random()*2.8;
      const len=3+random()**5*108;
      c.globalAlpha=.14+random()*.65;
      c.lineWidth=.45+random()**3*2.1;
      c.beginPath(); c.moveTo(x,y);
      c.lineTo(x+Math.cos(a)*len,y+Math.sin(a)*len*.52); c.stroke();
    }
    for(let i=0;i<32;i++){
      const a=random()*6.28;
      c.beginPath(); c.lineWidth=1+random()*3; c.globalAlpha=.09+random()*.24;
      if(writing) c.arc(282,690,118+random()*8,a,a+random()*.95);
      else c.arc(264,882,68+random()*6,a,a+random()*1.2);
      c.stroke();
    }
    const image=c.getImageData(0,0,w,h), data=image.data;
    for(let j=0,k=0;j<h;j++){
      const d=(writing?40:depth)-j/scale;
      for(let i=0;i<w;i++,k+=4){
        const x=(i-w/2)/scale;
        const cut=data[k+3]/255;
        const cloud=noise(x*.067,d*.077), stain=noise(x*.25,d*.32);
        const speck=noise(x*1.4,d*1.8), grit=random()-.5;
        const patina=cloud+.63*stain+.36*speck+.2*grit;
        // Warped growth lines, pores and occasional dark open grain.
        const v=d+.87*cloud+.25*noise(x*.12,d*.53)+.037*speck;
        const fibre=noise(x*.16,v*3.6)+.48*noise(x*.5,v*10);
        const pores=clamp((-fibre-.28)*5)*(writing ? .32 : 1);
        const grain=noise(x*.055,v*.68)+fibre*.6;
        // Hands buff the flat surface smooth. The broken lip exposes porous
        // pale wood, with smaller flakes spreading out along the grain.
        const edge=Math.min(Math.abs(d+.18),width/2-Math.abs(x));
        const rub=writing ? clamp(1.1-d*.038+patina*.64) : clamp(1-Math.max(d,0)*.081+patina*.55);
        // Only the rim can lose chunks of varnish.
        const flake=edge<4 ? noise(x*.68+27,v*2.2)+.58*noise(x*2.3,v*5.7) : 0;
        const cracks=noise(x*1.4,v*8.4)+.42*speck;
        const damage=clamp(.98-edge*.31)+.19*patina+.27*grain+.47*flake+
          .31*cracks+.19*grit+cut*.55;
        const bare=clamp((damage-.88)*12);
        const scuff=clamp((damage-.64)*3);
        const pits=clamp((cracks-.41)*8)*(writing ? .18 : 1);
        const streak=writing ? noise(x*.6,v*14)*14 + fibre*10 : 0;
        const shade=patina*60+grain*(writing?22:32)+streak-pores*22+grit*11+cut*(writing?49:86)+rub*11+scuff*16-pits*37;
        data[k]=94+shade+bare*79;
        data[k+1]=64+shade*.87+bare*55;
        data[k+2]=44+shade*.69+bare*29;
        data[k+3]=255;
        // Red stores height, green stores roughness. Both follow the exact
        // boundaries of the lacquer instead of independent noise overlays.
        surface[k]=128+patina*19+grain*16+grit*6-pores*15-bare*46-cut*48-pits*35;
        surface[k+1]=255*clamp(.54+patina*.36-rub*.14+bare*.37+pores*.12+cut*.25);
        surface[k+3]=255;
      }
    }
    c.putImageData(image,0,0);
  });
  const relief=new T.DataTexture(new Uint8Array(surface.buffer),w,h);
  relief.flipY=true;
  relief.generateMipmaps=true;
  relief.minFilter=T.LinearMipmapLinearFilter;
  relief.magFilter=T.LinearFilter;
  relief.anisotropy=8;
  relief.needsUpdate=true;
  return new T.MeshStandardMaterial({map,bumpMap:relief,bumpScale:.31,roughnessMap:relief});
}

let wood;
export function tabletop(parent){
  wood??=finish();
  wood.color.setHex(0xe5eaf0);
  const slab=box(parent,wood,0,-thickness/2,lip-depth/2,width,thickness,depth,.27,2);
  box(parent,new T.MeshStandardMaterial({color:0x2a1a10}),0,-10,lip-6,width-6,12,3);
  const {position,uv}=slab.geometry.attributes;
  for(let i=0;i<position.count;i++){
    const d=depth/2-position.getZ(i)+position.getY(i)-thickness/2;
    uv.setXY(i,.5+position.getX(i)/width,(d+thickness)/(depth+thickness));
  }
  uv.needsUpdate=true;
}
