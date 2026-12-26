import { Group } from 'three';
import { block, drum, loft } from '../battlecruiser-precursor/forms.mjs';
import { addBow } from './bow.mjs';
import { addSpine } from './spine.mjs';
import { shell, stencil } from './panels.mjs';

const sides = [-1, 1];

function flanks(hull, side) {
  // Long external trunks along each lower chine.
  const bevel = new Group();
  bevel.position.set(25.5*side,-14,0);
  bevel.rotation.z = -side*Math.atan2(9,12);
  hull.add(bevel);
  block(bevel,'black',.06*side,0,123,.28,6.4,103);
  block(bevel,'slate',.22*side,0,123,.3,5.7,102);
  block(bevel,'oxide',.4*side,-2.3,123,.18,.73,101);
  block(bevel,'edge',.42*side,-1.7,123,.13,.18,101);
  stencil(bevel,'SCIROCCO',2.36,side*.385,.42,107,side);
  for (const z of [91.25, 122, 129.5, 137, 144.5, 152, 159.5]) {
    block(bevel,'steel',side*.48,.52,z,.44,2.8,5.2);
    block(bevel,'black',side*.72,.52,z,.1,1.8,4.8);
    for (let i=-3; i<=3; i++) block(bevel,'plate',side*.82,.52,z+i*.61,.2,1.68,.29);
  }

  const upper = new Group();
  upper.position.set(25.5*side,9.5,0);
  upper.rotation.z = side*Math.atan2(9,11);
  hull.add(upper);
  block(upper,'slate',side*.1,-1.6,121,.5,7.4,85);
  for (const z of [92.5,103,113.5,124]) {
    block(upper,'black',.4*side,-1.6,z,.5,6.6,7.7);
    block(upper,'steel',.72*side,-1.6,z,.4,5.8,7.1);
    block(upper,'plate',side,-1.6,z,.18,5.2,6.5);
    for (const s of sides) {
      block(upper,'edge',1.12*side,-1.6+s*1.95,z,.12,.42,4.5);
      block(upper,'hot',1.11*side,-1.6,z+s*2,.08,.26,.76);
    }
  }
  for (const z of [139,148,157]) {
    block(upper,'plate',side*.42,-1.6,z,.3,6.8,8.7);
    block(upper,'slate',side*.6,-1.6,z,.23,3.5,6.8);
  }
  for (const z of [91,99,105,119,129,137,147,155,169]) {
    block(upper,'slate',.25*side,4,z,.6,2,5);
    block(upper,'black',.57*side,4,z,.3,1.26,4.6);
    block(upper,'lamp',.74*side,4,z,.1,.36,2);
  }
  for (const z of [85.85,87.6,173,175]) {
    block(upper,'oxide',.21*side,0,z,.47,14.1,1.55);
    block(bevel,'oxide',.18*side,0,z,.47,14.9,1.55);
    block(hull,'oxide',30.23*side,-2,z,.51,12,1.55);
  }
  // Forward reaction jets pair with the outlets at station 16 on the four drives.
  for (const bank of [bevel,upper]) {
    block(bank,'black',side*.53,0,166,1.16,4.4,5.6);
    for (const z of [164.35,166,167.65]) {
      drum(bank,'edge',side*1.08,0,z,.68,.53,12).rotation.y = Math.PI/2;
      drum(bank,'black',side*1.34,0,z,.5,.2,12).rotation.y = Math.PI/2;
    }
  }
  // External sponsons support the trainable mounts on both sides of the plant.
  loft(hull,'slate',[
    [50,21*side,-2,3,11,2],[56,25*side,-2,7,17,4],
    [78,25.75*side,-2,7.75,18,5],[85,24*side,-2,6,16,4],
  ]);
  loft(hull,'plate',[
    [58,29*side,-2,3.35,12,3],[62,29*side,-2,5,13,3.7],
    [75,29*side,-2,5,13,3.7],[79,29*side,-2,4.35,12,3],
  ]);
  block(hull,'oxide',34*side,-2,64,.28,18,2.7);
  stencil(hull,'32',4.15,side*34.015,-1,70.3,side);
  for (const z of [61,76]) {
    block(hull,'black',33.8*side,0,z,.6,9.3,1.3);
    for (let y = -4; y < 5; y++) block(hull,'steel',34.12*side,y,z,.32,.58,1.27);
  }
  // Inner chassis and supply pipes bridge the shoulder and the crown.
  for (const x of [16,18,20]) {
    drum(hull,'steel',side*x,15.8,70,.76,27,10);
    for (const z of [58,62,72,79]) drum(hull,'edge',side*x,15.8,z,.94,.67,10);
  }
  for (const z of [59,75]) block(hull,'oxide',side*18,16.7,z,7.5,.64,1.5);
}

export function addHull(ship) {
  const hull = new Group();
  hull.name = 'Armored troop hull';
  ship.add(hull);
  const section = (z,w,h,slope = 0) => [
    [-w+9,-h-5],[w-9,-h-5],[w,-8],[w,4],[w-9,h],[-w+9,h],[-w,4],[-w,-8],
  ].map(([x,y]) => [x,y,z + y*slope]);
  const paints = ['slate','plate','slate','plate','steel','plate','slate','plate'];
  shell(hull, [section(51,25,12),section(59,30,15),section(184,30,15,.32)], paints, .9);
  loft(hull,'black',[[51.2,0,-2.4,24.5,14,8.2],[54,0,-2.5,26.4,15.2,9.3]]);
  for (const side of sides) {
    flanks(hull,side);
    block(hull,'oxide',side*18.9,-20.06,117.75,1.36,.24,117.5);
    block(hull,'edge',side*17.8,-20.06,117.75,.34,.27,117.5);
    for (const z of [63,82,94,106,118,130,142,154,171]) {
      block(hull,'black',side*14,-20.05,z,4.3,.21,3.7);
      block(hull,'steel',side*14,-20.24,z,3.8,.31,3.3);
      block(hull,'lamp',side*14,-20.46,z,2.1,.14,.46);
    }
  }
  addSpine(ship);
  addBow(ship);
}
