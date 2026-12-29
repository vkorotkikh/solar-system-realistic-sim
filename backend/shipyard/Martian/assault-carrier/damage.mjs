import { Vector3 } from 'three';
import { componentPresets } from './damageAim.mjs';
import { bindDamageParts, isPartDisabled } from './damageParts.mjs';
import { carrierDecks, commandDeck } from './deckTour.mjs';
import layout from './layout.json' with { type: 'json' };
import { hullScale as scale } from './scale.mjs';
import { angle, chine, flankPoint, keel, rake, shoulder } from './section.mjs';
import { bevelCentre, foreJet } from './jetLayout.mjs';

export { isPartDisabled };

// All drill coordinates are in metres from the stern, even in the flight scene.
// The drawing uses its own scale for the exterior and for the machinery.
const tankMid = (layout.tankAftM + layout.tankLengthM / 2) * scale;
const bridgeMid = commandDeck.stationM + commandDeck.height / 2;
export const damagePresets = [
  { name:'Drive 1', origin:[62,70,19], direction:[-.54,-1,.18] },
  { name:'CO₂ tanks', origin:[80,8*scale,tankMid], direction:[-1,0,0] },
  { name:'Bridge / CIC', origin:[80,12,bridgeMid-20], direction:[-1,-.15,.25] },
  // Offset from the centreline so the path crosses slabs clear of the lift.
  { name:'Axial', origin:[4,0,-60], direction:[0,0,1] },
  { name:'Crew quarters', origin:[14,70,layout.deckOffsetM+layout.crewDecks[1]-5], direction:[0,-1,.1] },
  ...componentPresets,
];

const epsilon = 1e-7;
const unit = value => Math.max(0, Math.min(1,value));
const at = (point, direction, along) => point.clone().addScaledVector(direction,along);

function traceMeshes(exterior, origin, direction) {
  const hits = exterior.trace(origin,direction);
  // Open boarding sleeves and missing plates expose the pressure shell.
  // Its lining is absent from the flight mesh, even when both sides are open.
  const inner = pressureShell.clip(origin,direction);
  if (!hits.length) return inner && inner.near >= 0 ? inner : null;
  const first = hits[0], last = hits.at(-1);
  const hit = {
    near:first.distance, far:last.distance,
    entryNormal:first.normal.dot(direction) > 0 ? first.normal.clone().negate() : first.normal,
    exitNormal:last.normal.dot(direction) < 0 ? last.normal.clone().negate() : last.normal,
  };
  if (inner && inner.near >= 0 && inner.near < hit.near) {
    hit.near = inner.near;
    hit.entryNormal = inner.entryNormal;
  }
  if (inner && inner.far > hit.far) {
    hit.far = inner.far;
    hit.exitNormal = inner.exitNormal;
  }
  if (hit.near === first.distance) hit.entryPart = first.part;
  if (hit.far === last.distance) hit.exitPart = last.part;
  // A solid has many faces and paint batches. Charge it only once per shot.
  const seen = new Set();
  hit.contacts = [];
  for (const {part,distance,normal} of hits) {
    if (!part || seen.has(part)) continue;
    seen.add(part);
    hit.contacts.push({ part, distance:distance-hit.near, normal });
  }
  return hit;
}

// Clip against the inward half-spaces of a convex cross-section. Distances
// along the ray give the order of bulkheads and the track length inside each.
function prism(points, aft, bow, slope = 0) {
  const edges = points.map(([x,y],i) => {
    const [u,v] = points[(i+1) % points.length];
    const normal = new Vector3(v-y,x-u,0).normalize();
    return { normal, limit:normal.x*x + normal.y*y };
  });
  const planes = [...edges, { normal:new Vector3(0,0,-1), limit:-aft },
    { normal:new Vector3(0,-slope,1), limit:bow }];
  function clip(origin, direction) {
    let near = -Infinity, far = Infinity, entryNormal, exitNormal;
    for (const {normal,limit} of planes) {
      const gap = limit - normal.dot(origin), rate = normal.dot(direction);
      if (Math.abs(rate) < epsilon) {
        if (gap < 0) return null;
      } else if (rate < 0 && gap/rate > near) {
        near = gap/rate;
        entryNormal = normal;
      } else if (rate > 0 && gap/rate < far) {
        far = gap/rate;
        exitNormal = normal;
      }
      if (far <= near || far < 0) return null;
    }
    return { near, far, entryNormal, exitNormal };
  }
  // Blast reaches the nearest point of each compartment, even if its centre
  // is outside the radius. All compartment end caps are perpendicular to Z.
  function closest(p) {
    const z = Math.max(aft,Math.min(bow,p.z));
    if (edges.every(({normal,limit}) => normal.dot(p) <= limit)) return new Vector3(p.x,p.y,z);
    let nearest, best = Infinity;
    for (const [i,[x,y]] of points.entries()) {
      const [u,v] = points[(i+1) % points.length];
      const dx = u-x, dy = v-y;
      const t = unit(((p.x-x)*dx + (p.y-y)*dy)/(dx*dx+dy*dy));
      const q = new Vector3(x+t*dx,y+t*dy,z);
      const d = p.distanceToSquared(q);
      if (d < best) { best = d; nearest = q; }
    }
    return nearest;
  }
  return { clip, closest };
}

