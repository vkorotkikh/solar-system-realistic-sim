// One tile of rotary-cut veneer, 1.22 × 2.44 m. Each sheet can start at
// any UV, including a low barricade cut from the middle of a full sheet.
import * as T from 'three';

const width = 512, height = 1024;
const tau = 2*Math.PI;

// Wrap the lattice before interpolation so the rings cross UV seams.
function field(random,nx,ny) {
  const cells = Float32Array.from({length:nx*ny},()=>random()*2-1);
  return (x,y)=>{
    const u = x*nx/width, v = y*ny/height;
    const i = Math.floor(u), j = Math.floor(v);
    const l = i&(nx-1), r = (i+1)&(nx-1);
    const a = (j&(ny-1))*nx, b = ((j+1)&(ny-1))*nx;
    let s = u-i, t = v-j;
    s *= s*(3-2*s);
    t *= t*(3-2*t);
    return (1-t)*(cells[a+l]*(1-s)+cells[a+r]*s)+t*(cells[b+l]*(1-s)+cells[b+r]*s);
  };
}

// Bend the fibres partway around each knot and darken its broken core.
function knots(random,warp,stain) {
  for (let k=0;k<8;k++) {
    const cx = 74+random()*(width-148), cy = 108+k*116;
    const radius = 3+random()*10, tilt = random()*.8-.4;
    const contrast = .5+random()*.75, frequency = 10+random()*12;
    for (let y=cy-96;y<=cy+96;y++) for (let x=Math.floor(cx)-72;x<=cx+72;x++) {
      const dx = (x-cx+tilt*(y-cy))/radius, dy = (y-cy)/(radius*1.6);
      const d = Math.sqrt(dx*dx+dy*dy);
      if (d>=4.5) continue;
      const i = y*width+x;
      const edge = d+.08*Math.sin(5*dy+dx)+.06*Math.sin(dx*9)+random()*.11;
      warp[i] -= radius*dx*(1-d/4.5)**3*1.65;
      const shell = 1-Math.abs(edge-1)*4;
      stain[i] += contrast*Math.max(0,shell)*44;
      if (edge<1) stain[i] += contrast*(38+18*Math.cos(frequency*edge)
        +Math.max(0,1-2*d)*56+random()*18);
    }
  }
}

function veneer(ctx,random) {
  const image = ctx.createImageData(width,height);
  const warp = new Float32Array(width*height), stain = new Float32Array(width*height);
  knots(random,warp,stain);
  const sweep = field(random,4,4), figure = field(random,16,8);
  const grain = field(random,64,16), fibre = field(random,256,64);
  const weather = field(random,32,64);
  const drift = Float32Array.from({length:width},(_,x)=>38*Math.sin(x*tau*2/width));
  for (let y=0;y<height;y++) for (let x=0;x<width;x++) {
    const i = y*width+x;
    const u = x+warp[i], wave = figure(u,y);
    const bend = sweep(u+3*wave,y+drift[x]);
    const v = u+15*bend+3*wave;
    // Vary the cut depth enough to cross the same growth ring twice,
    // leaving nested arches between straighter lengths of grain.
    const streak = grain(v,y), pore = fibre(v,y);
    const cut = u+57*bend+4*wave+streak+pore*.32;
    const ring = .5+.5*Math.sin(cut*tau*37/width);
    const ridge = ring*ring*ring;
    const latewood = ridge*ridge*(23+14*wave);
    const shade = 5+15*bend+9*wave+8*streak+10*pore+9*weather(x,y)
      +(random()-.5)*16-latewood-stain[i];
    image.data[4*i] = 204+shade*.89;
    image.data[4*i+1] = 157+shade;
    image.data[4*i+2] = 107+shade*.82;
    image.data[4*i+3] = 255;
  }
  ctx.putImageData(image,0,0);
}

function wear(ctx,random) {
  // Thin splinters and short scrapes through the top ply.
  for (let i=0;i<2600;i++) {
    const x = 10+random()*(width-24), y = random()*(height-24);
    const dx = (random()-.5)*(i%8 ? 3 : 20), dy = 2+random()**3*20;
    ctx.fillStyle = random()<.5 ? '#49291430' : '#fff2ca42';
    ctx.beginPath();
    ctx.moveTo(x,y);
    ctx.lineTo(x+dx,y+dy);
    ctx.lineTo(x+dx*.4+1+random()*(i%8 ? 2 : 5),y+dy*.47);
    ctx.fill();
  }
  // Faded paint, subordinate to the larger splashes placed per wall.
  for (const color of ['#287e8580','#dc6220a0','#ece1ad8c']) {
    const x = 50+random()*(width-100), y = 50+random()*(height-100);
    ctx.fillStyle = color;
    for (let i=0;i<38;i++) {
      const a = random()*tau, d = random()**3*40, r = .6+random()**3*2.4;
      ctx.beginPath();
      ctx.ellipse(x+Math.cos(a)*d,y+Math.sin(a)*d,r,r*.6,a,0,tau);
      ctx.fill();
    }
  }
}

export function plywood() {
  let seed = 731;
  const random = ()=>(seed=seed*16807%2147483647)/2147483647;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  veneer(ctx,random);
  wear(ctx,random);
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.anisotropy = 4;
  return new T.MeshStandardMaterial({
    name:'Range plywood',map,roughness:.86,bumpMap:map,bumpScale:.28,
  });
}
