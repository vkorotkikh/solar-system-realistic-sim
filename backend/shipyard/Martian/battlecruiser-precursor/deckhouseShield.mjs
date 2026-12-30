import { ExtrudeGeometry, Group, Mesh, Path, Shape } from 'three';
import { clipped } from './courses.mjs';
import { block, material } from './forms.mjs';
import { mount, seat } from './machinery.mjs';
import { slab } from './plating.mjs';
import { addKevlar } from './kevlar.mjs';
import { plateauHalf, raisedZ } from './stations.mjs';

// Distances from the deckhouse wall along the local normal. The inner
// belt, blanket and outer sheet have independent surfaces and air gaps.
export const skinRise = 1.78;
const gauge = .16;
const half = plateauHalf - .12;
const ends = [-1, 1];
export const gunOffset = (plateauHalf + 12) / 2;
export const gunStation = .34;

// The two PDC foundations pass through one folded sheet on each side.
// In the local seat X runs up the slope on port, down on starboard.
function cheek(bed, side, span, bend) {
  function trace(path, points) {
    for (const [i, [u,z]] of points.entries()) {
      if (i) path.lineTo(-side*u, -z);
      else path.moveTo(-side*u, -z);
    }
    path.closePath();
    return path;
  }
  // Extend past the original corner to meet the vertical return.
  const skin = trace(new Shape(), clipped([-bend-.04,span-.56], [-half,half], .12));
  const center = span * gunStation;
  for (const sign of ends) {
    const z = sign * gunOffset;
    skin.holes.push(trace(new Path(), clipped([center-3.63,center+3.63], [z-3.74,z+3.74], 1.04)));
  }
  const face = new ExtrudeGeometry(skin, {
    depth:gauge-.08, bevelThickness:.04, bevelSize:.035, bevelSegments:1,
  });
  face.rotateX(-Math.PI/2);
  const plate = new Mesh(face, material('plate'));
  plate.position.y = skinRise-gauge+.04;
  bed.add(plate);
}

// Three folded covers step in between the two PDC pads. The original
// diagonal sheet closes their hollow backs and still protects the quilt.
function steppedCheek(skin, citadel, side) {
  const at = u => citadel.at(1, u, raisedZ, skinRise);
  const breaks = [.025, .33, .63, .91];
  for (let i = 0; i < breaks.length-1; i++) {
    const [x, y] = at(breaks[i]);
    const [inner, top] = at(breaks[i+1]);
    const outer = x - .58;
    const halfRun = 11.42 - i*.82;
    const p = (r, h, z) => [side*r, h, raisedZ+z];
    const normal = [side, 0, 0];
    const wall = (a, b, low, high, finish, depth) => {
      const pt = (u, z) => p(x+(outer-x)*u, y+(top-y)*u, z);
      slab(skin, finish, [pt(low,a), pt(low,b), pt(high,b), pt(high,a)],
        normal, depth, .055, .045);
    };

    // A shadow gap under the landing separates each row of access plates.
    wall(-halfRun, halfRun, 0, .99, 'black', .10);
    for (const end of ends) {
      const z = end*halfRun;
      slab(skin, 'slate', [p(x,y,z), p(outer,top,z), p(inner,top,z)],
        [0,0,end], .10, .04, .045);
    }
    for (let j = -2; j < 2; j++) {
      const a = j * halfRun / 2, b = a + halfRun / 2;
      wall(a+.085, b-.085, .06, .78, i === 1 ? 'slate' : 'steel', .28);
      if (i === 1) {
        // Slots recessed between the vertical ribs of the center row.
        wall(a+.42, b-.42, .20, .64, 'black', .31);
        for (let k = 1; k < 6; k++) {
          const z = a+.42+(b-a-.84)*k/6;
          wall(z-.115, z+.115, .19, .65, 'steel', .43);
        }
      }
    }
    const lip = clipped([inner-.04,outer+.43], [-halfRun-.18,halfRun+.18], [.1,.63,.63,.1]);
    slab(skin, i === 1 ? 'oxide' : 'pale', lip.map(([r,z]) => p(r,top-.22,z)),
      [0,1,0], .22, .09, .12);
  }
}

