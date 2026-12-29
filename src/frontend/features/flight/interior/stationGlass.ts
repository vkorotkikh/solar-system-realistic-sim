import { missionTime } from '../missionTime';
import type { MarsFlight } from '../marsFlight';
import { amber, bar, dark, dim, grid, guidanceMode, ice, label, line, mint, type Pen, phase, red, white } from './glassPrimitives';

function driveState(f: MarsFlight) {
  const fault = f.impact ? 'IMPACT  /  '+f.impact.toUpperCase() : !f.propellant ? 'TANKS EMPTY' : f.driveOffline ? 'DRIVE OFFLINE'
    : f.leakKgS ? 'CO₂ LEAK   '+f.leakKgS.toFixed(1)+' kg/s' : f.pilot?.warning?.toUpperCase();
  if (fault) return { text:fault, color:red };
  const limit = f.driveLimit;
  if (limit) return { text:limit.toUpperCase()+' LIMIT', color:amber };
  if (f.driveLocked) return { text:f.departingDrop === null ? 'DRIVE LOCKED' : 'DROP INTERLOCK', color:amber };
  return f.nozzleThrust ? { text:'BURN', color:amber } : { text:'COAST', color:ice };
}

// Uniform frame on the three forward consoles and the two raised watch stations.
// Neither the role-specific artwork nor its line widths are stretched to fit.
export function station(p: Pen, f: MarsFlight, role: string, section: string, ink: string, draw: () => void) {
  const { width:w, height:h } = p.canvas;
  const state = driveState(f);
  // The sides of the wider flight consoles wrap out of view at eye level.
  const inset = w > 1800 ? 86 : 40;
  bar(p,0,0,w,h,dark);
  bar(p,0,0,w,52,'#0e222e');
  line(p,24,52,w-24,52);
  bar(p,inset,50,306,4,ink);
  label(p,'D09',inset,35,21,dim);
  label(p,role,inset+76,36,26,white);
  label(p,section,inset+344,35,22,ink);
  p.save();
  p.textAlign = 'center';
  label(p,'REF   '+(f.pilot?.target.name.toUpperCase() ?? 'MARS'),w/2,35,23,ice);
  p.textAlign = 'right';
  label(p,'MCRN  /  SCIROCCO',w-inset-314,35,20,dim);
  label(p,'MET  '+missionTime(f.elapsed),w-inset,35,23);
  p.restore();

  p.save();
  draw();
  p.restore();

  // Keep alerts visible at every station even when the touch surface is out of view.
  line(p,24,h-52,w-24,h-52);
  label(p,'MODE',28,h-20,20,dim);
  label(p,guidanceMode(f),106,h-19,23,ink);
  label(p,'PHASE',w*.2,h-20,20,dim);
  label(p,phase(f),w*.2+90,h-19,23,f.impact ? red : white,w*.25-100);
  bar(p,w*.47,h-34,6,18,state.color);
  label(p,state.text,w*.47+22,h-19,22,state.color,w*.31);
  label(p,'AXIAL',w-298,h-20,20,dim);
  p.save();
  p.textAlign = 'right';
  label(p,f.axialG.toFixed(3)+' g',w-28,h-19,24);
  p.restore();
}

// Graduated linear gauge with a moving index and explicit engineering limits.
export function gauge(p: Pen, x: number, y: number, w: number, ratio: number, end: string, ink: string) {
  const length = w*Math.min(1,Math.max(0,ratio));
  bar(p,x,y,w,7,grid);
  bar(p,x,y,length,7,ink);
  for (let i=0; i<=40; i++) bar(p,x+w*i/40-1,y-3,2,i%5 ? -6 : -14,i%5 ? grid : dim);
  bar(p,x+length-2,y-21,4,32,ink);
  label(p,'0',x-3,y+34,19,dim);
  p.save();
  p.textAlign = 'right';
  label(p,end,x+w+4,y+34,19,dim);
  p.restore();
}

// A low, obliquely viewed touch surface shared by all stations. Limit the
// fine graduations to the horizontal axis and give the digits more height.
export function driveStrip(p: Pen, f: MarsFlight) {
  const state = driveState(f);
  const thrust = f.nozzleThrust, fraction = f.propellant/f.vehicle.propellantKg;
  const { maxGravityG, thrustN } = f.vehicle;
  bar(p,0,0,1200,400,dark);
  line(p,24,62,1176,62);
  line(p,24,332,1176,332);
  bar(p,24,19,6,26,state.color);
  label(p,'MAIN DRIVE',48,42,25,white);
  label(p,state.text,300,42,25,state.color,605);
  p.save();
  p.textAlign = 'right';
  label(p,'AXIAL  '+f.axialG.toFixed(3)+' g',1176,42,25);
  p.restore();
  const scales: [string,string,number,string,string,string][] = [
    ['COMMAND',f.demand.toFixed(3)+' g',f.demand/maxGravityG,maxGravityG+' g',ice,
      'SUSTAIN  '+(f.driveLocked || f.impact || !f.propellant ? 0 : f.sustainedGravity).toFixed(2)+' g'],
    ['THRUST',(thrust/1e6).toFixed(2)+' MN',thrust/thrustN,thrustN/1e6+' MN',amber,
      'FLOW  '+f.propellantFlow.toFixed(2)+' kg/s'],
    ['CO₂ RESERVE',(100*fraction).toFixed(2)+'%',fraction,'100%',mint,
      'MASS  '+(f.propellant/1000).toFixed(1)+' t'],
  ];
  scales.forEach(([title,reading,ratio,limit,color,detail],i) => {
    const x = 28+400*i;
    if (i) line(p,x-28,85,x-28,306);
    label(p,title,x,111,22,dim);
    label(p,reading,x,163,34,color);
    gauge(p,x+4,217,336,ratio,limit,color);
    label(p,detail,x,301,23,white,347);
  });
  label(p,'COOLANT',28,375,21,dim);
  label(p,'REACTOR  '+f.thermal.reactor.temperature.toFixed(1)+' K',200,375,23);
  label(p,'NOZZLE  '+f.thermal.nozzle.temperature.toFixed(1)+' K',540,375,23);
  label(p,'RCS  '+(f.steering.forceN/1e3).toFixed(1)+' kN',873,375,23,ice);
}
