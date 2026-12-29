import {
  CanvasTexture, Group, InstancedMesh, Matrix4, MeshBasicMaterial,
  PlaneGeometry, SRGBColorSpace, Vector3,
} from 'three';
import { capsuleScreens } from '../../../../../backend/shipyard/Martian/assault-carrier/capsuleConsoles.mjs';
import { commandDeck } from '../../../../../backend/shipyard/Martian/assault-carrier/deckTour.mjs';
import { flightOrigin } from '../../../../../backend/shipyard/Martian/assault-carrier/operations.mjs';
import type { MarsFlight } from '../marsFlight';

type Pen = CanvasRenderingContext2D;
const white = '#eff4ea', amber = '#ffac58', ice = '#86e4ed', dim = '#a4becc';
const dark = '#07111e', grid = '#254256', red = '#ff5938';
const tau = Math.PI * 2;

export function label(p: Pen, text: string, x: number, y: number, size: number, ink = white, width?: number) {
  p.font = `bold ${size}px monospace`;
  p.fillStyle = ink;
  p.fillText(text,x,y,width);
}

export function bar(p: Pen, x: number, y: number, w: number, h: number, ink: string) {
  p.fillStyle = ink;
  p.fillRect(x,y,w,h);
}

export function ring(p: Pen, r: number, ink: string, width = 2) {
  p.beginPath();
  p.arc(0,0,r,0,tau);
  p.strokeStyle = ink;
  p.lineWidth = width;
  p.stroke();
}

// Project the current Mars two-body ellipse into the display plane. Hide
// open or surface-crossing orbits. The solid track is actual flight history.
function coastEllipse(p: Pen, f: MarsFlight, scale: number) {
  const mu = f.navBody('Mars')?.mu;
  if (!mu || f.impact) return;
  const h = f.position.clone().cross(f.velocity);
  const e = f.velocity.clone().cross(h).divideScalar(mu).sub(f.position.clone().normalize());
  const eccentricity = e.length();
  const parameter = h.lengthSq()/mu;
  if (eccentricity >= 1 || parameter/(1+eccentricity) < f.marsRadius) return;
  const major = eccentricity > 1e-8 ? e.normalize() : f.position.clone().normalize();
  const minor = h.cross(major).normalize();
  p.beginPath();
  for (let i=0; i<=180; i++) {
    const a = i*tau/180, x = Math.cos(a), y = Math.sin(a);
    const r = parameter*scale/(1+eccentricity*x);
    p.lineTo(r*(x*major.x+y*minor.x),-r*(x*major.y+y*minor.y));
  }
  p.setLineDash([11,6]);
  p.strokeStyle = amber;
  p.lineWidth = 3;
  p.stroke();
  p.setLineDash([]);
}