function cylinder(x,y,radius,aft,bow) {
  const ring = Array.from({length:32}, (_,i) => {
    const a = i*Math.PI/16;
    return [(x+radius*Math.cos(a))*scale,(y+radius*Math.sin(a))*scale];
  });
  return prism(ring,aft*scale,bow*scale);
}

// The pressure shell matches the six facets of interior.mjs. The deck
// directory already includes the independent offset from the aft datum.
const knuckle = 14.57 - (19.68-16.2)/Math.tan(angle);
const cabin = [[-19.68,-14.57],[19.68,-14.57],[19.68,knuckle],
  [16.2,14.57],[-16.2,14.57],[-19.68,knuckle]];
const pressureShell = prism(cabin,carrierDecks.at(-1).stationM,carrierDecks[0].stationM+carrierDecks[0].height);
const drives = layout.nozzles.map(([x,y],i) => ({
  id:'drive'+(i+1), name:'Drive '+(i+1), shape:cylinder(x,y,layout.driveCaseRadiusM,0,44),
}));
const tanks = layout.tankAxes.map(([x,y],i) => ({
  id:'tank'+(i+1), name:'CO₂ tank '+(i+1),
  shape:cylinder(x,y,layout.tankRadiusM,layout.tankAftM,layout.tankAftM+layout.tankLengthM),
}));
const sides = [-1,1];
const steering = sides.flatMap(side => {
  const upper = flankPoint(side,foreJet.upperT);
  const lower = [side*bevelCentre[0],bevelCentre[1]];
  return [upper,lower].map(([x,y],i) => ({
    id:'rcs'+(side < 0 ? 'P' : 'S')+(i+1),
    name:(side < 0 ? 'Port' : 'Starboard')+(i ? ' lower jets' : ' upper jets'),
    shape:cylinder(x,y,2,foreJet.stations[0]-1,foreJet.stations.at(-1)+1),
  }));
});
const sensors = sides.map(side => ({
  id:side < 0 ? 'sensorP' : 'sensorS', name:side < 0 ? 'Port sensors' : 'Starboard sensors',
  shape:cylinder(...flankPoint(side,19,1.4),3,171,181),
}));
const rack = (x,y1,y2) => [[-x,y1],[x,y1],[x,y2],[-x,y2]].map(([x,y]) => [x*scale,y*scale]);
const sections = [
  ...drives, ...tanks, ...steering, ...sensors,
  { id:'reactor', name:'Fusion reactor', shape:cylinder(0,0,7.6,14.5,45.5) },
  { id:'trunk', name:'Power trunk', shape:cylinder(0,0,5.1,layout.tankAftM-1.75,layout.tankAftM+layout.tankLengthM) },
  { id:'dorsal', name:'Dorsal truss and cables', shape:prism(rack(6,17.8,29.6),60*scale,180*scale) },
  { id:'magazine', name:'Bow magazine', shape:prism(rack(16,-9,4.8),154*scale,177*scale) },
  { id:'tubes', name:'Forward launch tubes', shape:prism(rack(16,6,14.7),153*scale,181*scale) },
  ...carrierDecks.map(({id,name,stationM,height}) => ({
    id, name, shape:prism(cabin,stationM,stationM+height), pressurized:true,
  })),
];

// Before the GLB is bound, use the drawing's raked hull and drive cluster.
const flank = [[-keel.x,keel.y],[keel.x,keel.y],[chine.x,chine.y],
  [shoulder.x,shoulder.y],[-shoulder.x,shoulder.y],[-chine.x,chine.y]];
const envelope = [
  prism(flank.map(([x,y]) => [x*scale,y*scale]),51*scale,rake(0)*scale,rake(1)-rake(0)),
  cylinder(0,0,9,2,53), ...drives.map(d => d.shape),
];

function traceEnvelope(origin, direction) {
  const spans = envelope.map(shape => shape.clip(origin,direction)).filter(Boolean);
  if (!spans.length) return null;
  const first = spans.sort((a,b) => a.near-b.near)[0];
  const last = spans.sort((a,b) => b.far-a.far)[0];
  return { near:Math.max(first.near,0), far:last.far,
    entryNormal:first.entryNormal, exitNormal:last.exitNormal };
}

