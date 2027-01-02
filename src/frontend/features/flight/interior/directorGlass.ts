import type { MarsFlight } from '../marsFlight';
import { amber, degrees, dim, grid, ice, label, line, mint, red, ring, speed, white, type Pen } from './glassPrimitives';
import { missionTime } from '../missionTime';

function reading(value: number, places: number, unit: string) {
  if (!Number.isFinite(value)) return '—';
  return (Math.abs(value) < .5*10**-places ? 0 : value).toFixed(places)+unit;
}

// The command bug sits outside the dial and the delivered pointer inside.
// Both remain visible when they coincide with the sustainable-load stop.
function loadDial(p: Pen, f: MarsFlight, ceiling: number) {
  const maximum = f.vehicle.maxGravityG;
  // Keep the numerical order in sync with the touch surface, even off scale.
  const command = f.demand;
  const commandInk = command > maximum+.0005 || command < 0 ? amber : ice;
  const actual = f.axialG;
  const margin = ceiling - actual;
  const angle = (g: number) => (196*(g/maximum-.5)-90)/degrees;
  const stopInk = ceiling > 0 ? mint : red;
  p.save();
  p.translate(p.canvas.width/2,389);
  p.textAlign = 'center';

  function arc(radius: number, from: number, to: number, ink: string) {
    p.beginPath();
    p.arc(0,0,radius,angle(from),angle(to));
    p.strokeStyle = ink;
    p.lineWidth = 3;
    p.stroke();
  }
  arc(232,0,maximum,grid);
  if (actual > 0) arc(232,0,actual,white);
  if (ceiling < maximum) arc(257,ceiling,maximum,ceiling ? amber : red);
  for (let i=0; i<=10*maximum; i++) {
    const a = angle(i/10), x = Math.cos(a), y = Math.sin(a);
    const major = i%10 === 0;
    const radius = major ? 253 : i%5 ? 242 : 247;
    line(p,235*x,235*y,radius*x,radius*y,major ? white : dim,major ? 3 : 2);
    if (major) label(p,String(i/10),275*x,275*y+8,23);
  }
  function marker(g: number, draw: () => void) {
    if (!Number.isFinite(g)) return;
    p.save();
    p.rotate(angle(g)+Math.PI/2);
    draw();
    p.restore();
  }
  marker(actual,() => {
    line(p,-7,-174,0,-230,white,3);
    line(p,7,-174,0,-230,white,3);
    line(p,-7,-174,7,-174,white,3);
  });
  function commandCue() {
    line(p,-10,-7,0,7,commandInk,3);
    line(p,10,-7,0,7,commandInk,3);
  }
  function ceilingCue() {
    line(p,-10,0,10,0,stopInk,4);
    line(p,0,0,0,20,stopInk,4);
  }
  marker(Math.min(maximum,Math.max(0,command)),() => { p.translate(0,-301); commandCue(); });
  marker(ceiling,() => { p.translate(0,-256); ceilingCue(); });

  label(p,'DELIVERED',0,-112,21,dim);
  label(p,reading(actual,3,' g'),0,-66,36);
  line(p,-103,-40,103,-40);
  label(p,'LOAD MARGIN',0,-5,20,dim);
  label(p,reading(margin,2,' g'),0,34,28,margin < -.005 ? amber : stopInk);

  p.translate(-301,103);
  commandCue();
  p.translate(314,-9);
  ceilingCue();
  p.restore();

  const centre = p.canvas.width/2;
  p.textAlign = 'left';
  label(p,'COMMAND',centre-277,500,21,commandInk);
  p.textAlign = 'right';
  label(p,reading(command,2,' g'),centre-56,501,27,white,126);
  p.textAlign = 'left';
  label(p,'SUSTAINABLE',centre+37,500,21,stopInk);
  p.textAlign = 'right';
  label(p,reading(ceiling,2,' g'),centre+310,501,27);
}

// Drive schematic. Damage reports in nozzle order, +X starboard and +Y dorsal.
function driveMap(p: Pen, f: MarsFlight, x: number) {
  const drives = f.damage?.drives;
  if (!drives) return;
  p.textAlign = 'center';
  label(p,'DRV',x,436,17,dim);
  f.vehicle.nozzles.forEach(([u,v],i) => {
    const scale = 53/Math.hypot(u,v);
    const ink = !drives[i] ? red : drives[i] < 1 ? amber : mint;
    p.save();
    p.translate(x+scale*u,430-scale*v);
    ring(p,22,ink,3);
    label(p,String(i+1),0,8,22,ink);
    p.restore();
  });
}

export function directorGlass(p: Pen, f: MarsFlight) {
  const width = p.canvas.width;
  const left = Math.max(52,width/2-965), right = width/2-365;
  const span = right-left;
  const disabled = !!f.impact || f.driveLocked || f.driveOffline || !f.propellant;
  const ceiling = disabled ? 0 : f.sustainedGravity;
  const cruise = f.pilot?.active && f.pilot.mode === 'orbit';
  const tank = f.propellant/f.vehicle.propellantKg;
  const endurance = f.endurance;

  p.save();
  function section(x: number, y: number, name: string) {
    p.textAlign = 'left';
    label(p,name,x,y,22,ice);
    line(p,x,y+15,x+span,y+15);
  }
  function row(x: number, y: number, name: string, value: string, ink = white, size = 27, inset = 0) {
    p.textAlign = 'left';
    label(p,name,x+inset,y,21,dim);
    p.textAlign = 'right';
    label(p,value,x+span,y,size,ink);
  }

  section(left,102,'MANEUVER');
  row(left,165,'TURN REMAINING',reading(f.turnRemaining*degrees,2,'°'),white,33);
  row(left,222,'ANGULAR RATE',reading(f.attitude.omega.length()*degrees,3,'°/s'));
  if (cruise) row(left,279,'CRUISE SET',reading(f.cruiseG,2,' g'),f.cruiseG > ceiling ? amber : ice);
  else if (f.heading === 'manual' && !f.pilot?.active) {
    row(left,279,'ROLL REMAINING',f.bow.angleTo(f.aim) < Math.PI ? reading(f.rollRemaining*degrees,2,'°') : '—');
  } else row(left,279,'STEERING JETS',reading(f.steering.forceN/1000,1,' kN'));

  section(left,329,'SYSTEM HEALTH');
  driveMap(p,f,left+85);
  const thrust = f.damage?.thrust ?? 1, attitude = f.damage?.attitude ?? 1;
  row(left,411,'THRUST',reading(100*thrust,1,'%'),thrust < 1 ? amber : mint,27,191);
  row(left,478,'ATTITUDE',reading(100*attitude,1,'%'),attitude < 1 ? amber : mint,27,191);

  loadDial(p,f,ceiling);

  const x = width-right;
  section(x,102,'RESERVE');
  row(x,165,'AVAILABLE ΔV',speed(f.impact ? 0 : f.remainingDv),ice,33);
  row(x,222,'SPENT ΔV',speed(f.spentDv));
  row(x,279,'ENDURANCE',Number.isFinite(endurance) ? missionTime(endurance) : '—');
  section(x,329,'CO₂ MANIFOLD');
  row(x,390,'TANK LEVEL',reading(100*tank,2,'%'),tank ? white : red);
  row(x,447,'PROPELLANT',reading(f.propellant/1000,1,' t'));
  if (f.leakKgS) row(x,504,'LEAK RATE',reading(f.leakKgS,2,' kg/s'),red);
  else row(x,504,'DRIVE FLOW',reading(f.propellantFlow,2,' kg/s'));
  p.restore();
}