// The command plot always uses Mars coordinates. Flight stations follow
// the pilot's selected body and matching relative trail.
function chart(p: Pen, f: MarsFlight, frame: 'command' | 'flight') {
  const pilot = frame === 'flight' ? f.pilot : null;
  const body = pilot?.target;
  const position = body ? f.position.clone().sub(body.centre) : f.position;
  const velocity = body ? f.velocity.clone().sub(body.velocity) : f.velocity;
  const bodyRadius = body?.radius ?? f.marsRadius;
  p.save();
  p.translate(384,384);
  bar(p,-384,-384,768,768,dark);
  ring(p,378,ice,3);
  for (let i = 0; i < 180; i++) {
    const major = i % 15 === 0;
    bar(p,-1,-370,major ? 4 : 2,major ? 27 : i%5 ? 7 : 14,major ? amber : dim);
    if (major) {
      bar(p,-1,-304,2,304,grid);
      label(p,String(i*2).padStart(3,'0'),-19,-317,21,white);
    }
    p.rotate(tau/180);
  }
  ring(p,298,grid);
  ring(p,149,grid);
  const scale = 256/Math.max(bodyRadius, position.length());
  const radius = Math.max(3, scale*bodyRadius);
  const fill = p.createRadialGradient(-radius*.36,-radius*.4,0,0,0,radius);
  const mars = !body || body.name === 'Mars';
  fill.addColorStop(0,mars ? '#b8542e' : '#307597');
  fill.addColorStop(.64,mars ? '#662421' : '#1d4968');
  fill.addColorStop(1,'#100f1c');
  ring(p,radius,amber,4);
  p.fillStyle = fill;
  p.fill();
  // Orthographic graticule. Latitude lines end at the limb and longitude
  // intervals converge on the dark edge of the disc.
  p.save();
  p.rotate(-.22);
  p.beginPath();
  p.moveTo(0,-radius);
  p.lineTo(0,radius);
  for (let i=-5; i<=5; i++) {
    const a = Math.PI*i/12, x = radius*Math.cos(a), y = radius*Math.sin(a);
    p.moveTo(-x,y);
    p.lineTo(x,y);
    if (i>0) {
      p.moveTo(y,0);
      p.ellipse(0,0,y,radius,0,0,tau);
    }
  }
  p.strokeStyle = mars ? '#ff884e65' : '#85eafa61';
  p.lineWidth = 1.6;
  p.stroke();
  p.restore();
  p.textAlign = 'center';
  const bodyLabel = body?.name.toUpperCase() ?? 'MARS';
  const labelY = radius < 72 ? -radius-12 : 9;
  const width = bodyLabel.length*16+25;
  bar(p,-width/2,labelY-26,width,35,'#07111ed9');
  label(p,bodyLabel,0,labelY,25,white);
  const x = position.x*scale, y = -position.y*scale;
  p.beginPath();
  p.arc(0,0,303,0,tau);
  p.clip();
  if (frame === 'command') coastEllipse(p,f,scale);
  else {
    // The pilot's dashed circle marks projected range.
    p.setLineDash([9,7]);
    ring(p,Math.hypot(x,y),dim);
    p.setLineDash([]);
  }
  p.beginPath();
  for (const point of pilot?.trail ?? f.trail) p.lineTo(point.x*scale,-point.y*scale);
  p.lineTo(x,y);
  p.lineWidth = 5;
  p.strokeStyle = ice;
  p.stroke();
  for (const ship of f.dropships) {
    if (ship) {
      const point = body ? ship.position.clone().sub(body.centre) : ship.position;
      bar(p,point.x*scale-5,-point.y*scale-5,10,10,amber);
    }
  }
  p.translate(x,y);
  p.rotate(Math.atan2(-velocity.y,velocity.x));
  ring(p,16,white,3);
  bar(p,-5,-5,10,10,white);
  const projectedSpeed = Math.hypot(velocity.x,velocity.y);
  if (projectedSpeed > 0) {
    // Keep the arrowhead inside the plot during a radial departure.
    const along = (x*velocity.x-y*velocity.y)/projectedSpeed;
    const tip = Math.min(104,Math.sqrt(300**2-x*x-y*y+along*along)-along);
    bar(p,18,-2,tip-36,4,ice);
    p.beginPath();
    p.moveTo(tip,0);
    p.lineTo(tip-20,-10);
    p.lineTo(tip-20,10);
    p.fillStyle = ice;
    p.fill();
  }
  p.restore();
}

function panel(p: Pen, title: string, accent: string) {
  bar(p,0,0,1200,400,dark);
  for (let y=60; y<400; y+=24) bar(p,0,y,1200,1,'#102230');
  bar(p,18,16,334,42,accent);
  label(p,title,30,45,25,dark);
  label(p,'MCRN   /   SCIROCCO',877,45,26);
  bar(p,848,65,334,3,accent);
  for (let i=0; i<8; i++) bar(p,20+12*i,372,7,10,accent);
  bar(p,124,376,228,2,grid);
}

function reading(p: Pen, x: number, y: number, name: string, value: string, ink = white) {
  label(p,name,x,y,24,dim,332);
  label(p,value,x,y+46,39,ink,331);
}

function navigation(p: Pen, f: MarsFlight, plot: HTMLCanvasElement) {
  panel(p,'01   OPERATIONS',ice);
  p.drawImage(plot,408,8,384,384);
  reading(p,22,100,'MARS ALTITUDE',(f.altitude/1000).toFixed(1)+' km');
  reading(p,22,199,'RELATIVE SPEED',(f.velocity.length()/1000).toFixed(3)+' km/s',ice);
  reading(p,22,298,'ATTITUDE MODE',guidanceMode(f),amber);
  reading(p,850,100,'AXIAL LOAD',f.axialG.toFixed(3)+' g');
  reading(p,850,199,'AVAILABLE ΔV',(f.remainingDv/1000).toFixed(1)+' km/s');
  reading(p,850,298,'MISSION TIME','+'+Math.floor(f.elapsed)+' s',ice);
  label(p,'MARS    XY',1055,384,20,dim);
}

