import {
  BufferGeometry, CanvasTexture, Float32BufferAttribute, Mesh, MeshStandardMaterial, SRGBColorSpace,
} from 'three';
import { callsign } from './browPlate.mjs';
import { frame } from './pack.mjs';
import { hipZ } from './step.mjs';

const ink = '#19181c', enamel = '#ccc9c5';

// Stencil strokes on a 16-unit grid. The offline range does not require a
// Chinese font on the host, even for the small second line on each tank.
const strokes = {
  警:'M1 2H9M3 1V3M6 1V3M3 3L1 6M2 4H8L7 8H6M3 6H5V8H3ZM11 1L9 5M10 3H16M14 3Q13 7 9 8M10 4L15 8M7 8L8 9M1 9H15M4 11H12M4 13H12V15H4Z',
  告:'M5 1L2 6M4 4H14M8 1V8M1 8H15M3 11H13V15H3Z',
  主:'M7 1L9 3M2 5H14M8 5V15M3 10H13M1 15H15',
  次:'M1 3L4 5M1 13L5 8M9 1L6 7M8 4H15L13 8M10 6Q10 13 5 15M10 8Q11 13 15 15',
  储:'M4 1L1 8M3 5V16M5 2L7 4M4 6H6V14L8 12M8 4H14M11 1V7M8 7H16M15 2Q13 7 7 10M9 10H15V15H9ZM9 12H15',
  氧:'M5 1L1 6M4 3H15M5 5H13M3 7H13Q13 19 16 14M4 8L5 10M9 8L8 10M2 10H11M3 12H10M1 14H12M7 10V16',
  罐:'M3 1L1 5M2 3H6M1 7H6M4 3V14M2 10V14H6V10M7 2H16M9 1V4M13 1V4M7 5H10V7H7ZM12 5H15V7H12ZM9 8L6 12M8 10V16M12 8V15M8 9H16M8 11H15M8 13H15M8 15H16',
};

function characters(ctx, text, x, y, size) {
  ctx.save();
  ctx.translate(x,y);
  ctx.scale(size/16,size/16);
  ctx.strokeStyle = ctx.fillStyle;
  ctx.lineWidth = 1.15;
  for (const c of text) {
    ctx.stroke(new Path2D(strokes[c]));
    ctx.translate(18,0);
  }
  ctx.restore();
}

function lettering(ctx, text, x,y,w,h, bold=true) {
  ctx.save();
  ctx.font = bold ? '900 100px Arial, sans-serif' : '500 100px Arial, sans-serif';
  ctx.translate(x,y+h);
  ctx.scale(w/ctx.measureText(text).width,h/ctx.measureText('H').actualBoundingBoxAscent);
  ctx.strokeStyle = ctx.fillStyle;
  ctx.lineWidth = bold ? 4 : 2;
  ctx.strokeText(text,0,0);
  ctx.fillText(text,0,0);
  ctx.restore();
}

function oxygen(ctx,primary) {
  ctx.fillStyle = enamel;
  ctx.fill(new Path2D('M5 54L60 10V32L30 54L60 80V102Z'));
  lettering(ctx,primary ? 'PRIMARY OXYGEN TANK' : 'SECONDARY OXYGEN TANK',72,10,398,37);
  characters(ctx,primary ? '主储氧罐' : '次储氧罐',242,53,52);
}

function warning(ctx) {
  ctx.fillStyle = ink;
  const round = new Path2D('M4 60V34Q10 -12 16 34V60Z');
  for (let i=0; i<8; i++) {
    ctx.fill(round);
    ctx.translate(19,0);
  }
  characters(ctx,'警告',10,5,57);
}

function flag(ctx) {
  const disc = (x,y,r,color) => {
    ctx.beginPath();
    ctx.arc(x,y,r,0,2*Math.PI);
    ctx.fillStyle = color;
    ctx.fill();
  };
  // Let the brushed silver substrate shine through the upper field.
  ctx.fillStyle = '#414353';
  ctx.fillRect(0,76,304,76);
  disc(152,76,69,'#73757f');
  disc(152,76,48,'#f4f0ed');
  disc(158,76,43,enamel);
  ctx.save();
  ctx.clip();
  ctx.fillStyle = '#414353';
  ctx.fillRect(0,76,304,76);
  ctx.restore();
  disc(85,31,16,'#30323b');
  disc(219,117,12,enamel);
}

