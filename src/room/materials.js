// Adapted from lofi-test. Procedural wear on the TS-2000.
import * as T from 'three'
let seed=217
export const rnd=()=> (seed=seed*16807%2147483647)/2147483647
export function texture(w,h,draw){
  const c=document.createElement('canvas')
  c.width=w; c.height=h
  draw(c.getContext('2d'),w,h)
  const map=new T.CanvasTexture(c)
  map.colorSpace=T.SRGBColorSpace
  map.anisotropy=8
  return map
}

// Layer stains at several scales, then break up highlights with surface scratches.
function wear(){
  return texture(1024,1024,(c,w,h)=>{
    c.fillStyle='#e6e6e6';c.fillRect(0,0,w,h)
    for(let scale of [8,32,75,240,1024]){
      const layer=document.createElement('canvas')
      layer.width=scale; layer.height=scale
      const g=layer.getContext('2d')
      const data=g.createImageData(layer.width,scale)
      for(let i=0;i<data.data.length;i+=4){
        const f=rnd()*255
        data.data.set([f,f,f,255],i)
      }
      g.putImageData(data,0,0)
      c.globalAlpha=.102
      c.drawImage(layer,0,0,w,h)
    }
    for(let i=0;i<2500;i++){
      let x=rnd()*w,y=rnd()*h,s=rnd()**5
      c.globalAlpha=rnd()*.3
      c.fillStyle=rnd()<.55?'#34291d':'#fff5d9'
      c.fillRect(x,y,1+s*5,1+rnd()*2)
      if(rnd()<.045){
        c.strokeStyle=c.fillStyle
        c.beginPath();c.moveTo(x,y)
        for(let j=0;j<12;j++)c.lineTo(x+=rnd()*5,y+=rnd()*4-3)
        c.stroke()
      }
    }
    c.globalAlpha=1
    for(let i=0;i<160;i++){
      const x=rnd()*w,y=rnd()*h
      c.fillStyle='#50391f55'
      for(let j=0;j<15;j++)c.fillRect(x+rnd()*9,y+rnd()*8,1+rnd()*3,rnd()*3)
    }
  })
}
const grain=wear()

export function mat(color,map=grain,roughness=.84){
  return new T.MeshStandardMaterial({color,map,roughness})
}
export const dark=mat(0x302f2b), black=mat(0x171817), rubber=mat(0x45423e),
  trim=mat(0x71614d),steel=mat(0x797771,grain,.45)

export const computerPlastic={
  ivory:mat(0xb7b5a8,null,.8),
  bisque:mat(0x98988c,null,.76),
  grey:mat(0x78786e,null,.72),
  metal:mat(0x898c86,null,.65)
}

// Bake a tight contact edge and broader penumbra for each footprint.
// Measurements are in desk centimetres, so the long keyboard doesn't
// produce a stretched shadow at its ends. Reuse across changes of sky.
const shadows=new Map()
export function footprint(w,h,radius){
  const id=[w,h,radius].join(',')
  if(!shadows.has(id)){
    const scale=6, pad=4*scale
    const map=texture(Math.ceil(w*scale)+2*pad,Math.ceil(h*scale)+2*pad,c=>{
      c.beginPath()
      c.roundRect(pad,pad,w*scale,h*scale,radius*scale)
      c.filter='blur(8px)'
      c.fillStyle='rgba(0,0,0,.57)'
      c.fill()
      c.filter='blur(2px)'
      c.fillStyle='black'
      c.fill()
    })
    shadows.set(id,map)
  }
  return shadows.get(id)
}
