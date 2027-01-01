import { Group } from 'three';
import { block, drum, loft } from '../battlecruiser-precursor/forms.mjs';
import layout from './layout.json' with { type: 'json' };
import { lander } from './dropshipHull.mjs';
import { dockingGear } from './docking.mjs';
import { shell, stencil, strip } from './panels.mjs';
import { hullScale } from './scale.mjs';
import { angle, flankPoint, podGuide, podRadius, podSlot, podT } from './section.mjs';

const sides = [-1, 1];
const { dropshipStations: berths, podStations } = layout;
const podCentre = (podSlot.z0 + podSlot.z1) / 2;
// The shell and rails use drawing units. Each Chariot stays at flight scale,
// with 12 m behind the mouth of its berth and 10 m out between the guides.
const nose = 2.2;
const lip = nose + 12 / hullScale;
const stern = nose + layout.dropshipLengthM / hullScale;
const slope = .14;
const cheekX = z => 12.12 - slope*z;

// In a berth, local +Z points out of the belly, +Y toward the carrier's bow.
// The umbilical and the side saddles stay behind when a lander moves clear.
function ventral(parent, y, z) {
  const frame = new Group();
  frame.position.set(0, y, z);
  frame.rotation.x = Math.PI / 2;
  parent.add(frame);
  return frame;
}

export { lander };

// Continuous side armor runs between the two end fairings. The inside steps
// around the floodlights, then slopes inward to meet the lower wear strip.
function cheek(frame, side) {
  const section = (z, inside, outside) => [z,side*(inside+outside)/2,0,(outside-inside)/2,18.21,.14];
  loft(frame, 'slate', [
    section(-.1,11,cheekX(-.1)), section(5.22,11.06,cheekX(5.22)),
    section(lip-.66,9.23,cheekX(lip-.66)), section(lip-.19,9.14,10.29),
  ]);
  loft(frame, 'steel', [section(lip-.23,9.1,10.36), section(lip,9.22,10.17)]);
}

// Individual armor courses tuck behind the numbered guide. The recessed
// approach lights face across the ship and down through the open mouth.
function bayDoorway(dock, side) {
  const panel = (z, aft) => [z,side*cheekX(z),(aft+5.74)/2,.19,(5.74-aft)/2,.14];
  loft(dock, 'steel', [panel(.08,-.44),panel(1.76,-.51)]);
  loft(dock, 'oxide', [panel(1.83,-.53),panel(2.49,-.55)]);
  loft(dock, 'plate', [panel(2.56,-.56),panel(7.76,-.68)]);
  loft(dock, 'steel', [panel(7.84,-.68),panel(9.18,-.78)]);
  loft(dock, 'black', [panel(9.25,-.79),panel(9.92,-.86)]);
  loft(dock, 'plate', [panel(9.98,-.88),panel(lip-.7,-.93)]);

  const cover = new Group();
  cover.position.set(side*cheekX(5.16),2.56,5.16);
  cover.rotation.y = -side*Math.atan(slope);
  dock.add(cover);
  block(cover,'slate',side*.22,0,0,.14,4.64,3.59);
  block(cover,'steel',side*.31,-1.09,0,.11,2.29,3.32);
  block(cover,'black',side*.29,1.18,0,.07,1.83,2.89);
  for (let i=-3;i<=3;i++) block(cover,'plate',side*.4,1.18,.38*i,.22,1.73,.15);
  for (const y of [-1.87,-.34]) block(cover,'edge',side*.38,y,1.2,.07,.36,.11);
  for (const y of [.58,2.49,4.4]) {
    block(dock,'lamp',side*(cheekX(9.58)+.2),y,9.58,.09,1.57,.22);
    block(dock,'black',side*9.7,y,lip-.02,.59,1.88,.07);
    block(dock,'lamp',side*9.7,y,lip,.34,1.57,.06);
  }
}

