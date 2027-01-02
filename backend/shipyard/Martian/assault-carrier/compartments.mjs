import { aftDamage, annexShape, union } from './aftDamage.mjs';
import { carrierDecks, isAftDeck } from './deckTour.mjs';
import { dorsalRoom, hasDorsal } from './dorsalLayout.mjs';
import layout from './layout.json' with { type: 'json' };
import { marineHall, marineHallDecks } from './marineHallLayout.mjs';

// Paired doors on both lifts and the service risers separate these groups.
// Within a group, each sector can shut itself off from the common air supply.
export const pressureZones = [
  ['Forward', 1, 4], ['Crew services', 5, 7], ['Command', 8, 10],
  ['Marines', 11, 13], ['Watch', 14, 16], ['Stores', 17, 19],
  ['Engineering', 20, 22], ['Aft service', 23, 25],
].map(([name, first, last], i) => ({
  id:'Z'+(i+1), name, decks:carrierDecks.slice(first-1,last).map(deck => deck.id),
}));

// Ascending cuts in deck metres. X runs port to starboard, Y keel to spine.
// The same boundaries drive both the hatch overlay and the damage solver.
const cabins = ['x',3,'Port cabins','Air and water','Starboard cabins'];
const marines = ['x',3,'Port squad','Air and water','Starboard squad'];
const plans = {
  D01:['y',3,'Tracking','Cross passage','Receivers'],
  D02:['y',3,'Briefing rooms','Cross passage','Simulators'],
  D03:cabins, D04:cabins,
  D05:['x',3,'Games and calls','Cross passage','Cinema and books'],
  D06:['y',2.5,'Galleys','Cross passage','Mess tables'],
  D07:['y',1.08,'Surgery / recovery','Stretcher route','Intensive care'],
  D08:['y',1.25,'Water recovery','Cross passage','Air treatment'],
  D09:['x',[-5.14,7.85],'Flight control','Armored CIC','Damage control'],
  D10:['y',2.5,'Presses','Cross passage','Drill courts'],
  D11:marines, D12:marines,
  D13:['x',3,'Marine prep','Boarding route','Goliath shop'],
  D14:cabins, D15:cabins, D16:cabins,
  D17:['x',3,'Port cabins','Boarding route','Starboard cabins'],
  D18:cabins,
  D19:['x',3,'Aid station / stores','Pallet transfer','Machine shop'],
  D20:['x',7.1,'Port pumps','Plant control','Starboard pumps'],
  D21:['y',3.5,'Shoring jacks','Cross passage','Patch plates'],
  D22:['y',3.5,'Air filters','Cross passage','Water cartridges'],
  D23:['y',3.5,'Disconnects','Cross passage','Transfer breakers'],
  D24:['y',3.5,'Impellers','Cross passage','Pump test stands'],
  D25:['y',3.5,'Washdown','Cross passage','Sealed returns'],
};

// Follow the clear space from the berth seal through the apron and hall
// to the inner face of the pressure hull. Only D09's main hall rises to
// the high training ceiling. Both doorways retain their own lower lintels.
function hallSections({z,height}) {
  if (!marineHallDecks.includes(z)) return [];
  const {half,innerY,outerY,gateHalf,gateHead,apronHalf,apronTop,
    dockY,dockHead,dockHalf,slab,wall} = marineHall;
  const span = (x,a,b,h) => ({points:[[-x,a],[x,a],[x,b],[-x,b]],height:h});
  return [
    span(dockHalf,dockY,dockY+wall,dockHead),
    span(apronHalf,dockY+wall,outerY,apronTop-wall),
    span(half,outerY,innerY,height-slab-wall),
    span(gateHalf,innerY,-dorsalRoom.wallY,gateHead),
  ];
}

export const sectorPlans = Object.fromEntries(carrierDecks.map(deck => {
  const {id,z} = deck;
  const [axis,span,...names] = plans[id];
  const cuts = Array.isArray(span) ? span : [-span,span];
  const dorsal = hasDorsal(z), hall = hallSections(deck);
  if (dorsal) names.push('Dorsal stores');
  if (hall.length) names.push('Marine hall');
  return [id,{axis,cuts,names,dorsal,hall}];
}));

// Clip the original convex room pieces. Keeping their bevels and gaps avoids
// charging a blast for the space between the arms, or above an annex hatch.
export function clipSector(points,axis,cut,sign) {
  const result = [];
  for (const [i,a] of points.entries()) {
    const b = points[(i+1)%points.length];
    const u = (a[axis]-cut)*sign, v = (b[axis]-cut)*sign;
    if (u >= 0) result.push(a);
    // A shot along the shared wall can breach both sides. Put both
    // polygons on the exact cut, including their interpolated corners.
    if (u*v < 0) result.push(a.map((p,j) => j === axis ? cut : p+(b[j]-p)*u/(u-v)));
  }
  return result;
}

function area(points) {
  return points.reduce((sum,[x,y],i) => {
    const [u,v] = points[(i+1)%points.length];
    return sum+(x*v-y*u)/2;
  },0);
}

