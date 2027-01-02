import { Line3, Ray, Vector3 } from 'three';
import { union } from './aftDamage.mjs';
import { bay } from './boardingBay.mjs';
import { createIsolation, pressureDeck } from './compartments.mjs';
import { componentPresets } from './damageAim.mjs';
import { bindDamageParts, isPartDisabled } from './damageParts.mjs';
import { carrierDecks, commandDeck } from './deckTour.mjs';
import layout from './layout.json' with { type: 'json' };
import { powerRoutes } from './powerFeeds.mjs';
import { hullScale as scale } from './scale.mjs';
import { angle, chine, flankPoint, keel, rake, shoulder } from './section.mjs';
import { lightHoist } from './spine.mjs';
import { bevelCentre, foreJet } from './jetLayout.mjs';

export { isPartDisabled };

// All drill coordinates are in metres from the stern, even in the flight scene.
// The drawing uses its own scale for the exterior and for the machinery.
const tankMid = (layout.tankAftM + layout.tankLengthM / 2) * scale;
const bridgeMid = commandDeck.stationM + commandDeck.height / 2;
export const damagePresets = [
  { name:'Drive 1', origin:[62,70,19], direction:[-.54,-1,.18] },
  { name:'CO₂ tanks', origin:[80,layout.tankAxes[0][1]*scale,tankMid], direction:[-1,0,0] },
  { name:'Bridge / CIC', origin:[80,12,bridgeMid-20], direction:[-1,-.15,.25] },
  // The axial drill runs through the starboard half of the aft cross passage.
  { name:'Axial', origin:[4,0,-60], direction:[0,0,1] },
  { name:'Crew quarters', origin:[14,70,layout.deckOffsetM+layout.crewDecks[1]-5], direction:[0,-1,.1] },
  ...componentPresets,
];

const epsilon = 1e-7;
const compartmentLength = 9;
const unit = value => Math.max(0, Math.min(1,value));
const at = (point, direction, along) => point.clone().addScaledVector(direction,along);