function cradle(bay, station, number) {
  const dock = ventral(bay, -20, station);
  dockingGear(dock, stern * hullScale, lip * hullScale);
  for (const s of sides) {
    bayDoorway(dock, s);
    // The numbered cheek ends at the sill, exposing the drives and forks.
    loft(dock, 'slate', [
      [-.1,10.6*s,-3.1,1.5,3.16,.55], [4,10.4*s,-3.5,1.4,2.89,.46],
      [10.7,10.38*s,-3.5,1.42,2.31,.39], [lip,10.14*s,-3.5,1.11,2.18,.35],
    ]);
    stencil(bay, String(number), 3.34, s*11.82, -27, station-3.5, s);
    block(dock, 'lamp', s*11.84, -3.5, 10, .12, .95, .2);
    // The shorter forward brace carries a light inside the berth.
    block(dock, 'plate', s*10.43, 3.5, 2.83, 1.84, .62, 4.48);
    block(dock, 'lamp', s*10.46, 3.5, 5.1, 1.1, .44, .09);
    block(dock, 'plate', s*5.62, 0, .65, 5.81, 8.65, .54);
    block(dock, 'black', s*5.97, 0, .97, 4.4, 5.25, .2);
    for (const t of sides) {
      // Floodlights and piston housings above the two outboard saddles.
      block(dock, 'lamp', s*5.62, t*3.43, .99, 5.15, .53, .14);
      const y = t*2.5;
      block(dock, 'steel', s*9.21, y, 3.05, 1.26, 1.17, 5.1);
      drum(dock, 'edge', s*8.98, y, 5.71, .32, 2.89, 10);
      block(dock, 'oxide', s*8.93, y, 7.15, 1.46, 1.22, 1.1);
      block(dock, 'steel', s*8.08, y, 7.15, .36, .91, .85);
      block(dock, 'black', s*7.87, y, 7.15, .16, .89, .74);
      block(dock, 'slate', s*8.95, y, 7.69, 1.07, .91, .29);
      block(dock, 'lamp', s*9.12, y, 7.85, .57, .3, .09);
      drum(dock, 'steel', s*9.68, y, 7.12, .39, .12, 10).rotation.y = Math.PI/2;
    }
  }
}

function gantry(bay) {
  const frame = ventral(bay, -20, 108);
  // Keep the armored backing clear of all three boarding sleeves.
  for (const y of [-18,-6,6,18]) {
    const end = Math.abs(y) === 18;
    block(frame,'black',0,end ? y*.875 : y,.18,3, end ? 4.5 : 9,.72);
  }
  for (const s of sides) {
    block(frame,'black',6.125*s,0,.18,9.25,36.2,.72);
    cheek(frame, s);
    block(frame, 'slate', 10.2*s, 0, 1.8, 1.92, 36.2, 3.75);
    block(frame, 'steel', 10.4*s, 0, 4.05, 1.14, 36, .84);
    drum(frame, 'edge', s*10.3, 0, 4.47, .24, 36.2, 10).rotation.x = Math.PI/2;
  }
  // Carry the four hoops to the mouth, retaining the full 10.9-unit slot.
  for (const y of [-18, -6, 6, 18]) {
    block(frame, 'steel', 0, y, 1.15, 19.7, 1.1, 1.4);
    block(frame, 'lamp', 0, y, 1.89, 16.97, .45, .13);
    loft(frame,'slate', [[lip-1,0,y,9.58,.54,.21],[lip-.13,0,y,9.47,.43,.16]]);
    block(frame,'steel',0,y,lip-.12,14.7,.56,.17);
    for (const s of sides) {
      block(frame, 'edge', s*9.31, y, 3.51, .69, .84, 6.1);
      block(frame, 'steel', s*7.66, y, 3.65, .62, .86, 6.18).rotation.y = s*.59;
      block(frame, 'oxide', s*9.31, y, 6.46, 1.17, 1.01, .53);
      loft(frame,'steel', [
        [6.69,s*9.31,y,.49,.41,.12],[8.87,s*9.31,y,.62,.43,.15],
        [lip-.86,s*8.62,y,1.31,.47,.17],
      ]);
      block(frame,'oxide',s*8.13,y,lip-.12,1.52,.65,.22);
      block(frame,'hot',s*8.13,y,lip,.62,.26,.05);
    }
  }
  berths.forEach((station, i) => cradle(bay, station, i+1));
}

