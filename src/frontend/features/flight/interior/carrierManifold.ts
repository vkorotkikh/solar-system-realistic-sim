import { Group, Mesh, type MeshBasicMaterial, PlaneGeometry } from 'three';
import layout from '../../../../../backend/shipyard/Martian/assault-carrier/layout.json' with { type: 'json' };
import type { MarsFlight } from '../marsFlight';
import { bar, display, label, ring } from './carrierInstruments';

const dark = '#06131f', aqua = '#7ee9f0', amber = '#ffab58', muted = '#9bb4c4';
const tag = (index: number) => 'T0' + (index+1);

// This is a transverse schematic of the aft plant. The tank inventory is
// separate because the CO₂ is expelled reaction mass, not fusion fuel.
function machinery(p: CanvasRenderingContext2D, flight: MarsFlight) {
  bar(p,0,0,1600,490,dark);
  for (let i=0; i<40; i++) bar(p,40*i,0,1,490,'#0e2433');
  for (let i=0; i<13; i++) bar(p,0,40*i,1600,1,'#0e2433');
  bar(p,0,0,1600,67,'#153145');
  bar(p,0,0,121,67,amber);
  label(p,'D20',24,47,40,dark);
  label(p,'ENGINEERING   /   PROPELLANT CONTROL',151,46,36);
  label(p,'MCRN   SCIROCCO',1238,45,33,aqua);

  // Equal feed across all tanks, matching massProperties.
  const fraction = flight.propellant / flight.vehicle.propellantKg;
  label(p,'CO₂ TANKS',30,126,36,aqua);
  label(p,(100*fraction).toFixed(1)+'%',382,126,36);
  layout.tankAxes.forEach((_,i) => {
    const y = 162+57*i;
    label(p,tag(i),31,y+27,31);
    bar(p,117,y,397,32,'#254458');
    bar(p,117,y,397*fraction,32,aqua);
    for (let k=1; k<20; k++) bar(p,117+397*k/20,y,4,32,dark);
  });
  label(p,'REMAINING',31,438,30,muted);
  label(p,(flight.propellant/1000).toFixed(1)+' t',269,439,38);

  // Preserve actual nozzle orientation as seen along the hull from the bow.
  p.save();
  p.translate(800,280);
  p.textAlign = 'center';
  label(p,'AFT   /   Z = 30 m',0,-158,29,muted);
  const scale = 119 / Math.max(...layout.nozzles.map(([x,y]) => Math.hypot(x,y)));
  layout.nozzles.forEach(([x,y],i) => {
    p.save();
    p.rotate(Math.atan2(-y,x));
    bar(p,66,-5,33,10,amber);
    p.restore();
    p.save();
    p.translate(x*scale,-y*scale);
    ring(p,30,aqua,4);
    ring(p,23,'#22516c',7);
    label(p,'D'+(i+1),0,9,24);
    p.restore();
  });
  ring(p,73,amber,5);
  ring(p,62,'#72402b',8);
  label(p,'FUSION',0,-7,24,amber);
  label(p,'01',0,36,43);
  label(p,'1 REACTOR   /   4 DRIVES',0,186,32,amber);
  p.restore();

  const rows = [
    ['DRIVE THRUST', (flight.nozzleThrust/1e6).toFixed(2)+' MN'],
    ['CO₂ FLOW', flight.propellantFlow.toFixed(1)+' kg/s'],
    ['REACTOR LOOP', flight.thermal.reactor.temperature.toFixed(1)+' K'],
    ['NOZZLE LOOP', flight.thermal.nozzle.temperature.toFixed(1)+' K'],
  ];
  rows.forEach(([name,value],i) => {
    const y = 116+i*91;
    bar(p,1080,y-20,6,63,i===2 ? amber : aqua);
    label(p,name,1111,y,26,muted);
    label(p,value,1111,y+46,41);
  });
}

export function manifoldDisplays(flight: MarsFlight) {
  const screens = new Group();
  const boards: Mesh<PlaneGeometry,MeshBasicMaterial>[] = [];
  function board(x:number,y:number,z:number,w:number,h:number,pixels:number) {
    const surface = display(pixels,Math.round(pixels*h/w));
    const mesh = new Mesh(new PlaneGeometry(w,h),surface.material);
    mesh.rotation.x = Math.PI/2;
    if (y < 0) mesh.rotation.y = Math.PI;
    mesh.position.set(x,y,z);
    screens.add(mesh);
    boards.push(mesh);
    return surface;
  }
  const readout = board(0,9.98,88.18,6.6,2.02,1600);
  layout.tankAxes.forEach(([x,y],i) => {
    const {pen} = board(5.95*Math.sign(x),7.52*Math.sign(y),88.55,2.68,.48,640);
    bar(pen,0,0,640,115,dark);
    bar(pen,8,8,183,99,aqua);
    label(pen,tag(i),31,83,76,dark);
    label(pen,'CO₂ FEED',218,82,71);
    for (let j=0; j<3; j++) bar(pen,584+j*17,10,9,95,amber);
  });
  let previous = '';
  let next = 0;
  function update() {
    const now = performance.now();
    if (now < next) return;
    next = now+400;
    const key = [flight.propellant,flight.nozzleThrust,flight.thermal.reactor.temperature,
      flight.thermal.nozzle.temperature].map(value => value.toFixed(1)).join();
    if (previous === key) return;
    previous = key;
    machinery(readout.pen,flight);
    readout.map.needsUpdate = true;
  }
  function dispose() {
    for (const mesh of boards) {
      mesh.geometry.dispose();
      mesh.material.map?.dispose();
      mesh.material.dispose();
    }
  }
  return {screens,update,dispose};
}
