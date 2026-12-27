import {
  CanvasTexture, CircleGeometry, Group, InstancedMesh, Matrix4, MeshBasicMaterial,
  PlaneGeometry, SRGBColorSpace, Vector3,
} from 'three';
import type { MarsFlight } from '../marsFlight';

type Pen = CanvasRenderingContext2D;
const white = '#eff4ea', amber = '#ffac58', ice = '#86e4ed', dim = '#88a6b6';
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

// The chart is an orthographic projection onto the simulation's Mars XY plane.
// The dashed circle marks present range, not a predicted circular trajectory.
function chart(p: Pen, f: MarsFlight) {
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
  const scale = 256/Math.max(f.marsRadius, f.position.length());
  const radius = scale*f.marsRadius;
  const fill = p.createRadialGradient(-radius*.36,-radius*.4,0,0,0,radius);
  fill.addColorStop(0,'#873e2b');
  fill.addColorStop(1,'#301b24');
  ring(p,radius,amber,4);
  p.fillStyle = fill;
  p.fill();
  for (let i = 1; i < 6; i++) {
    p.beginPath();
    p.ellipse(0,0,radius*i/6,radius,-.22,0,tau);
    p.strokeStyle = '#f6976244';
    p.lineWidth = 2;
    p.stroke();
  }
  label(p,'MARS',-31,9,25,amber);
  const x = f.position.x*scale, y = -f.position.y*scale;
  p.setLineDash([9,7]);
  ring(p,Math.hypot(x,y),dim);
  p.setLineDash([]);
  p.beginPath();
  p.arc(0,0,303,0,tau);
  p.clip();
  p.beginPath();
  for (const point of f.trail) p.lineTo(point.x*scale,-point.y*scale);
  p.lineTo(x,y);
  p.lineWidth = 5;
  p.strokeStyle = ice;
  p.stroke();
  for (const ship of f.dropships) {
    if (ship) bar(p,ship.position.x*scale-5,-ship.position.y*scale-5,10,10,amber);
  }
  p.translate(x,y);
  p.rotate(Math.atan2(-f.velocity.y,f.velocity.x));
  ring(p,16,white,3);
  bar(p,-5,-5,10,10,white);
  if (Math.hypot(f.velocity.x,f.velocity.y) > 0) {
    bar(p,18,-2,73,4,ice);
    p.beginPath();
    p.moveTo(104,0);
    p.lineTo(84,-10);
    p.lineTo(84,10);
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
  label(p,name,x,y,20,dim);
  label(p,value,x,y+46,39,ink,331);
}

function navigation(p: Pen, f: MarsFlight, plot: HTMLCanvasElement) {
  panel(p,'01   FLIGHT DYNAMICS',ice);
  p.drawImage(plot,408,8,384,384);
  reading(p,22,100,'MARS ALTITUDE',(f.altitude/1000).toFixed(1)+' km');
  reading(p,22,199,'RELATIVE SPEED',(f.velocity.length()/1000).toFixed(3)+' km/s',ice);
  reading(p,22,298,'ATTITUDE MODE',f.heading.toUpperCase(),amber);
  reading(p,850,100,'AXIAL LOAD',f.axialG.toFixed(3)+' g');
  reading(p,850,199,'AVAILABLE ΔV',(f.remainingDv/1000).toFixed(1)+' km/s');
  reading(p,850,298,'MISSION TIME','+'+Math.floor(f.elapsed)+' s',ice);
  label(p,'MARS    XY',1055,384,20,dim);
}

function systems(p: Pen, f: MarsFlight) {
  panel(p,'02   DRIVE CONTROL',amber);
  reading(p,22,100,'NOZZLE THRUST',(f.nozzleThrust/1e6).toFixed(2)+' MN');
  reading(p,22,199,'MASS FLOW',f.propellantFlow.toFixed(1)+' kg/s',amber);
  reading(p,22,298,'WET MASS',(f.mass/1000).toFixed(0)+' t');
  reading(p,850,100,'REACTOR LOOP',f.thermal.reactor.temperature.toFixed(1)+' K',ice);
  reading(p,850,199,'NOZZLE LOOP',f.thermal.nozzle.temperature.toFixed(1)+' K',ice);
  reading(p,850,298,'HEAT REJECTION',(f.thermal.radiatedPower/1e6).toFixed(2)+' MW');
  const fraction = f.propellant/f.vehicle.propellantKg;
  p.save();
  p.translate(600,200);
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
    const status = ship?.impact ? 'IMPACT' : ship?.powered ? 'EGRESS' : ship ? 'AWAY' : 'DOCKED';
    const color = ship?.impact ? red : ship ? amber : ice;
    bar(p,x,93,355,246,'#112939');
    bar(p,x,93,355,8,color);
    label(p,'BERTH   0'+(i+1),x+20,152,28,dim);
    label(p,status,x+20,231,57,color);
    const range = ship ? ship.position.distanceTo(f.position) : 0;
    label(p,'RANGE  '+(range/1000).toFixed(3)+' km',x+20,302,25,white,315);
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

export function bridgeDisplays(positions: Vector3[], flight: MarsFlight) {
  const screens = new Group();
  const meshes: InstancedMesh[] = [];
  const plot = display(768,768), nav = display(1200,400), drive = display(1200,400), bay = display(1200,400);
  const displays = [plot,nav,drive,bay];
  function mount(points: Vector3[], geometry: PlaneGeometry | CircleGeometry,
    instrument: typeof nav, horizontal = false) {
    const mesh = new InstancedMesh(geometry,instrument.material,points.length);
    points.forEach(({x,y,z},i) => {
      const transform = new Matrix4().makeRotationX(horizontal ? 0 : Math.PI/2);
      if (y<0) transform.premultiply(new Matrix4().makeRotationZ(Math.PI));
      mesh.setMatrixAt(i,transform.setPosition(x,y,z));
    });
    meshes.push(mesh);
    screens.add(mesh);
  }
  const pair = (y: number,z: number) => [-1,1].map(side => new Vector3(0,side*y,z));
  mount(pair(7.75,159.196),new CircleGeometry(1.69,96),plot,true);
  mount(pair(13.83,159.87),new PlaneGeometry(4.6,1.54),nav);
  mount(pair(13.83,163.22),new PlaneGeometry(4.6,1.54),drive);
  const glass = positions.map(({x,y,z}) => new Vector3(x,y-Math.sign(y)*.058,z));
  // The watch stations are wider than the 3:1 gallery screens. Extend
  // the dark margins with clamp-to-edge so the charts remain circular.
  [nav,drive].forEach((instrument,i) => {
    const face = new PlaneGeometry(3.13,.88);
    const uv = face.getAttribute('uv');
    const aspect = 3.13/(.88*3);
    for (let k=0; k<uv.count; k++) uv.setX(k,.5 + aspect*(uv.getX(k)-.5));
    mount(glass.filter((_,j) => j%2 === i),face,instrument);
  });
  const desks = positions.map(({x,y}) => new Vector3(x,y-Math.sign(y)*.45,159.045));
  mount(desks,new PlaneGeometry(1.47,.49),bay,true);

  // Share the four textures across all stations and cap uploads at instrument rate.
  let next = 0;
  function update() {
    const now = performance.now();
    if (now < next) return;
    next = now+400;
    chart(plot.pen,flight);
    navigation(nav.pen,flight,plot.pen.canvas);
    systems(drive.pen,flight);
    landing(bay.pen,flight);
    for (const {map} of displays) map.needsUpdate = true;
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
  return {screens,update,dispose};
}