const guardBed = 14.5;
export const reserveBedY = -(20 + guardBed) * hullScale;

function fairings(bay) {
  const frame = ventral(bay, -20, 0);
  // Keep the leading guard hollow between the header and the removable
  // bed. The octagonal opening follows the taper of the side plating.
  const profile = t => [t,0,138-.1*t,11.65-.316*t,12.27-.162*t,1.31];
  const ring = t => {
    const [,,y,w,h,c] = profile(t);
    return [
      [-w+c,y-h,t], [w-c,y-h,t], [w,y-h+c,t], [w,y+h-c,t],
      [w-c,y+h,t], [-w+c,y+h,t], [-w,y+h-c,t], [-w,y-h+c,t],
    ];
  };
  loft(frame, 'slate', [
    [-.16,0,138,11.24,12,.92], [4,0,138,10.1,12,1.04], profile(4.51),
  ]);
  for (const [a,b,finish] of [[.1,3.1,'steel'], [3.21,4.4,'oxide']]) {
    loft(frame, finish, [profile(a),profile(b)]);
  }
  const bed = new Group();
  bed.name = 'Forward guard service plug';
  frame.add(bed);
  for (const [parent,a,b,paint] of [
    [frame,4.51,12.38,'plate'], [frame,12.38,12.5,'black'],
    [bed,12.5,13.05,'oxide'], [bed,13.05,guardBed,'plate'],
  ]) shell(parent,[ring(a),ring(b)],Array(8).fill(paint),.2);
  loft(bed,'slate',[profile(guardBed), [14.9,0,136.5,6.64,9.88,1.43], [16,0,136.4,5.88,9.17,1.32]]);
  loft(bed, 'steel', [[15.81,0,136.3,6.14,9.24,1.1], [16.3,0,136.3,5.63,8.44,.94]]);
  block(bed, 'black', 0, 134.46, 16.29, 9.61, 9.77, .29);
  for (const s of sides) {
    // The plugged end and its lights come off with the cradle at a yard.
    const [t,,center,width] = profile(12.775);
    const tilt = Math.atan2(s,.316);
    for (let i=-5;i<=5;i++) {
      drum(bed,'edge',s*width+.07*Math.sin(tilt),center+i*1.65,t+.07*Math.cos(tilt),.16,.14,6).rotation.y=tilt;
    }
    block(bed, 'plate', s*2.38, 134.46, 16.46, 4.43, 9.23, .19);
    block(bed, 'oxide', s*2.38, 137.9, 16.58, 4.43, 1.3, .09);
    drum(bed, 'black', s*3.15, 142.55, 16.43, 1.38, .33, 12);
    drum(bed, 'steel', s*3.15, 142.55, 16.7, 1.19, .25, 12, .94);
    drum(bed, 'lamp', s*3.15, 142.55, 16.85, .59, .1, 12);
    // Armored covers over the transverse feeds on both sloping flanks.
    const cover = new Group();
    cover.position.set(s*8.65, 136.8, 9.4);
    cover.rotation.y = -s*Math.atan(.316);
    frame.add(cover);
    block(cover, 'slate', 0, 0, 0, .43, 12.2, 5.15);
    for (let i = -3; i <= 3; i++) block(cover, 'steel', s*.26, i*1.55, 0, .38, .87, 4.54);
  }
  loft(frame, 'steel', [[-.1,0,86,11.2,4,.82], [4,0,86,10.5,4,.86], [13,0,86,7.57,3.33,.89]]);
  loft(frame, 'oxide', [[12.96,0,86,7.62,3.44,.98], [14,0,86,7.01,3.14,1]]);
  loft(frame, 'slate', [[13.93,0,86,7.1,3.17,.98], [15,0,86,6.29,2.71,.96]]);
  for (let i = -4; i <= 4; i++) block(frame, 'plate', i*1.3, 86, 15.11, .83, 3.76, .33);
}

