import {
  CanvasTexture, Group, InstancedMesh, Matrix4, MeshBasicMaterial,
  PlaneGeometry, SRGBColorSpace, type Vector3,
} from 'three';
import { capsuleScreens } from '../../../../../backend/shipyard/Martian/assault-carrier/capsuleConsoles.mjs';
import { supportScreens } from '../../../../../backend/shipyard/Martian/assault-carrier/commandSupport.mjs';
import { commandDeck } from '../../../../../backend/shipyard/Martian/assault-carrier/deckTour.mjs';
import { flightOrigin } from '../../../../../backend/shipyard/Martian/assault-carrier/operations.mjs';
import type { MarsFlight } from '../marsFlight';
import { missionTime } from '../missionTime';
import { amber, bar, dark, dim, distance, ice, label, line, mint, red, type Pen } from './glassPrimitives';
import { driveStrip, station } from './stationGlass';
import { pilotGlass } from './pilotGlass';
import { navigationGlass, orbitalPlot } from './navigationGlass';
import { directorGlass } from './directorGlass';
import { commandTable, driveControl, landing, navigation, steeringBanks } from './watchGlass';

export { bar, label, ring } from './glassPrimitives';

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

export function instrumentMounts() {
  const screens = new Group();
  const meshes: InstancedMesh<PlaneGeometry,MeshBasicMaterial>[] = [];
  // Match texture pitch to the physical glass. A degree ring must stay
  // circular on both the wide flight consoles and the smaller watch units.
  function mount(points: Glass[], width: number, height: number, pixelsHigh: number) {
    const {pen,material} = display(Math.round(pixelsHigh*width/height),pixelsHigh);
    const mesh = new InstancedMesh(new PlaneGeometry(width,height),material,points.length);
    points.forEach(({x,y,z,tilt,yaw},i) => {
      const transform = new Matrix4().makeRotationX(tilt ?? Math.PI/2);
      if (yaw) transform.premultiply(new Matrix4().makeRotationZ(yaw));
      mesh.setMatrixAt(i,transform.setPosition(x,y,z));
    });
    meshes.push(mesh);
    screens.add(mesh);
    return pen;
  }
  function upload() {
    for (const mesh of meshes) mesh.material.map!.needsUpdate = true;
  }
  function dispose() {
    for (const mesh of meshes) {
      mesh.dispose();
      mesh.geometry.dispose();
      mesh.material.dispose();
      mesh.material.map!.dispose();
    }
  }
  return {screens,mount,upload,dispose};
}

function chartCanvas() {
  const plot = document.createElement('canvas');
  plot.width = plot.height = 768;
  return plot.getContext('2d')!;
}

function flightStations(pilot: Pen, nav: Pen, f: MarsFlight, plot: HTMLCanvasElement, orbit: ReturnType<typeof orbitalPlot>) {
  station(pilot,f,'PILOT','ATTITUDE',ice,() => pilotGlass(pilot,f));
  station(nav,f,'NAVIGATOR','ORBITAL NAVIGATION',amber,() => navigationGlass(nav,f,plot,orbit));
}