function driveControl(p: Pen, f: MarsFlight) {
  panel(p,'02   DRIVE CONTROL',amber);
  reading(p,22,100,'NOZZLE THRUST',(f.nozzleThrust/1e6).toFixed(2)+' MN');
  reading(p,22,199,'MASS FLOW',f.propellantFlow.toFixed(1)+' kg/s',amber);
  reading(p,22,298,'WET MASS',(f.mass/1000).toFixed(0)+' t');
  reading(p,850,100,'REACTOR LOOP',f.thermal.reactor.temperature.toFixed(1)+' K',ice);
  reading(p,850,199,'NOZZLE LOOP',f.thermal.nozzle.temperature.toFixed(1)+' K',ice);
  reading(p,850,298,'HEAT REJECTION',(f.thermal.radiatedPower/1e6).toFixed(2)+' MW');
  propellantDial(p,f);
}

function propellantDial(p: Pen, f: MarsFlight) {
  const fraction = f.propellant/f.vehicle.propellantKg;
  p.save();
  p.translate(p.canvas.width/2,p.canvas.height/2);
  ring(p,173,grid);
  ring(p,123,grid);
  for (let i=0; i<100; i++) {
    bar(p,-3,-165,6,i%5 ? 20 : 32,i < fraction*100 ? amber : grid);
    p.rotate(tau/100);
  }
  p.textAlign = 'center';
  label(p,'PROPELLANT',0,-36,25,dim);
  label(p,(fraction*100).toFixed(1)+'%',0,22,48);
  label(p,(f.propellant/1000).toFixed(0)+' t',0,65,22,amber);
  p.restore();
}

function landing(p: Pen, f: MarsFlight) {
  panel(p,'03   DROP CONTROL',red);
  f.dropships.forEach((ship,i) => {
    const x = 20+400*i;
    const status = ship?.impact ? 'IMPACT' : f.departingDrop === i ? 'EGRESS' : ship ? 'AWAY' : 'DOCKED';
    const color = ship?.impact ? red : ship ? amber : ice;
    bar(p,x,93,355,246,'#112939');
    bar(p,x,93,355,8,color);
    label(p,'BERTH   0'+(i+1),x+20,152,28,dim);
    label(p,status,x+20,231,57,color);
    const range = ship ? ship.position.distanceTo(f.position) : 0;
    label(p,'RANGE  '+(range/1000).toFixed(3)+' km',x+20,302,25,white,315);
  });
}

function steeringBanks(p: Pen, f: MarsFlight) {
  const jets = f.steering;
  panel(p,'04   STEERING JETS',mint);
  reading(p,22,100,'BANK FORCE SUM',(jets.forceN/1e3).toFixed(1)+' kN',mint);
  reading(p,22,199,'TANK DRAW',(jets.tankKgS*1e3).toFixed(3)+' g/s');
  reading(p,22,298,'JET POWER',(jets.powerW/1e12).toFixed(3)+' TW',amber);
  reading(p,850,100,'ROTATION',(degrees*f.attitude.omega.length()).toFixed(3)+'°/s');
  reading(p,850,199,'TURN ERROR',(degrees*f.turnRemaining).toFixed(2)+'°',ice);
  reading(p,850,298,'CO₂ EXPENDED',f.rcsPropellant.toFixed(3)+' kg');
  // Resolve angular velocity onto the hull axes for the signed rate bars.
  const rates = f.attitude.omega.clone().applyQuaternion(f.attitude.orientation.clone().invert());
  const limit = Math.max(.1,degrees*rates.length());
  label(p,'BODY AXES   ±'+limit.toFixed(2)+'°/s',445,48,24,dim);
  rates.toArray().forEach((rate,i) => {
    const y = 115+99*i;
    label(p,['X','Y','Z'][i],400,y+9,26,white);
    bar(p,428,y-15,344,30,grid);
    bar(p,600,y-15,170*degrees*rate/limit,30,mint);
    for (let j=-8; j<=8; j++) bar(p,599+21*j,y-21,2,j ? 9 : 42,j ? dim : white);
  });
}

