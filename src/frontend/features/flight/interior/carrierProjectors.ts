import {
  AdditiveBlending, BufferGeometry, Color, DoubleSide, Float32BufferAttribute,
  Group, LineBasicMaterial, LineSegments, Mesh, MeshBasicMaterial, PlaneGeometry,
} from 'three';
import layout from '../../../../../backend/shipyard/Martian/assault-carrier/layout.json' with { type: 'json' };
import type { MarsFlight } from '../marsFlight';
import type { DamageEvent } from '../../../../../backend/shipyard/Martian/assault-carrier/damage.mjs';
import { aftRoom } from '../../../../../backend/shipyard/Martian/assault-carrier/aftHull.mjs';
import { plot } from '../../../../../backend/shipyard/Martian/assault-carrier/engineering.mjs';
import { powerRoutes } from '../../../../../backend/shipyard/Martian/assault-carrier/powerFeeds.mjs';
import { hullScale } from '../../../../../backend/shipyard/Martian/assault-carrier/scale.mjs';
import { riserAft, tankLines } from '../../../../../backend/shipyard/Martian/assault-carrier/tankPlumbing.mjs';
import { bar, display, label } from './carrierInstruments';
import { reactorIntegrity } from './carrierManifold';

const cyan = new Color(0x52edff), blue = new Color(0x297db9), ice = new Color(0xd7faff);
const orange = new Color(0xff9243);
const tau = Math.PI * 2;
type Point = [number, number, number];
const drawing = ([x,y,z]: number[]): Point => [x/hullScale,y/hullScale,z/hullScale];

// Sweep radial sections in ship coordinates. Batch each entire schematic into
// a translucent skin and a single set of line segments, including its pipework.
function tracing() {
  const lines: number[] = [], ink: number[] = [], faces: number[] = [], tint: number[] = [];
  function segment(a: Point, b: Point, color: Color) {
    lines.push(...a,...b);
    for (let i=0; i<2; i++) ink.push(color.r,color.g,color.b);
  }
  function sweep(x: number, y: number, sections: [number,number][], color: Color, ribs = 0, steps = 32) {
    function point(index: number, angle: number): Point {
      const [r,z] = sections[index];
      return [x+r*Math.cos(angle),y+r*Math.sin(angle),z];
    }
    for (let i=0; i<steps; i++) {
      const u = i*tau/steps, v = (i+1)*tau/steps;
      for (let j=0; j<sections.length; j++) {
        const a = point(j,u), b = point(j,v);
        if (sections[j][0]) segment(a,b,color);
        if (!j) continue;
        const c = point(j-1,u), d = point(j-1,v);
        if (ribs && i%(steps/ribs) === 0) segment(a,c,color);
        faces.push(...a,...b,...c,...b,...d,...c);
        for (let k=0; k<6; k++) tint.push(color.r,color.g,color.b);
      }
    }
  }
  function mount(parent: Group, opacity = .12) {
    function geometry(points: number[], colors: number[]) {
      const g = new BufferGeometry();
      g.setAttribute('position',new Float32BufferAttribute(points,3));
      g.setAttribute('color',new Float32BufferAttribute(colors,3));
      return g;
    }
    const paint = {transparent:true, depthWrite:false, vertexColors:true, toneMapped:false};
    const skin = new Mesh(geometry(faces,tint),new MeshBasicMaterial({...paint, side:DoubleSide, opacity}));
    skin.material.forceSinglePass = true;
    const edges = new LineSegments(geometry(lines,ink),new LineBasicMaterial({...paint, opacity:.86}));
    edges.renderOrder = 1;
    parent.add(skin,edges);
    return {skin, edges};
  }
  return {segment, sweep, mount};
}

// Identical sections are contiguous in the two batches. Tint their existing
// vertex buffers only on a hit or repair, keeping each bank in two draws.
function healthTint(batch: ReturnType<ReturnType<typeof tracing>['mount']>, count: number, offline: Color, first = 0) {
  const colors = [batch.skin,batch.edges].map(part => {
    const buffer = part.geometry.attributes.color;
    return { buffer, original:buffer.array.slice() };
  });
  const previous = Array(count).fill(1);
  return (health: number[]) => {
    for (let i=0; i<count; i++) {
      const value = health[first+i];
      if (value === previous[i]) continue;
      previous[i] = value;
      for (const {buffer,original} of colors) {
        const size = buffer.count / count;
        for (let j=i*size; j<(i+1)*size; j++) {
          buffer.setXYZ(j,original[j*3]*value + offline.r*(1-value),
            original[j*3+1]*value + offline.g*(1-value),original[j*3+2]*value + offline.b*(1-value));
        }
        buffer.needsUpdate = true;
      }
    }
  };
}

