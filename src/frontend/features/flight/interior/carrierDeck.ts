import { Box3, Group, Mesh, Vector3 } from 'three';
import { makeDecks } from '../../../../../backend/shipyard/Martian/assault-carrier/model.mjs';
import { carrierDecks, commandDeck, flankLifts, isAftDeck } from '../../../../../backend/shipyard/Martian/assault-carrier/deckTour.mjs';
import { dorsalRoom, hasDorsal } from '../../../../../backend/shipyard/Martian/assault-carrier/dorsalLayout.mjs';
import { marineHall, marineHallDecks } from '../../../../../backend/shipyard/Martian/assault-carrier/marineHallLayout.mjs';
import { cabinLayout, embarkedCabin } from '../../../../../backend/shipyard/Martian/assault-carrier/embarkedCabin.mjs';
import { aftRoom } from '../../../../../backend/shipyard/Martian/assault-carrier/aftHull.mjs';
import layout from '../../../../../backend/shipyard/Martian/assault-carrier/layout.json' with { type: 'json' };
import { Crew, type Obstacle } from './crew';
import { chariotAccess } from './chariotAccess';
import { plot } from '../../../../../backend/shipyard/Martian/assault-carrier/engineering.mjs';
import { watchPlatform } from '../../../../../backend/shipyard/Martian/assault-carrier/watchFloor.mjs';
import { capsuleSeats } from '../../../../../backend/shipyard/Martian/assault-carrier/capsuleConsoles.mjs';
import { avionicsPanels, flightOrigin, flightSeats } from '../../../../../backend/shipyard/Martian/assault-carrier/operations.mjs';
import { supportScreens } from '../../../../../backend/shipyard/Martian/assault-carrier/commandSupport.mjs';

export { carrierDecks, commandDeck };
export type CarrierDeck = typeof carrierDecks[number];
export const slab = .24;

// Seat anchors belong to the modeled couches. On release, return to a clear
// walk station on the same level, outside the chair and control panels.
// Horizontal fields include the casings of the 1.44 and 3.14 m screens.
const watchView = { pitch:-.31, horizontalFov:74 };
const flightView = { pitch:-.175, horizontalFov:102 };
export const bridgeSeats = [
  { ...capsuleSeats.find(s => s.role === 'nav')!, ...watchView, name:'Navigator', station:'Navigator' },
  { ...flightSeats[0], ...flightView, name:'Pilot', station:'Helm' },
  { ...flightSeats[2], ...flightView, name:'Flight director', station:'Director' },
  { ...capsuleSeats.find(s => s.role === 'helm')!, ...watchView, name:'Watch pilot', station:'Watch' },
  { ...flightSeats[1], ...flightView, name:'Flight navigator', station:'Flight' },
];

type Station = { name:string; x:number; y:number; z?:number; yaw:number; pitch:number };

// A numbered station belongs to one room. A lift keeps the same landing
// across deck changes, facing its closed doors inside the pressure hull.
export const liftStops = flankLifts.map(lift => ({
  ...lift, x:lift.side*17, y:0, yaw:lift.side < 0 ? Math.PI : 0, pitch:.11,
}));
export type WalkStart = number | typeof liftStops[number];

export function nearbyLift(crew:Crew, yaw:number) {
  if (crew.position.z > crew.eyeHeight + .4) return;
  const { x,y } = crew.position;
  return liftStops.find(lift =>
    lift.side*x >= Math.abs(lift.x) && Math.abs(y) <= lift.width/2 && lift.side*Math.cos(yaw) > .5);
}

