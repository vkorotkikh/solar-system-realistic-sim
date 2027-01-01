import { Mesh, PlaneGeometry } from 'three';
import { block, drum, material } from '../battlecruiser-precursor/forms.mjs';
import { carrierDecks, flankLifts } from './deckTour.mjs';
import layout from './layout.json' with { type: 'json' };

const signs = [-1,1];
const guides = [20.58,23.1];
const sillLight = new PlaneGeometry(.12,1.14);

// The pressure wall closes the inboard face. Four T guides span the
// entire run, supported on crossmembers at each walking surface.
function shaft(g, side, half) {
  const aft = carrierDecks.at(-1).z - .24;
  const fore = carrierDecks[0].z + carrierDecks[0].height;
  const mid = (aft+fore)/2, length = fore-aft;
  const bottom = aft+.05, top = fore-.24, center = (bottom+top)/2;
  const span = 2*(half+.48);
  // Close the inboard face between the aft roof and the engineering sill.
  // The skin overlaps the roof edge but stays inside the shaft casing.
  const start = layout.aftRoom.roof-.24, end = carrierDecks.find(deck => deck.id === 'D20').z-.19;
  block(g,'plate',side*20.05,0,(start+end)/2,.1,span,end-start);
  block(g,'plate',side*23.91,0,mid,.18,span,length);
  block(g,'steel',side*21.91,0,aft+.025,3.82,span,.05);
  block(g,'steel',side*21.91,0,fore-.12,3.82,span,.24);
  for (const sign of signs) {
    block(g,'plate',side*22,sign*(half+.53),mid,4,.1,length);
    for (const x of guides) {
      block(g,'steel',side*x,sign*(half+.25),center,.09,.2,top-bottom);
      block(g,'edge',side*x,sign*(half+.12),center,.23,.06,top-bottom);
    }
  }
  for (const { z } of carrierDecks) {
    // The lowest sill seals against the pit cap. Stop them all 4 cm
    // short of the car floor so no slab crosses the run.
    block(g,'edge',side*20.06,0,z-.095,.12,span,.19);
    for (const sign of signs) block(g,'steel',side*21.97,sign*(half+.415),z-.09,3.7,.13,.16);
    block(g,'slate',side*23.69,0,z-.09,.26,span-.26,.16);
    const light = new Mesh(sillLight,material('lamp'));
    light.position.set(side*23.69,0,z-.008);
    g.add(light);
  }
}

// Open roof frames expose the handholds and the two freight roller
// tracks from the deck plan. The shoes bear on both ends of each guide.
function car(g, side, half, z) {
  const freight = side > 0;
  const trim = freight ? 'oxide' : 'edge';
  block(g,'steel',side*21.8,0,z-.085,3.28,2*half,.17);
  block(g,'slate',side*23.38,0,z+1.43,.12,2*half,2.86);
  for (const x of [20.24,23.36]) block(g,trim,side*x,0,z+2.95,.16,2*half,.18);
  for (const sign of signs) {
    const y = sign*(half-.06);
    block(g,'plate',side*21.74,y,z+1.43,3.16,.12,2.86);
    block(g,trim,side*21.8,y,z+2.95,2.96,.12,.18);
    block(g,'lamp',side*21.8,sign*(half-.16),z+2.81,1.95,.08,.08);
    for (const x of guides) {
      block(g,'steel',side*x,sign*(half-.155),z+1.43,.21,.07,2.86);
      for (const h of [.19,2.66]) block(g,'black',side*x,sign*(half+.045),z+h,.27,.09,.36);
    }
    if (freight) {
      // Continue the outer roller rows of the D19 transfer table.
      const track = sign*1.096;
      block(g,'black',21.74,track,z+.025,3.08,.33,.05);
      for (let i=-3;i<=3;i++) drum(g,'edge',21.74+i*.44,track,z+.095,.045,.278,8).rotation.x = Math.PI/2;
      for (const h of [.24,1.18]) block(g,'oxide',side*21.74,sign*(half-.22),z+h,3.04,.06,.14);
    } else {
      for (const x of guides) block(g,'steel',side*x,sign*(half-.24),z+1.08,.08,.1,.09);
      drum(g,'oxide',side*21.84,sign*(half-.25),z+1.08,.036,2.44,8).rotation.y = Math.PI/2;
      // Low exit chevrons repeat the blue stripe on the port doors.
      for (const x of [21.1,21.58]) block(g,'ion',-x,sign*.157,z+.003,.46,.072,.006,-sign*.72);
    }
  }
  // Keep the rear controls flush enough to clear two stacked pallets.
  block(g,'black',side*23.316,0,z+1.46,.008,1.17,.62);
  block(g,'lamp',side*23.309,0,z+1.57,.006,.91,.13);
  for (const y of [-.36,0,.36]) block(g,trim,side*23.307,y,z+1.33,.01,.19,.09);
}

export function sideLifts(g) {
  for (const { side, width } of flankLifts) {
    const half = width/2 + .32;
    const stop = carrierDecks.find(deck => deck.id === (side < 0 ? 'D03' : 'D19'));
    shaft(g,side,half);
    car(g,side,half,stop.z);
  }
}