function propulsion(model: Group) {
  // The same axial stations as the cutaway, with z = 0 at the nozzle lips.
  model.scale.setScalar(.019);
  const plant = tracing(), jets = tracing();
  const {nozzles, nozzleRadiusM: lip, driveCaseRadiusM: shell} = layout;
  for (const [x,y] of nozzles) {
    plant.sweep(x,y,[[lip,0],[6.2,3.4],[3.45,8],[1.92,12]],cyan,8);
    plant.sweep(x,y,[[7.7,.4],[shell,6],[shell,23],[6.8,30]],blue,8,8);
    plant.sweep(x,y,[[7.7,1],[7.7,4.5]],blue,12,24);
    plant.sweep(x,y,[[7.7,0]],ice);
    plant.sweep(x,y,[[shell,21],[shell,22]],cyan,0,8);
    // Taper the exhaust out of the display, leaving the nozzle lips visible.
    jets.sweep(x,y,[[0,11],[2,11],[3,8],[4,-3],[0,-7]],ice);
    jets.sweep(x,y,[[2.8,8],[1.6,-4],[0,-9]],cyan);
  }
  plant.mount(model);
  const {stations,majorRadius,tubeRadius,terminalRadius} = layout.reactors;
  const rings = tracing();
  stations.forEach((z,i) => {
    const color = i ? cyan : orange;
    const section = Array.from({length:9},(_,j): [number,number] => [
      majorRadius + tubeRadius*Math.cos(tau*j/8), z + tubeRadius*Math.sin(tau*j/8),
    ]);
    rings.sweep(0,0,section,color,8);
    for (const {source,target,points} of powerRoutes) {
      if (source !== 'reactor'+(i+1) || !target.startsWith('drive')) continue;
      const [x,y] = drawing(points[0]);
      const reach = (majorRadius+tubeRadius)/terminalRadius;
      let start: Point = [x*reach,y*reach,z];
      for (const point of points) {
        const end = drawing(point);
        rings.segment(start,end,color);
        start = end;
      }
    }
  });
  const tintRings = healthTint(rings.mount(model,.24),stations.length,new Color(0xff2310));
  const flame = jets.mount(model);
  const tint = healthTint(flame,nozzles.length,new Color(0));
  for (const part of [flame.skin,flame.edges]) part.material.blending = AdditiveBlending;
  return (load: number, drives?: number[], reactors?: number[]) => {
    if (drives) tint(drives);
    if (reactors) tintRings(reactors);
    flame.skin.visible = flame.edges.visible = load > 0;
    flame.skin.material.opacity = .13 + .32*load;
    flame.edges.material.opacity = .32 + .68*load;
  };
}

