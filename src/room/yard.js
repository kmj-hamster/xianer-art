import * as T from "three";
import { drum, mesh, tube } from "./computer.js";
import { MAX_FLAKES, snowTimeAt } from "./night.js";

// World centimetres. The street is below the desk, several metres beyond the pane.
// Everything outdoors uses the same fog colour, snow light and lamp position.
const bulb = new T.Vector3(1515,199,-2462);
const ground = -278;

const worldVertex = `
  varying vec3 world;
  varying vec3 normalW;
  void main(){
    world=(modelMatrix*vec4(position,1.)).xyz;
    normalW=normalize(mat3(modelMatrix)*normal);
    gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
  }`;

const air = `
  uniform vec3 mist, night, snow, bulb;
  uniform float power, time;
  varying vec3 world;
  varying vec3 normalW;

  float hash(vec2 p) {
    vec3 p3=fract(vec3(p.xyx)*.1031);
    p3+=dot(p3,p3.yzx+33.33);
    return fract((p3.x+p3.y)*p3.z);
  }
  float noise(vec2 p) {
    vec2 i=floor(p), f=fract(p);
    f=f*f*(3.-2.*f);
    return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),
               mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);
  }

  // Closest point to the lamp along this sight line. Occluded by the pole
  // and bounded at the snow surface so the glow never leaks onto the sill.
  vec3 scatter(vec3 color) {
    vec3 ray=normalize(world-cameraPosition);
    vec3 d=bulb-cameraPosition;
    vec3 p=ray*clamp(dot(ray,d),0.,distance(world,cameraPosition))-d;
    p*=.47;
    float r=length(p);
    float halo=.64*exp(-r/13.)+.12*exp(-r/52.);
    float shaft=(p.x*.84+p.z*.54)/(11.+abs(p.y)*.42);
    halo+=exp(-shaft*shaft)*.115*smoothstep(-220.,-66.,p.y)*(1.-smoothstep(-32.,1.,p.y));
    return color+vec3(1.,.73,.46)*halo*power;
  }`;