// Bow to stern, in the same order as the deck selector. A red outline
// identifies a breached deck even before the first blowdown step.
function deckPressure(p: Pen, damage: NonNullable<MarsFlight['damage']>) {
  const decks = damage.compartments.flatMap(({pressure,id,health}) => pressure === null ? [] : [{pressure,id,health}]);
  if (!decks.length) return;
  const worst = decks.reduce((a,b) => (b.pressure < a.pressure ||
    (b.pressure === a.pressure && b.health < a.health)) ? b : a);
  const alarm = worst.health < 1;
  const pitch = 440/decks.length;
  label(p,'DECK PRESSURE',26,475,26,alarm ? red : white);
  label(p,alarm ? worst.id+'  '+(100*worst.pressure).toFixed(0)+'%' : 'NOMINAL',318,475,25,alarm ? red : ice,146);
  decks.forEach(({pressure,health},i) => {
    const x = 26+i*pitch;
    bar(p,x,495,pitch-4,65,health < 1 ? red : grid);
    bar(p,x+3,498,pitch-10,59,dark);
    bar(p,x+3,557,pitch-10,-59*pressure,health < 1 ? amber : ice);
    if (i===0 || (i+1)%5 === 0) label(p,String(i+1).padStart(2,'0'),x-3,588,21,dim);
  });
  label(p,'HULL',26,640,25,dim);
  label(p,(100*damage.hull).toFixed(1)+'%',112,640,33,alarm ? red : white);
  label(p,'XY   /   MARS',266,640,24,amber);
}

function commandTable(p: Pen, f: MarsFlight, radar: HTMLCanvasElement) {
  const w = p.canvas.width, h = p.canvas.height;
  bar(p,0,0,w,h,dark);
  const heading = guidanceMode(f), fraction = f.propellant/f.vehicle.propellantKg;
  for (const x of [0,w-494]) {
    bar(p,x,0,494,h,'#0c1a29');
    bar(p,x,0,494,66,'#a3352c');
    for (let j=0; j<3; j++) {
      bar(p,x+12,85+j*110,470,94,'#122737');
      bar(p,x+12,85+j*110,4,94,j===2 ? ice : '#d14939');
    }
    for (let j=0; j<4; j++) bar(p,x+438+12*j,9,6,48,dark);
  }
  label(p,commandDeck.id+'   /   COMMAND',26,46,34);
  label(p,'MCRN   SCIROCCO',w-468,46,34);
  p.drawImage(radar,(w-h)/2,0,h,h);
  reading(p,26,120,'MARS ALTITUDE',distance(f.altitude),ice);
  reading(p,26,230,'MARS RELATIVE SPEED',speed(f.velocity.length()));
  reading(p,26,340,'MISSION ELAPSED','+'+Math.floor(f.elapsed)+' s');
  if (f.damage?.history.length) deckPressure(p,f.damage);
  else {
    label(p,'MARS   /   XY PROJECTION',26,476,26);
    for (let i=0; i<5; i++) bar(p,26+16*i,527,10,4,amber);
    label(p,'BOUND COAST ORBIT',130,537,23,amber);
    bar(p,26,589,74,5,ice);
    label(p,'FLOWN TRACK',130,599,23,ice);
  }
  const x = w-468;
  reading(p,x,120,'STEERING',heading,amber);
  reading(p,x,230,'AXIAL LOAD',f.axialG.toFixed(3)+' g');
  reading(p,x,340,'CO₂ INVENTORY',(fraction*100).toFixed(2)+'%',ice);
  for (let i=0; i<40; i++) bar(p,x+11*i,414,8,22,i<Math.round(40*fraction) ? ice : grid);
  label(p,'CHARIOT   /   BAY STATE',x,495,26);
  f.dropships.forEach((ship,i) => {
    const left = x+i*151;
    bar(p,left,529,135,86,ship?.impact ? red : ship ? amber : ice);
    label(p,'0'+(i+1),left+10,561,22,dark);
    label(p,ship?.impact ? 'IMPACT' : f.departingDrop === i ? 'EGRESS' : ship ? 'AWAY' : 'DOCKED',left+10,599,28,dark);
  });
}

export function display(width: number, height: number) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 4;
  return { pen:canvas.getContext('2d')!, material:new MeshBasicMaterial({map}), map };
}

type Glass = { x:number; y:number; z:number; tilt?:number; yaw?:number };

