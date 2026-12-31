import { block } from '../battlecruiser-precursor/forms.mjs';
import { bay } from './boardingBay.mjs';

// D07. The gangway opens to starboard, so the lock doubles back to
// meet the pressure wall. Both thresholds are level with the pod floor.
export function trainerAccess(g) {
  const floor = bay.station+bay.pitch, y = bay.offsetY;
  const panel = (finish,x0,x1,y0,y1,z0,z1) =>
    block(g,finish,(x0+x1)/2,(y0+y1)/2,floor+(z0+z1)/2,x1-x0,y1-y0,z1-z0);

  // Step around the keel supply pipe and lower the return ceiling
  // beneath the transverse frame. The first opening is 2.6 × 2.8 m.
  for (const [x0,x1,y0,y1,h] of [
    [21.63,22.7,y-1.42,-14.78,2.8],
    [22.7,24.75,-21.16,-14.78,2.8],
    [20,24.75,-14.78,-11.6,2.35],
  ]) {
    panel('plate',x0,x1,y0,y1,-.12,0);
    panel('steel',x0,x1,y0,y1,h,h+.08);
  }
  panel('slate',21.63,22.7,y-1.42,y-1.3,0,2.8);
  panel('slate',22.58,22.7,y-1.3,-21.04,0,2.8);
  panel('slate',22.7,24.75,-21.16,-21.04,0,2.8);
  panel('slate',21.63,21.75,y+1.3,-14.78,0,2.8);
  panel('slate',24.63,24.75,-21.04,-14.78,0,2.8);
  panel('steel',21.75,24.63,-14.9,-14.78,2.35,2.8);
  panel('slate',20,21.75,-14.78,-14.66,0,2.35);
  panel('slate',24.63,24.75,-14.78,-11.72,0,2.35);
  panel('slate',20,24.75,-11.72,-11.6,0,2.35);

  // Sealed pressure-side leaves with inspection windows and latch dogs.
  panel('steel',20,20.1,-14.66,-11.72,0,2.35);
  for (const s of [-1,1]) {
    const leaf = -13.19+s*.6;
    block(g,'plate',20.15,leaf,floor+1.15,.1,1.18,2.3);
    block(g,'slate',20.225,leaf,floor+1.65,.05,.81,.32);
    block(g,'oxide',20.23,leaf,floor+.65,.06,1.18,.14);
    block(g,'edge',20.255,leaf-s*.39,floor+1.1,.11,.09,.4);
    const jamb = -13.19+s*1.31;
    block(g,'oxide',20.18,jamb,floor+1.175,.16,.18,2.35);
    for (const h of [.31,1.14,1.97]) block(g,'edge',20.3,jamb,floor+h,.08,.22,.16);
  }
  block(g,'lamp',20.26,-13.19,floor+2.24,.12,1.76,.08);

  // Handrails stop short of the two turns to clear the suit shoulders.
  for (const [wall,side,lo,hi] of [[21.75,1,-18.56,-15.01],[24.63,-1,-20.72,-12.07]]) {
    const x = wall+side*.16;
    for (const h of [.55,1.14]) block(g,'oxide',x,(lo+hi)/2,floor+h,.07,hi-lo,.07);
    for (let i=0;i<=4;i++) {
      const u = lo+i*(hi-lo)/4;
      block(g,'edge',x,u,floor+.57,.07,.08,1.14);
      block(g,'steel',wall+side*.08,u,floor+1.14,.16,.08,.08);
      block(g,'lamp',wall+side*.035,u,floor+2.1,.07,.39,.09);
    }
  }
}
