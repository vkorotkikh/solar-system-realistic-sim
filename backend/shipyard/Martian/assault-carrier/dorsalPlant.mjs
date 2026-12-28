import { block } from '../battlecruiser-precursor/forms.mjs';
import { strip } from './panels.mjs';
import { crownHalfWidth, crownHeight } from './spine.mjs';

// The open truss stands on the inner face of the neck and bears against
// the underside of the roof armor. Dimensions follow the exterior drawing.
export function dorsalPlant(g) {
  const sill = 17.8, roof = crownHeight - .8;
  const bottom = sill + .68, top = roof - .68;
  const aft = 60, fore = 180, pitch = 12, mid = (aft+fore)/2;
  const rise = top-bottom, brace = Math.hypot(pitch,rise);
  const halfWidth = z => crownHalfWidth(z) - .6;
  for (let z=aft; z<=fore; z+=pitch) {
    block(g,'steel',0,sill+.29,z,15,.58,.76);
    block(g,'steel',0,roof-.29,z,2*halfWidth(z),.58,.76);
    if (z < fore) {
      // Separate backing plates leave the seams at the transverse frames.
      const a = z+.41, b = z+pitch-.41;
      strip(g,'slate',[halfWidth(a),roof,a],[-halfWidth(a),roof,a],
        [-halfWidth(b),roof,b],[halfWidth(b),roof,b],[0,.38,0]);
    }
  }
  for (const side of [-1,1]) {
    // Keep the straight chords and their joint plates inside the narrowest frame.
    const x = side*(halfWidth(fore) - .5);
    for (const y of [bottom,top]) {
      block(g,'slate',x,y,mid,.84,.62,fore-aft+.72);
    }
    // Flat cable covers on the inboard face of each lower chord.
    for (const [y,paint] of [[19.45,'plate'],[19.94,'oxide']]) {
      block(g,paint,x-side*.9,y,mid,.38,.31,fore-aft);
    }
    for (let z=aft; z<=fore; z+=pitch) {
      block(g,'steel',x,(bottom+top)/2,z,.56,rise,.58);
      block(g,'steel',x-side*.7,19.69,z,.96,1.16,.44);
      block(g,'edge',x-side*1.2,19.69,z,.11,1.16,.21);
      for (const y of [bottom+.54,top-.54]) {
        block(g,'plate',x,y,z,.94,1.16,1.66);
        block(g,'edge',x-side*.5,y,z,.08,.21,1.32);
      }
      // Knee braces support the deck even between the two longitudinal webs.
      block(g,'plate',x-side*1.43,top-1.26,z,4.01,.42,.39,-side*Math.PI/4);
      if (z === fore) break;
      const bay = (z-aft)/pitch;
      const tilt = (bay%2 ? 1 : -1)*Math.atan2(rise,pitch);
      block(g,'steel',x,(bottom+top)/2,z+pitch/2,.52,.58,brace).rotation.x = tilt;
      block(g,'edge',x-side*.30,(bottom+top)/2,z+pitch/2,.09,.16,brace).rotation.x = tilt;
    }
  }
}
