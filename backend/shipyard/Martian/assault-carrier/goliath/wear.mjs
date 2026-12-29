// One periodic coating shared by the rigid parts of a hero suit. UV scale
// sets the size of the tooling marks on steel fittings vs. ceramic panels.
import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping } from 'three';
import { surfaceTextures } from '../../battlecruiser-heavy-v3/armour.mjs';

export const glassBase = 50;

// A glancing contact scrapes through the finish along several nearly
// parallel tracks. Sample across each track in its shorter axis so even
// sub-texel scratches keep a bright core and a darker, raised burr.
function abrasions(cuts, size, random) {
  const mask = size-1;
  for (let i=0; i<64; i++) {
    const x = random()*size, y = random()*size, angle = Math.PI*random();
    const reach = 18+128*random()**2, strokes = 1+Math.floor(5*random());
    for (let j=0; j<strokes; j++) {
      const a = angle+.092*random(), dx = Math.cos(a), dy = Math.sin(a);
      const offset = 24*random(), length = reach*(j ? .2+.7*random() : 1);
      const shift = random()*(reach-length);
      const u = x+dx*shift-dy*offset, v = y+dy*shift+dx*offset;
      const steep = Math.abs(dx) < Math.abs(dy);
      const step = steep ? dy : dx, scale = Math.abs(step);
      const start = steep ? v : u, end = start+length*step;
      const pressure = random();
      const width = j ? .38+.52*pressure : .52+.93*pressure;
      const depth = j ? .28+.46*random() : .36+.78*pressure;
      for (let p=Math.ceil(Math.min(start,end)); p<Math.max(start,end); p++) {
        const t = (p-start)/step;
        const centre = (steep ? u+dx*t : v+dy*t) + .27*(random()-.5);
        // Bite sharply at first contact, then skip and taper as the load lifts.
        const progress = t/length;
        const bite = Math.min(1,8*progress)*(1-progress*progress);
        const score = depth*bite*(.25+1.06*random());
        const chip = random();
        if (chip<.06+.12*progress) continue;
        const radius = width*(.6+.5*bite)+Math.max(0,chip-.86)*6;
        const extent = (radius+2)/scale;
        for (let q=Math.ceil(centre-extent); q<=centre+extent; q++) {
          const d = Math.abs(q-centre)*scale;
          const groove = Math.max(0, Math.min(1,radius+.5-d));
          const ridge = .36*Math.max(0, 1-Math.abs(d-radius-1));
          const k = steep ? (q & mask)+size*(p & mask) : (p & mask)+size*(q & mask);
          cuts[k] += score*(groove-ridge);
        }
      }
    }
  }
}

// Accumulate smooth, independent octaves of oxide and hand oils. The
// lattice wraps in both directions, including at the seam of the visor.
function mottling(stain, size, random) {
  function layer(w,h,amplitude) {
    const cols = size/w, rows = size/h;
    const grid = new Float32Array(cols*rows);
    for (let i=0; i<grid.length; i++) grid[i] = (random()-.5)*amplitude;
    const curve = new Float32Array(w);
    for (let i=0; i<w; i++) {
      const u = i/w;
      curve[i] = u*u*(3-2*u);
    }
    for (let y=0; y<size; y++) {
      const row = Math.floor(y/h), a = row*cols, b = ((row+1)%rows)*cols;
      const v = y/h-row, t = v*v*(3-2*v);
      for (let col=0; col<cols; col++) {
        const next = (col+1)%cols;
        const start = (1-t)*grid[a+col]+t*grid[b+col];
        const delta = (1-t)*grid[a+next]+t*grid[b+next]-start;
        const offset = y*size+col*w;
        for (let x=0; x<w; x++) stain[offset+x] += start+delta*curve[x];
      }
    }
  }
  layer(128,128,.76);
  layer(32,64,.65);
  layer(16,16,.48);
  layer(4,4,.32);
}

