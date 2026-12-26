import * as T from "three";
import { CASE_NOTE, LETTER_HEAD } from "../data/case-note.js";
import { texture } from "./materials.js";
import { manuscript } from "./paper.js";

// Same 1000 × 800 sheet, red rules and nine writing lines as the closing letter.
const W=1000, H=800, SCALE=.0182;
const INK="#142858";

// An impatient back-and-forth stroke. Leave fragments of the original ink
// visible and stop short of the replacement word on the right.
function strike(c,x,y,width) {
  c.save();
  c.translate(x,y);
  c.lineCap="round";
  c.strokeStyle=INK;
  for (const [a,b,bow,weight] of [
    [-16,-23,-4,2.2],[-25,-9,5,2.8],[-12,-30,2,2],[-27,-16,-3,2.5],
    [-19,-11,2,2.2],[-9,-26,-3,1.8],[-22,-19,3,3],
  ]) {
    c.lineWidth=weight;
    c.beginPath();
    c.moveTo(6+a*.36,a);
    c.bezierCurveTo(width*.23,a+bow,width*.72,b+bow,width+5+b*.36,b);
    c.stroke();
  }
  c.lineWidth=1.7;
  c.beginPath();
  c.moveTo(3,-20);
  c.bezierCurveTo(width*.5,-33,width+5,-26,width-1,-19);
  c.bezierCurveTo(width-9,-10,8,-6,0,-12);
  c.quadraticCurveTo(-5,-19,width*.82,-23);
  c.stroke();
  c.restore();
}

function print(c,pulp) {
  c.scale(2,2);
  c.fillStyle="#ecdaa9";
  c.fillRect(0,0,W,H);
  c.globalCompositeOperation="overlay";
  c.drawImage(pulp,0,0,W,H);
  c.globalCompositeOperation="source-over";
  // Uneven storage stains and foxing, concentrated near the edges.
  let seed=1224;
  const rand=()=>(seed=seed*16807%2147483647)/2147483647;
  for (const [x,y,r] of [[0,132,178],[810,786,207],[34,662,105],[977,6,120],[382,17,73]]) {
    const stain=c.createRadialGradient(x,y,0,x,y,r);
    stain.addColorStop(0,"#81481937"); stain.addColorStop(1,"#81481900");
    c.fillStyle=stain;
    c.fillRect(x-r,y-r,2*r,2*r);
    for(let i=0;i<90;i++) {
      c.fillStyle=i%3?"#7e4a2025":"#693b1516";
      c.beginPath();
      c.arc(x+(rand()-rand())*r,y+(rand()-rand())*r,.5+rand()**5*3,0,Math.PI*2);
      c.fill();
    }
  }
  // Short strands of unbleached pulp, fixed in the stock beneath the rules and ink.
  c.save();
  c.lineCap="round";
  for(let i=0;i<4600;i++) {
    const x=rand()*W, y=rand()*H, angle=rand()*Math.PI;
    const length=.7+rand()**3*8;
    const dx=Math.cos(angle)*length, dy=Math.sin(angle)*length*.72;
    c.strokeStyle=rand()<.7?"#433c2e30":"#fffbe7a0";
    c.lineWidth=.4+rand()*.85;
    c.beginPath();
    c.moveTo(x,y);
    c.quadraticCurveTo(x+.5*dx-.14*dy,y+.5*dy+.14*dx,x+dx,y+dy);
    c.stroke();
  }
  c.restore();
  c.fillStyle="#a6372ab8";
  c.font='34px "Letter Head Song", SimSun, serif';
  c.letterSpacing="10px";
  c.textAlign="center";
  c.fillText(LETTER_HEAD,W/2+5,70);
  c.fillStyle="#a6372a85";
  for(const [y,h] of [[98,3],[108,1],[746,1],[754,3]]) c.fillRect(48,y,W-96,h);
  c.fillStyle="#a6372a3b";
  for(let i=1;i<=9;i++) c.fillRect(64,111+i*70,W-128,1);

  c.fillStyle=c.strokeStyle=INK;
  c.letterSpacing="2.6px";
  function write(text,x,row,size,weight=.65) {
    const y=169+row*70;
    c.font=size+'px "Qianti Letter", KaiTi, serif';
    c.lineWidth=weight;
    const [before,after]=text.split(CASE_NOTE.crossed);
    c.strokeText(before,x,y);
    c.fillText(before,x,y);
    if(after===undefined) return;
    const deletedX=x+c.measureText(before).width+6;
    const width=c.measureText(CASE_NOTE.crossed).width;
    c.fillText(CASE_NOTE.crossed,deletedX,y);
    strike(c,deletedX,y+4,width);
    const next=deletedX+width+8;
    c.strokeText(after,next,y);
    c.fillText(after,next,y);
  }
  write(CASE_NOTE.title,W/2,0,57,1.25);
  c.textAlign="left";
  let row=1;
  for(const paragraph of CASE_NOTE.paragraphs) {
    paragraph.split("\n").forEach((line,i)=>write(line,i?66:128,row++,44));
  }
  c.textAlign="center";
  write(CASE_NOTE.sign,810,7,52);
  write(CASE_NOTE.date,810,8,44);
}