function instrumentMounts() {
  const screens = new Group();
  const meshes: InstancedMesh[] = [];
  const displays = new Set<ReturnType<typeof display>>();
  function mount(points: Glass[], geometry: PlaneGeometry,
    instrument: ReturnType<typeof display>, horizontal = false) {
    const mesh = new InstancedMesh(geometry,instrument.material,points.length);
    points.forEach(({x,y,z,tilt,yaw},i) => {
      const transform = new Matrix4().makeRotationX(tilt ?? (horizontal ? 0 : Math.PI/2));
      if (yaw) transform.premultiply(new Matrix4().makeRotationZ(yaw));
      mesh.setMatrixAt(i,transform.setPosition(x,y,z));
    });
    meshes.push(mesh);
    screens.add(mesh);
    displays.add(instrument);
  }
  function dispose() {
    for (const mesh of meshes) {
      mesh.dispose();
      mesh.geometry.dispose();
    }
    for (const {material,map} of displays) {
      material.dispose();
      map.dispose();
    }
  }
  return {screens,mount,displays,dispose};
}

export function bridgeDisplays(flight: MarsFlight) {
  const {screens,mount,displays,dispose} = instrumentMounts();
  screens.position.z = commandDeck.z;

  // Read the surface transforms from the consoles. A shared annunciator
  // repeats the command and actual thrust at all six watch positions.
  function glass(role: string, width = 1200, height = 400) {
    const faces = capsuleScreens.filter(face => role === 'touch'
      ? face.kind === 'touch' : face.kind !== 'touch' && face.role === role);
    const instrument = display(width,height);
    mount(faces,new PlaneGeometry(faces[0].width,faces[0].height),instrument);
    return instrument.pen;
  }
  const table = glass('plot',1744,672), strip = glass('touch',720,240);
  const ops = glass('ops'), drive = glass('drive'), bay = glass('bay'), jets = glass('systems');
  const helm = glass('helm',1280,426), nav = glass('nav',1280,426);
  for (const station of [helm,nav]) {
    bar(station,0,0,1280,426,dark);
    for (let i=0; i<64; i++) bar(station,i*20,8,14,8,i%8 ? grid : red);
    station.translate(0,33);
  }
  const plot = chartCanvas();
  let next = 0;
  function update() {
    const now = performance.now();
    if (now < next) return;
    next = now+400;
    chart(plot,flight,'command');
    commandTable(table,flight,plot.canvas);
    navigation(ops,flight,plot.canvas);
    driveControl(drive,flight);
    steeringBanks(jets,flight);
    landing(bay,flight);
    driveStrip(strip,flight);
    // Redraw for a different frame only when the navigator has a target.
    if (flight.pilot) chart(plot,flight,'flight');
    flightStations(helm,nav,flight,plot.canvas);
    for (const {map} of displays) map.needsUpdate = true;
  }
  return {screens,update,dispose};
}

function chartCanvas() {
  const plot = document.createElement('canvas');
  plot.width = plot.height = 768;
  return plot.getContext('2d')!;
}

function guidanceMode(f: MarsFlight) {
  return f.pilot?.active ? f.pilot.mode === 'brake' ? 'AUTO TURN' : 'AUTOPILOT' : f.heading.toUpperCase();
}

const degrees = 180/Math.PI;
const mint = '#89f4c0';
const distance = (m: number) => Math.abs(m) < 1e9 ? (m/1000).toFixed(1)+' km' : (m/1e9).toFixed(3)+' Gm';
const speed = (mps: number) => Math.abs(mps) < 1000
  ? (Math.round(mps*100)/100).toFixed(2)+' m/s' : (mps/1000).toFixed(3)+' km/s';

function flightPanel(p: Pen, name: string, info: string, color: string) {
  bar(p,0,0,1280,360,dark);
  for (let x=416; x<880; x+=32) bar(p,x,0,1,360,'#102230');
  for (let y=20; y<360; y+=32) bar(p,416,y,448,1,'#102230');
  bar(p,0,0,416,54,'#163345');
  bar(p,0,0,91,54,color);
  label(p,commandDeck.id,16,39,33,dark);
  label(p,name,112,38,31,white,290);
  bar(p,864,0,416,54,'#163345');
  label(p,info,894,38,30,color,366);
  for (const x of [0,864]) {
    for (const y of [159,258]) bar(p,x+24,y,368,2,grid);
    bar(p,x+24,353,368,3,color);
  }
}