function tankage(model: Group) {
  model.scale.setScalar(.017);
  const hardware = tracing();
  const {tankAxes, tankAftM: aft, tankLengthM: h, nozzles, nacelleTank} = layout;
  // Scale each bank about its own aft face. A common origin would move
  // the shorter buffers through the hull as the charge fell.
  function bank(axes: number[][], z: number, r: number, length: number, first: number) {
    const inventory = tracing(), fill = new Group();
    fill.position.z = z;
    model.add(fill);
    for (const [x,y] of axes) {
      hardware.sweep(x,y,[[r,z],[r,z+length]],cyan,4);
      for (let i=1; i<4; i++) hardware.sweep(x,y,[[r,z+i*length/4]],blue);
      inventory.sweep(x,y,[[0,0],[r-.3,0],[r-.3,length],[0,length]],cyan);
    }
    const tint = healthTint(inventory.mount(fill,.28),axes.length,new Color(0xff3515),first);
    return (fraction: number, tanks?: number[]) => {
      if (tanks) tint(tanks);
      fill.visible = fraction > 0;
      fill.scale.z = fraction;
    };
  }
  const main = bank(tankAxes,aft,layout.tankRadiusM,h,0);
  const buffers = bank(nozzles,nacelleTank.aftM,nacelleTank.radiusM,nacelleTank.lengthM,tankAxes.length);
  // Follow the actual lid pickups, return risers and offset bridges to
  // D20. The transverse runs stay at the headers as the tanks move aft.
  for (const {kind,points,out,socket,bore} of tankLines) {
    const line = points.map(drawing);
    const [x,y,z] = line[0];
    const color = kind === 'discharge' ? cyan : kind === 'suction' ? ice : orange;
    if (out) {
      hardware.sweep(x,y,[[.65,riserAft],[.65,z]],color,2,8);
    } else if (kind === 'suction') {
      hardware.sweep(x,y,[[.8,aft],[.8,z]],ice);
    }
    // The reducer dimensions are in metres, unlike the main risers.
    hardware.sweep(x,y,[[socket/hullScale,z],[(bore+.06)/hullScale,z+.5/hullScale]],ice,4,8);
    for (let i=1; i<line.length; i++) hardware.segment(line[i-1],line[i],color);
  }
  // The four mains now surround the cross-shaped pressure decks.
  for (const deck of layout.aftDecks) {
    const z = deck.z+layout.deckOffsetM;
    aftRoom.forEach(({x,y},i) => {
      const next = aftRoom[(i+1)%aftRoom.length];
      hardware.segment(drawing([x,y,z]),drawing([next.x,next.y,z]),blue);
    });
  }
  for (const [x,y] of nozzles) {
    const pump = nacelleTank.aftM-1.24, inlet = nacelleTank.aftM+nacelleTank.lengthM+1.66;
    const reach = 1 + 4.6/Math.hypot(x,y);
    hardware.sweep(x,y,[[1.08,pump-.57],[1.08,pump+.57]],orange,4,8);
    hardware.sweep(x,y,[[.32,pump],[.32,inlet]],ice,2,8);
    for (const z of [pump,inlet]) hardware.segment([x,y,z],[x*reach,y*reach,z],ice);
    hardware.segment([x*reach,y*reach,pump],[x*reach,y*reach,inlet],cyan);
  }
  // Center the full plumbing envelope, including the fixed D20 headers.
  const {edges} = hardware.mount(model);
  edges.geometry.computeBoundingBox();
  const {min,max} = edges.geometry.boundingBox!;
  function level(fraction: number, tanks?: number[]) {
    main(fraction,tanks);
    buffers(fraction,tanks);
  }
  return {level, center:(min.z+max.z)/2};
}

