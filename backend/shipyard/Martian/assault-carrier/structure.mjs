import { Group } from 'three';
import { block } from '../battlecruiser-precursor/forms.mjs';
import { angle, chine, keel, podSlot } from './section.mjs';
import { bevelAngle, bevelCentre } from './jetLayout.mjs';
import { hullScale } from './scale.mjs';
import layout from './layout.json' with { type: 'json' };

// Stations in the hull drawing. First pick up the tank cradles, then the
// pressure hull saddles. At 130 the keel saddle steps forward to 138 to
// clear the boarding trainer, so both stations have a transverse tie.
export const saddleStations = [86,94,106,118,130,142,150,152,166,171];
const { tankAftM, tankLengthM, tankAxes } = layout;
const cradles = [.3,tankLengthM/4,tankLengthM/2,3*tankLengthM/4,tankLengthM-.3].map(d => tankAftM+d);
const frames = [...cradles,...saddleStations,138].sort((a,b) => a-b);
const aft = tankAftM, fore = 172;
// Trim both ends of the first tie plates to keep them centered on the
// hoop where the full-width armor meets the drive taper.
const plateLength = (z, length) => Math.min(length, 2*(z-aft));
const skin = .9, upper = podSlot.t1 + .87, lower = 5.5, heel = -5.65;
const runner = keel.x - .7;

// On either side +Y runs up the armor. Local X points to starboard.
function slope(g, side, origin, tilt) {
  const frame = new Group();
  frame.position.set(side*origin[0],origin[1],0);
  frame.rotation.z = side*tilt;
  g.add(frame);
  return frame;
}

function rail(g, side, y, depth) {
  const z = (aft+fore)/2;
  for (const face of [skin+.04,skin+depth-.04]) {
    block(g,'steel',-side*face,y,z,.08,.62,fore-aft);
  }
  block(g,'plate',-side*(skin+depth/2),y,z,depth-.16,.16,fore-aft);
}

function braces(g, side) {
  rail(g,side,lower,.42);
  rail(g,side,heel,.42);
  const bottom = -8.87;
  for (const [i,z] of frames.entries()) {
    // Keep the web inside the narrow gap behind the heat exchangers.
    block(g,'steel',-side*1.017,(lower+bottom)/2,z,.234,lower-bottom,.44);
    for (const y of [heel,lower]) {
      block(g,'plate',-side*1.132,y,z,.464,.87,plateLength(z,.88));
      block(g,'oxide',-side*1.396,y,z,.064,.61,.36);
    }
    if (!i) continue;
    const pitch = z - frames[i-1];
    const diagonal = block(g,'edge',-side*1.16,(lower+heel)/2,z-pitch/2,
      .14,.22,Math.hypot(pitch,lower-heel));
    diagonal.rotation.x = (i%2 ? 1 : -1)*Math.atan2(lower-heel,pitch);
  }
}

// Mount the matching section in physical deck metres without transforming
// its parent. The narrow keel foot passes below the existing keel saddles.
export function interiorFrames(g) {
  const frame = new Group();
  frame.scale.setScalar(hullScale);
  frame.position.z = -layout.deckOffsetM;
  g.add(frame);
  for (const side of [-1,1]) {
    braces(slope(frame,side,bevelCentre,bevelAngle),side);
    const shoulder = slope(frame,side,[chine.x,chine.y],angle);
    rail(shoulder,side,upper,.22);
    for (const z of frames) block(shoulder,'plate',-side*1.02,upper,z,.24,.84,plateLength(z,.77));

    // Horizontal shoes butt up against the two existing saddle ends.
    for (const z of saddleStations) {
      block(frame,'plate',side*24.17,3.77,z,.34,.48,.65);
      block(frame,'plate',side*26.39,-9.1,z,.38,.54,.65);
    }

    const y = keel.y+skin, z = (aft+fore)/2;
    block(frame,'steel',side*runner,y+.04,z,.32,.08,fore-aft);
    block(frame,'plate',side*(runner+.1),y+.16,z,.1,.24,fore-aft);
    block(frame,'steel',side*(runner+.1),y+.32,z,.3,.08,fore-aft);
    // Extend the outboard foot of each lower tank cradle along the keel.
    const foot = tankAxes[0][0] + 3.4 + .66;
    const end = runner-.05;
    for (const at of cradles) {
      block(frame,'plate',side*(foot+end)/2,y+.18,at,end-foot,.36,.54);
    }
  }
}

// The flat foot spreads the load into the skin. A narrower cap clears the
// pod wells and launch-bay lamps. Stop short of the forward steering jets.
function stringer(g, side, y, end) {
  const z = (aft+end)/2;
  block(g,'slate',side*.1,y,z,.2,.94,end-aft);
  block(g,'steel',side*.305,y,z,.21,.32,end-aft);
  block(g,'plate',side*.47,y,z,.12,.65,end-aft);
  for (const station of frames) {
    if (station > end) break;
    block(g,'steel',side*.38,y,station,.4,.9,plateLength(station,.83));
    block(g,'oxide',side*.61,y,station,.06,.74,.21);
  }
}

export function outerFrames(ship) {
  const outside = new Group();
  outside.name = 'Armor stringers';
  ship.add(outside);
  const base = slope(outside,1,[0,keel.y],-Math.PI/2);
  for (const side of [-1,1]) {
    stringer(slope(outside,side,[chine.x,chine.y],angle),side,upper,161.5);
    stringer(slope(outside,side,bevelCentre,bevelAngle),side,lower,fore);
    stringer(base,1,side*runner,fore);
  }
}
