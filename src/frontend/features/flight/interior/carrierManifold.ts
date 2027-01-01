import { Group, Mesh, PlaneGeometry } from 'three';
import { watchBoard } from '../../../../../backend/shipyard/Martian/assault-carrier/engineering.mjs';
import { engineeringScreens } from '../../../../../backend/shipyard/Martian/assault-carrier/engineeringStations.mjs';
import layout from '../../../../../backend/shipyard/Martian/assault-carrier/layout.json' with { type: 'json' };
import type { MarsFlight } from '../marsFlight';
import { bar, display, label, ring } from './carrierInstruments';

type Pen = CanvasRenderingContext2D;
const dark = '#071320', grid = '#213e51', aqua = '#7ee9f0', amber = '#ffb261';
const red = '#ff674b', green = '#7dedb6', white = '#f1f5ee', muted = '#a0bdce';
const degrees = 180 / Math.PI;
const power = (watts: number) => {
  const index = watts >= 1e15 ? 3 : watts >= 1e12 ? 2 : watts >= 1e9 ? 1 : 0;
  return (watts / 1000**(index+2)).toFixed(2) + [' MW',' GW',' TW',' PW'][index];
};
const percent = (ratio: number) => (ratio*100).toFixed(1)+'%';
const mainCount = layout.tankAxes.length;
const tankName = (i: number) => i < mainCount ? 'T0'+(i+1) : 'N0'+(i+1-mainCount);
export const watchNames = ['Fusion plant','Main drives','CO₂ supply','Coolant loops','Steering jets','Flight state'];

export function reactorIntegrity(f: MarsFlight) {
  return layout.reactors.stations.map((_,i) =>
    f.damage?.compartments.find(c => c.id === 'reactor'+(i+1))?.health ?? 1);
}

function telemetry(f: MarsFlight) {
  const { vehicle, thermal, steering, nozzleThrust, driveLimit } = f;
  const plant = thermal.instruments(nozzleThrust);
  const interlock = f.impact ? 'IMPACT' : !f.propellant ? 'TANKS EMPTY' :
    f.driveOffline ? 'DRIVE OFFLINE' : f.departingDrop !== null ? 'DROP IN PROGRESS' : f.driveLocked ? 'BAY LOCK' : null;
  const state = interlock ?? (driveLimit ? driveLimit.toUpperCase()+' LIMIT' : nozzleThrust ? 'BURN' : 'COAST');
  const sustained = interlock ? 0 : f.sustainedGravity;
  // Equal fill fractions in massProperties imply flow proportional to capacity.
  // A vent loss bypasses the feed pumps.
  const fill = f.propellant / vehicle.propellantKg;
  const jetFlow = steering.tankKgS;
  const leak = f.leakKgS;
  const feed = f.propellantFlow + jetFlow;
  const feedPerKg = feed / vehicle.propellantKg;
  const totalFlow = feed + leak;
  const drives = f.damage?.drives ?? vehicle.nozzles.map(() => 1);
  const tanks = vehicle.tanks.map((_,i) =>
    f.damage?.compartments.find(c => c.id === 'tank'+(i+1))?.health ?? 1);
  const reactors = reactorIntegrity(f);
  const thrust = nozzleThrust/vehicle.thrustN;
  const rejected = plant.radiated;
  const available = sustained.toFixed(2)+' g';
  const axial = f.axialG.toFixed(3)+' g';
  const speed = (f.velocity.length()/1000).toFixed(3)+' km/s';
  const turn = f.turnRemaining;
  const jetForce = (steering.forceN/1000).toFixed(2)+' kN';
  const reactor = thermal.reactor.temperature.toFixed(1)+' K';
  const nozzle = thermal.nozzle.temperature.toFixed(1)+' K';
  const main = (nozzleThrust/1e6).toFixed(2)+' MN';
  const total = (f.propellant/1000).toFixed(1)+' t';
  const generation = plant.generation / vehicle.reactorPowerW;
  const heading = f.pilot?.active ? (f.pilot.mode === 'brake' ? 'AUTO TURN' : 'AUTOPILOT') : f.heading.toUpperCase();
  const values: Station[] = [
    {
      color:amber, dial:'OUTPUT', ratio:generation, value:percent(generation), reactors,
      rows:[['GENERATION',power(plant.generation)],['RATED POWER',power(vehicle.reactorPowerW)],
        ['JET POWER',power(plant.jet)],['REACTOR LOOP',reactor]],
    },
    {
      color:f.driveOffline || driveLimit === 'damage' ? red : aqua, dial:'THRUST', ratio:thrust, value:percent(thrust),
      rows:[['DRIVE STATE',state],['COMBINED THRUST',main],['AXIAL LOAD',axial],['SUSTAINABLE',available]],
    },
    {
      color:leak ? red : aqua, tanks, fill,
      rows:[['TOTAL INVENTORY',total],['DRIVE FEED',f.propellantFlow.toFixed(3)+' kg/s'],
        ['STEERING FEED',jetFlow.toFixed(5)+' kg/s'],leak ? ['VENT LOSS',flowRate(leak)] :
          ['PER NACELLE',flowRate(feedPerKg * vehicle.tanks[mainCount].capacityKg)]],
    },
    {
      color:amber, temperatures:[thermal.reactor.temperature,thermal.nozzle.temperature],
      rows:[['REACTOR LOOP',reactor],['NOZZLE LOOP',nozzle],['HEAT ABSORBED',power(plant.absorbed)],
        ['RADIATED',power(rejected)]],
    },
    {
      color:green, dial:'TURN ERROR', ratio:turn/Math.PI, value:(turn*degrees).toFixed(1)+'°',
      rows:[['BANK FORCE SUM',jetForce],['JET POWER',power(steering.powerW)],
        ['ANGULAR SPEED',(f.attitude.omega.length()*degrees).toFixed(3)+'°/s'],
        ['CO₂ EXPENDED',f.rcsPropellant.toFixed(3)+' kg']],
    },
    {
      color:aqua, dial:'AXIAL LOAD', ratio:f.gravity/vehicle.maxGravityG, value:axial,
      rows:[['MARS ALTITUDE',(f.altitude/1000).toFixed(1)+' km'],['MARS SPEED',speed],
        ['HEADING MODE',heading],['REMAINING ΔV',(f.remainingDv/1000).toFixed(1)+' km/s']],
    },
  ];
  return { values, summary:{ fill, total, totalFlow, feedPerKg, leak, drives, tanks, reactors, main, thrust, reactor, nozzle, jetForce, axial,
    available, state, interlock, driveLimit, rejected, generation, steering:steering.forceN > 0 } };
}