const marineStations: Station[] = [
  { name:'Quarters', x:4.26, y:8.24, yaw:-.28, pitch:-.11 },
  { name:'Bunks', x:4.445, y:11.02, yaw:Math.PI/2, pitch:-.2 },
];
function quarters(pitch:number): Station[] {
  return [
    { name:'Quarters', x:4.66, y:6.4, yaw:-.89, pitch },
    { name:'Passage', x:1.08, y:8.1, yaw:0, pitch:.02 },
    { name:'Laundry', x:16.82, y:8.12, yaw:-.93, pitch:-.05 },
    { name:'Utilities', x:-.65, y:11.95, yaw:0, pitch:.07 },
  ];
}
const crewStations = quarters(-.12);
const watchStations = quarters(.02);

// Sightlines from the clear centre aisle to opposite service banks.
function serviceStations(dorsal:string, ventral:string): Station[] {
  return [
    { name:dorsal, x:0, y:6.7, yaw:.54, pitch:-.12 },
    { name:ventral, x:0, y:-6.7, yaw:.54-Math.PI, pitch:-.12 },
  ];
}

export const walkStations: Record<string, Station[]> = {
  D01: [
    { name:'Receivers', x:2.7, y:0, yaw:.95, pitch:.025 },
    { name:'Tracking', x:avionicsPanels.tracking.x, y:-1.4, yaw:-Math.PI/2, pitch:.015 },
    { name:'Diagnostics', x:avionicsPanels.diagnostics.x, y:2.6, yaw:Math.PI/2, pitch:-.08 },
  ],
  D02: [{ name:'Briefing', x:10.7, y:-4.58, yaw:-1.57, pitch:-.08 }],
  D03: crewStations,
  D04: crewStations,
  D05: [
    { name:'Cinema', x:7.05, y:-5.9, yaw:-1.27, pitch:-.16 },
    { name:'Games', x:-9.3, y:-8.21, yaw:2.65, pitch:-.22 },
  ],
  D06: [{ name:'Galley', x:7.3, y:-2.35, yaw:-1.32, pitch:-.2 }],
  D07: [
    { name:'Trauma', x:11.64, y:-5.49, yaw:-1.21, pitch:-.06 },
    { name:'Imaging', x:7.95, y:-5.56, yaw:-1.88, pitch:-.1 },
    { name:'Ward', x:4.97, y:10.1, yaw:-1.28, pitch:-.025 },
    { name:'ICU', x:-8.98, y:7.84, yaw:2.05, pitch:-.17 },
    { name:'Recovery', x:-6.35, y:-5.48, yaw:-Math.PI/2, pitch:-.12 },
    { name:'Crossing', x:-7.4, y:0, yaw:0, pitch:-.065 },
    { name:'Triage', x:-6.6, y:-1.58, yaw:-1.22, pitch:-.185 },
    { name:'Waiting', x:14, y:1.65, yaw:2.63, pitch:-.32 },
    { name:'Sterile supply', x:0, y:-8.65, yaw:-Math.PI/2, pitch:-.055 },
  ],
  D08: [
    { name:'Air', x:7.85, y:2.56, yaw:1.62, pitch:-.025 },
    { name:'Water', x:10.9, y:-2.51, yaw:-1.84, pitch:-.03 },
    { name:'Controls', x:4.37, y:4.12, yaw:1.67, pitch:-.08 },
    { name:'Reserve', x:16.68, y:2.4, yaw:1, pitch:-.04 },
    { name:'Crossing', x:-7.85, y:0, yaw:0, pitch:-.065 },
    { name:'Samples', x:-4.17, y:4.66, yaw:-1.67, pitch:-.22 },
    { name:'Service', x:0, y:-1.68, yaw:-Math.PI/2, pitch:.02 },
    { name:'Supplies', x:2.63, y:-4.9, yaw:-2.53, pitch:-.26 },
    { name:'Filters', x:-5.02, y:7.79, yaw:1.78, pitch:-.055 },
  ],
  D09: [
    { name:'Command', x:0, y:3.72, yaw:Math.PI/2, pitch:.07 },
    { name:'Watch', x:0, y:9.96, z:watchPlatform.height, yaw:-Math.PI/2, pitch:-.64 },
    { name:'Operations', x:2.58, y:6.23, yaw:2.18, pitch:.2 },
    { name:'Capsule', x:6.52, y:5.86, yaw:3.06, pitch:.015 },
    { name:'Flight', x:flightOrigin.x+2.7, y:flightOrigin.y, yaw:1.78, pitch:.075 },
    { name:'Helm', x:flightOrigin.x, y:flightOrigin.y+7.48, yaw:2.13, pitch:-.065 },
    { name:'Director', x:flightOrigin.x-1.35, y:flightOrigin.y+3.95, yaw:1.12, pitch:-.045 },
    { name:'Navigator', x:.36, y:11.03, z:watchPlatform.height, yaw:.9, pitch:-.305 },
    { name:'Comms', x:supportScreens[0].x, y:5.86, yaw:Math.PI/2, pitch:.04 },
    { name:'Response', x:14, y:supportScreens[1].y, yaw:0, pitch:.05 },
    { name:'Air', x:12.8, y:-8.25, yaw:-Math.PI/2, pitch:.04 },
    { name:'Water', x:-12.8, y:-8.25, yaw:-Math.PI/2, pitch:.04 },
  ],
  D10: [
    { name:'Run', x:9.05, y:-3.55, yaw:-1.03, pitch:-.32 },
    { name:'Strength', x:8.65, y:-8.49, yaw:-1.07, pitch:-.19 },
    { name:'Drills', x:6.02, y:3.37, yaw:1.32, pitch:-.16 },
  ],
  D11: marineStations,
  D12: marineStations,
  D13: [
    { name:'Armor', x:5.27, y:5.88, yaw:.47, pitch:-.11 },
    { name:'Goliath', x:9.04, y:5.51, yaw:1.28, pitch:-.12 },
    { name:'Prep', x:7.58, y:-3.52, yaw:-.76, pitch:-.065 },
    { name:'Test bench', x:10.7, y:-3.58, yaw:Math.PI/2, pitch:-.17 },
  ],
  D14: watchStations,
  D15: watchStations,
  D16: watchStations,
  D17: watchStations,
  D18: watchStations,
  D19: [
    { name:'Crane', x:3.05, y:-8, yaw:.015, pitch:-.07 },
    { name:'Loading', x:17.8, y:1.22, yaw:-1.72, pitch:-.13 },
    { name:'Racks', x:-13.65, y:-8, yaw:.71, pitch:-.06 },
    { name:'Cold', x:-3.08, y:8.81, yaw:2.68, pitch:-.04 },
    { name:'Aid station', x:-4.38, y:3.48, yaw:2.52, pitch:-.16 },
  ],
  D20: [
    { name:'Control', x:0, y:plot.entry, yaw:Math.PI/2, pitch:.015 },
    { name:'Readouts', x:0, y:8.12, yaw:Math.PI/2, pitch:.105 },
    { name:'Projectors', x:-1.33, y:6.1, yaw:2.19, pitch:-.068 },
    { name:'Seats', x:5.26, y:6.62, yaw:2.11, pitch:-.29 },
    { name:'Catwalk', x:7.86, y:5.92, yaw:-.27, pitch:-.39 },
    { name:'Backup', x:9.84, y:5.46, yaw:1.56, pitch:.048 },
    { name:'Machinery', x:.61, y:-5.96, yaw:-.58, pitch:-.73 },
    { name:'Switchyard', x:1.78, y:-2.8, yaw:-Math.PI/2, pitch:-1.01 },
    { name:'Service', x:1.33, y:-.63, yaw:.92, pitch:-.12 },
  ],
  D21: serviceStations('Plates','Shoring'),
  D22: serviceStations('Cartridges','Filters'),
  D23: serviceStations('Breakers','Feeders'),
  D24: serviceStations('Test stands','Impellers'),
  D25: serviceStations('Returns','Decontamination'),
};

