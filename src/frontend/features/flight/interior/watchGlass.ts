import type { MarsFlight } from '../marsFlight';
import {
  amber, bar, dark, degrees, dim, distance, grid, guidanceMode, ice, label,
  line, mint, type Pen, phase, red, ring, speed, tau, white,
} from './glassPrimitives';
import { gauge } from './stationGlass';
import { missionTime } from '../missionTime';

function header(p: Pen, f: MarsFlight, name: string, detail: string, color: string) {
  const { width:w, height:h } = p.canvas;
  bar(p,0,0,w,h,dark);
  bar(p,0,0,w,48,'#0e222e');
  bar(p,24,46,280,3,color);
  label(p,'D09',24,32,18,dim);
  label(p,name,86,33,22);
  label(p,detail,w*.36,32,19,color);
  p.save();
  p.textAlign = 'right';
  label(p,'MET  '+missionTime(f.elapsed),w-24,32,19);
  p.restore();
}

type Reading = [name:string, value:string, color?:string];

function readings(p: Pen, x: number, rows: Reading[]) {
  const large = p.canvas.height > 400;
  const w = large ? 470 : 344;
  rows.forEach(([name,value,color],i) => {
    const y = (large ? 108 : 95)+i*(large ? 112 : 110);
    label(p,name,x,y,large ? 22 : 18,dim);
    label(p,value,x,y+43,large ? 34 : 29,color,w);
    if (i < rows.length-1) line(p,x,y+64,x+w,y+64);
  });
}

// The forward bulkhead follows the selected navigation frame, but the
// operations watch keeps a Mars-relative picture alongside the command plot.
export function navigation(p: Pen, f: MarsFlight, plot: HTMLCanvasElement, frame: 'command'|'flight') {
  const n = frame === 'flight' ? f.navigation : null;
  header(p,f,n ? 'FLIGHT CONTROL' : 'OPERATIONS',(n?.name.toUpperCase() ?? 'MARS')+'   /   XY PROJECTION',ice);
  p.drawImage(plot,430,54,340,340);
  readings(p,24,[
    ['ALTITUDE',distance(n?.altitude ?? f.altitude)],
    ['RELATIVE SPEED',speed(n?.speed ?? f.velocity.length()),ice],
    ['AXIAL LOAD',f.axialG.toFixed(3)+' g'],
  ]);
  readings(p,832,[
    ['STEERING',guidanceMode(f),amber],
    ['GUIDANCE',phase(f),f.impact ? red : white],
    ['AVAILABLE ΔV',speed(f.impact ? 0 : f.remainingDv),ice],
  ]);
}

export function driveControl(p: Pen, f: MarsFlight) {
  const thrust = f.nozzleThrust, fraction = f.propellant/f.vehicle.propellantKg;
  header(p,f,'DRIVE CONTROL','MAIN ENGINES   /   CO₂',amber);
  readings(p,24,[
    ['NOZZLE THRUST',(thrust/1e6).toFixed(2)+' MN',amber],
    ['MASS FLOW',f.propellantFlow.toFixed(2)+' kg/s'],
    ['WET MASS',(f.mass/1000).toFixed(1)+' t'],
  ]);
  readings(p,832,[
    ['REACTOR LOOP',f.thermal.reactor.temperature.toFixed(1)+' K',ice],
    ['NOZZLE LOOP',f.thermal.nozzle.temperature.toFixed(1)+' K',ice],
    ['HEAT REJECTION',(f.thermal.instruments(thrust).radiated/1e6).toFixed(2)+' MW'],
  ]);
  p.save();
  p.translate(600,227);
  ring(p,119,grid);
  ring(p,157,grid);
  for (let i=0; i<100; i++) {
    bar(p,-2,-152,4,i%5 ? 13 : 26,i < Math.round(fraction*100) ? amber : grid);
    p.rotate(tau/100);
  }
  p.textAlign = 'center';
  label(p,'PROPELLANT',0,-38,20,dim);
  label(p,(fraction*100).toFixed(2)+'%',0,13,35);
  label(p,(f.propellant/1000).toFixed(1)+' t',0,58,22,amber);
  p.restore();
}

export function steeringBanks(p: Pen, f: MarsFlight) {
  const jets = f.steering;
  // Attitude integrates Euler's equations in hull coordinates. Its angular
  // velocity is already resolved onto the axes shown on this instrument.
  const rates = f.attitude.omega;
  const limit = Math.max(.1,Math.ceil(10*degrees*rates.length())/10);
  header(p,f,'STEERING JETS','BODY AXES   /   ±'+limit.toFixed(1)+'°/s',mint);
  readings(p,24,[
    ['BANK FORCE SUM',(jets.forceN/1e3).toFixed(1)+' kN',mint],
    ['TANK DRAW',(jets.tankKgS*1e3).toFixed(3)+' g/s'],
    ['JET POWER',(jets.powerW/1e12).toFixed(3)+' TW',amber],
  ]);
  readings(p,832,[
    ['ANGULAR SPEED',(degrees*rates.length()).toFixed(3)+'°/s'],
    ['TURN ERROR',(degrees*f.turnRemaining).toFixed(2)+'°',ice],
    ['CO₂ EXPENDED',f.rcsPropellant.toFixed(3)+' kg'],
  ]);
  rates.toArray().forEach((rate,i) => {
    const y = 134+i*110;
    label(p,['X','Y','Z'][i],424,y-30,20,dim);
    label(p,(degrees*rate).toFixed(3)+'°/s',531,y-30,22,mint);
    bar(p,424,y-3,352,6,grid);
    bar(p,600,y-3,176*degrees*rate/limit,6,mint);
    for (let j=-16; j<=16; j++) {
      const half = j%4 ? 6 : 14;
      bar(p,599+11*j,y-half,2,2*half,j ? dim : white);
    }
  });
}