type Station = { color: string; rows: [string,string][] } & (
  { dial: string; ratio: number; value: string; reactors?: number[] } |
  { tanks: number[]; fill: number } |
  { temperatures: [number,number] }
);
type Snapshot = ReturnType<typeof telemetry>['summary'];

function field(p: Pen, x: number, y: number, title: string, value: string, color = white) {
  label(p,title,x,y,27,muted);
  label(p,value,x,y+51,49,color,368);
}

function background(p: Pen) {
  const {width,height} = p.canvas;
  bar(p,0,0,width,height,dark);
  for (let x=0; x<width; x+=32) bar(p,x,0,1,height,'#112638');
  for (let y=0; y<height; y+=32) bar(p,0,y,width,1,'#112638');
}

function scale(p: Pen, x: number, y: number, w: number, ratio: number, ink: string) {
  bar(p,x,y,w,23,grid);
  bar(p,x,y,w*Math.min(1,Math.max(0,ratio)),23,ink);
  for (let k=1; k<20; k++) bar(p,x+w*k/20,y,3,23,dark);
}

function ringHealth(p: Pen, reactors: number[], x: number, y: number, pitch: number, font: number) {
  reactors.forEach((health,i) => {
    label(p,'R'+(i+1)+' '+Math.round(100*health)+'%',x+pitch*i,y,font,health < 1 ? red : amber);
  });
}

// Bow looking aft. Each nozzle has independent feeds from both rings.
// The outer arc tracks the combined fraction of rated output.
function schematic(p: Pen, nozzles: number[][], t: Snapshot) {
  p.save();
  p.translate(1138,239);
  p.textAlign = 'center';
  ring(p,166,grid,11);
  p.beginPath();
  p.arc(0,0,166,-Math.PI/2,2*Math.PI*t.generation-Math.PI/2);
  p.strokeStyle = amber;
  p.stroke();
  const factor = 114 / Math.max(...nozzles.map(([x,y]) => Math.hypot(x,y)));
  for (let i=0; i<60; i++) {
    bar(p,-1,-178,2,i%5 ? 6 : 18,i%5 ? muted : white);
    p.rotate(Math.PI/30);
  }
  nozzles.forEach(([x,y],i) => {
    p.save();
    p.rotate(Math.atan2(-y,x));
    t.reactors.forEach((health,j) => bar(p,65,j ? 3 : -8,21,5,health < 1 ? red : amber));
    p.restore();
    p.save();
    p.translate(x*factor,-y*factor);
    const health = t.drives[i];
    const color = health < 1 ? red : aqua;
    ring(p,32,grid,6);
    p.beginPath();
    p.arc(0,0,32,-Math.PI/2,(health-.25)*2*Math.PI);
    p.strokeStyle = color;
    p.stroke();
    ring(p,23,t.thrust && health ? color : grid,7);
    label(p,'D'+(i+1),0,8,23,health < 1 ? red : white);
    p.restore();
  });
  ring(p,66,grid,5);
  t.reactors.forEach((health,i) => {
    p.save();
    p.translate(i ? 31 : -31,0);
    ring(p,26,grid,6);
    p.beginPath();
    p.arc(0,0,26,-Math.PI/2,(health-.25)*2*Math.PI);
    p.strokeStyle = health < 1 ? red : amber;
    p.stroke();
    label(p,'R'+(i+1),0,8,23,health < 1 ? red : white);
    p.restore();
  });
  p.restore();
}