function coating({size,colour,normal,finish}, height, glass, random) {
  // Store the signed abrasions in height and the stain in the blank normal
  // map. Both are read once before the final relief and normals replace them.
  abrasions(height,size,random);
  const stain = new Float32Array(normal.buffer);
  mottling(stain,size,random);
  const wipes = new Float32Array(size*size/128);
  for (let i=0; i<wipes.length; i++) wipes[i] = random()-.5;
  for (let y=0; y<size; y++) {
    const v = (y%128)/128, a = Math.floor(y/128)*size, b = (a+size)%wipes.length;
    // A drawn finish leaves parallel grooves in the substrate. Vary their
    // strength independently along the grain, wrapping the last interval.
    const first = random()-.5;
    let left = first, right = first;
    for (let x=0; x<size; x++) {
      if (x%32===0) {
        left = right;
        right = x+32===size ? first : random()-.5;
      }
      const brush = left+(right-left)*(x%32)/32;
      const i = x+y*size, j = 4*i;
      const grit = random()-.5, cut = height[i], oil = stain[i];
      const dirt = Math.max(0, oil+.19*grit-.24);
      const pit = Math.max(0, grit+.016*oil-.496)*100;
      const score = Math.max(0, cut);
      const tone = 192+14*grit+12*brush-10*oil-38*dirt-56*pit+87*cut;
      colour[j] = tone+5*dirt;
      colour[j+1] = tone;
      colour[j+2] = tone-7*dirt;
      finish[j] = 255;
      finish[j+1] = Math.max(86,192+24*grit+24*brush+43*oil+32*dirt+48*pit-84*cut);
      finish[j+2] = 234-9*grit+8*brush-14*oil-26*dirt-32*pit+35*cut;
      height[i] = .052*grit+.05*brush-.065*oil-.27*pit-.32*cut;

      // One linear mask raises diffuse response and roughness together.
      // Only the fine bright core of a scratch scatters light on glass.
      const dust = Math.max(0, grit-.497)*320;
      const streak = Math.max(0, (1-v)*wipes[a+x]+v*wipes[b+x]-.38);
      const haze = glassBase+3*grit+4*oil+41*score+132*streak+138*dust;
      glass[j] = glass[j+1] = glass[j+2] = haze;
      colour[j+3] = finish[j+3] = glass[j+3] = 255;
    }
  }
}

// Two over, two under, advancing one bundle on each row of the twill.
// The 4.2 mm pitch and the filament twist both close across the tile.
function cloth({size,colour,finish}, height, random) {
  const bundles = 16, pitch = size/bundles;
  const yarn = new Float32Array(2*bundles);
  for (let i=0; i<yarn.length; i++) yarn[i] = random()-.5;
  for (let y=0; y<size; y++) for (let x=0; x<size; x++) {
    const i = x+size*y, j = i*4, grit = random()-.5;
    const u = (x+.5)/pitch, v = (y+.5)/pitch;
    const phase = (Math.floor(u)+Math.floor(v))%4;
    const warp = phase<2;
    const along = warp ? u : v, across = warp ? v : u;
    const tension = yarn[Math.floor(across)+(warp ? bundles : 0)];
    const rib = Math.abs(Math.sin(Math.PI*across));
    const run = (phase%2+along%1)/2;
    const crown = rib**.33 * (.48+.52*Math.sin(Math.PI*run));
    const twist = 10*across + .5*along + tension;
    const fibre = Math.cos(Math.PI*twist);
    height[i] = (1.68+.22*tension)*crown+.078*fibre+.068*grit;
    const tone = 90+146*crown+15*fibre+26*grit+16*tension;
    colour[j] = colour[j+1] = colour[j+2] = tone;
    finish[j] = 255;
    finish[j+1] = 254-52*crown+22*grit-12*fibre;
    finish[j+2] = 232;
    colour[j+3] = finish[j+3] = 255;
  }
}

export function microFinish(woven) {
  let seed = 0x07e;
  function random() {
    seed = (Math.imul(1664525,seed)+1013904223) >>> 0;
    return seed / 4294967296;
  }
  const size = woven ? 256 : 1024, count = size*size, mask = size-1;
  const colour = new Uint8ClampedArray(count*4);
  const normal = new Uint8ClampedArray(count*4);
  const finish = new Uint8ClampedArray(count*4);
  const height = new Float32Array(count);
  const glass = woven ? null : new Uint8ClampedArray(count*4);
  const data = {colour,normal,finish,size};
  if (woven) cloth(data,height,random);
  else coating(data,height,glass,random);

  for (let y=0; y<size; y++) for (let x=0; x<size; x++) {
    const j = (x+size*y)*4;
    const dx = height[((x-1)&mask)+size*y]-height[((x+1)&mask)+size*y];
    const dy = height[x+size*((y-1)&mask)]-height[x+size*((y+1)&mask)];
    const k = 127.5/Math.sqrt(1+dx*dx+dy*dy);
    normal[j] = 127.5 + dx*k;
    normal[j+1] = 127.5 + dy*k;
    normal[j+2] = 127.5 + k;
    normal[j+3] = 255;
  }
  const maps = surfaceTextures(data);
  if (woven) return maps;
  const wear = new DataTexture(glass,size,size);
  // Keep the visor's scuffs registered with their relief and metallic response.
  for (const map of [wear,...Object.values(maps)]) map.rotation = -.19;
  wear.wrapS = wear.wrapT = RepeatWrapping;
  wear.magFilter = LinearFilter;
  wear.minFilter = LinearMipmapLinearFilter;
  wear.generateMipmaps = true;
  wear.anisotropy = 4;
  wear.needsUpdate = true;
  return {wear,...maps};
}