function street(parent,uniforms) {
  const material = fragment => new T.ShaderMaterial({
    uniforms,vertexShader:worldVertex,fragmentShader:air+fragment,
  });
  const fog = material(`
    void main(){
      vec3 dir=normalize(world-cameraPosition);
      vec2 uv=vec2(dir.x*9.-time*.017,dir.y*5.);
      float vapour=noise(uv)*.72+noise(uv*3.2)*.28;
      float height=smoothstep(-.09,.19,dir.y+.18*(vapour-.5));
      vec3 col=mix(mist,night,height)*(.65+.66*vapour);
      col=mix(mist,col,smoothstep(-.085,-.02,dir.y));
      gl_FragColor=vec4(scatter(col),1.);
    }`);
  fog.side=T.BackSide;
  mesh(parent,new T.SphereGeometry(5500,24,16),fog,0,0,0);

  const powder = material(`
    void main(){
      vec2 delta=world.xz-bulb.xz;
      float dist=length(delta);
      float drift=noise(world.xz*.009)*.08+noise(world.xz*.035)*.022;
      float footprint=exp(-dist*dist/41600.);
      float distanceFog=smoothstep(2800.,4350.,distance(world,cameraPosition));
      float bank=noise(world.xz*.0024);
      vec3 col=snow*(.76+drift+.22*bank)+vec3(.19,.17,.145)*footprint*power;
      col*=1.-.54*exp(-length(world.xz-vec2(1396.,-2544.))*.04);
      col=mix(col,mist,distanceFog);
      gl_FragColor=vec4(scatter(col),1.);
    }`);
  mesh(parent,new T.PlaneGeometry(3800,4480),powder,1820,ground,-2190).rotation.x=-Math.PI/2;

  const iron = material(`
    void main(){
      vec3 n=normalize(normalW);
      vec3 l=normalize(bulb-world);
      vec3 v=normalize(cameraPosition-world);
      float edge=pow(max(0.,dot(n,normalize(l+v))),28.);
      float height=world.y-bulb.y;
      float spot=exp(-abs(height+104.)/54.);
      float wear=noise(world.xy*1.4)*.6+noise(world.zy*.21)*.4;
      float strip=pow(max(dot(n,vec3(.57,0.,.82)),0.),12.);
      float gleam=(.32*edge+.42*strip+.13*max(dot(n,l),0.))*spot*(.35+1.2*wear);
      vec3 col=mix(night,mist,.14+.19*wear)+vec3(1.,.92,.78)*gleam*power;
      col=mix(col,mist,.13+.21*(1.-smoothstep(-464.,-160.,height)));
      gl_FragColor=vec4(scatter(col),1.);
    }`);
  // Single lamp on the far kerb, with a clear view through the pane.
  drum(parent,iron,1396,-37,-2544,4.5,482,7);
  drum(parent,iron,1396,-239,-2544,9,78,11);
  drum(parent,iron,1396,-204,-2544,10,4);
  tube(parent,iron,3.3,[[1396,196,-2544],[1441,201,-2514],[1515,201,-2462]]);
  tube(parent,iron,2.3,[[1396,132,-2544],[1423,180,-2528],[1458,202,-2504]]);
  const shade=mesh(parent,new T.SphereGeometry(1,24,12),iron,bulb.x,bulb.y+4,bulb.z);
  shade.scale.set(28,6,14);
  shade.rotation.y=-.5;
  const emission=material(`
    void main(){
      vec3 lens=mix(night,mist,.08)+vec3(1.1,.91,.65)*pow(power,1.5);
      gl_FragColor=vec4(lens,1.);
    }`);
  const lamp=mesh(parent,shade.geometry,emission,bulb.x,bulb.y-1,bulb.z);
  lamp.scale.set(24,5.3,11);
  lamp.rotation.y=shade.rotation.y;

  // Snow-capped brick wall in the distance. Keep its roof line barely visible.
  const wall=material(`
    void main(){
      float drift=noise(world.xy*.007+time*.009);
      float v=mix(.64,.79,drift)+noise(world.xy*.035)*.025;
      v+=.19*(1.-smoothstep(-274.,-130.,world.y));
      v+=.09*smoothstep(-93.,-68.,world.y);
      gl_FragColor=vec4(scatter(mix(night,mist,v)),1.);
    }`);
  mesh(parent,new T.BoxGeometry(2300,209,110),wall,1900,ground+104.5,-3280);
  for(let x=1460;x<2440;x+=310) mesh(parent,new T.BoxGeometry(32,224,146),wall,x,ground+112,-3280);
}

