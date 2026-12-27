import { Group } from 'three';
import { block, drum, loft } from '../battlecruiser-precursor/forms.mjs';
import layout from './layout.json' with { type: 'json' };
import { stencil, strip } from './panels.mjs';
import { angle, flankPoint, podGuide, podRadius, podSlot, podT } from './section.mjs';

const sides = [-1, 1];
const { dropshipStations: berths, podStations } = layout;
const podCentre = (podSlot.z0 + podSlot.z1) / 2;

// In a berth, local +Z points out of the belly, +Y toward the carrier's bow.
// The umbilical and the side saddles stay behind when a lander moves clear.
function ventral(parent, y, z) {
  const frame = new Group();
  frame.position.set(0, y, z);
  frame.rotation.x = Math.PI / 2;
  parent.add(frame);
  return frame;
}

function lander() {
  const craft = new Group();
  // A pressure seal between two recessed engines at the docking end.
  drum(craft, 'steel', 0, 0, .46, 1.9, .74, 16);
  drum(craft, 'black', 0, 0, .09, 1.52, .1, 20);
  drum(craft, 'plate', 0, 0, .03, 1.3, .06, 12);
  loft(craft, 'slate', [
    [.55,0,0,4,3.1,1], [2.2,0,0,5.4,4.1,1.26], [8,0,0,5.4,4.1,1.26],
    [11.8,0,-.25,4.41,3.42,.93], [13.39,0,-.75,3.65,2.46,.7],
  ]);
  // Roof plates and the split forward visor over the ramp.
  block(craft, 'plate', 0, 4.1, 5.35, 7.9, .33, 5.4);
  block(craft, 'black', 0, 4.22, 5.3, 4.7, .17, 3.6);
  for (let i = -2; i <= 2; i++) block(craft, 'steel', 0, 4.32, 5.3+i*.67, 4.23, .12, .32);
  loft(craft, 'plate', [[7.9,0,3.98,4.05,.41,.24], [10.36,0,3.42,3.74,.43,.24]]);
  loft(craft, 'black', [
    [10.34,0,3.19,3.59,.39,.24], [11.7,0,2.72,3.49,.55,.31],
    [13.44,0,1.48,3.04,.61,.25],
  ]);
  loft(craft, 'steel', [[10.3,0,3.17,.2,.61,.07], [13.54,0,1.49,.16,.71,.08]]);
  block(craft, 'black', 0, -1.15, 13.43, 5.94, 3.68, .16);
  block(craft, 'edge', 0, -2.9, 13.63, 5.74, .22, .33);
  for (const s of sides) {
    const x = s * 1.4;
    block(craft, 'plate', x, -1.07, 13.57, 2.65, 3.23, .22);
    block(craft, 'oxide', x, -.39, 13.7, 2.65, .42, .07);
    block(craft, 'steel', 2.22*s, -1.47, 13.73, .35, 1.15, .12);
    for (const off of [-.43, .43]) block(craft, 'edge', 2.22*s, -1.47+off, 13.77, .57, .17, .06);
    // The cheek pods take the docking loads, leaving the passenger cell clear.
    const pod = 5.97*s;
    drum(craft, 'steel', pod, 0, 1.76, 1.56, 2.38, 16, 1.24);
    drum(craft, 'black', pod, 0, .56, 1.33, .12, 16);
    drum(craft, 'edge', pod, 0, .51, .54, .14, 12);
    loft(craft, 'black', [
      [1.7,pod,0,1.8,2.66,.8], [3.4,pod,0,2.09,3.3,.78],
      [9,pod,0,2.09,3.3,.85], [12,pod-.77*s,-.21,1.53,2.16,.7],
    ]);
    for (const [a, b, paint] of [[2.21,3.53,'oxide'], [3.65,6.43,'plate'], [6.56,9,'steel']]) {
      loft(craft, paint, [a,b].map(z => [z,pod,0,2.21,3.51,.99]));
    }
    loft(craft, 'plate', [[9.12,pod,0,2.2,3.48,.93], [12.56,s*5.17,-.31,1.63,2.04,.56]]);
    block(craft, 'black', 5.2*s, .41, 12.62, 2.54, 1.45, .18);
    for (const offset of [-.57, .57]) {
      drum(craft, 'steel', s*(5.2+offset), .4, 12.79, .54, .27, 10);
      drum(craft, offset < 0 ? 'black' : 'lamp', s*(5.2+offset), .4, 12.95, .35, .09, 10);
    }
    // Outboard skids, vents and recovery lights are visible in profile.
    block(craft, 'slate', 8.2*s, 0, 6.37, .26, 3.54, 4.96);
    block(craft, 'black', 8.36*s, 0, 5.52, .14, 2.42, 2.51);
    for (let i = -2; i <= 2; i++) block(craft, 'edge', 8.43*s, i*.45, 5.52, .17, .15, 2.11);
    block(craft, 'cream', 8.38*s, 0, 7.51, .18, 3.1, .55);
    // Recessed thruster pair follows each pod's taper toward the nose.
    const tips = new Group();
    tips.position.set(s*7.49, -.15, 10.79);
    tips.rotation.y = -s*Math.atan(1.37/3.44);
    craft.add(tips);
    block(tips, 'slate', 0, 0, 0, .31, 2.95, 2.09);
    for (const f of sides) {
      drum(tips, 'edge', s*.2, f*.69, 0, .57, .19, 10).rotation.y = s*Math.PI/2;
      drum(tips, 'black', s*.3, f*.69, 0, .44, .09, 10).rotation.y = s*Math.PI/2;
      block(craft, 'steel', pod, f*3.51, 5.45, 1.14, .32, 6.3);
      block(craft, 'edge', pod, f*3.68, 5.62, .35, .16, 5.51);
      block(craft, 'hot', 8.35*s, f*1.35, 8.34, .13, .41, .51);
    }
  }
  return craft;
}