// The drill budgets below are fictional fractions, not weapon data. A rail
// trace spends energy on the outer plate, transit, and each crossed bulkhead.
// Stop the track inside the last compartment if its budget runs out.
function penetrate(event, entry, direction, span, apply, strike, contacts = []) {
  const crossings = [];
  for (const {id,shape} of sections) {
    const cut = shape.clip(entry,direction);
    if (!cut) continue;
    const start = Math.max(0,cut.near), end = Math.min(span,cut.far);
    if (end-start > epsilon) crossings.push({ id, start, end });
  }
  crossings.sort((a,b) => a.start-b.start);
  let energy = event.energy, distance = 0, cursor = 0;
  function travel(to,cost) {
    const length = Math.min(Math.max(0,to-distance),energy/cost);
    energy = unit(energy-length*cost);
    distance += length;
  }
  function advance(to,cost) {
    const before = distance;
    // Integrate equipment contacts into the same path as the compartments.
    // A stopped round cannot reach the next plate, even on a through ray.
    while (energy && cursor < contacts.length && contacts[cursor].distance <= to+epsilon) {
      const contact = contacts[cursor++];
      travel(contact.distance,cost);
      if (!energy || distance < contact.distance-epsilon) break;
      const incidence = Math.abs(direction.dot(contact.normal));
      strike(contact.part,at(entry,direction,distance),energy*(.35+.09*incidence));
      // Entry and exit already pay the outer skin cost below.
      if (distance > epsilon && distance < span-epsilon) energy = unit(energy-.025);
    }
    travel(to,cost);
    return distance-before;
  }
  advance(0,.0013);
  energy = unit(energy-.045);
  for (const {id,start,end} of crossings) {
    if (end <= distance+epsilon) continue;
    advance(start,.0013);
    energy = unit(energy-.005);
    if (!energy) break;
    const incident = energy;
    const length = advance(end,.0033);
    apply(id,at(entry,direction,distance-length/2),incident*(.32+.46*(1-Math.exp(-length/9))));
  }
  advance(span,.0013);
  event.end = at(entry,direction,distance).toArray();
  if (distance >= span-epsilon && energy > .045 && span > epsilon) {
    event.exit = event.end;
    event.remainingEnergy = energy-.045;
  }
}

function detonate(event, entry, direction, span, apply, strike, exterior, direct) {
  const center = at(entry,direction,Math.min(6*event.energy,span/2));
  event.end = center.toArray();
  if (direct) strike(direct,entry,.64*event.energy);
  if (exterior) {
    for (const {part,point,distance} of exterior.nearby(center,event.radius)) {
      if (part !== direct) strike(part,point,.52*event.energy*(1-distance/event.radius)**2);
    }
  }
  const nearby = sections.map(({id,shape}) => {
    const point = shape.closest(center);
    return { id, point, distance:center.distanceTo(point) };
  }).filter(hit => hit.distance < event.radius);
  for (const {id,point,distance} of nearby.sort((a,b) => a.distance-b.distance)) {
    apply(id,point,.88*event.energy*(1-distance/event.radius)**2);
  }
}

const validPoint = point => Array.isArray(point) && point.length === 3 &&
  Number.isFinite(point[0]) && Number.isFinite(point[1]) && Number.isFinite(point[2]);

