import { Group } from 'three';
import { block, drum, loft } from '../battlecruiser-precursor/forms.mjs';
import { shell, stencil, strip } from './panels.mjs';
import { flankPoint, shoulder } from './section.mjs';

export const railgunSeat = { x: 26, y: 14.1, z: 69, angle: .55 };

export function addShoulders(hull, side) {
  // Start just inside the sloping flank. The outer panel rises outboard
  // to the edge of the bearing, then the gun itself completes the silhouette.
  const { x, y, z, angle } = railgunSeat;
  const rim = u => [x + u*Math.cos(angle), y - u*Math.sin(angle)];
  const foot = flankPoint(1,10.85,-.5);
  const tip = rim(5.1);
  const crown = [shoulder.x-.45, shoulder.y-.6];
  const seat = [foot, tip, rim(-5.1), crown];
  function ring(station, profile) {
    return profile.map(([u,v]) => [side*u,v,station]);
  }
  const rings = [
    ring(50, [[19.2,3.9],[22,7.8],[17.2,13],[13.5,12.9]]),
    ring(z-10, seat),
    ring(z+9, seat),
    ring(84.5, [foot,[26,7.4],[18.7,16.2],crown]),
  ];
  shell(hull, rings, ['plate','slate','plate','slate'], .16, side < 0);
  const cap = (paint, [a,b,c,d], depth) => {
    const face = side < 0 ? [a,d,c,b] : [a,b,c,d];
    strip(hull,paint,...face,[0,0,depth]);
  };
  cap('steel', rings[0].toReversed(), -.16);
  cap('slate', rings.at(-1), .16);

  // Keep the registration and cooling vanes flush with the outboard face.
  const panel = new Group();
  hull.add(panel);
  panel.position.set(side*(foot[0]+tip[0])/2,(foot[1]+tip[1])/2,z);
  panel.rotation.z = -side*Math.atan2(tip[0]-foot[0],tip[1]-foot[1]);
  block(panel,'slate',side*.06,.2,0,.2,7.6,17.6);
  block(panel,'plate',side*.18,.2,0,.18,7.2,17.2);
  block(panel,'oxide',side*.29,.2,-5,.1,7.2,2.2);
  stencil(panel,'32',3.94,side*.31,.2,1.3,side);
  for (const station of [-7.3,7.3]) {
    block(panel,'black',side*.3,.2,station,.14,6.2,1.42);
    for (let i=-4; i<=4; i++) block(panel,'steel',side*.4,.2+i*.66,station,.17,.36,1.27);
  }

  // Carry the feed lines up the inner slope from the spine to the gun.
  const tray = new Group();
  hull.add(tray);
  tray.position.set(side*19.95,16.34,0);
  tray.rotation.z = side*Math.atan2(4,7);
  loft(tray,'slate',[
    [55,-side,-.7,1.6,.68,.45], [59,-side*.4,.49,2.55,1.02,.5],
    [78,-side*.4,.49,2.55,1.02,.5], [82,-side*.7,-.33,2.2,.74,.48],
  ]);
  loft(tray,'steel',[
    [56,side*1.45,.2,.46,.73,.26], [60,side*3.42,.54,1.56,1.78,.45],
    [61.5,side*3.42,.54,1.56,1.78,.45], [64,side*2.6,1.38,.74,.94,.33],
    [74,side*2.6,1.38,.74,.94,.33], [76.5,side*3.42,.54,1.56,1.78,.45],
    [78,side*3.42,.54,1.56,1.78,.45], [81,side*1.65,.4,.48,.82,.26],
  ]);
  for (const u of [-1.65,-.23,1.19]) {
    drum(tray,'steel',side*u,1.84,z,.53,22,12);
    for (const station of [59,63,73,79]) drum(tray,'edge',side*u,1.84,station,.66,.53,12);
  }
  for (const station of [60,76]) block(tray,'oxide',-side*.23,2.44,station,4.8,.42,1);
}
