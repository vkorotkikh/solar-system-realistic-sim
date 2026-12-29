// Painted wayfinding and old practice hits. One atlas, one draw call.
import * as T from 'three';
import { panels, zones } from './houseLayout.mjs';

const charcoal = '#141b20', orange = '#dc511b', chalk = '#fff3d8';

// Clipped corners and stencil bridges, independent of installed display fonts.
const digits = [
  'M0 32L32 0H107L139 32V192L107 224H32L0 192ZM43 46V178L51 186H88L96 178V46L88 38H51Z',
  'M12 47L69 0H107V186H137V224H23V186H61V60L12 95Z',
  'M0 32L32 0H107L139 32V95L43 173V186H139V224H0V158L96 76V46L88 38H51L43 46V70H0Z',
  'M0 32L32 0H107L139 32V93L119 112L139 131V192L107 224H32L0 192V156H43V178L51 186H88L96 178V140L86 130H47V94H86L96 84V46L88 38H51L43 46V68H0Z',
  'M0 126L76 0H120V132H140V170H120V224H78V170H0ZM40 132H78V67Z',
];

function sector(ctx,{id,name}) {
  ctx.fillStyle = charcoal;
  for (const [i,digit] of [...id].entries()) {
    ctx.save();
    ctx.translate(38+i*168,37);
    ctx.fill(new Path2D(digits[digit]),'evenodd');
    ctx.clearRect(65,0,9,224);
    ctx.restore();
  }
  ctx.fillRect(38,282,308,70);
  ctx.fillStyle = orange;
  ctx.fillRect(38,282,28,70);
  ctx.fillStyle = chalk;
  ctx.textAlign = 'center';
  ctx.font = '900 54px sans-serif';
  ctx.letterSpacing = '7px';
  ctx.fillText(name,209,337,238);
}

// Thick centre with radial jets, satellite drops and a little downward runoff.
function splash(ctx,random,color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let i=0; i<96; i++) {
    const theta = i*Math.PI/48, r = 28+random()*10+random()**10*52;
    ctx.lineTo(r*Math.cos(theta),r*Math.sin(theta));
  }
  ctx.fill();
  for (let i=0;i<85;i++) {
    const a = random()*2*Math.PI, r = 36+random()**2*79;
    ctx.beginPath();
    ctx.ellipse(r*Math.cos(a),r*Math.sin(a),1+random()**3*8,1+random()*2,a,0,2*Math.PI);
    ctx.fill();
  }
  for (let i=0;i<3;i++) {
    const x = (random()-.5)*43, y = 50+random()*62, r = 1+random()*2;
    ctx.fillRect(x-r,20,2*r,y-20);
    ctx.beginPath();
    ctx.arc(x,y,r*1.5,0,Math.PI*2);
    ctx.fill();
  }
}

function atlas() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 1024;
  const ctx = canvas.getContext('2d');
  let seed = 741;
  const random = () => (seed=seed*16807%2147483647)/2147483647;
  zones.forEach((zone,i)=>{
    ctx.save();
    ctx.translate(i%2*384,Math.floor(i/2)*384);
    sector(ctx,zone);
    ctx.restore();
    ctx.save();
    ctx.translate(896,128+256*i);
    splash(ctx,random,i%2 ? '#ff6314' : '#0087ac');
    ctx.restore();
  });

  ctx.save();
  ctx.translate(32,798);
  for (const color of [orange,charcoal,charcoal]) {
    ctx.fillStyle = color;
    ctx.fill(new Path2D('M0 98L78 0H157L80 98L157 196H78Z'));
    ctx.translate(109,0);
  }
  ctx.restore();

  // Flakes missing from the paint reveal the plywood grain underneath.
  ctx.globalCompositeOperation = 'destination-out';
  ctx.fillStyle = '#000';
  for (let i=0;i<6500;i++) {
    ctx.globalAlpha = random();
    ctx.fillRect(random()*1024,random()*1024,1+random()**5*13,1+random()**6*4);
  }
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

export function buildSigns(parent) {
  const positions = [], normals = [], uv = [], indices = [];
  // +X is the viewer's left on the entrance face. Offset just enough to
  // clear the recessed sheets while staying inside the panel's hit volume.
  function mark(panel,side,offset,z,width,height,u,v,w,h,flip=false) {
    const base = positions.length/3;
    const across = panel.hx>panel.hy;
    const nx = across ? 0 : side, ny = across ? side : 0;
    const depth = Math.min(panel.hx,panel.hy)-.001;
    for (const [s,t] of [[0,0],[1,0],[1,1],[0,1]]) {
      const x = offset+(s-.5)*width;
      positions.push(panel.x+nx*depth-ny*x,panel.y+ny*depth+nx*x,z+(t-.5)*height);
      normals.push(nx,ny,0);
      uv.push((u+(flip ? 1-s : s)*w)/1024,1-(v+(1-t)*h)/1024);
    }
    indices.push(base,base+1,base+2,base,base+2,base+3);
  }

  zones.forEach((zone,i)=>{
    const [left,right] = panels.filter(p=>p.zone===zone.id && p.y===zone.y && p.hx>p.hy)
      .sort((a,b)=>b.x-a.x);
    const main = left.hx>=right.hx ? left : right;
    const other = main===left ? right : left;
    const sign = main===left ? 1 : -1;
    const u = i%2*384, v = Math.floor(i/2)*384;
    // The large figures straddle the first sheet joint. On the way back
    // the smaller identifier fits on a single sheet next to the opening.
    mark(main,1,sign*(main.hx-1.25),1.77,1.86,1.86,u,v,384,384);
    mark(other,1,-sign*(other.hx-1.14),1.8,1.53,.89,0,768,440,256,sign<0);
    mark(main,-1,-sign*(main.hx-.67),1.92,1.13,1.13,u,v,384,384);
  });

  panels.forEach((panel,i)=>{
    const low = panel.height<2;
    if (!low && i%3===0) return;
    const side = low || i%4<3 ? 1 : -1;
    const reach = Math.max(panel.hx,panel.hy)-.67;
    const x = -reach*Math.cos(i*2.27);
    const z = low ? 1.09+(i%3)*.08 : 1.37+(i%5)*.18;
    const size = .42+(i%4)*.08;
    mark(panel,side,x,z,size,size,768,(i%4)*256,256,256);
    if (i%4===0) mark(panel,side,x+.23,z-.18,.38,.38,768,512,256,256);
  });

  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geometry.setAttribute('normal',new T.Float32BufferAttribute(normals,3));
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geometry.setIndex(indices);
  const material = new T.MeshPhongMaterial({
    map:atlas(),transparent:true,opacity:.93,depthWrite:false,shininess:5,
    polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1,
  });
  const signs = new T.Mesh(geometry,material);
  signs.name = 'House stencils';
  signs.receiveShadow = true;
  parent.add(signs);
}