function projector(screens: Group, x: number, heading: string) {
  const base = new Group(), model = new Group();
  base.position.set(x,plot.y,86.94);
  base.rotation.z = Math.atan2(-x,plot.y-plot.entry);
  screens.add(base);
  base.add(model);
  const field = tracing();
  for (const radius of [.22,.48,.78]) field.sweep(0,0,[[radius,0]],blue,0,64);
  for (let i=0; i<96; i++) {
    const u = tau*i/96, a = Math.cos(u), b = Math.sin(u);
    const r = i%8 ? .815 : .86;
    field.segment([.79*a,.79*b,0],[r*a,r*b,0],i%8 ? blue : orange);
  }
  field.sweep(0,0,[[.12,0],[.56,.52]],blue,8,48);
  field.sweep(0,0,[[.035,0],[.16,.52]],cyan,0,32);
  const beam = field.mount(base,.07);
  beam.edges.material.opacity = .36;
  // Let the shafts dissolve into the projected parts instead of hard caps.
  for (const part of [beam.skin,beam.edges]) {
    part.material.blending = AdditiveBlending;
    const {position,color} = part.geometry.attributes;
    const rgba: number[] = [];
    for (let i=0; i<position.count; i++) {
      rgba.push(color.getX(i),color.getY(i),color.getZ(i),1-position.getZ(i)/.52);
    }
    part.geometry.setAttribute('color',new Float32BufferAttribute(rgba,4));
  }

  const sweep = tracing(), scan = new Group();
  sweep.sweep(0,0,[[.68,0],[.69,.004]],cyan,0,80);
  for (let i=0; i<24; i++) {
    const u = tau*i/24, a = Math.cos(u), b = Math.sin(u);
    sweep.segment([.7*a,.7*b,0],[.73*a,.73*b,0],ice);
  }
  const pulse = sweep.mount(scan,.14);
  pulse.edges.material.opacity = .28;
  scan.rotation.x = -.18;
  base.add(scan);

  const {pen,map,material} = display(576,126);
  material.transparent = true;
  material.depthWrite = false;
  const legend = new Mesh(new PlaneGeometry(1.21,.265),material);
  legend.position.set(0,-.72,.14);
  legend.rotation.x = 1.32;
  legend.renderOrder = 2;
  base.add(legend);
  let last = '';
  function readout(value: string, fraction: number, detail: string, alert: boolean) {
    const steps = Math.round(40*fraction);
    const key = value+detail+steps+alert;
    if (last === key) return;
    last = key;
    const signal = alert ? '#ff613e' : '#ffb063';
    pen.clearRect(0,0,576,126);
    bar(pen,0,0,576,126,'#031523f2');
    bar(pen,0,0,9,126,signal);
    for (let i=0; i<40; i++) bar(pen,26+i*6,82,4,22,i<steps ? signal : '#294154');
    pen.textAlign = 'right';
    label(pen,detail,555,105,30,signal,271);
    pen.textAlign = 'left';
    label(pen,heading,26,58,43,'#77ecff');
    pen.textAlign = 'right';
    label(pen,value,555,58,46,'#f1fcff',290);
    pen.textAlign = 'left';
    map.needsUpdate = true;
  }
  return {model,readout,scan};
}

export function engineeringProjectors(flight: MarsFlight) {
  const screens = new Group();
  const drive = projector(screens,-plot.x,'THRUST');
  const tanks = projector(screens,plot.x,'CO₂ LEVEL');
  const burn = propulsion(drive.model), {level,center} = tankage(tanks.model);
  // Tilt toward the watch stations and center the two different axial ranges.
  function pose(model: Group, tilt: number, angle: number, center: number) {
    model.rotation.set(tilt,0,angle);
    model.position.set(0,0,-center*model.scale.z).applyQuaternion(model.quaternion);
    model.position.z += .74;
  }
  let drives: number[] | undefined, vessels: number[] | undefined, reactors: number[] | undefined;
  let previousHit: DamageEvent | undefined;
  function update() {
    const damage = flight.damage;
    const hit = damage?.history.at(-1);
    if (hit !== previousHit) {
      previousHit = hit;
      drives = damage?.drives;
      reactors = reactorIntegrity(flight);
      vessels = flight.vehicle.tanks.map((_,i) =>
        damage?.compartments.find(c => c.id === 'tank'+(i+1))?.health ?? 1);
    }
    const thrust = flight.nozzleThrust, fraction = flight.propellant / flight.vehicle.propellantKg;
    pose(drive.model,-1.06,.38+flight.elapsed*.12,20);
    pose(tanks.model,-.92,.45-flight.elapsed*.1,center);
    drive.scan.position.z = .74 + .55*Math.sin(flight.elapsed*.83);
    tanks.scan.position.z = .74 - .55*Math.sin(flight.elapsed*.83);
    const load = thrust/flight.vehicle.thrustN;
    burn(load,drives,reactors);
    level(fraction,vessels);
    const available = damage && hit ? damage.thrust : 1, leak = flight.leakKgS;
    drive.readout((thrust/1e6).toFixed(2)+' MN',load,
      !available ? 'OFFLINE' : available < 1 ? 'CAP '+(100*available).toFixed(1)+'%' : thrust ? 'BURN' : 'COAST',available < 1);
    tanks.readout((fraction*100).toFixed(2)+'%',fraction,
      leak ? 'LOSS '+leak.toFixed(1)+' kg/s' : (flight.propellant/1000).toFixed(1)+' t',leak > 0);
  }
  function dispose() {
    screens.traverse(part => {
      if (part instanceof Mesh || part instanceof LineSegments) {
        part.geometry.dispose();
        part.material.map?.dispose();
        part.material.dispose();
      }
    });
  }
  update();
  return {screens,update,dispose};
}
