// A shared print for the two small equipment batches. The first row holds
// the unwrapped helmet, visor and webbing. The second row is moulded
// polymer, machined metal, rubber and the marked side of the receiver.
import * as T from 'three';

const tile = {crown:0,glass:2,web:3,polymer:4,steel:5,rubber:6,receiver:7};
const width = 1024, height = 512;

function atlas() {
  const color = new Uint8ClampedArray(width*height*4);
  const finish = new Uint8ClampedArray(color.length);
  let seed = 92167;
  const noise = () => ((seed = (Math.imul(1664525,seed)+1013904223)>>>0)/4294967296)-.5;
  // Broken diagonal tool marks, with a narrow highlight beside each score.
  const marks = new Int8Array(width*height);
  for (let i=0;i<2400;i++) {
    const x = Math.floor((noise()+.5)*(width-50)), y = Math.floor((noise()+.5)*(height-32))+16;
    const slope = noise()*.75, length = 3+Math.floor((noise()+.5)**3*44);
    for (let j=0;j<length;j++) {
      const k = x+j+width*(y+Math.round(slope*j));
      const cut = (noise()+.7)*(1-j/length)*67;
      marks[k] = cut;
      marks[k-width] = -.45*cut;
    }
  }
  // Small UNN stencil, cut in the same direction on both temples.
  const stencil = [0b10001010001010001,0b10001011001011001,0b10001011001011001,
    0b10001010101010101,0b10001010011010011,0b10001010011010011,0b01110010001010001];
  for (let y=0;y<height;y++) {
    const grain = noise()*19;
    for (let x=0;x<width;x++) {
      const offset = x+y*width, i = 4*offset;
      const u = x%256, v = y%256;
      const part = (x>>8)+4*(y>>8);
      const grit = noise(), scratch = marks[offset];
      const mottle = 4*Math.sin(.16*x+.09*y)+6*Math.sin(.036*x-.072*y);
      let tone = 188+grit*33+scratch+mottle;
      let relief = 127+grit*55-scratch, rough = 163+grit*42-scratch, metal = 27;
      if (part<2) {
        // Ceramic blue, recessed crown channels and a broken edge of primer.
        const d = Math.abs(u-128);
        const channel = Math.abs(d-54+.12*(v-130));
        const wear = grit+.012*scratch;
        let blue = 1;
        if (channel<2 || v<23) {
          tone -= channel<1 || v<21 ? 61 : -24;
          relief -= 60;
        }
        if (v>=140 && v<182 && d<26 && wear<.46 &&
            (stencil[Math.floor((181-v)/6)] & (1<<Math.floor((153-u)/3)))) {
          tone = 393+grit*35;
          blue = .05;
          relief += 26;
        }
        if (scratch>48 || (channel<3 || v<26) && wear>.28) {
          tone += 90;
          blue *= .43;
          rough = 112;
        }
        color[i] = tone*.51-blue*23;
        color[i+1] = tone*.51+blue*6;
        color[i+2] = tone*.51+blue*31;
      } else {
        if (part===tile.glass) {
          // A narrow horizon and two elongated light reflections.
          const horizon = v-116+.0018*(u-128)**2;
          const glint = (u+.25*v)%158;
          tone = 180+grit*5+.22*scratch+(Math.abs(horizon)<3 ? 49 : 0)
            +(glint<13 && horizon>0 ? 39 : 0);
          relief = 127;
          rough = 34+grit*9+.4*scratch;
          metal = 66;
        } else if (part===tile.web) {
          const rib = ((u>>1)+(v>>2))%2 ? 22 : -24;
          const thread = v%4===0 ? -19 : 7;
          tone = 190+grit*34+rib+thread+grain*.5;
          relief = 128+rib+thread;
          rough = 224+grit*29;
          metal = 0;
        } else if (part===tile.steel) {
          tone += grain+scratch*.55;
          rough = 108+grit*34-grain-scratch;
          metal = 148;
        } else if (part===tile.rubber) {
          tone = 190+grit*55+scratch*.45;
          rough = 202+grit*28;
          metal = 3;
        } else if (part===tile.receiver) {
          // Recessed serial panel with a laser-etched inventory code.
          if (u>=94 && u<149 && v>=112 && v<138) {
            relief = 69;
            tone -= 66;
            if (v===112 || u===148) tone += 89;
            if (u>=100 && u<143 && v>=118 && v<132 && ((u*17^(u>>1))%7)<3) {
              tone = 254;
              rough = 105;
            }
          }
        }
        color[i] = color[i+1] = color[i+2] = tone;
      }
      color[i+3] = finish[i+3] = 255;
      finish[i] = relief;
      finish[i+1] = rough;
      finish[i+2] = metal;
    }
  }
  function texture(data) {
    const map = new T.DataTexture(new Uint8Array(data.buffer),width,height);
    map.generateMipmaps = true;
    map.minFilter = T.LinearMipmapLinearFilter;
    map.magFilter = T.LinearFilter;
    map.needsUpdate = true;
    return map;
  }
  const map = texture(color);
  map.colorSpace = T.SRGBColorSpace;
  return {map,packed:texture(finish)};
}

// Each chart has an inset to allow filtering through several mip levels.
// The crown, hood and glass arrive unwrapped. Everything else uses millimetre projections.
export function serviceUV(g,surface,unwrapped=false) {
  const {position:p,normal,uv} = g.attributes;
  const data = new Float32Array(p.count*2);
  g.computeBoundingBox();
  const center = g.boundingBox.getCenter(new T.Vector3());
  const size = g.boundingBox.getSize(new T.Vector3());
  // Keep the weave tight on narrow straps and slings. Bias the projection
  // on both axes to carry texture around the ends and top of each part.
  const spanX = Math.max(84,size.x+.4*size.y);
  const spanZ = Math.max(95,size.z+.36*size.y);
  for (let i=0;i<p.count;i++) {
    let chart = tile[surface];
    let u,v;
    if (unwrapped) {
      u = uv.getX(i);
      v = uv.getY(i);
    } else {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      if (surface==='receiver' && normal.getY(i)<-.99) {
        u = (x-115)/220;
        v = (z+84)/110;
      } else {
        if (surface==='receiver') chart = tile.polymer;
        u = .5+(x-center.x+.38*(y-center.y))/spanX;
        v = .5+(z-center.z-.34*(y-center.y))/spanZ;
      }
    }
    data[2*i] = ((chart%4)*256+10+u*(surface==='crown' ? 492 : 236))/width;
    data[2*i+1] = ((chart>>2)*256+10+v*236)/height;
  }
  g.setAttribute('uv',new T.BufferAttribute(data,2));
}

let source;
export function serviceMaterial() {
  source ??= atlas();
  // Clones share the immutable source pixels and GPU allocation. Disposing
  // an individual actor only releases its own texture references.
  const packed = source.packed.clone();
  return new T.MeshStandardMaterial({
    vertexColors:true,color:new T.Color(2,2,2),map:source.map.clone(),
    roughnessMap:packed,metalnessMap:packed,metalness:1,bumpMap:packed,bumpScale:.35,
  });
}