function cradle(bay, station, number) {
  const dock = ventral(bay, -20, station);
  // The pressure collar on the ceiling meets the lander at y = -22.2 m.
  drum(dock, 'steel', 0, 0, 1.2, 1.9, 1.76, 24);
  drum(dock, 'oxide', 0, 0, 1.81, 2.02, .37, 24);
  drum(dock, 'black', 0, 0, 2.08, 1.52, .1, 24);
  drum(dock, 'edge', 0, 0, 2.13, 1.28, .08, 12);
  block(dock, 'slate', 0, 0, 2.18, .15, 2.59, .04);
  for (const s of sides) {
    // The aft rib hooks inward at the sill, beyond the 8.52 m skid envelope.
    // Keep its middle face flat for the station number, upright in ship axes.
    loft(dock, 'slate', [
      [-.1,10.6*s,-3.1,1.5,3.16,.55], [4,10.4*s,-3.5,1.4,2.89,.46],
      [10.7,10.38*s,-3.5,1.42,2.31,.39], [14.6,9.82*s,-3.6,.93,1.7,.32],
      [16,9.26*s,-3.6,.47,1.12,.21],
    ]);
    stencil(bay, String(number), 3.34, s*11.82, -27, station-3.5, s);
    block(dock, 'lamp', s*11.84, -3.5, 10, .12, .95, .2);
    // The shorter forward brace carries a light over the open side of the berth.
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
      block(dock, 'slate', s*8.95, y, 7.69, 1.07, .91, .29);
      block(dock, 'lamp', s*9.12, y, 7.85, .57, .3, .09);
      drum(dock, 'steel', s*9.68, y, 7.12, .39, .12, 10).rotation.y = Math.PI/2;
    }
  }
}

function gantry(bay) {
  const frame = ventral(bay, -20, 108);
  block(frame, 'black', 0, 0, .18, 21.5, 36.2, .72);
  for (const s of sides) {
    block(frame, 'slate', 10.2*s, 0, 1.8, 1.92, 36.2, 3.75);
    block(frame, 'oxide', 11.18*s, 0, 2.16, .18, 36, .67);
    block(frame, 'steel', 10.4*s, 0, 4.05, 1.14, 36, .84);
    drum(frame, 'edge', s*10.3, 0, 4.47, .24, 36.2, 10).rotation.x = Math.PI/2;
  }
  // Four hoops separate the berths. Leave a 10.9 m slot at every sill.
  for (const y of [-18, -6, 6, 18]) {
    block(frame, 'steel', 0, y, 1.15, 19.7, 1.1, 1.4);
    block(frame, 'lamp', 0, y, 1.89, 16.97, .45, .13);
    for (const s of sides) {
      block(frame, 'edge', s*9.31, y, 3.51, .69, .84, 6.1);
      block(frame, 'steel', s*7.66, y, 3.65, .62, .86, 6.18).rotation.y = s*.59;
      block(frame, 'oxide', s*9.31, y, 6.46, 1.17, 1.01, .53);
    }
  }
  berths.forEach((station, i) => cradle(bay, station, i+1));
}

function fairings(bay) {
  const frame = ventral(bay, -20, 0);
  // Taper the leading guard toward the exposed end of the launch channel.
  loft(frame, 'slate', [
    [-.16,0,138,11.24,12,.92], [4,0,138,10.1,12,1.04],
    [14.9,0,136.5,6.64,9.88,1.43], [16,0,136.4,5.88,9.17,1.32],
  ]);
  for (const [a,b,finish] of [[.1,3.1,'steel'], [3.21,4.4,'oxide'], [4.51,14.5,'plate']]) {
    loft(frame, finish, [a,b].map(t => [t,0,138-.1*t,11.65-.316*t,12.27-.162*t,1.31]));
  }
  loft(frame, 'steel', [[15.81,0,136.3,6.14,9.24,1.1], [16.3,0,136.3,5.63,8.44,.94]]);
  block(frame, 'black', 0, 134.46, 16.29, 9.61, 9.77, .29);
  for (const s of sides) {
    block(frame, 'plate', s*2.38, 134.46, 16.46, 4.43, 9.23, .19);
    block(frame, 'oxide', s*2.38, 137.9, 16.58, 4.43, 1.3, .09);
    drum(frame, 'black', s*3.15, 142.55, 16.43, 1.38, .33, 12);
    drum(frame, 'steel', s*3.15, 142.55, 16.7, 1.19, .25, 12, .94);
    drum(frame, 'lamp', s*3.15, 142.55, 16.85, .59, .1, 12);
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
    drop.rotation.x = Math.PI/2;
    drop.position.set(0, -22.2, station);
    ship.add(drop);
  });
  for (const s of sides) {
    const sockets = podBank(s);
    sockets.name = (s < 0 ? 'Port' : 'Starboard') + ' breaching pods';
    ship.add(sockets);
  }
}