// Equidistant projection about the bow. +X starboard is right and +Y dorsal
// is up. A vector aft of the ship stays outside the highlighted 90° ring.
function steeringPlot(p: Pen, f: MarsFlight, bodyName: string) {
  const target = f.pilot?.target;
  const velocity = f.velocity.clone();
  const bearing = f.position.clone().negate();
  if (target) {
    velocity.sub(target.velocity);
    bearing.add(target.centre);
  }
  p.save();
  p.translate(640,180);
  ring(p,164,grid,3);
  ring(p,140,dim);
  ring(p,105,grid);
  ring(p,70,ice);
  ring(p,35,grid);
  for (let i=0; i<72; i++) {
    const major = i%6 === 0;
    bar(p,-1.5,-159,3,major ? 15 : 6,major ? white : dim);
    if (major) bar(p,-1,-139,2,120,grid);
    p.rotate(tau/72);
  }
  for (const sign of [-1,1]) bar(p,sign*26,-2,sign*34,4,white);
  label(p,'90°',47,-53,18,ice);
  label(p,'180°',99,-99,18,dim);
  p.restore();

  const inverse = f.attitude.orientation.clone().invert();
  const cues: [string,Vector3,string][] = [
    ['AIM OFF BOW',f.aim.clone(),white],
    ['VELOCITY OFF BOW',velocity,mint],
    [bodyName+' OFF BOW',bearing,amber],
  ];
  cues.forEach(([name,v,color],i) => {
    v.normalize().applyQuaternion(inverse);
    const r = Math.hypot(v.x,v.y);
    const angle = Math.atan2(r,v.z);
    const y = 90+i*99;
    reading(p,931,y,name,v.lengthSq() ? (angle*degrees).toFixed(2)+'°' : '—',color);
    function symbol(x: number, y: number) {
      p.save();
      p.translate(x,y);
      p.strokeStyle = color;
      p.lineWidth = 4;
      if (i === 0) {
        p.rotate(Math.PI/4);
        p.strokeRect(-6,-6,12,12);
      } else if (i === 1) ring(p,16,color,4);
      else p.strokeRect(-21,-21,42,42);
      p.restore();
    }
    symbol(898,y+14);
    // At exactly 180° the controller starts a reversal about +X.
    const radius = 140*angle/Math.PI;
    if (r > 1e-12) symbol(640+radius*v.x/r,180-radius*v.y/r);
    else if (v.z) symbol(640,180+radius);
  });
}

function driveStrip(p: Pen, f: MarsFlight) {
  const limit = f.driveLimit, thrust = f.nozzleThrust;
  const fraction = f.propellant/f.vehicle.propellantKg;
  const alert = f.impact ? 'IMPACT' : !f.propellant ? 'TANKS EMPTY' : f.driveLocked ? 'DRIVE LOCKED'
    : f.driveOffline ? 'DRIVE OFFLINE' : f.leakKgS ? 'CO₂ LEAK   /   '+f.leakKgS.toFixed(1)+' kg/s'
    : f.pilot?.warning?.toUpperCase() ?? (limit ? limit.toUpperCase()+' LIMIT' : '');
  const color = alert ? red : thrust ? amber : ice;
  bar(p,0,0,720,240,dark);
  bar(p,0,0,720,57,color);
  label(p,alert || (thrust ? 'MAIN DRIVE   /   BURN' : 'MAIN DRIVE   /   COAST'),20,42,36,dark,680);
  const gauges: [string,number,string][] = [
    ['COMMAND',f.demand/f.vehicle.maxGravityG,f.demand.toFixed(2)+' g'],
    ['THRUST',thrust/f.vehicle.thrustN,(thrust/1e6).toFixed(1)+' MN'],
    ['CO₂',fraction,(100*fraction).toFixed(2)+'%'],
  ];
  gauges.forEach(([name,value,text],i) => {
    const y = 80+i*55;
    label(p,name,20,y+25,30,dim);
    const ink = i===2 ? mint : amber;
    for (let k=0; k<32; k++) bar(p,172+k*10,y,8,26,k<Math.round(value*32) ? ink : grid);
    label(p,text,523,y+25,30,white,180);
  });
}

