import * as T from "three";
import { yard } from "./yard.js";

// Crop the street to the right of the inner window edge before building mips.
// In a wider frame that edge moves towards the centre of the canvas.
export function winterPane(frost,look) {
  const outside=new T.Scene();
  const street=yard(outside);
  const lens=new T.PerspectiveCamera();
  const view=new T.WebGLRenderTarget(1,1,{
    generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter
  });
  const u={
    street:{value:view.texture},ice:{value:frost},size:{value:new T.Vector2()},crop:{value:0},
    daylight:{value:0}, light:{value:0},
    mist:{value:1},softness:{value:1},refraction:{value:1},spill:{value:0},
  };
  const material=new T.ShaderMaterial({
    uniforms:u,
    vertexShader:`
      varying vec2 pane;
      varying vec4 clip;
      varying float grazing;
      void main(){
        pane=uv;
        vec4 p=modelViewMatrix*vec4(position,1.);
        grazing=1.-abs(dot(normalize(p.xyz),normalize(normalMatrix*normal)));
        clip=projectionMatrix*p;
        gl_Position=clip;
      }
    `,
    fragmentShader:`
      varying vec2 pane;
      varying vec4 clip;
      varying float grazing;
      uniform sampler2D street,ice;
      uniform vec2 size;
      uniform float crop;
      uniform float light,daylight,mist,softness,refraction,spill;
      void main(){
        // The room can be drawn on a coarser grid than the street. Keep
        // pane registration and the snow blur independent of that grid.
        vec2 uv=clip.xy/clip.w*.5+.5;
        uv.x=(uv.x-crop)/(1.-crop);
        vec4 iceFilm=texture2D(ice,pane);
        float condensation=clamp((iceFilm.g+.11*daylight)*mist,0.,1.);
        vec2 offset=(iceFilm.rb-.5)*refraction*(.22+condensation);
        vec2 sampleUV=uv+offset*vec2(8.,3.)/vec2(textureSize(street,0));
        float bias=log2(size.y/1080.);
        float r=softness*(.83+daylight*.25);
        vec3 fine=textureLod(street,sampleUV,bias+r*(.5+1.65*condensation)).rgb;
        vec3 soft=textureLod(street,sampleUV,bias+r*(2.45+2.*condensation)).rgb;
        vec3 haze=textureLod(street,sampleUV,bias+r*5.65).rgb;
        vec3 c=mix(fine,soft,.24+condensation*.54);
        c=mix(c,haze,.075+.32*condensation);
        float reflection=.036+.9*pow(grazing,5.);
        c*=1.-reflection-condensation*.12;
        c+=light*vec3(.045,.056,.063)*condensation;
        c+=spill*reflection*vec3(.23,.049,.028)*(1.-smoothstep(.02,.54,distance(pane,vec2(.1,.28))));
        vec3 frostTint=mix(vec3(.47,.56,.62),vec3(.31,.49,.73),daylight);
        c=mix(c,frostTint*light,iceFilm.a*.85);
        // The yard shaders were authored in display RGB. Decode once here.
        gl_FragColor=sRGBTransferEOTF(vec4(c,1.));
        #include <colorspace_fragment>
      }
    `,
  });
  return {
    material,
    setWeather(sky){
      street.setWeather(sky);
      u.daylight.value=sky.dawn;
      u.light.value=sky.lamp*.8+sky.dawn*.64;
    },
    prepare(renderer,camera,red,time){
      u.spill.value=red;
      u.mist.value=look.mist;
      u.softness.value=look.softness;
      u.refraction.value=look.refraction;
      const {width:w,height:h}=renderer.domElement;
      u.size.value.set(w,h);
      const left=Math.floor(w*(.5+Math.min(1,(16/9)/camera.aspect)/6));
      u.crop.value=left/w;
      view.setSize(w-left,h);
      street.updateSnow(time,view.width,view.height,look.pixelSize,camera.aspect);
      lens.copy(camera);
      lens.setViewOffset(w,h,left,0,w-left,h);
      // Do not consume the one-shot shadow update for the indoor scene.
      const shadows=renderer.shadowMap, dirty=shadows.needsUpdate;
      shadows.needsUpdate=false;
      try {
        renderer.setRenderTarget(view);
        renderer.render(outside,lens);
      } finally {
        renderer.setRenderTarget(null);
        shadows.needsUpdate=dirty;
      }
    },
    dispose(){
      view.dispose();
      frost.dispose();
      outside.traverse(obj=>{obj.geometry?.dispose();obj.material?.dispose();});
    },
  };
}