// Berths are numbered from stern to bow, opposite the deck directory.
export function chariotIndex(deck:CarrierDeck) {
  return marineHallDecks.indexOf(deck.z);
}

for (const deck of carrierDecks) {
  if (chariotIndex(deck) >= 0) walkStations[deck.id] = [
    ...walkStations[deck.id],
    { name:'Boarding', x:0, y:-7.4, yaw:-Math.PI/2, pitch:-.025 },
    { name:'Hall', x:0, y:-18, yaw:-Math.PI/2, pitch:-.055 },
    { name:'Exercises', x:-7.25, y:-19.75, yaw:-2.37, pitch:deck===commandDeck ? .17 : -.18 },
    { name:'Chariot', x:0, y:cabinLayout.aftDoorY-.85, yaw:-Math.PI/2, pitch:-.09 },
  ];
  if (hasDorsal(deck.z)) walkStations[deck.id] = [
    ...walkStations[deck.id],
    { name:'Spine', x:0, y:dorsalRoom.shoulder+1.05, yaw:Math.PI/2, pitch:-.1 },
  ];
}

export function boardingDeck(number: number) {
  return carrierDecks[number - 1] ?? commandDeck;
}

// Handles saved Walk links and station resets after a launch or loss.
export function resolveStation(deck:CarrierDeck, station:WalkStart, docked:boolean):WalkStart {
  const stops = walkStations[deck.id];
  if (!docked && typeof station === 'number' && stops[station]?.name === 'Chariot') {
    return stops.findIndex(stop => stop.name === 'Hall');
  }
  return station;
}

