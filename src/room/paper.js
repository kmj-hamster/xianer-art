import * as T from "three";
import { texture } from "./materials.js";

// One world unit per design pixel. The flat interior shares the DOM's
// coordinate system. Only the unprinted margins can curl back over the page.
export const CORNER = 64;
const STEP = 8;
const { sin, cos, exp } = Math;

function stock() {
  let seed = 4831;
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const pulp = texture(1280, 1024, (ctx, w, h) => {
    // Broad clouds in the pulp, smaller clumps and finally individual fibres.
    ctx.fillStyle = "#808080";
    ctx.fillRect(0, 0, w, h);
    const layer = document.createElement("canvas");
    for (const size of [12, 48, 240, 1024]) {
      layer.width = size;
      layer.height = size;
      const c = layer.getContext("2d");
      const image = c.createImageData(size, size);
      for (let i = 0; i < image.data.length; i += 4) {
        const gray = random() * 255;
        image.data[i] = image.data[i+1] = image.data[i+2] = gray;
        image.data[i+3] = 255;
      }
      c.putImageData(image, 0, 0);
      ctx.globalAlpha = size === 1024 ? .085 : .035;
      ctx.drawImage(layer, 0, 0, w, h);
    }
    ctx.globalAlpha = .1;
    for (let i = 0; i < 26000; i++) {
      const x = random()*w, y = random()*h, a = random()*Math.PI, len = random()**3*9+1;
      ctx.strokeStyle = random() < .48 ? "#ececec" : "#40392d";
      ctx.lineWidth = .35 + random()*.7;
      ctx.beginPath();
      ctx.moveTo(x,y);
      ctx.lineTo(x+cos(a)*len, y+sin(a)*len*.65);
      ctx.stroke();
    }
  });
  pulp.colorSpace = T.NoColorSpace;
  return new T.MeshStandardMaterial({
    color: 0xfff2d5, map: pulp, bumpMap: pulp, bumpScale: .7,
    roughness: .96, side: T.DoubleSide, vertexColors: true,
  });
}

export function manuscript(width, height) {
  const nx = width/STEP, ny = height/STEP;
  const geo = new T.PlaneGeometry(width, height, nx, ny);
  const { position, uv } = geo.attributes;
  const color = new T.BufferAttribute(new Float32Array(position.count * 3), 3);
  geo.setAttribute("color", color);
  // Put a grid diagonal on each crease, so neither fold cuts a triangle.
  const indices = [];
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const a = j*(nx+1)+i, b = a+nx+1;
    if (i < nx/2) indices.push(a,b,b+1, a,b+1,a+1);
    else indices.push(a,b,a+1, b,b+1,a+1);
  }
  geo.setIndex(indices);
  const mesh = new T.Mesh(geo, stock());
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.material.shadowSide = T.DoubleSide;

  function shape(page, left, right) {
    const phase = page*2.73;
    for (let k = 0; k < position.count; k++) {
      let x = (k%(nx+1))*STEP, y = Math.floor(k/(nx+1))*STEP;
      uv.setXY(k, (page & 1) ? 1-x/width : x/width, (page & 2) ? y/height : 1-y/height);
      const side = x < width/2 ? 1 : -1;
      const edge = Math.min(x, width-x), bottom = height-y;
      const fold = (side === 1 ? left : right) ? Math.max(0,CORNER-edge-bottom) : 0;
      // Reflect the dog-ear in the crease. Arch it above the writing surface.
      const turn = fold*.97;
      x += side*turn;
      y -= turn;
      const dx = Math.min(x,width-x), dy = Math.min(y,height-y);
      const u = exp(-dx/29), v = exp(-dy/34);
      const curl = u*(3.4+2.5*sin(y*.036+phase)+.7*cos(y*.095)) +
        v*(3.9+2.8*cos(x*.023+phase)+.75*sin(x*.081));
      const wave = sin(.017*x+.008*y+phase)*cos(.024*y-.01*x);
      const crease = x-172+sin(y*.017)*3+y*.064+phase*11;
      const ridge = exp(-((crease/13)**2)) * exp(-y/186);
      const z = 1.3 + curl + .72*wave + 3.7*ridge + fold*.19 + 6*sin(Math.PI*fold/CORNER);
      position.setXYZ(k, x-width/2 + u*sin(y*.057+phase)*.83,
        height/2-y + v*(cos(x*.031+phase)*1.15 + .28*sin(x*.2)), z);
      const age = (u+v)*.069 + ridge*.042;
      // The underside curves away from the light. The crease catches a
      // narrow highlight and the loose tip shades the page just underneath.
      const gap = Math.max(edge,bottom)-CORNER;
      const shade = (side === 1 ? left : right) && edge+bottom > CORNER
        ? .43*exp(-Math.abs(gap)/7)*Math.min(1,(edge+bottom-CORNER)/32) : 0;
      const back = fold ? .46 + .58*(fold/CORNER) : 1-shade;
      color.setXYZ(k, back*(1-age*.46), back*(1-age), back*(1-age*1.85));
    }
    position.needsUpdate = color.needsUpdate = uv.needsUpdate = true;
    geo.computeVertexNormals();
    geo.computeBoundingSphere();
  }
  return { mesh, shape };
}
