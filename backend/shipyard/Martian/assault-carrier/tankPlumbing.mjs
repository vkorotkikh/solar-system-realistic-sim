import layout from './layout.json' with { type: 'json' };
import { hullScale } from './scale.mjs';

const { tankRadiusM: radius, tankAftM, tankLengthM, deckOffsetM } = layout;
const lid = (tankAftM + tankLengthM)*hullScale;
export const pumpHead = 84; // D20 suction flange, in deck metres.
export const reliefTrack = 3.77;
export const outletOffset = 7.35;

// The two risers beside each hoop are defined in drawing units.
// Stop the aft tips short of the sloping armor, keeping the fore sockets fixed.
export const riserAft = tankAftM-.9;
export const riserFore = tankAftM+tankLengthM+1;

// The outer one carries discharge and the inner one carries vapor relief.
export function riser(x, y, side) {
  return [x + Math.sign(x)*(radius + 1.1), y + Math.sign(y)*side];
}

// Center lines in metres from the stern, shared by the cutaway and D20 plot.
// The socket, pipe bore and neck are radii in metres.
// Each path runs from a lid or riser tip to the underside of its D20 header.
export const tankLines = layout.tankAxes.flatMap(([x,y],tank) => {
  const sx = Math.sign(x), sy = Math.sign(y);
  const [px,py] = layout.pumpAxes.find(([u,v]) => x*u > 0 && y*v > 0);
  function line(kind, [a,b], u, v, bore, neck, out = false) {
    const tx = a*hullScale, ty = b*hullScale;
    const socket = out ? .92 : neck*hullScale;
    const from = out ? riserFore*hullScale : lid;
    const to = deckOffsetM + pumpHead + (out ? 1 : 0);
    const bridge = to - (out ? .42 : .65);
    return {tank,kind,socket,bore,neck,out,points:[
      [tx,ty,from], [tx,ty,bridge], [u,v,bridge], [u,v,to],
    ]};
  }
  const outer = px+sx*outletOffset;
  return [
    line('suction',[x,y],px,py,.29,.8),
    line('vapor',[x,y-sy*radius*.76],px,sy*reliefTrack,.198,.453),
    line('discharge',riser(x,y,1),outer,py+sy,.37,.65,true),
    line('relief',riser(x,y,-1),outer,py-sy,.37,.64,true),
  ];
});