// Seal every edge of the pressure outline, including the two closed car
// doors. The crew and camera share these bounds even with the hull hidden.
const aftWalls: Obstacle[] = aftRoom.map((a,i) => {
  const b = aftRoom[(i+1) % aftRoom.length];
  const along = b.clone().sub(a).normalize();
  const { wall } = layout.aftRoom;
  return {
    x:(a.x+b.x+along.y*wall)/2, y:(a.y+b.y-along.x*wall)/2,
    hx:a.distanceTo(b)/2, hy:wall/2, angle:along.angle(),
  };
});

// Walkable heights are relative to a floor. Capture bounds in pressure
// compartment coordinates before the shipyard batches the meshes by paint.
export function carrierInterior() {
  const obstacles = new Map<CarrierDeck, Obstacle[]>();
  for (const deck of carrierDecks) {
    obstacles.set(deck, isAftDeck(deck) ? [...aftWalls] : []);
  }
  const flightScreens: Vector3[] = [];
  const racks = new Map<number, Group>();
  const root = makeDecks(decks => {
    const box = new Box3();
    const shells: Mesh[] = [];
    // The tank and service groups have their own transforms below D20.
    decks.updateMatrixWorld(true);
    decks.traverse(part => {
      if (!(part instanceof Mesh) || part.userData.walkSurface) return;
      if (part.userData.goliath) shells.push(part);
      // The lock cylinders are cut obliquely against the outer wall.
      // Transform the vertices to avoid projecting their bounds into the room.
      box.setFromObject(part, true);
      const { min, max } = box;
      // Keep the full ventral hall and its apron, but exclude machinery
      // and adjacent trainer spaces outside the pressure envelope.
      const hall = part.parent?.name === 'Chariot ready rooms';
      if (min.x >= 19.99 || max.x <= -19.99 || (!hall && max.y <= marineHall.innerY)) return;
      // Only the new pressure sleeve and its fittings are walkable beyond
      // the original dorsal wall. The surrounding machinery stays outside.
      if (min.y >= 14.89 && part.parent?.name !== 'Pressure decks and lift'
          && part.parent?.name !== 'Dorsal service rooms') return;
      if (part.userData.flightScreen) {
        flightScreens.push(part.position.clone());
      }
      // Keep the local axes of sloping bulkheads for wall slides.
      const angle = part.geometry.type === 'BoxGeometry' ? part.rotation.z : 0;
      for (const [deck, solids] of obstacles) {
        // Ignore floor stripes, step-height platforms and the ceiling slab.
        if (max.z <= deck.z + .2 || min.z >= deck.z + deck.height - slab - .001) continue;
        if (hall && chariotIndex(deck) < 0) continue;
        // An outside vessel's bounding box can extend through a corner
        // of the cross even when its curved liner clears the bulkhead.
        const aft = isAftDeck(deck);
        if (aft && !part.parent?.userData.fittings && part.parent?.name !== 'Pressure decks and lift') continue;
        solids.push({
          x:(min.x + max.x)/2, y:(min.y + max.y)/2,
          hx:(angle ? part.scale.x : max.x - min.x)/2, hy:(angle ? part.scale.y : max.y - min.y)/2,
          angle, minZ:min.z - deck.z,
          maxZ:aft || hall || deck === commandDeck || deck.id === 'D01' ? max.z - deck.z : undefined,
        });
      }
    });

    // Keep the service frames in the deck batch. Their suits share buffers
    // but must be independently removable when a Marine steps into one.
    for (const shell of shells) {
      const id: number = shell.userData.goliath;
      let rack = racks.get(id);
      if (!rack) {
        rack = new Group();
        rack.name = 'Goliath ' + String(id).padStart(2,'0');
        rack.position.copy(shell.position);
        rack.rotation.copy(shell.rotation);
        racks.set(id, rack);
      }
      shell.position.set(0,0,0);
      shell.rotation.set(0,0,0);
      rack.add(shell);
    }
  });
  const armory = root.getObjectByName('D13')!;
  for (const rack of racks.values()) armory.add(rack);

  // All three berths meet the same sill in local deck coordinates.
  // The ramp leaves with the craft, so close the gate at the hall end.
  const { root:cabin, obstacles:cabinSolids, moveHatch } = embarkedCabin();
  const ladder = chariotAccess(cabin,moveHatch);
  const { dockY, dockHalf, wall } = marineHall;
  const closedGate = { x:0, y:dockY+wall/2, hx:dockHalf, hy:wall/2, angle:0 };

  function enter(deck: CarrierDeck, station:WalkStart = 0, boots = true, docked = true) {
    let solids = obstacles.get(deck)!;
    const boarding = chariotIndex(deck) >= 0;
    if (boarding) solids = solids.concat(docked ? cabinSolids : closedGate);
    const crew = new Crew(solids, 0, {
      radius: Infinity, ceiling: deck.height - slab, boots,
      terrace:deck === commandDeck ? watchPlatform : undefined,
    });
    station = resolveStation(deck,station,docked);
    const stops = walkStations[deck.id];
    const { x,y,z=0,yaw,pitch }:Station = typeof station === 'number' ? stops[station] ?? stops[0] : station;
    crew.position.set(x,y,crew.eyeHeight + z);
    ladder.reset(boarding && docked ? crew : undefined);
    return { crew, yaw, pitch };
  }
  return { root, cabin, flightScreens, enter, obstacles, racks, ladder };
}

// Access the service clamps from the aisle, never through the rear panels.
// Both banks are within reach at the centre. Prefer the one in view.
export function suitRack(racks: Map<number, Group>, crew: Crew, yaw: number) {
  if (crew.position.z > crew.eyeHeight + .2) return;
  let best: Group | undefined;
  let score = Infinity;
  for (const rack of racks.values()) {
    const dx = rack.position.x - crew.position.x;
    const dy = rack.position.y - crew.position.y;
    const front = dy * Math.cos(rack.rotation.z);
    if (Math.abs(dx) > 1 || front < .6 || front > 2.5) continue;
    const distance = Math.abs(dx) + front - dy * Math.sin(yaw);
    if (distance < score) {
      best = rack;
      score = distance;
    }
  }
  return best;
}