// Local +Z is normal to the upper flank. The four bevels meet the cut
// edges of the hull at Z = 0 and the boarding locks at the back of the well.
function podWell(bank) {
  const { t0, t1, z0, z1, depth } = podSlot;
  const w = (z1-z0)/2, h = (t1-t0)/2;
  block(bank, 'black', 0, 0, -depth-.09, 2*w, 2*h, .18);
  const corners = [[-1,-1], [1,-1], [1,1], [-1,1]];
  const rim = corners.map(([x,y]) => [x*w, y*h, 0]);
  const seat = corners.map(([x,y]) => [x*(w-.59), y*(h-.59), -depth]);
  for (let i = 0; i < corners.length; i++) {
    const j = (i+1) % corners.length;
    strip(bank, 'slate', rim[i], rim[j], seat[j], seat[i], [0,0,.18]);
  }
}

function podBank(side) {
  const bank = new Group();
  bank.position.set(...flankPoint(side, podT), podCentre);
  bank.rotation.set(0, side*Math.PI/2, side*angle, 'ZYX');
  podWell(bank);

  for (const [index, station] of podStations.entries()) {
    const x = -side * (station - podCentre);
    const guide = podGuide.t - podT;
    block(bank, 'steel', x, guide, -.52, 2.02, .61, .98);
    block(bank, 'lamp', x, guide, podGuide.depth-.06, 1.1, .25, .12);

    // The tapered octagonal housing and seal sit behind a bright wear ring.
    const section = (z, r) => [z,x,0,r,r,r*(2-Math.SQRT2)];
    loft(bank, 'steel', [section(-podSlot.depth, 3.45), section(-.48, podRadius)]);
    loft(bank, 'black', [section(-.5, 3.08), section(-.28, 3.01)]);
    loft(bank, 'edge', [section(-.3, 2.96), section(-.04, 2.78)]);
    loft(bank, 'slate', [section(-.07, 2.51), section(0, 2.51)]);

    // One amber mark on the six-position strip identifies the boarding lock.
    for (let i = 0; i < podStations.length; i++) {
      const mark = -side * (i - (podStations.length-1)/2);
      block(bank, i === index ? 'hot' : 'steel', x+mark*.34, 2.23, .02, .25, .23, .06);
    }
    for (const s of sides) {
      // Keep a dark seam between the two doors and their painted bands.
      loft(bank, 'plate', [-.02,.1].map(z => [z,x+s*1.08,0,.99,2.04,.69]));
      block(bank, 'cream', x+s*1.08, .36, .11, 1.97, .31, .04);
      block(bank, 'slate', x+s*.64, -.86, .12, .44, 1.21, .06);
      block(bank, 'edge', x+s*.64, -.86, .15, .15, .68, .06);
      // Locking dogs bridge the collar. Paired guides run into the well.
      loft(bank, 'oxide', [-.64,.02].map(z => [z,x+s*3.08,0,.66,.64,.17]));
      drum(bank, 'black', x+s*3.2, 0, .05, .35, .11, 8);
      drum(bank, 'steel', x+s*3.2, 0, .12, .2, .12, 8);
      for (const t of sides) {
        block(bank, 'steel', x+s*4, t*2.18, -.97, .49, 1.95, 1);
        block(bank, 'edge', x+s*1.76, t*1.76, .02, .55, .22, .11, -s*t*Math.PI/4);
      }
    }
  }
  return bank;
}

export function addBay(ship) {
  const bay = new Group();
  bay.name = 'Ventral launch bay';
  gantry(bay);
  fairings(bay);
  ship.add(bay);
  const craft = lander();
  berths.forEach((station, i) => {
    const drop = craft.clone();
    drop.name = 'Dropship ' + (i+1);
    // Turn about the skiff's vertical: the ramp faces the pressure sleeve,
    // with the same 22 m envelope and the thrust bells pointing into space.
    drop.rotation.set(Math.PI/2, Math.PI, 0);
    drop.position.set(0, -20-stern, station);
    ship.add(drop);
  });
  for (const s of sides) {
    const sockets = podBank(s);
    sockets.name = (s < 0 ? 'Port' : 'Starboard') + ' breaching pods';
    ship.add(sockets);
  }
}