// A wedge of air outside the window. The pane softens these small square
// flakes, like the one- and two-cell flecks in the title sequence.
function snowfall(parent,uniforms) {
  const geo=new T.BufferGeometry();
  // The newly visible second window needs its own flakes at the same density.
  const capacity=MAX_FLAKES*3; // up to 2.45 times the original cone at 32:9
  const seeds=new Float32Array(capacity*3);
  let seed=241299;
  for (let i=0;i<seeds.length;i++) seeds[i]=(seed=seed*16807%2147483647)/2147483647;
  geo.setAttribute("position",new T.BufferAttribute(seeds,3));
  const flakes=new T.Points(geo,new T.ShaderMaterial({
    uniforms, transparent:true, depthWrite:false,
    vertexShader:`
      uniform vec3 bulb;
      uniform float snowTime, fallTime, wind, power, pixelSize, visibility, driftWidth;
      uniform vec2 viewport;
      varying float alpha;
      void main(){
        float seed=position.x*635.3;
        float z=100.+position.z*position.z*2700.;
        float speed=(29.+10.*sin(seed))*mix(.68,1.,smoothstep(110.,450.,z));
        float rate=.5+.65*fract(seed*1.7);
        float phase=seed+snowTime*rate;
        float gust=sin(snowTime*.38)+.38*sin(snowTime*.83);
        float dx=wind*(snowTime*18.+gust*12.)+sin(phase)*3.5;
        float x=z*(.37+driftWidth*fract(position.x+dx/(driftWidth*z)));
        float fall=fract(position.y+(fallTime*speed+1.6*cos(phase))/(.49*z));
        float y=33.+z*(.23-.49*fall);
        vec3 p=vec3(x,y,87.5-z);
        vec3 offset=p-bulb;
        float beam=1.-smoothstep(31.,139.+max(-offset.y,0.)*.4,length(offset.xz));
        float lit=beam*(1.-smoothstep(-10.,55.,offset.y))*power;
        float size=.45+fract(seed)*1.18;
        float falloff=1.-smoothstep(170.,1120.,z);
        alpha=(.17+.57*falloff)*visibility+.76*lit;
        alpha*=.54+.46*fract(seed+.3);
        alpha*=smoothstep(62.,84.,x)*smoothstep(-278.,-254.,y);
        alpha*=smoothstep(0.,.065,min(fall,1.-fall));
        float nearGlass=1.-smoothstep(110.,260.,z);
        float span=viewport.y/850.*(.85+size*430./z+nearGlass*2.5);
        float cells=clamp(floor(span/pixelSize+.5),1.,4.);
        alpha*=mix(.82,.45,nearGlass)*min(1.,span/pixelSize);
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
        // Snap the corner, so odd and even sizes stay on the same grid.
        gl_PointSize=cells*pixelSize;
        vec2 xy=(.5+.5*gl_Position.xy/gl_Position.w)*viewport;
        float halfSize=.5*gl_PointSize;
        xy=floor((xy-halfSize)/pixelSize+.5)*pixelSize+halfSize;
        gl_Position.xy=(xy/viewport*2.-1.)*gl_Position.w;
      }`,
    fragmentShader:`
      varying float alpha;
      void main(){
        gl_FragColor=vec4(.93,.94,.98,alpha);
      }`,
  }));
  flakes.frustumCulled=false;
  flakes.renderOrder=1;
  parent.add(flakes);
  return geo;
}

export function yard(scene) {
  const outside=new T.Group();
  scene.add(outside);
  const uniforms={
    bulb:{value:bulb}, power:{value:0}, night:{value:new T.Color()},
    snow:{value:new T.Color()}, mist:{value:new T.Color()},
    visibility:{value:0}, driftWidth:{value:.43},
    time:{value:0}, snowTime:{value:0}, fallTime:{value:0}, wind:{value:0},
    viewport:{value:new T.Vector2()}, pixelSize:{value:1},
  };
  street(outside,uniforms);
  const snow=snowfall(outside,uniforms);
  let fallSpeed=1, flakes=0;
  outside.traverse(obj=>{obj.castShadow=false;obj.receiveShadow=false;});
  function setWeather(sky) {
    uniforms.power.value=sky.lamp;
    uniforms.night.value.set(sky.zenith).convertLinearToSRGB();
    uniforms.snow.value.set(sky.snow).convertLinearToSRGB();
    uniforms.mist.value.set(sky.mist).convertLinearToSRGB();
    // Keep the blizzard visible against the dark yard even with the streetlight off.
    uniforms.visibility.value=sky.snowVisibility;
    uniforms.wind.value=sky.wind;
    fallSpeed=sky.fallSpeed;
    flakes=sky.flakes;
  }
  function updateSnow(time,width,height,pixelSize,aspect) {
    // Original cone spans x/z = .37 ... .80. Only extend its outer edge.
    const span=Math.max(.43,aspect*.4-.37);
    uniforms.driftWidth.value=span;
    snow.setDrawRange(0,Math.round(flakes*span/.43));
    uniforms.time.value=time;
    // Scale only new steps so changing speed never jumps the flakes or shifts the gusts.
    const step=snowTimeAt(time);
    uniforms.fallTime.value+=(step-uniforms.snowTime.value)*fallSpeed;
    uniforms.snowTime.value=step;
    uniforms.viewport.value.set(width,height);
    uniforms.pixelSize.value=pixelSize;
  }
  return {setWeather,updateSnow};
}