export function pressureDeck(deck,cabin,prism) {
  const {id,name,stationM,height} = deck;
  const {axis,cuts,names,hall} = sectorPlans[id], coordinate = axis === 'x' ? 0 : 1;
  const sectors = names.map(() => ({parts:[],volume:0}));
  function piece(i,points,aft,bow) {
    const shape = prism(points,aft,bow);
    sectors[i].parts.push(shape);
    sectors[i].volume += area(points)*(bow-aft);
    return shape;
  }
  function divide(points,aft,bow) {
    let rest = points;
    for (const [i,cut] of cuts.entries()) {
      const lower = clipSector(rest,coordinate,cut,-1);
      if (lower.length >= 3) piece(i,lower,aft,bow);
      rest = clipSector(rest,coordinate,cut,1);
    }
    if (rest.length >= 3) piece(cuts.length,rest,aft,bow);
    return prism(points,aft,bow);
  }
  let shape;
  if (isAftDeck(deck)) {
    shape = aftDamage(stationM,stationM+height,divide);
    // The two arms overlap only in the cross passage.
    const {armX,armY} = layout.aftRoom;
    sectors[1].volume -= 4*armX*armY*height;
  } else {
    shape = divide(cabin,stationM,stationM+height);
    const annex = annexShape(deck,(...args) => piece(cuts.length+1,...args));
    if (annex) shape = union([shape,annex]);
    if (hall.length) {
      const bays = hall.map(({points,height}) => piece(names.length-1,points,stationM,stationM+height));
      shape = union([shape,...bays]);
    }
  }
  const rooms = sectors.map(({parts,volume}) => ({shape:union(parts),volume}));
  return {id,name,pressurized:true,shape,rooms};
}

// The drill's exponential leak law is applied separately to closed sectors.
// Open sectors on the same manifold mix by volume and vent through all their
// breaches together. Neither operation depends on the choice of time step.
const remaining = (pressure,damage,seconds) => pressure*Math.exp(-.24*damage*seconds);

function advance(sectors,seconds) {
  let air = 0, volume = 0, damage = 0;
  for (const sector of sectors) {
    if (sector.sealed) {
      sector.pressure = remaining(sector.pressure,1-sector.health,seconds);
    } else {
      volume += sector.volume;
      air += sector.volume*sector.pressure;
      damage += sector.volume*(1-sector.health);
    }
  }
  if (!volume) return;
  const pressure = remaining(air/volume,damage/volume,seconds);
  for (const sector of sectors) if (!sector.sealed) sector.pressure = pressure;
}

function pressureOf(sectors) {
  let air = 0, volume = 0;
  for (const sector of sectors) {
    air += sector.volume*sector.pressure;
    volume += sector.volume;
  }
  return air/volume;
}

export function createIsolation(decks,sections) {
  const rooms = new Map(sections.map(section => [section.id,section.rooms]));
  const zones = pressureZones.map(zone => ({...zone,decks:[...zone.decks],pressure:1}));
  const sectors = decks.flatMap(deck => {
    deck.zone = zones.find(zone => zone.decks.includes(deck.id)).id;
    deck.sectors = sectorPlans[deck.id].names.map((name,i) => ({
      id:deck.id+'-'+(i+1), deck:deck.id, zone:deck.zone, name,
      volume:rooms.get(deck.id)[i].volume, health:1, pressure:1, sealed:false,
    }));
    return deck.sectors;
  });
  const groups = zones.map(zone => sectors.filter(s => s.zone === zone.id));
  let autoSeal = true;

  function hit(deck,contact,blast) {
    const hits = rooms.get(deck.id).map(({shape},i) => ({
      sector:deck.sectors[i], ...contact(shape),
    })).filter(hit => hit.loss > 0).sort((a,b) => a.distance-b.distance);
    // A shut bulkhead reduces secondary blast damage. Direct penetrations
    // still pierce it. Automatic closure follows the initial shock.
    const first = hits[0]?.sector;
    // Side rooms, dorsal stores and Marine halls open off the middle sector.
    const closed = first?.sealed || deck.sectors[1].sealed;
    for (const {sector,loss} of hits) {
      const screened = blast && sector !== first && (closed || sector.sealed);
      sector.health = Math.max(0,sector.health-loss*(screened ? .25 : 1));
      if (autoSeal) sector.sealed = true;
    }
    return hits.map(hit => hit.sector.id);
  }

  function step(seconds) {
    for (const [i,group] of groups.entries()) {
      advance(group,seconds);
      zones[i].pressure = pressureOf(group);
    }
    // Retain the existing ship readout, the mean of its deck gauges.
    let sum = 0;
    for (const deck of decks) {
      deck.pressure = pressureOf(deck.sectors);
      sum += deck.pressure;
    }
    return sum/decks.length;
  }

  function reset() {
    autoSeal = true;
    for (const sector of sectors) {
      sector.health = sector.pressure = 1;
      sector.sealed = false;
    }
    for (const deck of decks) deck.pressure = 1;
    for (const zone of zones) zone.pressure = 1;
  }
  function setSealed(id,sealed) {
    const sector = sectors.find(s => s.id === id);
    if (!sector || typeof sealed !== 'boolean') return false;
    sector.sealed = sealed;
    return true;
  }
  function setAutoSeal(enabled) {
    if (typeof enabled !== 'boolean') return;
    autoSeal = enabled;
    for (const sector of sectors) if (sector.health < 1) sector.sealed = enabled;
  }
  return {
    hit, step, reset,
    controls:{zones,sectors,setSealed,setAutoSeal,get autoSeal() { return autoSeal; }},
  };
}
