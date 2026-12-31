import { block, drum, loft } from '../battlecruiser-precursor/forms.mjs';
import layout from './layout.json' with { type: 'json' };
import { hullScale } from './scale.mjs';
import { angle } from './section.mjs';

const aft = 86.8, fore = 171.6;
const pods = layout.podStations.map(z => z*hullScale - layout.deckOffsetM);

// Leave a straight inspection shaft above the sleeves. The cross walls
// have matching 1.9 × 2.2 m openings beside the orange guide rails.
function bulkhead(g, side, z) {
  block(g,'steel',side*21.65,.5,z,1,6.7,.2);
  block(g,'steel',side*25.15,.5,z,2.2,6.7,.2);
  block(g,'plate',side*23.1,2.725,z,1.9,2.25,.2);
  block(g,'plate',side*23.1,-1.725,z,1.9,2.25,.2);
  block(g,'lamp',side*23.1,1.68,z,1.47,.11,.24);
  block(g,'steel',side*27.8,-9.15,z,13.3,3.9,.2);
  // The cable clamps also brace the angled shields overhead.
  for (const [y,width] of [[8.84,4.25],[10.79,2.9]]) {
    block(g,'slate',side*(21.51+width/2),y,z,width,.99,.47);
  }
}

function inspectionBay(g, side, z, length) {
  for (const x of [21.25,26.15]) block(g,'slate',side*x,.5,z,.2,6.7,length);
  block(g,'plate',side*23.7,3.75,z,4.7,.2,length);
  for (const y of [-.74,1.74]) block(g,'oxide',side*22.04,y,z,.13,.13,length);
  // Two removable tool trays and a lock status panel face the shaft.
  block(g,'black',side*25.46,.5,z,1.18,5.4,length-.7);
  for (const y of [-1.24,2.24]) {
    block(g,'steel',side*24.82,y,z,.37,1.62,length-1);
    for (const end of [-1,1]) {
      block(g,'edge',side*24.59,y,z+end*(length/2-1),.12,.96,.18);
    }
  }
  block(g,'plate',side*24.79,.5,z,.3,1.48,3.18);
  block(g,'black',side*24.61,.5,z,.08,.94,2.78);
  for (let i=-1;i<=1;i++) block(g,i===-1?'hot':'lamp',side*24.54,.5,z+i*.79,.06,.53,.28);
}

// Two banks of replaceable filter cassettes sit below each sleeve.
// A stand-off gap separates the two outboard liners.
function stores(g, side, z, length) {
  block(g,'plate',side*27.8,-11,z,13.3,.2,length);
  for (const x of [21.25,33.43,34.35]) block(g,'slate',side*x,-9.05,z,.2,3.7,length);
  const pitch = length/3;
  for (const x of [26.35,30.61]) {
    const cx = side*x;
    for (let i=-1;i<=1;i++) {
      const station = z+i*pitch;
      loft(g,'steel',[-1,1].map(end => [station+end*(pitch/2-.09),cx,-9.42,1.97,1.48,.33]));
      block(g,'black',cx,-7.91,station,2.76,.08,pitch-.68);
      block(g,'oxide',cx,-7.86,station,3.29,.16,.32);
    }
  }
}

// Keep the cable trays above the outboard pipe pair. Two separate shields
// follow the shoulder bevel, leaving the air system clear inboard.
function cables(g, side, z, length) {
  for (const x of [23.93,24.65]) {
    block(g,'plate',side*x,10.55,z,.15,5.55,length,side*angle);
  }
  block(g,'slate',side*21.45,10.32,z,.25,4.36,length);
  for (const y of [8.84,10.79]) {
    block(g,'steel',side*22.38,y-.55,z,1.61,.2,length);
    for (const x of [21.99,22.85]) {
      block(g,x<22?'oxide':'edge',side*x,y,z,.58,.8,length);
    }
  }
}

// The partitions between locks carry three rows of replacement cable
// drums. A wider rack fills the remaining space ahead of the last pod.
function spares(g, side, lo, hi) {
  const mid = (lo+hi)/2;
  for (const x of [30.73,31.61]) block(g,'plate',side*x,-1.69,mid,.17,11.02,hi-lo-.4);
  for (const z of [lo+.1,hi-.1]) {
    block(g,'steel',side*28.94,-1.69,z,5.38,11.02,.2);
    block(g,'plate',side*23.7,-5.01,z,5.1,4.31,.2);
  }
  const count = Math.round((hi-lo)/3), pitch = (hi-lo)/count;
  for (const y of [-5.17,-1.68,1.81]) {
    block(g,'edge',side*28.38,y,mid,.37,.37,hi-lo-.4);
    for (let i=0;i<count;i++) {
      const z = lo+(i+.5)*pitch;
      drum(g,'slate',side*28.38,y,z,1.19,2.01,8,1.19,true);
      for (const end of [-1,1]) drum(g,'oxide',side*28.38,y,z+end*1.1,1.42,.19,8);
    }
  }
}

// Physical deck metres. Leave the full angled reducer and transfer
// sleeve exposed on both sides of each 4.293 m radius pod collar.
export function sidePlant(g) {
  const halfPitch = (pods[1]-pods[0])/2;
  const walls = [aft, ...pods.map(z => z+halfPitch), fore];
  for (const side of [-1,1]) {
    cables(g,side,(aft+fore)/2,fore-aft);
    for (const z of walls) bulkhead(g,side,z);
    for (let i=0;i<walls.length-1;i++) {
      const mid = (walls[i]+walls[i+1])/2, length = walls[i+1]-walls[i]-.2;
      inspectionBay(g,side,mid,length);
      stores(g,side,mid,length);
      spares(g,side,i ? pods[i-1]+4.53 : aft,i < pods.length ? pods[i]-4.53 : fore);
    }
  }
}
