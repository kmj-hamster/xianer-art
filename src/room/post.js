import * as T from "three";
import { FullScreenQuad } from "three/addons/postprocessing/Pass.js";
import { BAYER } from "../film/render.js";

// Linear room light through to the final pass. The 2D stage lives above this canvas.
const vertexShader = `
  varying vec2 v;
  void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}
`;
function pass(uniforms,body) {
  return new FullScreenQuad(new T.ShaderMaterial({
    uniforms, vertexShader, depthTest:false, depthWrite:false,
    fragmentShader: "varying vec2 v; uniform sampler2D picture;\n"+body,
  }));
}

// The standby title and its halo share the same full-resolution source.
const phosphor = `
  uniform sampler2D trace;
  uniform vec4 traceBox;
  vec4 signalAt(vec2 uv,vec4 base) {
    vec2 p=uv-traceBox.xy;
    vec4 result=base;
    if(all(greaterThanEqual(p,vec2(0.))) && all(lessThan(p,traceBox.zw)))
      result=textureLod(trace,p/traceBox.zw,0.);
    return result;
  }
`;

// Keep small bright sources at the first reduction. Later levels spread their light.
const reduce = phosphor + `
  uniform bool extract;
  uniform vec2 texel;
  vec3 tap(vec2 uv) {
    vec4 src=texture2D(picture,uv);
    if(!extract) return src.rgb;
    vec4 sampleColor=signalAt(uv,src);
    vec3 c=sampleColor.rgb;
    float peak=max(c.r,max(c.g,c.b));
    // Most of the tube's bleed already lives in the glass material.
    return min(c,vec3(3.))*smoothstep(.42,1.12,peak)*mix(.38,1.,sampleColor.a);
  }
  void main(){
    vec2 d=extract ? .5*texel : 1.15/vec2(textureSize(picture,0));
    vec3 c=tap(v-d)+tap(v+d)+tap(v+vec2(d.x,-d.y))+tap(v+vec2(-d.x,d.y));
    gl_FragColor=vec4(c*.25,1.);
  }
`;

const print = phosphor + `
  uniform sampler2D halo0,halo1,halo2,halo3;
  uniform float strength,exposure,contrast,saturation,grain,bloom,fringe,vignette,frame,fill;
  uniform vec2 grid;
  uniform float bayer[64], shades, dither;
  // Use the film's top-down matrix in fixed screen cells. Quantize the
  // strongest channel in display space, then scale the others together:
  // red spill and blue snow keep their hue even in the lowest interval.
  vec3 dots(vec3 color, vec2 cell, float ink) {
    float peak=max(color.r,max(color.g,color.b));
    ivec2 p=ivec2(cell.x,grid.y-1.-cell.y) & 7;
    float threshold=bayer[p.y*8+p.x];
    float level=peak*(shades-1.);
    float soft=min(.045,min(threshold,1.-threshold));
    float hi=smoothstep(threshold-soft,threshold+soft,fract(level));
    float printed=(floor(level)+hi)/(shades-1.);
    // Keep the unlit room quiet and the hot phosphor cores intact.
    float weight=smoothstep(.012,.085,peak)*(1.-smoothstep(.48,.92,peak));
    weight=mix(weight,.55,smoothstep(0.,1.,ink));
    return color*mix(1.,printed/max(peak,.0001),weight*dither*strength);
  }
  float hash(vec2 p){
    vec3 q=fract(p.xyx*vec3(.1271,.1137,.1039));
    q+=dot(q,q.yzx+19.19);
    return fract((q.x+q.z)*q.y);
  }
  float emulsion(){
    vec2 p=gl_FragCoord.xy/1.85+frame*vec2(61.,37.);
    vec2 a=floor(p), f=smoothstep(0.,1.,fract(p));
    float clump=mix(mix(hash(a),hash(a+vec2(1,0)),f.x),
                    mix(hash(a+vec2(0,1)),hash(a+1.),f.x),f.y);
    return 1.54*(clump-.5)+.61*(hash(gl_FragCoord.xy+frame)-.5);
  }
  vec3 film(vec3 x) {
    // ACES fitted curve with a softer toe for low-light detail.
    vec3 aces=x*(2.51*x+.03)/(x*(2.43*x+.59)+.14);
    return mix(x,aces,.42+.58*smoothstep(.02,.5,x));
  }
  void main(){
    vec2 cell=floor(v*grid);
    vec2 uv=mix(v,(cell+.5)/grid,smoothstep(.1,.9,strength));
    vec2 q=uv-.5;
    float edge=smoothstep(.045,.5,dot(q,q));
    vec2 split=q*edge*fringe*.002*strength;
    vec4 source=texture2D(picture,v);
    vec3 original=source.rgb;
    vec3 c=vec3(texture2D(picture,uv+split).r,texture2D(picture,uv).g,texture2D(picture,uv-split).b);
    // Inverse alpha distinguishes the heavy title from the fine subtitle.
    // Both share the room's pixel grid, with more native detail on thin ink.
    vec4 sharp=signalAt(v,traceBox.z>0. ? vec4(c,1.) : source);
    float ink=1.-sharp.a;
    c=mix(c,sharp.rgb,(1.-.38*ink)*smoothstep(.043,.15,max(sharp.r,c.r)));
    vec3 b=texture2D(halo0,uv).rgb*.11+texture2D(halo1,uv).rgb*.2+
           texture2D(halo2,uv).rgb*.31+texture2D(halo3,uv).rgb*.38;
    c+=b*bloom*vec3(1.16,.88,.71);
    c=film(c*exposure*(1.-edge*vignette));
    float y=dot(c,vec3(.2126,.7152,.0722));
    c=mix(vec3(y),c,saturation);
    c*=mix(1./contrast,contrast,smoothstep(.01,.37,y));
    c+=vec3(.00085,.00072,.00065)*fill*(1.-smoothstep(.015,.2,y));
    gl_FragColor=vec4(max(vec3(0.),mix(original,c,strength)),1.);
    #include <colorspace_fragment>
    gl_FragColor.rgb=dots(gl_FragColor.rgb,cell,ink);
    float density=smoothstep(.006,.085,y)*(1.-smoothstep(.35,.95,y));
    gl_FragColor.rgb+=emulsion()*grain*(.12*fill+1.33*density)*strength;
  }
`;