function berth(f: MarsFlight, i: number) {
  const ship = f.dropships[i];
  const damage = f.dropDamage(i);
  const text = ship?.impact ? 'IMPACT' : ship ? f.departingDrop === i ? 'EGRESS' : 'AWAY'
    : damage?.toUpperCase() ?? 'DOCKED';
  const color = ship?.impact || damage === 'disabled' || damage === 'destroyed' ? red : ship || damage ? amber : ice;
  return { text, color };
}

export function landing(p: Pen, f: MarsFlight) {
  header(p,f,'DROP CONTROL','CHARIOT   /   BERTH STATUS',ice);
  const fields = ['BAY','CONDITION','RANGE','RELATIVE SPEED','PDC DEPLOYMENT'];
  const columns = [24,155,398,680,960];
  fields.forEach((name,i) => label(p,name,columns[i],92,18,dim));
  f.dropships.forEach((ship,i) => {
    const { text,color } = berth(f,i);
    const y = 152+i*78;
    line(p,24,y-40,1176,y-40);
    label(p,'0'+(i+1),columns[0],y,26);
    label(p,text,columns[1],y,26,color);
    label(p,ship ? distance(ship.position.distanceTo(f.position)) : '—',columns[2],y,24);
    label(p,ship ? speed(ship.velocity.distanceTo(f.velocity)) : '—',columns[3],y,24);
    label(p,ship ? (100*ship.pdcProgress).toFixed(0)+'%' : '—',columns[4],y,24);
  });
  line(p,24,340,1176,340);
  const ready = f.dropSafe;
  label(p,ready ? 'LAUNCH AVAILABLE' : 'LAUNCH INHIBITED',24,380,20,ready ? mint : amber);
  label(p,'STEERING   '+guidanceMode(f),435,380,20,dim);
  label(p,'AXIAL   '+f.axialG.toFixed(3)+' g',894,380,20);
}

// Bow to stern in deck-selector order, with an outline as soon as a breach
// opens, even before enough simulation time has elapsed for blowdown.
function deckPressure(p: Pen, damage: NonNullable<MarsFlight['damage']>) {
  const decks = damage.compartments.flatMap(({pressure,id,health}) => pressure === null ? [] : [{pressure,id,health}]);
  if (!decks.length) return;
  const worst = decks.reduce((a,b) => (b.pressure < a.pressure ||
    (b.pressure === a.pressure && b.health < a.health)) ? b : a);
  const alarm = worst.health < 1;
  const pitch = 470/decks.length;
  label(p,'DECK PRESSURE',28,475,23,alarm ? red : white);
  label(p,alarm ? worst.id+'  '+(100*worst.pressure).toFixed(0)+'%' : 'NOMINAL',320,475,23,alarm ? red : ice);
  decks.forEach(({pressure,health},i) => {
    const x = 28+i*pitch;
    bar(p,x,495,pitch-4,65,health < 1 ? red : grid);
    bar(p,x+3,498,pitch-10,59,dark);
    bar(p,x+3,557,pitch-10,-59*pressure,health < 1 ? amber : ice);
    if (i===0 || (i+1)%5 === 0) label(p,String(i+1).padStart(2,'0'),x-3,588,19,dim);
  });
  label(p,'HULL INTEGRITY',28,640,22,dim);
  label(p,(100*damage.hull).toFixed(1)+'%',320,640,26,damage.hull < 1 ? amber : white);
}

export function commandTable(p: Pen, f: MarsFlight, plot: HTMLCanvasElement) {
  const w = p.canvas.width;
  header(p,f,'COMMAND','MARS   /   XY PROJECTION',ice);
  p.drawImage(plot,(w-600)/2,60,600,600);
  readings(p,28,[
    ['MARS ALTITUDE',distance(f.altitude),ice],
    ['MARS RELATIVE SPEED',speed(f.velocity.length())],
    ['AVAILABLE ΔV',speed(f.impact ? 0 : f.remainingDv)],
  ]);
  line(p,28,424,498,424);
  if (f.damage?.history.length) deckPressure(p,f.damage);
  else {
    label(p,'TRACK KEY',28,480,22,dim);
    line(p,28,527,96,527,ice,4);
    label(p,'FLOWN TRACK',124,535,23);
    p.setLineDash([12,7]);
    line(p,28,578,96,578,amber,4);
    p.setLineDash([]);
    label(p,'BOUND COAST ORBIT',124,586,23);
    bar(p,54,621,14,14,amber);
    label(p,'DROPSHIP',124,636,23);
  }

  const x = w-498, fraction = f.propellant/f.vehicle.propellantKg;
  readings(p,x,[
    ['STEERING',guidanceMode(f),amber],
    ['AXIAL LOAD',f.axialG.toFixed(3)+' g'],
    ['CO₂ INVENTORY',(fraction*100).toFixed(2)+'%',ice],
  ]);
  gauge(p,x,411,467,fraction,'100%',ice);
  label(p,'CHARIOT   /   BAY STATE',x,496,22,dim);
  f.dropships.forEach((_,i) => {
    const { text,color } = berth(f,i);
    const y = 541+i*48;
    label(p,'0'+(i+1),x,y,21,dim);
    label(p,text,x+80,y,24,color);
    line(p,x+257,y-8,w-28,y-8);
  });
}