function machinery(p: Pen, f: MarsFlight, t: Snapshot) {
  background(p);
  bar(p,0,0,2275,58,'#173649');
  bar(p,0,0,123,58,amber);
  label(p,'D20',24,43,40,dark);
  label(p,'ENGINEERING   /   PLANT WATCH',151,41,37);
  label(p,'RING INTEGRITY',940,40,29,muted);
  ringHealth(p,t.reactors,1240,41,205,35);
  label(p,'MCRN   SCIROCCO',1856,41,36,aqua);
  for (const x of [476,902,1373,1799]) bar(p,x,80,3,332,grid);

  label(p,'CO₂ TANKS',33,111,33,aqua);
  label(p,percent(t.fill),291,111,36);
  label(p,'MAIN   / t',33,152,26,aqua);
  label(p,'NACELLE / t',252,152,26,green);
  f.vehicle.tanks.forEach(({capacityKg},i) => {
    const x = i < mainCount ? 33 : 252, y = 190 + (i % mainCount)*45;
    const ink = t.tanks[i] < 1 ? red : i < mainCount ? aqua : green;
    label(p,tankName(i),x,y,26,ink);
    label(p,(capacityKg*t.fill/1000).toFixed(1),x+65,y,31);
    bar(p,x,y+7,185,5,grid);
    bar(p,x,y+7,185*t.fill,5,ink);
  });
  label(p,'TOTAL',33,395,28,muted);
  label(p,t.total,171,396,42,white,270);

  field(p,514,110,'MAIN THRUST',t.main);
  scale(p,514,182,354,t.thrust,aqua);
  field(p,514,249,'TOTAL CO₂ DRAW',flowRate(t.totalFlow),t.leak ? red : aqua);
  field(p,514,353,'SUSTAINABLE',t.available);
  schematic(p,f.vehicle.nozzles,t);
  field(p,1410,110,'REACTOR LOOP',t.reactor,amber);
  field(p,1410,231,'NOZZLE LOOP',t.nozzle,aqua);
  field(p,1410,353,'HEAT REJECTION',power(t.rejected));
  field(p,1839,110,'AXIAL LOAD',t.axial);
  field(p,1839,231,'STEERING   /   BANK SUM',t.jetForce,t.steering ? green : muted);
  const status = t.interlock ? red : t.driveLimit ? amber : green;
  field(p,1839,353,'DRIVE STATE',t.state,status);

  bar(p,0,433,2275,67,'#163345');
  bar(p,26,453,25,25,t.leak ? red : green);
  label(p,t.leak ? 'VENT LOSS  '+flowRate(t.leak) : 'AUTOMATIC FEED',71,478,34,t.leak ? red : green);
  label(p,'2 REACTORS   /   4 DRIVES',882,478,34);
  label(p,'MANUAL VALVES   /   EMERGENCY ONLY',1543,477,33,amber);
}

function station(p: Pen, number: number, data: Station) {
  const {color,rows} = data;
  background(p);
  bar(p,0,0,800,64,'#18394d');
  bar(p,0,0,85,64,color);
  label(p,'0'+number,19,47,39,dark);
  label(p,watchNames[number-1].toUpperCase(),110,46,36);
  label(p,'D20',711,45,32,color);
  p.save();
  p.translate(191,247);
  p.textAlign = 'center';
  if ('tanks' in data) {
    label(p,percent(data.fill)+'   FULL',0,-132,32,aqua);
    for (let i=0; i<data.tanks.length; i++) {
      const x = 76*(i%mainCount-(mainCount-1)/2);
      const main = i < mainCount, y = main ? -109 : 34;
      const w = main ? 48 : 34, h = main ? 92 : 78;
      const ink = data.tanks[i] < 1 ? red : main ? aqua : green;
      p.save();
      p.beginPath();
      p.roundRect(x-w/2,y,w,h,14);
      p.strokeStyle = muted;
      p.lineWidth = 5;
      p.stroke();
      p.clip();
      bar(p,x-w/2,y,w,h,grid);
      bar(p,x-w/2,y+h,w,-h*data.fill,ink);
      for (let j=1; j<4; j++) bar(p,x-w/2,y+h*j/4,10,3,dark);
      p.restore();
      label(p,tankName(i),x,y+h+32,25,ink);
    }
  } else if ('temperatures' in data) {
    // Coolant redline in kelvin, as used by DriveThermal.
    const redline = 1250;
    label(p,'LIMIT   '+redline+' K',0,-113,29,amber);
    data.temperatures.forEach((temperature,i) => {
      const x = i ? 76 : -76;
      const color = temperature >= redline ? red : i ? aqua : amber;
      for (let j=0; j<20; j++) {
        bar(p,x-43,92-j*9,86,7,j<Math.round(20*temperature/redline) ? color : grid);
      }
      bar(p,x-48,-91,96,4,red);
      label(p,i ? 'NOZZLE' : 'RINGS',x,146,28,color);
    });
  } else {
    ring(p,116,grid,3);
    for (let i=0; i<60; i++) {
      p.save();
      p.rotate((i-29.5)*Math.PI/40);
      bar(p,-3,-153,6,i%5 ? 17 : 27,i<Math.round(data.ratio*60) ? color : '#335061');
      p.restore();
    }
    label(p,data.dial,0,-17,25,muted);
    label(p,data.value,0,34,44,color,209);
    if (data.reactors) ringHealth(p,data.reactors,-82,149,164,26);
    else label(p,'MCRN',0,149,26,muted);
  }
  p.restore();
  rows.forEach(([title,reading],i) => {
    const y = 102+i*87;
    bar(p,373,y-16,5,62,i%2 ? grid : color);
    label(p,title,399,y,23,muted);
    label(p,reading,399,y+43,39,white,371);
  });
}