// The annex watches the three decks served by its local reserves. Pressures
// come from the damage model. Radio delay is geometric light time only.
function supportStations(comms: Pen, response: Pen, f: MarsFlight) {
  function table(p: Pen, title: string, columns: string[]) {
    const { width, height } = p.canvas;
    bar(p,0,0,width,height,dark);
    bar(p,0,0,width,61,'#0e222e');
    bar(p,0,0,10,61,ice);
    label(p,'D09  /  '+title,28,42,30,ice);
    label(p,'MET  '+missionTime(f.elapsed),width-298,41,25,dim,270);
    columns.forEach((text,i) => label(p,text,28+308*i,105,23,dim));
    return (i: number, name: string, first: string, second: string, color = mint) => {
      const y = 163+i*68;
      line(p,28,y-42,width-28,y-42);
      label(p,name,28,y,30,undefined,285);
      label(p,first,336,y,32,color,284);
      label(p,second,644,y,32,color,275);
    };
  }
  const radio = table(comms,'COMMS  /  SCIROCCO',['CONTACT','RANGE','ONE-WAY DELAY']);
  function signal(i: number, name: string, range: number) {
    const seconds = range / 299_792_458;
    const delay = seconds >= 1 ? seconds.toFixed(2)+' s' : (seconds*1000).toFixed(3)+' ms';
    radio(i,name,distance(range),delay,ice);
  }
  signal(0,'MARS SURFACE',Math.max(0,f.altitude));
  f.dropships.forEach((craft,i) => {
    const name = 'CHARIOT 0'+(i+1);
    if (craft && !craft.impact) signal(i+1,name,craft.position.distanceTo(f.position));
    else if (craft?.impact || f.dropDamage(i) === 'destroyed') radio(i+1,name,'LOST','—',red);
    else radio(i+1,name,'IN BAY','—',dim);
  });

  const status = table(response,'DAMAGE CONTROL',['ZONE','INTEGRITY','PRESSURE']);
  const percent = (value?: number | null) => value == null ? '—' : (100*value).toFixed(1)+'%';
  const damage = f.damage;
  ['D08','D09','D10'].forEach((id,i) => {
    const room = damage?.compartments.find(c => c.id === id);
    status(i,id,percent(room?.health),percent(room?.pressure),room && room.health < 1 ? red : mint);
  });
  status(3,'SHIP',percent(damage?.hull),percent(damage?.pressure),damage && damage.hull < 1 ? amber : ice);
}

export function bridgeDisplays(flight: MarsFlight) {
  const {screens,mount,upload,dispose} = instrumentMounts();
  screens.position.z = commandDeck.z;

  function glass(role: string, pixelsHigh = 400) {
    const faces = capsuleScreens.filter(face => role === 'touch'
      ? face.kind === 'touch' : face.kind !== 'touch' && face.role === role);
    return mount(faces,faces[0].width,faces[0].height,pixelsHigh);
  }
  const table = glass('plot',672), strip = glass('touch');
  const ops = glass('ops'), drive = glass('drive'), bay = glass('bay'), jets = glass('systems');
  const helm = glass('helm',600), nav = glass('nav',600);
  const [comms,response] = supportScreens.map(face => mount([face],face.width,face.height,400));
  const plot = chartCanvas();
  let next = 0;
  function update() {
    const now = performance.now();
    if (now < next) return;
    next = now+400;
    const marsOrbit = orbitalPlot(plot,flight,'command');
    commandTable(table,flight,plot.canvas);
    navigation(ops,flight,plot.canvas,'command');
    driveControl(drive,flight);
    steeringBanks(jets,flight);
    landing(bay,flight);
    supportStations(comms,response,flight);
    driveStrip(strip,flight);
    // Command keeps Mars as its reference. A selected target has its own relative trail.
    const orbit = flight.pilot ? orbitalPlot(plot,flight,'flight') : marsOrbit;
    flightStations(helm,nav,flight,plot.canvas,orbit);
    upload();
  }
  return {screens,update,dispose};
}

export function flightDeckDisplays(positions: Vector3[], flight: MarsFlight) {
  const {screens,mount,upload,dispose} = instrumentMounts();
  const [pilot,nav,director] = positions.map(({x,y,z}) =>
    mount([{x,y:y-.058,z}],3.13,.88,600));
  const desks = positions.map(({x,y,z}) => ({x,y:y-.45,z:z-.565,tilt:0}));
  const strip = mount(desks,1.47,.49,400);
  const {x,y,z} = flightOrigin;
  const wall = mount([{x,y:y+13.25,z:z+3.65}],7.5,2.5,400);

  const plot = chartCanvas();
  let next = 0;
  function update() {
    const now = performance.now();
    if (now < next) return;
    next = now+300;
    const orbit = orbitalPlot(plot,flight,'flight');
    flightStations(pilot,nav,flight,plot.canvas,orbit);
    station(director,flight,'FLIGHT DIRECTOR','GUIDANCE',mint,() => directorGlass(director,flight));
    driveStrip(strip,flight);
    navigation(wall,flight,plot.canvas,'flight');
    upload();
  }
  return {screens,update,dispose};
}