export function caseNote(desk) {
  const group=new T.Group();
  const {mesh,shape}=manuscript(W,H);
  shape(true,false);
  const paper=mesh.material;
  paper.map=texture(W*2,H*2,c=>print(c,paper.bumpMap.image));
  paper.color.set(0xffffff);
  paper.bumpScale=1.35;
  // The desk's shadow map is static. Fade a local contact shadow instead
  // of leaving a baked silhouette when the player lifts the page.
  mesh.castShadow=false;
  mesh.scale.setScalar(SCALE);
  mesh.position.set(-36.95,.08,15.4);
  mesh.rotation.set(-Math.PI/2,.12,0,"YXZ");
  const shadow=new T.Mesh(new T.PlaneGeometry(W*SCALE+.18,H*SCALE+.18),
    new T.MeshBasicMaterial({color:0x100806,transparent:true,opacity:.62,depthWrite:false}));
  shadow.position.copy(mesh.position).add(new T.Vector3(-.12,-.04,.09));
  shadow.quaternion.copy(mesh.quaternion);
  const rest=mesh.position.clone(), flat=mesh.quaternion.clone();
  const distance=H*SCALE/(2*.91*Math.tan(T.MathUtils.degToRad(desk.fov/2)));
  const inHand=new T.Vector3(0,0,-distance).applyQuaternion(desk.quaternion).add(desk.position);
  const shade=new T.Mesh(new T.PlaneGeometry(12,6),
    new T.MeshBasicMaterial({color:0x070505,transparent:true,depthWrite:false}));
  shade.position.copy(desk.position).add(new T.Vector3(0,0,-4).applyQuaternion(desk.quaternion));
  shade.quaternion.copy(desk.quaternion);
  shade.renderOrder=4;
  shade.visible=false;
  paper.transparent=true;
  mesh.renderOrder=5;
  group.add(mesh,shadow,shade);

  // Expose the paper for reading without relighting the rest of the room.
  const lift={value:0}, lamp={value:0}, highlight={value:0};
  paper.onBeforeCompile=shader=>{
    shader.uniforms.lift=lift;
    shader.uniforms.lamp=lamp;
    shader.uniforms.highlight=highlight;
    shader.fragmentShader="uniform float lift,lamp,highlight;\n"+shader.fragmentShader.replace("#include <opaque_fragment>",`
      // Cool the yellow stock in hand. A little amber remains on the lamp side.
      float softLight=1.-.23*distance(vMapUv,vec2(.68,.78));
      vec3 paperLight=vec3(.315,.408,.74)+lamp*vec3(.134,.076,.02)*(.55+.45*vMapUv.x);
      // The reading light replaces the room lighting, so keep the relief of
      // the pulp and the folded edge in that light too. Grain follows the page.
      float pulp=texture2D(bumpMap,vBumpMapUv).r-.5;
      float relief=clamp(1.+3.*pulp+dot(normal.xy,vec2(.46,.28)),.64,1.3);
      // Fall off towards the far corners, preserving the ink and paper grain.
      float falloff=1.-smoothstep(.08,.86,distance(vMapUv,vec2(.64,.52)));
      outgoingLight+=diffuseColor.rgb*vec3(1.,.86,.65)*highlight*(.3+.7*falloff);
      outgoingLight=mix(outgoingLight,diffuseColor.rgb*softLight*paperLight*relief,lift);
      #include <opaque_fragment>`);
  };
  function pose(t) {
    mesh.position.lerpVectors(rest,inHand,t);
    mesh.position.y+=Math.sin(t*Math.PI)*6;
    mesh.quaternion.slerpQuaternions(flat,desk.quaternion,t);
    shadow.material.opacity=.62*Math.max(0,1-t*6);
    shade.visible=t>0;
    shade.material.opacity=.74*t;
    lift.value=t;
  }
  return {group,mesh,pose,lamp,highlight};
}
