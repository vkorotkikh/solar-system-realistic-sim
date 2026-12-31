import { block, drum } from '../battlecruiser-precursor/forms.mjs';
import { launchRound } from './launchPlant.mjs';
import { station, strip } from './panels.mjs';
import { crownHalfWidth, crownHeight, lightHoist } from './spine.mjs';
import layout from './layout.json' with { type:'json' };

const sides = [-1,1];

// Keep the two cable runs behind separate liners. The central access way
// stays open through the ring frames up to the magazine bulkhead.
function galleries(g) {
  for (const y of [20.44,21.84,24.16,25.56]) {
    block(g,'slate',0,y,96,5.4,.28,72);
  }
  for (const side of sides) {
    for (const y of [21.14,24.86]) {
      block(g,'black',side*2.5,y,96,.4,1.12,72);
      drum(g,y<23 ? 'oxide' : 'edge',side*1.78,y-.25,96,.2,72,8);
      drum(g,'edge',side*1.78,y+.25,96,.2,72,8);
    }
    block(g,'edge',side*.87,22.18,96,.09,.09,72);
    for (let z=60; z<132; z+=12) {
      for (const y of [21.14,24.86]) {
        for (const offset of [1,11]) {
          block(g,'plate',side*1.44,y,z+offset,.28,1.12,.27);
        }
      }
      block(g,'steel',side*1.77,23,z+.22,1.86,2.04,.44);
      block(g,'plate',side*2.47,23,z+6.22,.46,2.04,11.56);
      for (const offset of [3.2,8.8]) {
        block(g,'steel',side*1.83,23,z+offset,.82,1.82,5.34);
        block(g,'slate',side*1.36,23,z+offset,.12,1.44,4.89);
        block(g,'edge',side*1.24,23,z+offset+1.74,.12,.67,.13);
        block(g,side<0 ? 'hot' : 'ion',side*1.26,23.32,z+offset-1.9,.08,.14,.39);
        if (offset<6) {
          block(g,'black',side*1.26,23,z+offset,.08,.95,2.43);
          for (const i of [-1,0,1]) block(g,'plate',side*1.18,23+i*.23,z+offset,.08,.11,2.24);
        } else for (const i of sides) {
          const tap = z+offset+i*.7;
          block(g,'plate',side*1.21,23,tap,.18,1.04,1.14);
          block(g,'black',side*1.09,23.12,tap,.06,.23,.86);
          block(g,'oxide',side*1.07,22.79,tap,.1,.15,.35);
        }
      }
    }
  }
  block(g,'steel',0,23,131.8,4.48,2.04,.4);
}

// Each armored bay has two stacks accessible from the center. Leave the
// inboard side of every shelf open for lateral transfer to the shuttle.
function lightMagazine(g, center, bays) {
  const pitch = 3.8, length = bays*pitch, aft = center-length/2;
  for (const y of [20.45,24.35]) block(g,'plate',0,y,center,5.4,.3,length);
  for (const side of sides) {
    block(g,'slate',side*2.52,22.4,center,.36,3.6,length);
    for (const y of [21.7,23.1]) block(g,'steel',side*1.64,y,center,1.4,.18,length);
    for (let i=0; i<=bays; i++) {
      const z = aft+i*pitch+(i===0 ? .11 : i===bays ? -.11 : 0);
      block(g,'steel',side*1.63,22.4,z,1.42,3.6,.22);
      block(g,'oxide',side*.85,22.4,z,.14,3.6,.16);
      if (i === bays) break;
      for (const y of [21,22.4,23.8]) {
        const x = side*1.75, seat = aft+(i+.5)*pitch;
        const base = y===21 ? 20.6 : y-.61, height = y-layout.launchers.light.radius-base;
        launchRound(g,'light',x,y,seat);
        block(g,'black',x,base+height/2,seat,1.03,height,3.02);
        block(g,'edge',side*1.17,base+height/2,seat,.13,height,2.69);
      }
    }
  }
}

function transfer(g) {
  const { aft, fore, halfWidth } = lightHoist;
  const z = (aft+fore)/2, depth = fore-aft;
  // A jacket lines the opening in all three layers of armor. Four guide
  // posts flank the drop to the cross slide behind the light breeches.
  for (const side of sides) {
    block(g,'slate',side*(halfWidth-.11),17.55,z,.22,5.5,depth);
    block(g,'plate',0,17.55,z+side*(depth/2-.1),1.86,5.5,.2);
    for (const end of sides) {
      const guide = z+end*1.34;
      block(g,'steel',side*.77,19.53,guide,.28,9.46,.28);
      block(g,'edge',side*.59,19.53,guide,.08,9.46,.14);
      block(g,'oxide',side*.64,19.34,guide,.46,.57,.32);
      block(g,'edge',side*.87,17.55,z+end*.91,.12,5.5,.13);
    }
    block(g,'plate',side*.53,19.34,z,.18,.32,2.36);
    block(g,'hot',side*.42,19.34,z,.04,.11,.62);
    block(g,'steel',side*.62,24.61,150,.42,.22,36);
    block(g,'edge',side*.38,24.61,150,.06,.1,36);
    block(g,'oxide',side*.62,24.86,z,.71,.28,depth);
    drum(g,'edge',side*.9,25.42,z,.42,.16,12).rotation.y = Math.PI/2;
    drum(g,'black',side*1.01,25.42,z,.19,.08,12).rotation.y = Math.PI/2;
  }
  drum(g,'steel',0,25.42,z,.42,1.64,12,.42,true).rotation.y = Math.PI/2;
  block(g,'plate',0,24.38,z,2.05,.24,depth);
  for (const y of [20.45,24.35]) {
    block(g,'steel',0,y,151.4,5.4,.3,.8);
    block(g,'steel',0,y,155.85,5.4,.3,1.3);
  }
}

// The open truss stands on the inner face of the floor and bears against
// the underside of the roof armor. Dimensions follow the exterior drawing.
export function dorsalPlant(g) {
  const sill = 18.5, roof = crownHeight - .8;
  const bottom = sill + .68, top = roof - .68;
  const aft = 60, fore = 180, pitch = 12, mid = (aft+fore)/2;
  const rise = top-bottom, brace = Math.hypot(pitch,rise);
  const halfWidth = z => crownHalfWidth(z) - .6;
  for (let z=aft; z<=fore; z+=pitch) {
    block(g,'steel',0,sill+.29,z,15,.58,.76);
    if (z<=168) for (const side of sides) {
      block(g,'plate',side*1.78,19.69,z,.9,1.22,.61);
    }
    block(g,'steel',0,roof-.29,z,2*halfWidth(z),.58,.76);
    if (z < fore) {
      // Separate backing plates leave the seams at the transverse frames.
      const a = z+.41, b = z+pitch-.41;
      strip(g,'slate',[halfWidth(a),roof,a],[-halfWidth(a),roof,a],
        [-halfWidth(b),roof,b],[halfWidth(b),roof,b],[0,.38,0]);
    }
  }
  for (const side of sides) {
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
  galleries(station(g,'Dorsal cable galleries',0,0,0));
  const magazine = station(g,'Dorsal light magazine',0,0,0);
  lightMagazine(magazine,141.5,5);
  lightMagazine(magazine,162.2,3);
  transfer(station(g,'Light round hoist',0,0,0));
}