function flowRate(kg: number) {
  if (kg > 0 && kg < .00001) return '<0.01 g/s';
  return kg >= 1 ? kg.toFixed(2)+' kg/s' : (kg*1000).toFixed(2)+' g/s';
}

function skid(p: Pen, tank: number, capacity: number, fill: number, flow: number, health: number) {
  background(p);
  bar(p,0,0,765,80,'#173649');
  bar(p,0,0,160,80,aqua);
  label(p,'T0'+tank,24,61,59,dark);
  label(p,'CO₂ FEED',189,56,45);
  label(p,health < 1 ? 'DAMAGED' : 'REMOTE',554,56,44,health < 1 ? red : aqua,194);
  label(p,'TANK MASS',30,140,30,muted);
  label(p,(capacity*fill/1000).toFixed(2)+' t',28,207,61,white,344);
  label(p,'FLOW',419,140,30,muted);
  label(p,flowRate(flow),417,207,61,flow ? green : muted,311);
  scale(p,31,257,517,fill,aqua);
  label(p,percent(fill),587,285,37);
  bar(p,0,320,765,85,'#173649');
  label(p,'AUTO',26,378,47,green);
  label(p,!fill ? 'EMPTY' : flow ? 'FEEDING' : 'STANDBY',508,378,47,!fill ? red : flow ? green : muted);
}

export function manifoldDisplays(flight: MarsFlight) {
  const screens = new Group();
  function board({x,y,z,width,height,yaw}: typeof engineeringScreens[number], pixels: number) {
    const {pen,map,material} = display(pixels,Math.round(pixels*height/width));
    const mesh = new Mesh(new PlaneGeometry(width,height),material);
    mesh.rotateZ(yaw);
    mesh.rotateX(Math.PI/2);
    mesh.position.set(x,y,z);
    screens.add(mesh);
    // Only upload changes. A moving ship needn't refresh static panels.
    let previous = '';
    function refresh(data: unknown, draw: (p: Pen) => void) {
      const key = JSON.stringify(data);
      if (previous === key) return;
      draw(pen);
      map.needsUpdate = true;
      previous = key;
    }
    function dispose() {
      mesh.geometry.dispose();
      material.dispose();
      map.dispose();
    }
    return {refresh,dispose};
  }
  const wall = board(watchBoard,2275);
  const consoles = engineeringScreens.map(location => board(location,800));
  // Only the main bank has local skids on D20.
  const skids = layout.pumpAxes.map(([x,y]) => board({
    x,y:y-.66*Math.sign(y),z:88.31,width:1.53,height:.81,yaw:y>0 ? 0 : Math.PI,
  },765));

  let next = 0;
  function update() {
    const now = performance.now();
    if (now<next) return;
    next = now+300;
    const {values,summary} = telemetry(flight);
    wall.refresh(summary,p => machinery(p,flight,summary));
    consoles.forEach((screen,i) => screen.refresh(values[i],p => station(p,i+1,values[i])));
    const {fill,feedPerKg,tanks} = summary;
    skids.forEach((screen,i) => screen.refresh([fill,feedPerKg,tanks[i]],p => {
      const capacity = flight.vehicle.tanks[i].capacityKg;
      skid(p,i+1,capacity,fill,capacity*feedPerKg,tanks[i]);
    }));
  }
  function dispose() {
    for (const screen of [wall,...consoles,...skids]) screen.dispose();
  }
  return {screens,update,dispose};
}