// Returned edges fasten to the existing frames. Keep broad faces around
// the two gun collars and a single continuous lip over the access deck.
export function addCheekArmor(ship, house, citadel) {
  const skin = new Group(), blankets = new Group();
  skin.name = 'Deckhouse outer plate';
  blankets.name = 'Kevlar blankets';
  ship.add(skin, blankets);
  addKevlar(blankets, citadel);

  const span = citadel.span(1, raisedZ);
  const [nx, ny] = citadel.normal(1, raisedZ);
  const [x, y] = citadel.sample(raisedZ)[1];
  const bend = (skinRise-gauge/2)*ny/(1+nx);
  const bottom = 26.24, top = y+bend;
  for (const side of ends) {
    const slope = seat(citadel, skin, 1, 0, raisedZ, side);
    const frame = seat(citadel, house, 1, 0, raisedZ, side);
    cheek(slope, side, span, bend);
    steppedCheek(skin, citadel, side);
    // The top rail and two end channels close the standoff space.
    block(frame, 'slate', -side*(span-.43), .79, 0, .34, 1.66, 2*half-.38);
    block(slope, 'steel', -side*(span-.81), skinRise, 0, .46, .14, 2*half-.55);
    const [roofX, roofY] = citadel.sample(raisedZ)[2];
    const [lipX, lipY] = citadel.at(1, 1-.56/span, raisedZ, skinRise);
    const fold = ends.flatMap(end => {
      const z = raisedZ + end*(half-.15);
      const edge = [[side*(roofX-.24), roofY-.03, z], [side*lipX, lipY-.07, z]];
      return end < 0 ? edge : edge.reverse();
    });
    slab(skin, 'steel', fold, [0,1,0], .13, .05, .03);
    for (const end of ends) {
      const z = end*(half-.14);
      block(frame, 'slate', -side*(span/2-.44), .78, z, span+.3, 1.68, .36);
      block(slope, 'steel', -side*(span/2-.59), skinRise, z, span-.68, .15, .31);
    }
    // The lower return folds around the knuckle instead of ending in a
    // slit. A narrow reveal below it separates the two deck levels.
    const wall = (parent, finish, r, h, z, width, height, length) =>
      block(parent, finish, side*(x+r), h, raisedZ+z, width, height, length);
    wall(house, 'slate', .81, bottom+.27, 0, 1.68, .55, 2*half-1.35);
    wall(skin, 'plate', skinRise-gauge/2, (bottom+top)/2, 0, gauge, top-bottom, 2*half);
    wall(skin, 'steel', skinRise, top-.16, 0, .21, .4, 2*half);
    wall(skin, 'slate', skinRise, bottom+.46, 0, .24, .94, 2*half);
    wall(skin, 'oxide', skinRise+.12, bottom+.46, 0, .06, .39, 2*half-2.1);
    for (const end of ends) {
      wall(house, 'slate', .83, (bottom+top)/2, end*(half-.18), 1.66, top-bottom, .4);
      wall(skin, 'steel', skinRise, (bottom+top)/2, end*(half-.16), .18, top-bottom, .36);
      // Fasteners for the lift-off skin line up with the frames behind it.
      for (const dz of [4,12,half-1.65]) {
        const z = end*dz;
        wall(skin, 'slate', skinRise+.06, bottom+1.19, z, .2, 1.15, 1.46);
        wall(skin, 'edge', skinRise+.16, bottom+1.17, z, .16, .46, .94);
        wall(skin, 'black', skinRise+.25, bottom+1.17, z, .055, .18, .59);
      }
      const band = end*12;
      const stripe = clipped([-bend+.14,span-.86], [band-.41,band+.41], .18);
      slab(slope, 'oxide', stripe.map(([d,z]) => [-side*d,skinRise,z]), [0,1,0], .075, .025, .025);
      wall(skin, 'oxide', skinRise+.04, top-1.89, band, .08, 3.7, .82);
    }
  }
  for (const sign of ends) {
    mount(citadel, skin, 1, .776, raisedZ+sign*gunOffset, sign > 0 ? 'decoys' : 'radiator',
      5.4, plateauHalf-13.6, { rise: skinRise - (sign > 0 ? .36 : .04) });
  }
}
