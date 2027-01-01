import { CylinderGeometry } from 'three';
import { bridgeBanks } from './kiteBanks';
import { bridgeLadder } from './kiteLadder';
import { opsFloor, opsPlan } from './kiteOpsFloor';
import { opsShell } from './kiteOpsShell';
import { bridgePlot } from './kitePlot';
import { bridgeSeats } from './kiteSeats';
import { Section, carbon, iron, slate, steel, silver, ice, warm, sides, inlays, pitch } from './kiteSection';

export function bridgeDeck(room: Section, z: number, enclosed: boolean) {
  opsFloor(room, z);
  opsShell(room, z, enclosed);
  bridgeBanks(room, z);
  bridgeSeats(room, z);
  bridgePlot(room, z);
  bridgeLadder(room, z);
  if (!enclosed) return;

  // The stepped overhead carries the D01 gallery. Leave the full ladder
  // well open between the return wall and the back of the gallery floor.
  const { coreX, coreY, bankX, bankY, endX, endY } = opsPlan;
  const roof = z + pitch - .1, well = 1.8;
  for (const side of sides) {
    room.box(iron, side * (bankX + coreX) / 2, 0, roof, coreX - bankX, 2 * coreY, .2);
    room.box(iron, side * (well + bankX) / 2, 0, roof, bankX - well, 2 * bankY, .2);
    for (const end of sides) {
      room.box(iron, side * (well + endX) / 2, end * (bankY + endY) / 2, roof,
        endX - well, endY - bankY, .2);
    }
    for (let i = -2; i <= 2; i++) {
      const y = i * .86;
      room.box(carbon, side * 2.33, y, roof - .14, .76, .84, .08);
      room.box(slate, side * 2.33, y, roof - .188, .55, .76, .018);
      for (const s of sides) room.box(ice, side * 2.33 + s * .197, y, roof - .206, .055, .64, .018);
    }
    room.beam(steel, [side * 1.79, -3.18, roof - .085], [side * 1.79, 3.15, roof - .085], .085);
  }
  room.box(iron, 0, -(endY + .705) / 2, roof, 2 * well, endY - .705, .2);
  room.box(iron, 0, (endY + 3.63) / 2, roof, 2 * well, endY - 3.63, .2);
  for (const side of sides) {
    room.box(slate, side * 1.695, -.7, roof + 1.25, .12, .14, 2.65);
    room.box(ice, side * 1.68, -.618, roof + 1.2, .06, .024, 2.04);
  }
}

// The open lip follows the width of the steps and splays out to the two
// side walls. Handrails stop at the stair opening, never across the climb.
export function pilotGallery(room: Section, z: number, enclosed: boolean) {
  const front = 1.15, rear = 3.63;
  const rail = (a: [number,number,number], b: [number,number,number]) =>
    room.beam(silver, a, b, .035, .041);
  room.box(iron, 0, 2.56, z - .106, 3.64, rear - 1.49, .2);
  room.box(slate, 0, 2.56, z - .009, 3.49, 2.08, .018);
  room.box(carbon, 0, 1.32, z - .076, 1.44, .34, .117);
  room.box(silver, 0, front, z - .07, 1.44, .046, .14);
  if (room.near) {
    for (let i = -12; i <= 12; i++) room.box(steel, .056*i, 1.346, z - .009, .018, .346, .017);
    inlays(room, silver, Array.from({length: 12}, (_, i) => [0, 1.181 + i*.026, 1.37, .007]), 'xy', z + .001);
  }
  for (const side of sides) {
    room.panel(slate, (u,v,t) => [
      side * .95 + .46 * (u - .5), 1.15 + .34 * (side > 0 ? u : 1 - u) + v * .34, z - (1 - t) * .13,
    ]);
    room.beam(iron, [side * .68, 1.175, z - .1], [side * 1.19, 1.52, z - .1], .114);
    for (const h of [.485, .952]) {
      rail([side*.53,1.185,z+h], [side*.72,1.185,z+h]);
      rail([side*.72,1.185,z+h], [side*1.19,1.53,z+h]);
      rail([side*1.19,1.53,z+h], [side*1.79,1.53,z+h]);
    }
    for (const [x,y] of [[.53,1.185],[1.19,1.53],[1.74,1.53]]) {
      rail([side*x,y,z], [side*x,y,z+.958]);
      room.box(steel, side*x, y, z+.057, .08,.08,.139);
    }
    // Gussets carry the gallery lip into its side frames, clear of the climb.
    room.beam(iron, [side * 1.18, 1.45, z - .13], [side * 1.76, 1.45, z + .39], .137, .148);
    room.beam(slate, [side * 1.18, 1.37, z - .13], [side * 1.76, 1.37, z + .39], .076, .022);
    room.box(iron, side * 1.783, 2.57, z + 1.382, .071, 2.14, 2.78);
    room.box(carbon, side * 1.773, 1.45, z+1.42, .106, .11, 2.89);
    room.box(ice, side * 1.708, 1.44, z+1.52, .028,.094,1.37);
    for (let i = 0; i < 3; i++) {
      const y = 1.894 + i*.66;
      room.box(slate, side * 1.715, y, z+1.37, .067,.594,1.94);
      for (const s of sides) {
        room.beam(iron,[side*1.657,y+s*.282,z+.43],[side*1.657,y-s*.282,z+2.31],.074);
        room.box(ice, side * 1.665, y, z+1.37+s*1.022, .037,.519,.037);
      }
      if (room.near) {
        room.add(steel, new CylinderGeometry(.114,.114,.063,12).rotateZ(Math.PI/2).translate(side*1.608,y,z+1.37));
        room.add(carbon, new CylinderGeometry(.051,.051,.022,12).rotateZ(Math.PI/2).translate(side*1.563,y,z+1.37));
      }
    }
    room.box(iron, side*1.11, 2.49, z-.24, .117, 1.86, .087);
    room.box(ice, side*1.11, 2.49, z-.287, .064, 1.362, .015);
  }
  room.box(iron, 0, rear, z+1.38, 3.58,.105,2.77);
  for (let n=-2; n<=2; n++) {
    room.box(carbon, n*.66, 3.56,z+1.37,.614,.038,2.62);
    if (room.near) for (let i=0;i<15;i++) room.box(slate,n*.66,3.526,z+.17+.132*i,.552,.037,.081);
    room.box(ice,n*.66,3.517,z+2.53,.495,.042,.045);
  }
  room.box(steel, 0, 3.48, z+2.29, 1.16,.097,.252);
  room.label('KITE   /   FLIGHT  01',0,3.428,z+2.29,1.036,.126);
  if (!enclosed) return;
  // Enclose the double-height ladder well when seen from either cabin.
  room.box(iron, 0, -.78,z+1.38,3.6,.115,2.76);
  room.box(iron, 0, 1.404,z+2.806,3.6,4.486,.119);
  for (const side of sides) {
    room.box(iron,side*1.78,.354,z+1.38,.075,2.289,2.76);
    for (let n=0;n<6;n++) {
      const y = -.52 + n * .735;
      room.beam(slate, [side*1.78,y,z+2.13], [side*1.18,y,z+2.7],.1);
      room.box(steel,side*.64,y,z+2.681,1.21,.114,.096);
      room.box(n===0 ? warm : ice,side*.72,y,z+2.625,.426,.074,.022);
    }
  }
}