export function createDamage(ship) {
  const history = [];
  const compartments = sections.map(({id,name,pressurized}) =>
    ({id,name,health:1,pressure:pressurized ? 1 : null}));
  const byId = new Map(compartments.map(section => [section.id,section]));
  const decks = compartments.filter(c => c.pressure !== null);
  const health = ({id}) => byId.get(id).health;
  const mean = parts => parts.reduce((sum,c) => sum+health(c),0)/parts.length;
  const integrity = new Map(), launched = new Set(), resetListeners = new Set();
  const boats = layout.dropshipStations.map((_,i) => 'dropship'+(i+1));
  let model, exterior, parts = [], nextId = 1, hull = 1, pressure = 1;

  function setHull(root) {
    if (root === model) return;
    // Release temporary cut buffers before this mesh can be rebound. Health
    // and history belong to the simulation, so they survive the handoff.
    if (model) for (const listener of resetListeners) listener('unbind');
    model = root;
    exterior = root ? bindDamageParts(root,integrity,launched) : null;
    parts = exterior?.parts ?? [];
  }
  function setLaunched(index,value) {
    if (!Number.isInteger(index) || !boats[index]) return;
    if (value) launched.add(boats[index]);
    else launched.delete(boats[index]);
  }
  function dropHealth(index) {
    return Number.isInteger(index) && boats[index] ? integrity.get(boats[index])?.health ?? 1 : 0;
  }
  function canLaunch(index) {
    return !isPartDisabled(dropHealth(index)) && !launched.has(boats[index]);
  }
  setHull(ship);

  function impact(shot) {
    const { kind, origin, direction, energy = 1 } = shot ?? {};
    if (!['rail','blast'].includes(kind) || !validPoint(origin) || !validPoint(direction) ||
        !Number.isFinite(energy) || energy <= 0 || energy > 1) return null;
    const from = new Vector3(...origin), axis = new Vector3(...direction);
    const length = axis.length();
    if (length < epsilon || !Number.isFinite(length)) return null;
    axis.divideScalar(length);
    const hit = exterior ? traceMeshes(exterior,from,axis) : traceEnvelope(from,axis);
    if (!hit) return null;
    const entry = at(from,axis,hit.near), span = hit.far-hit.near;
    const blast = kind === 'blast';
    const event = {
      id:nextId++, kind, energy, remainingEnergy:0, direction:axis.toArray(),
      entry:entry.toArray(), entryNormal:hit.entryNormal.clone().normalize().toArray(),
      end:null, exit:null, exitNormal:null, affected:[], parts:[],
      radius:(blast ? 29 : .86)*Math.sqrt(energy),
      breachRadius:(blast ? 3.6 : .86)*Math.sqrt(energy),
    };
    function apply(id, point, amount) {
      const c = byId.get(id), loss = Math.min(c.health,amount);
      c.health -= loss;
      event.affected.push({ id, name:c.name, point:point.toArray(), loss });
    }
    function strike(part,point,amount) {
      const {id,name,kind} = part;
      const loss = Math.min(part.health,amount);
      if (!loss) return;
      const contact = point.toArray();
      integrity.set(id,{ health:part.health-loss, lastHit:{point:contact, direction:event.direction} });
      event.parts.push({ id, name, kind, point:contact, loss, health:part.health });
    }
    if (hit.entryPart) event.entryPartId = hit.entryPart.id;
    if (blast) detonate(event,entry,axis,span,apply,strike,exterior,hit.entryPart);
    else penetrate(event,entry,axis,span,apply,strike,hit.contacts);
    if (event.exit) {
      event.exitNormal = hit.exitNormal.clone().normalize().toArray();
      if (hit.exitPart) event.exitPartId = hit.exitPart.id;
    }
    // Isolated strikes on an outboard turret or a docked Chariot do not
    // penetrate the pressure hull or reduce main drive output.
    const equipmentOnly = !event.affected.length && event.parts.length &&
      event.parts.every(part => part.kind === 'dropship' || part.kind === 'railgun');
    if (!equipmentOnly) hull = unit(hull-(blast ? .13*energy : .045*energy+.15*(energy-event.remainingEnergy)));
    history.push(event);
    if (history.length > 16) history.shift();
    return event;
  }

  // Isolated pressure doors limit blowdown to breached decks. Integrating
  // analytically keeps a long time-warp step equivalent to many short steps.
  function step(seconds) {
    if (!Number.isFinite(seconds) || seconds <= 0 || !history.length) return;
    let sum = 0;
    for (const deck of decks) {
      deck.pressure *= Math.exp(-.24*(1-deck.health)*seconds);
      sum += deck.pressure;
    }
    pressure = sum/decks.length;
  }
  function onReset(listener) {
    resetListeners.add(listener);
    return () => resetListeners.delete(listener);
  }
  function reset() {
    integrity.clear();
    nextId = 1;
    hull = pressure = 1;
    history.length = 0;
    for (const c of compartments) c.health = 1;
    for (const deck of decks) deck.pressure = 1;
    // Restore the raycastable geometry before a second input can arrive,
    // including when repair and refire occur in the same paused frame.
    for (const listener of resetListeners) listener('repair');
  }
  return {
    setHull, impact, step, reset, onReset, history, compartments, setLaunched, dropHealth, canLaunch,
    get parts() { return parts; },
    get hull() { return hull; },
    get pressure() { return pressure; },
    get drives() { return drives.map(health); },
    get tankLeak() { return 1-mean(tanks); },
    get thrust() {
      return hull * mean(drives) * byId.get('reactor').health * byId.get('trunk').health;
    },
    get attitude() {
      const tracking = .5*byId.get('D01').health + .5*mean(sensors);
      return hull * (.25*mean(drives) + .25*mean(steering) + .25*health(commandDeck) + .25*tracking);
    },
  };
}