export function createPost(renderer,look){
  const gl=renderer.getContext();
  const hdr=renderer.extensions.has("EXT_color_buffer_float");
  const target=()=>new T.WebGLRenderTarget(1,1,{
    type:hdr?T.HalfFloatType:T.UnsignedByteType, depthBuffer:false,
  });
  const sceneColor=target();
  sceneColor.depthBuffer=true;
  const format=hdr?gl.RGBA16F:gl.RGBA8;
  const samples=gl.getInternalformatParameter(gl.RENDERBUFFER,format,gl.SAMPLES);
  sceneColor.samples=samples?.find(n=>n<=4)??0;
  const levels=Array.from({length:4},target);
  const grid=new T.Vector2(), texel=new T.Vector2();
  const trace=target(), traceBox=new T.Vector4(0,0,0,0);
  const signal={trace:{value:trace.texture},traceBox:{value:traceBox}};
  const down=pass({...signal,picture:{value:null},extract:{value:false},texel:{value:texel}},reduce);
  const lens=new T.PerspectiveCamera(), projection=new T.Matrix4();
  const bounds=new T.Box3(), inset=new T.Vector3();
  // The title and cursor fit in the central 64% of the glass. Stay inside
  // the curved corners so this isolated mesh cannot cover the bezel.
  function drawTrace(glass,camera,w,h){
    projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
    bounds.setFromObject(glass).applyMatrix4(projection);
    bounds.expandByVector(bounds.getSize(inset).multiplyScalar(-.18));
    const x=Math.floor((bounds.min.x+1)*w/2), y=Math.floor((bounds.min.y+1)*h/2);
    const width=Math.ceil((bounds.max.x+1)*w/2)-x, height=Math.ceil((bounds.max.y+1)*h/2)-y;
    trace.setSize(width,height);
    traceBox.set(x/w,y/h,width/w,height/h);
    lens.copy(camera);
    lens.setViewOffset(w,h,x,h-y-height,width,height);
    renderer.setRenderTarget(trace);
    renderer.render(glass,lens);
  }
  const u={...signal,picture:{value:sceneColor.texture},strength:{value:1},fill:{value:1},frame:{value:0},
    grid:{value:grid},bayer:{value:BAYER}};
  levels.forEach((rt,i)=>u["halo"+i]={value:rt.texture});
  const controls=["shades","dither","grain","bloom","exposure","saturation","contrast","fringe","vignette"];
  for(const key of controls) u[key]={value:look[key]};
  const finish=pass(u,print);
  return {
    resize(w,h) {
      texel.set(1/w,1/h);
      for(const rt of levels){
        w=Math.max(1,Math.ceil(w/2)); h=Math.max(1,Math.ceil(h/2));
        rt.setSize(w,h);
      }
    },
    draw(scene,camera,time,strength,fill,glass){
      if(!strength) return renderer.render(scene,camera);
      // At rest the 3D pass itself runs at 960x540 on a 1080p frame.
      // During the push or paper lift, resolve the same grid from the
      // full-size scene and ease out to the native drawing buffer.
      const {width:w,height:h}=renderer.domElement;
      grid.set(Math.ceil(w/look.pixelSize),Math.ceil(h/look.pixelSize));
      const coarse=strength===1 && look.pixelSize>1;
      sceneColor.setSize(coarse?grid.x:w,coarse?grid.y:h);
      renderer.setRenderTarget(sceneColor);
      renderer.render(scene,camera);
      traceBox.set(0,0,0,0);
      if(coarse && glass) drawTrace(glass,camera,w,h);
      let src=sceneColor;
      for(const rt of levels){
        down.material.uniforms.picture.value=src.texture;
        down.material.uniforms.extract.value=src===sceneColor;
        renderer.setRenderTarget(rt);
        down.render(renderer);
        src=rt;
      }
      for(const key of controls) u[key].value=look[key];
      u.strength.value=strength;
      u.fill.value=fill;
      u.frame.value=Math.floor(time*.014)%4096;
      renderer.setRenderTarget(null);
      finish.render(renderer);
    },
    dispose(){
      for(const rt of [sceneColor,trace,...levels]) rt.dispose();
      for(const quad of [down,finish]) { quad.material.dispose(); quad.dispose(); }
    },
  };
}