function flightStations(pilot: Pen, nav: Pen, f: MarsFlight, plot: HTMLCanvasElement) {
  const n = f.navigation, body = n.name.toUpperCase();
  const mode = guidanceMode(f);
  const turn = (f.turnRemaining*degrees).toFixed(2)+'°';
  flightPanel(pilot,'PILOT',body+'   /   BOW',ice);
  reading(pilot,26,90,'STEERING',mode,ice);
  reading(pilot,26,189,'TURN REMAINING',turn);
  reading(pilot,26,288,'ANGULAR SPEED',(f.attitude.omega.length()*degrees).toFixed(3)+'°/s');
  steeringPlot(pilot,f,body);

  flightPanel(nav,'NAVIGATOR',body+'   /   XY PLANE',amber);
  nav.drawImage(plot,464,4,352,352);
  reading(nav,26,90,'ALTITUDE',distance(n.altitude));
  reading(nav,26,189,'RELATIVE SPEED',speed(n.speed),ice);
  reading(nav,26,288,'CENTRE RANGE',distance(n.range));
  reading(nav,900,90,'RADIAL SPEED',speed(n.radialSpeed));
  reading(nav,900,189,'TRANSVERSE SPEED',speed(n.transverseSpeed),ice);
  const peri = n.periapsisAltitude;
  reading(nav,900,288,'PERIAPSIS ALTITUDE',peri === null ? '—' : distance(peri),peri !== null && peri < 0 ? red : white);
  return n;
}

export function flightDeckDisplays(positions: Vector3[], flight: MarsFlight) {
  const {screens,mount,displays,dispose} = instrumentMounts();
  const [pilot,nav,director] = positions.map(({x,y,z}) => {
    const instrument = display(1280,360);
    mount([new Vector3(x,y-.058,z)],new PlaneGeometry(3.13,.88),instrument);
    return instrument.pen;
  });
  const strip = display(720,240), wall = display(1200,400);
  const desks = positions.map(({x,y,z}) => new Vector3(x,y-.45,z-.565));
  mount(desks,new PlaneGeometry(1.47,.49),strip,true);
  const {x,y,z} = flightOrigin;
  mount([new Vector3(x,y+13.25,z+3.65)],new PlaneGeometry(7.5,2.5),wall);

  // One high-resolution chart serves the wall and the navigator. It never
  // needs its own GPU texture or a second traversal of the flight history.
  const pen = chartCanvas();
  let next = 0;
  function update() {
    const now = performance.now();
    if (now < next) return;
    next = now+300;
    const f = flight;
    chart(pen,f,'flight');
    const n = flightStations(pilot,nav,f,pen.canvas);
    const body = n.name.toUpperCase();
    const mode = guidanceMode(f);
    const phase = f.impact ? 'IMPACT' : f.pilot?.active || f.pilot?.complete ? f.pilot.phase.toUpperCase() : 'MANUAL CONTROL';
    const turn = (f.turnRemaining*degrees).toFixed(2)+'°';
    const load = f.axialG.toFixed(3)+' g';
    flightPanel(director,'FLIGHT DIRECTOR',body+'   /   GUIDANCE',mint);
    propellantDial(director,f);
    reading(director,26,90,'STEERING',mode,mint);
    reading(director,26,189,'PHASE',phase);
    reading(director,26,288,'TURN REMAINING',turn);
    reading(director,900,90,'AXIAL LOAD',load,amber);
    const available = f.impact || f.driveLocked || !f.propellant ? 0 : f.sustainedGravity;
    reading(director,900,189,'SUSTAINABLE LOAD',available.toFixed(2)+' g');
    reading(director,900,288,'AVAILABLE ΔV',speed(f.remainingDv),ice);
    driveStrip(strip.pen,f);

    const p = wall.pen;
    panel(p,commandDeck.id+'   FLIGHT CONTROL',ice);
    p.drawImage(pen.canvas,408,8,384,384);
    reading(p,22,100,'REFERENCE  /  XY',body,amber);
    reading(p,22,199,'ALTITUDE',distance(n.altitude));
    reading(p,22,298,'RELATIVE SPEED',speed(n.speed),ice);
    reading(p,850,100,'STEERING',mode,ice);
    reading(p,850,199,'GUIDANCE',phase);
    reading(p,850,298,'AXIAL LOAD',load,amber);
    for (const {map} of displays) map.needsUpdate = true;
  }
  return {screens,update,dispose};
}