function traceMeshes(exterior, origin, direction) {
  // Transverse rays can straddle a plate seam by a rounding error (95.4 m
  // versus station 72). Match the mesh's Float32 station only within that error.
  if (direction.z === 0) {
    const z = Math.fround(origin.z/scale)*scale;
    if (Math.abs(z-origin.z) <= Number.EPSILON*Math.abs(origin.z)) origin = origin.clone().setZ(z);
  }
  const hits = exterior.trace(origin,direction);
  // A torn plate can expose a ring before the first surviving hull triangle.
  // The flight mesh omits both the reactors and the pressure lining.
  const inner = internalSurfaces.clip(origin,direction);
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

// Find a single crossing bracketed by points on opposite sides of a wall.
function crossing(field,a,b) {
  const inside = field(a) < 0;
  for (let i=0; i<40; ++i) {
    const mid = (a+b)/2;
    if ((field(mid) < 0) === inside) a = mid;
    else b = mid;
  }
  return (a+b)/2;
}

function closestInTube(point,axis,radius) {
  const distance = axis.distanceTo(point);
  return distance <= radius ? point.clone() : axis.lerp(point,radius/distance);
}

// Each feed follows its rendered bends. A straight leg with round ends is
// convex, so its closest pass brackets both crossings, even along its axis.
function feedLeg(start,end,radius) {
  const line = new Line3(new Vector3(...start),new Vector3(...end));
  const span = line.distance()+2*radius;
  const center = p => line.closestPointToPoint(p,true,new Vector3());
  function clip(origin,direction) {
    const ray = new Ray(origin,direction), point = new Vector3();
    if (ray.distanceSqToSegment(line.start,line.end,point) >= radius**2) return null;
    const t = origin.distanceTo(point);
    const axis = new Vector3();
    const field = s => {
      ray.at(s,point);
      return point.distanceToSquared(line.closestPointToPoint(point,true,axis))-radius**2;
    };
    const near = crossing(field,t,t-span), far = crossing(field,t,t+span);
    const normal = s => {
      ray.at(s,point);
      return point.clone().sub(center(point)).normalize();
    };
    return { near, far, entryNormal:normal(near), exitNormal:normal(far) };
  }
  return {clip,closest:p => closestInTube(p,center(p),radius)};
}

// Intersect the actual torus. Measuring distance along the ray from the
// closest pass to the ring centre drops the cubic term from its quartic.
// Split at the turning points so a ray can cross both sides of the bore.
function reactorRing(z) {
  const major = layout.reactors.majorRadius*scale, tube = layout.reactors.tubeRadius*scale;
  const extent = major+tube;
  function clips(origin,direction) {
    const p = origin.clone();
    p.z -= z;
    const offset = -p.dot(direction);
    p.addScaledVector(direction,offset);
    if (p.lengthSq() >= extent**2 || offset < -extent) return [];
    const k = p.lengthSq()+major**2-tube**2;
    const a = 2*k-4*major**2*(direction.x**2+direction.y**2);
    const b = -8*major**2*(p.x*direction.x+p.y*direction.y);
    const c = k**2-4*major**2*(p.x**2+p.y**2);
    const field = t => (t*t+a)*t*t+b*t+c;
    const slope = t => (4*t*t+2*a)*t+b;
    // The slope is monotone between consecutive inflection points.
    const bound = extent+1, inflection = Math.sqrt(Math.max(0,-a/6));
    const limits = inflection ? [-bound,-inflection,inflection,bound] : [-bound,bound];
    const turns = [-bound];
    for (let i=1; i<limits.length; ++i) {
      const lo = limits[i-1], hi = limits[i];
      if (slope(lo)*slope(hi) < 0) turns.push(crossing(slope,lo,hi));
    }
    turns.push(bound);
    function normal(t) {
      const point = at(origin,direction,t);
      const centre = new Vector3(point.x,point.y,0).setLength(major).setZ(z);
      return point.sub(centre).normalize();
    }
    const cuts = [];
    let near, last = turns[0];
    for (const next of turns.slice(1)) {
      if (Math.abs(field(next)) < 1e-9) continue; // Tangency.
      if (field(last)*field(next) < 0) {
        const t = offset+crossing(field,last,next);
        if (field(next) < 0) near = t;
        else if (t > 0) cuts.push({near,far:t,entryNormal:normal(near),exitNormal:normal(t)});
      }
      last = next;
    }
    return cuts;
  }
  function closest(point) {
    const axis = new Vector3(point.x,point.y,0);
    if (!axis.lengthSq()) axis.x = 1;
    return closestInTube(point,axis.setLength(major).setZ(z),tube);
  }
  return {clips,closest};
}

// The pressure shell matches the six facets of interior.mjs. The deck
// directory already includes the independent offset from the aft datum.
const knuckle = 14.57 - (19.68-16.2)/Math.tan(angle);
const cabin = [[-19.68,-14.57],[19.68,-14.57],[19.68,knuckle],
  [16.2,14.57],[-16.2,14.57],[-19.68,knuckle]];
const deckSections = carrierDecks.map(deck => pressureDeck(deck,cabin,prism));
// Even with the armor gone, keep the tank corners and the gap above D21
// outside the pressure shell.
const pressureShell = union(deckSections.map(deck => deck.shape));
const drives = layout.nozzles.map(([x,y],i) => ({
  id:'drive'+(i+1), name:'Drive '+(i+1), shape:cylinder(x,y,layout.driveCaseRadiusM,0,44),
}));
const reactors = layout.reactors.stations.map((station,i) => ({
  id:'reactor'+(i+1), name:'Reactor '+(i+1), shape:reactorRing(station*scale),
  damageLength:2*layout.reactors.tubeRadius*scale,
}));
const internalSurfaces = union([pressureShell, ...reactors.map(r => r.shape)]);
const feedNames = {
  railgunP:'Port gun feed', railgunS:'Stbd gun feed', shipP:'Port bus', shipS:'Stbd bus',
};
for (const drive of drives) feedNames[drive.id] = drive.name+' feed';
const feeds = powerRoutes.map(({id,source,target,radius,points}) => ({
  id, name:'R'+source.slice(-1)+' · '+feedNames[target], damageLength:2*radius,
  shape:union(points.slice(1).map((end,i) => feedLeg(points[i],end,radius))),
}));
const supplies = new Map();
for (const route of powerRoutes) {
  if (!supplies.has(route.target)) supplies.set(route.target,[]);
  supplies.get(route.target).push(route);
}
// Match flight tank order. The common density, π and drawing scale cancel
// when weighting leaks by the volume of each cylinder.
const {tankRadiusM,tankAftM,tankLengthM,nacelleTank} = layout;
const tanks = [
  ...layout.tankAxes.map(([x,y],i) => ({
    id:'tank'+(i+1), name:'CO₂ tank T0'+(i+1), weight:tankRadiusM**2*tankLengthM,
    shape:cylinder(x,y,tankRadiusM,tankAftM,tankAftM+tankLengthM),
  })),
  ...layout.nozzles.map(([x,y],i) => ({
    id:'tank'+(layout.tankAxes.length+i+1), name:'CO₂ buffer N0'+(i+1),
    weight:nacelleTank.radiusM**2*nacelleTank.lengthM,
    shape:cylinder(x,y,nacelleTank.radiusM,nacelleTank.aftM,nacelleTank.aftM+nacelleTank.lengthM),
  })),
];
const tankWeight = tanks.reduce((sum,tank) => sum+tank.weight,0);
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
function rack(x,y1,y2,aft,bow,units = scale) {
  const corners = [[-x,y1],[x,y1],[x,y2],[-x,y2]];
  return prism(corners.map(([u,v]) => [u*units,v*units]),aft*units,bow*units);
}
const dorsal = rack(6,18.5,29.6,60,180);
const hoist = rack(lightHoist.halfWidth,14.8,24.5,lightHoist.aft,lightHoist.fore);
const {main,light} = layout.launchers;
const trainerAft = layout.deckOffsetM+bay.station;
const sections = [
  ...drives, ...tanks, ...steering, ...sensors, ...reactors, ...feeds,
  { id:'dorsal', name:'Dorsal truss and cables', shape:dorsal },
  { id:'magazineAft', name:'Aft spine magazine', shape:rack(2.7,20.3,24.5,132,151) },
  { id:'hoist', name:'Light round hoist', shape:hoist },
  { id:'magazineFore', name:'Forward spine magazine', shape:rack(2.7,20.3,24.5,156.5,167.9) },
  // The lowest service trench is isolated from the three reload racks.
  { id:'trench', name:'Magazine service trench', shape:rack(2*main.pitch+2.02,-10.44,-5.62,151.53,178.8) },
  { id:'magazine', name:'Bow magazine', shape:rack(2*main.pitch+2.4,-5.62,5.95,152.35,178.65) },
  { id:'loaders', name:'Main hoists and rams', shape:rack(2*main.pitch+2.55,6.04,11.76,151.53,172) },
  { id:'tubes', name:'Forward launch tubes', shape:rack(2*main.pitch+2.68,main.y-2.68,main.y+2.68,172,180.8) },
  { id:'lightFeed', name:'Light reload feed', shape:rack(2*light.pitch+1.22,12.125,14.8,151.8,174.9) },
  { id:'lightTubes', name:'Light launch tubes', shape:rack(2*light.pitch+1.14,12.125,light.y+1.14,174.9,180.8) },
  // The trainer lies transversely below the pressure shell, in deck metres.
  { id:'trainer', name:'Boarding trainer', shape:rack((bay.maxY-bay.minY)/2,
    bay.offsetY-bay.halfWidth,bay.offsetY+bay.halfWidth,trainerAft,trainerAft+4*bay.pitch,1) },
  ...deckSections,
];

// Before the GLB is bound, include the feeds outside the simplified hull
// where they cross the shoulders to the railgun mounts.
const flank = [[-keel.x,keel.y],[keel.x,keel.y],[chine.x,chine.y],
  [shoulder.x,shoulder.y],[-shoulder.x,shoulder.y],[-chine.x,chine.y]];
const envelope = [
  prism(flank.map(([x,y]) => [x*scale,y*scale]),51*scale,rake(0)*scale,rake(1)-rake(0)),
  pressureShell, dorsal, hoist, cylinder(0,0,9,2,53), ...drives.map(d => d.shape), ...feeds.map(f => f.shape),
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
  for (const {id,shape,damageLength=compartmentLength} of sections) {
    const cuts = shape.clips ? shape.clips(entry,direction) : [shape.clip(entry,direction)];
    for (const cut of cuts) {
      if (!cut) continue;
      const start = Math.max(0,cut.near), end = Math.min(span,cut.far);
      if (end-start > epsilon) crossings.push({ id, start, end, damageLength });
    }
  }
  crossings.sort((a,b) => a.start-b.start);
  let energy = event.energy, distance = 0, cursor = 0;
  function travel(to,cost) {
    const length = Math.min(Math.max(0,to-distance),energy/cost);
    energy = unit(energy-length*cost);
    distance += length;
  }
  function advance(to,cost) {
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
  }
  advance(0,.0013);
  energy = unit(energy-.045);
  // A drive encloses a buffer. Visit each entry before leaving the outer
  // compartment and charge transit through overlapping volumes only once.
  let occupiedUntil = 0;
  for (const crossing of crossings) {
    const {start,end} = crossing;
    advance(Math.min(start,occupiedUntil),.0033);
    advance(start,.0013);
    energy = unit(energy-.005);
    if (!energy) break;
    crossing.incident = energy;
    occupiedUntil = Math.max(occupiedUntil,end);
  }
  advance(occupiedUntil,.0033);
  advance(span,.0013);
  // Report each compartment once, at its first contact. Sum only traversed
  // material, skipping the ring bore and gaps between separate arms. For
  // coils and cables a diameter is the characteristic damage length.
  const hits = new Map();
  for (const {id,start,end,incident,damageLength} of crossings) {
    if (!incident) break;
    const length = Math.min(end,distance)-start;
    if (!hits.has(id)) hits.set(id,{point:at(entry,direction,start+length/2),incident,length:0});
    hits.get(id).length += length/damageLength;
  }
  for (const [id,{point,incident,length}] of hits) {
    const loss = depth => incident*(.32+.46*(1-Math.exp(-depth)));
    // Stop each sector's chord at the actual end of the track, even when
    // a deck has separate arms or a passage to an outboard store.
    function contact(shape) {
      let first = Infinity, chord = 0;
      for (const {near,far} of shape.clips(entry,direction)) {
        const start = Math.max(0,near), depth = Math.min(far,distance)-start;
        if (depth <= epsilon) continue;
        first = Math.min(first,start);
        chord += depth;
      }
      return {distance:first,loss:chord ? loss(chord/compartmentLength) : 0};
    }
    apply(id,point,loss(length),contact);
  }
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
  function contact(shape) {
    const point = shape.closest(center), distance = center.distanceTo(point);
    return {point,distance,loss:.88*event.energy*Math.max(0,1-distance/event.radius)**2};
  }
  const nearby = sections.map(({id,shape}) => ({id,...contact(shape)})).filter(hit => hit.loss > 0);
  for (const {id,point,loss} of nearby.sort((a,b) => a.distance-b.distance)) {
    apply(id,point,loss,contact);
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
  const isolation = createIsolation(decks,deckSections);
  const health = ({id}) => byId.get(id).health;
  const mean = (parts,read = health) => parts.reduce((sum,c) => sum+read(c),0)/parts.length;
  // Each ring supplies half of each drive and gun through its own feed.
  // The port and starboard service buses each have a dedicated source.
  function power(target) {
    const routes = supplies.get(target);
    return routes ? mean(routes,route => health(route)*byId.get(route.source).health) : 0;
  }
  const output = drive => health(drive)*power(drive.id);
  const integrity = new Map(), launched = new Set(), resetListeners = new Set();
  const boats = layout.dropshipStations.map((_,i) => 'dropship'+(i+1));
  let model, exterior, parts = [], nextId = 1, hull = 1, pressure = 1;

  function setHull(root) {
    if (root === model) return;
    // Release temporary cut buffers before this mesh can be rebound. Health
    // and history belong to the simulation, so they survive the handoff.
    if (model) for (const listener of resetListeners) listener('unbind');
    model = root;
    exterior = root ? bindDamageParts(root,integrity,launched,power) : null;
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
    function apply(id, point, amount, contact) {
      const c = byId.get(id), loss = Math.min(c.health,amount);
      c.health -= loss;
      const report = { id, name:c.name, point:point.toArray(), loss };
      if (c.sectors) report.sectorIds = isolation.hit(c,contact,blast);
      event.affected.push(report);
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

  function step(seconds) {
    if (!Number.isFinite(seconds) || seconds <= 0 || !history.length) return;
    pressure = isolation.step(seconds);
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
    isolation.reset();
    // Restore the raycastable geometry before a second input can arrive,
    // including when repair and refire occur in the same paused frame.
    for (const listener of resetListeners) listener('repair');
  }
  return {
    setHull, impact, step, reset, onReset, history, compartments, setLaunched, dropHealth, canLaunch, power,
    isolation:isolation.controls,
    get parts() { return parts; },
    get hull() { return hull; },
    get pressure() { return pressure; },
    get drives() { return drives.map(output); },
    get tankLeak() { return tanks.reduce((sum,tank) => sum+tank.weight*(1-health(tank)),0)/tankWeight; },
    get thrust() {
      return hull * mean(drives,output);
    },
    get attitude() {
      const tracking = .5*byId.get('D01').health + .5*mean(sensors);
      return hull * (.25*mean(drives,output) + .25*mean(steering) + .25*health(commandDeck) + .25*tracking);
    },
  };
}