// The insignia is painted over a ragged black starburst. Leave the chipped
// areas transparent so the original plate and its specular grain show through.
function insignia(ctx, random) {
  ctx.fillStyle = '#929097a6';
  lettering(ctx,'2ND MMC',215,24,224,54);
  lettering(ctx,'EXPEDITIONARY UNIT',87,96,480,54);
  ctx.fillStyle = '#0f0e15db';
  ctx.beginPath();
  for (let i=0; i<960; i++) {
    const a = i*Math.PI/480;
    const r = .77+random()*.15+random()**8*.34;
    ctx.lineTo(374+253*r*Math.cos(a),336+227*r*Math.sin(a));
  }
  ctx.fill();

  ctx.fillStyle = '#38363bd7';
  ctx.fill(new Path2D('M30 257H297L369 173V257L304 322H96ZM200 231L260 174H357L308 231Z'
    +'M111 351H303V450L231 513H170L104 450H202L251 412H174ZM330 351H509L445 414H394V449H460L397 513L330 450Z'));
  ctx.fillStyle = '#909099d0';
  ctx.fill(new Path2D('M293 257L349 173H373V257L336 292ZM341 323L407 257H577L510 323ZM441 350H511L458 404Z'));
  const star = new Path2D('M0 -30L9 -10L30 -9L14 6L18 28L0 17L-18 28L-14 6L-30 -9L-9 -10Z');
  for (let x=438; x<=568; x+=65) {
    ctx.save();
    ctx.translate(x,218);
    ctx.fill(star);
    ctx.restore();
  }
  ctx.fillStyle = '#b4b2b7';
  lettering(ctx,'FORCE RECON',99,273,199,35);

  // Scuff the insignia where it meets the scorched rim.
  ctx.fillStyle = '#13131869';
  for (let i=0; i<1200; i++) {
    const a = random()*Math.PI*2, r = .48+random()*.4;
    const x = 374+253*r*Math.cos(a), y = 336+227*r*Math.sin(a);
    const size = random()**3*15;
    ctx.beginPath();
    ctx.moveTo(x,y);
    ctx.lineTo(x+size,y-size*.5);
    ctx.lineTo(x+size*.5,y+size*.8);
    ctx.lineTo(x-size*1.4,y+size);
    ctx.fill();
  }
}

function nameplate(ctx) {
  // Brighter exposed metal below the recessed black lettering. Let the
  // brushed steel of the actual plate shine through at the centre.
  const edge = ctx.createLinearGradient(0,0,0,152);
  edge.addColorStop(0,'#16151aba');
  edge.addColorStop(.35,'#38343b50');
  edge.addColorStop(.7,'#38343b50');
  edge.addColorStop(1,'#16151aaf');
  ctx.fillStyle = edge;
  ctx.fillRect(0,0,620,152);
  ctx.fillStyle = '#d5d2cc';
  lettering(ctx,callsign,84,35,454,88,false);
  ctx.fillStyle = ink;
  lettering(ctx,callsign,82,32,454,88,false);
}

// Single atlas and draw call for the browser hero. Rack builds and Node
// inspections keep using only the batched, untextured source geometry.
export function addMarkings(root) {
  if (typeof document === 'undefined' || typeof Path2D === 'undefined') return;
  const torso = root.getObjectByName('Torso');
  if (!torso) return;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 1024;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  let seed = 331;
  function random() {
    seed = (Math.imul(1664525,seed)+1013904223) >>> 0;
    return seed / 4294967296;
  }

  const positions = [], normals = [], uv = [], indices = [];
  // Follow the same curved blank as the pack panels, in millimetres.
  // Atlas x increases towards the wearer's right, opposite the blank's u.
  function decal([x,y,w,h], [u,z,width,height,level,slope=0], draw) {
    ctx.save();
    ctx.translate(x,y);
    ctx.beginPath();
    ctx.rect(0,0,w,h);
    ctx.clip();
    draw(ctx);
    ctx.restore();
    const cols = Math.ceil(width/10), rows = Math.ceil(height/10);
    for (let j=0; j<=rows; j++) for (let i=0; i<=cols; i++) {
      const s = i/cols, t = j/rows;
      const {p,normal} = frame(u-s*width,z-t*height+s*slope);
      const a = positions.length/3;
      if (i<cols && j<rows) indices.push(a,a+cols+1,a+1,a+1,a+cols+1,a+cols+2);
      positions.push(...p.addScaledVector(normal,level+.25).multiplyScalar(.001).toArray());
      normals.push(...normal.toArray());
      uv.push((x+s*w)/canvas.width,1-(y+t*h)/canvas.height);
    }
  }
  decal([16,16,660,610], [71,1773,142,127,2], ctx => insignia(ctx,random));
  decal([700,16,304,152], [55,1927.5,110,55,3.3], flag);
  decal([700,192,280,64], [42,1993,84,17,4], warning);
  decal([16,654,620,152], [49.5,1829.5,99,29,5], nameplate);
  decal([16,848,480,112], [-125,1710,103,22,-1,-26], ctx => oxygen(ctx,true));
  decal([528,848,480,112], [-76,1508,72,16,-2,3], ctx => oxygen(ctx,false));

  ctx.globalCompositeOperation = 'destination-out';
  for (let i=0; i<5000; i++) {
    ctx.globalAlpha = .2+.7*random();
    ctx.fillRect(random()*canvas.width,random()*canvas.height,1+random()**4*7,1+random()**4*6);
  }
  for (let i=0; i<180; i++) {
    const x = 60+random()*600, y = 85+random()*485;
    const length = random()*110;
    ctx.globalAlpha = .15+.54*random();
    ctx.lineWidth = .5+random()**4*4;
    ctx.beginPath();
    ctx.moveTo(x,y);
    ctx.lineTo(x-length,y+length*(y>320 ? .45 : -.88));
    ctx.stroke();
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute('position',new Float32BufferAttribute(positions,3));
  geometry.setAttribute('normal',new Float32BufferAttribute(normals,3));
  geometry.setAttribute('uv',new Float32BufferAttribute(uv,2));
  geometry.setIndex(indices);
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 4;
  const material = new MeshStandardMaterial({
    map, metalness:.16, roughness:.55, transparent:true, depthWrite:false,
    polygonOffset:true, polygonOffsetFactor:-1, polygonOffsetUnits:-1,
  });
  const paint = new Mesh(geometry,material);
  paint.name = 'Pack markings';
  paint.position.z = -hipZ;
  torso.add(paint);
  return paint;
}
