import { Group, Raycaster, Vector3, type Object3D } from 'three';
import { describe, expect, it } from 'vitest';
import { deckSection } from '../../../../../backend/shipyard/Martian/assault-carrier/deckTour.mjs';
import { cabinLayout } from '../../../../../backend/shipyard/Martian/assault-carrier/embarkedCabin.mjs';
import { createGoliath } from '../../../../../backend/shipyard/Martian/assault-carrier/goliath/rig.mjs';
import layout from '../../../../../backend/shipyard/Martian/assault-carrier/layout.json' with { type: 'json' };
import { marineHall } from '../../../../../backend/shipyard/Martian/assault-carrier/marineHallLayout.mjs';
import { hullScale } from '../../../../../backend/shipyard/Martian/assault-carrier/scale.mjs';
import {
  boardingDeck, carrierDecks, carrierInterior, chariotIndex, liftStops, nearbyLift, resolveStation, walkStations,
} from './carrierDeck';
import { GOLIATH, SuitPhysics } from './suitPhysics';

const { root, cabin, enter, ladder } = carrierInterior();
const berths = [17,13,9].map(boardingDeck);
const [port,freight] = liftStops;
const ventral = new Vector3(0,-1,0);
const coast = () => new Vector3();
const thrust = () => new Vector3(0,0,-3.73);

it('assigns an approach, hall and cabin only to the three active Chariots in launch order', () => {
  expect(layout.dropshipStations).toHaveLength(berths.length);
  for (const deck of carrierDecks) {
    const index = berths.indexOf(deck);
    expect(chariotIndex(deck),deck.id).toBe(index);
    for (const name of ['Boarding','Hall','Exercises','Chariot']) {
      expect(walkStations[deck.id].filter(s => s.name === name),deck.id).toHaveLength(index < 0 ? 0 : 1);
    }
    if (index >= 0) expect(layout.dropshipStations[index]*hullScale - deck.stationM).toBeCloseTo(2.58,5);
  }
});

it('exposes the halls in plan, restores their roofs in Walk and keeps the full stack visible', () => {
  const section = deckSection(root,new Group());
  const halls = root.getObjectByName('Chariot ready rooms')!;
  const overhead = halls.children.filter(part => /Hall (overhead|lighting)$/.test(part.name));
  expect(overhead).toHaveLength(2);
  section.show(false);
  for (const deck of carrierDecks) {
    section.highlight(deck);
    expect(halls.visible,deck.id).toBe(berths.includes(deck));
    expect(overhead.every(part => !part.visible)).toBe(true);
    section.highlight(deck,true);
    expect(halls.visible,deck.id).toBe(berths.includes(deck));
    expect(overhead.every(part => part.visible)).toBe(true);
  }
  section.show(true);
  section.highlight(boardingDeck(16));
  expect(halls.visible).toBe(true);
  expect(overhead.every(part => part.visible)).toBe(true);
  section.dispose();
});

// Crew has an implicit floor, so a successful walk alone cannot detect a
// gap in the visible sill, apron, ramp or lock. Cast down from helmet height.
function checkFloor(model:Object3D, z:number, samples:number[]) {
  const height = GOLIATH.eyeHeight + GOLIATH.headClearance;
  const probe = new Raycaster(new Vector3(),new Vector3(0,0,-1),0,height+.04);
  for (const y of samples) {
    probe.ray.origin.set(0,y,z+height);
    const hit = probe.intersectObject(model)[0];
    const point = model.name+' at y='+y+', floor='+z;
    expect(hit,point).toBeDefined();
    expect(Math.abs(hit.point.z-z),point).toBeLessThan(.04); // Includes 24 mm anti-slip treads.
  }
}

// Include painted panels and other fittings omitted from the collision boxes.
function checkClearance(parts:Object3D[], z:number, start:number, end:number) {
  const ray = new Raycaster(new Vector3(),ventral,0,start-end);
  for (const x of [-GOLIATH.radius,0,GOLIATH.radius]) {
    for (const h of [.065,1.1,GOLIATH.eyeHeight+GOLIATH.headClearance]) {
      ray.ray.origin.set(x,start,z+h);
      const hit = ray.intersectObjects(parts)[0];
      expect(hit?.point.toArray(),hit?.object.name).toBeUndefined();
    }
  }
}

it('carries the modeled deck level through each pressure wall to the horizontal ramp and cabin', () => {
  root.updateWorldMatrix(true,true);
  cabin.updateWorldMatrix(true,true);
  const shell = root.getObjectByName('Pressure decks and lift')!;
  const halls = root.getObjectByName('Chariot ready rooms')!;
  const { innerY, dockY } = marineHall;
  const { hingeY, rampDoorY, aftDoorY, aisleY, backY } = cabinLayout;
  for (const deck of berths) {
    const fittings = root.children.flatMap(g => g.children.filter(part => part.userData.deck === deck.id));
    checkClearance([shell,halls,...fittings],deck.z,0,dockY);
    checkFloor(shell,deck.z,[0,-2,-4.35,-14.5,-14.73,innerY+.01]);
    checkFloor(halls,deck.z,[innerY-.01,-20,-24.99,-25.01,dockY+.01]);
  }
  checkClearance([cabin],0,dockY,backY);
  checkFloor(cabin,0,[dockY-.01,(dockY+hingeY)/2,hingeY+.01,hingeY-.01,rampDoorY,-34,aftDoorY,aisleY,backY+.5]);
});

function approach(deck:typeof carrierDecks[number], start:typeof liftStops[number], armored:boolean) {
  const { crew } = enter(deck,start);
  const load = armored ? thrust : coast;
  if (armored) crew.wear(new SuitPhysics(),load);

  function go(x:number,y:number) {
    const target = new Vector3(x,y,crew.eyeHeight);
    for (let i=0; i<260 && crew.position.distanceTo(target)>.04; i++) {
      crew.step(.08,target.clone().sub(crew.position).clampLength(0,1),load);
      expect(crew.grounded).toBe(true);
      expect(crew.position.z).toBe(crew.eyeHeight);
    }
    expect(crew.position.distanceTo(target),'from '+crew.position.toArray()+' to '+[x,y]).toBeLessThan(.05);
  }

  // D09's armored corridors turn into the boarding aisle below the CIC.
  if (deck.id === 'D09') {
    go(start.x,-3.43);
    go(0,-3.43);
  }
  go(0,0);
  return { crew,go,load };
}

it.each([8,10,12,14,16,18])('keeps the ventral pressure wall closed on adjacent deck %i', number => {
  const deck = boardingDeck(number);
  const { crew } = approach(deck,port,false);
  crew.step(7,ventral,coast);
  // D08 ends at the spill kit. Check the pressure shell separately so
  // the cases cannot mask a missing wall behind them.
  const stop = number === 8 ? -14.25 : -14.57;
  expect(crew.position.y).toBeCloseTo(stop+.25);
  expect(crew.velocity.y).toBeCloseTo(0);
  const shell = root.getObjectByName('Pressure decks and lift')!;
  shell.updateWorldMatrix(true,true);
  const probe = new Raycaster(new Vector3(0,-14,deck.z+crew.eyeHeight),ventral);
  expect(probe.intersectObject(shell)[0]?.point.y).toBeCloseTo(-14.57);
});

it('opens a real shaft to the covered landing, holds the gloves on a rung and reseals after reset', () => {
  const deck = boardingDeck(13);
  const station = walkStations[deck.id].findIndex(s => s.name === 'Chariot');
  const actor = createGoliath({field:true});
  ladder.attachHands(actor.root);
  const hands = cabin.getObjectByName('Ladder grips')!;
  const {sternY} = cabinLayout;
  const probe = new Raycaster(new Vector3(0,sternY+4.4,2.5),new Vector3(0,0,1));
  function roof() {
    cabin.updateMatrixWorld(true);
    return probe.intersectObject(cabin)[0]?.point.z;
  }
  try {
    const {crew} = enter(deck,station);
    crew.position.y = sternY+6.8;
    crew.position.x = 1.3;
    crew.setBoots(false,coast);
    expect(ladder.begin(crew,0,0)).toBe(false);
    crew.wear(new SuitPhysics(),coast);
    const closed = roof();
    expect(closed).toBeCloseTo(2.68,1);
    expect(ladder.begin(crew,0,0)).toBe(true);
    ladder.step(crew,1.515,false);
    expect(roof()).toBeGreaterThan(5.08);
    expect(roof()).toBeLessThan(5.24);
    expect(hands.visible).toBe(true);
    const wrist = hands.getObjectByName('Left wrist')!.getWorldPosition(new Vector3());
    expect(wrist.x).toBeCloseTo(.21);
    expect(wrist.y).toBeCloseTo(sternY+4.083);
    expect(wrist.z).toBeCloseTo(2.58-2.299+.268*6+.047);
    const waiting = crew.position.clone();
    for (const dt of [0,-1,NaN]) {
      ladder.step(crew,dt,false);
      expect(crew.position).toEqual(waiting);
    }

    // A room change mid-climb invalidates the old interaction and the
    // borrowed Goliath arms must stay hidden on an unarmored return.
    const marine = enter(deck,station).crew;
    expect(ladder.moving || ladder.upper || hands.visible).toBe(false);
    expect(ladder.action(crew)).toBeNull();
    expect(roof()).toBe(closed);
    marine.position.y = sternY+5.4;
    expect(ladder.begin(marine,0,0)).toBe(true);
    ladder.step(marine,2,false);
    expect(hands.visible).toBe(false);
    ladder.step(marine,3,false);
    expect(ladder.upper).toBe(true);
    const next = enter(deck,station,true,false).crew;
    expect(ladder.upper).toBe(false);
    expect(roof()).toBe(closed);
    next.position.copy(marine.position);
    expect(ladder.action(next)).toBeNull();
  } finally {
    ladder.dispose();
    actor.dispose();
  }
  expect(hands.parent).toBeNull();
});

describe.each(berths)('$id embarkation', deck => {
  const station = (name:string) => walkStations[deck.id].findIndex(s => s.name === name);
  const chariot = station('Chariot');
  const hall = station('Hall');

  it.each([false,true])('climbs, walks between the hatch rails and pilots, and returns with armor %s', armored => {
    const {crew,yaw,pitch} = enter(deck,chariot);
    const load = armored ? thrust : coast;
    const radius = armored ? GOLIATH.radius : .25;
    const {sternY} = cabinLayout;
    if (armored) crew.wear(new SuitPhysics(),load);
    expect(ladder.action(crew)).toBeNull();
    crew.step(5,ventral,load);
    expect(crew.position.y-sternY).toBeCloseTo(4.72+radius);
    for (const up of [true,false]) {
      expect(ladder.action(crew)).toBe(up ? 'climb' : 'descend');
      // From this oblique view the pivot crosses the opposite heading.
      let heading = up ? yaw : -2.55;
      expect(ladder.begin(crew,heading,pitch)).toBe(true);
      expect(ladder.action(crew)).toBeNull();
      expect(ladder.begin(crew,0,0)).toBe(false);
      const dt = armored ? .1 : 1/60;
      let time = 0, maxTurn = 0, maxSpeed = 0;
      while (ladder.moving && time < 5) {
        const start = crew.position.clone();
        const frame = ladder.step(crew,dt,armored)!;
        maxTurn = Math.max(maxTurn,Math.abs(frame.yaw-heading)/dt);
        heading = frame.yaw;
        maxSpeed = Math.max(maxSpeed,start.distanceTo(crew.position)/dt);
        const {x,y,z} = crew.position;
        if (z >= 2.6 && z <= 2.84) {
          expect(x).toBeCloseTo(0);
          expect(y-sternY).toBeGreaterThan(4.02);
          expect(y-sternY).toBeLessThan(4.68);
        }
        time += dt;
      }
      expect(time).toBeGreaterThanOrEqual(4.79);
      expect(maxSpeed).toBeLessThan(6);
      expect(maxTurn).toBeLessThan(7);
      expect(ladder.upper).toBe(up);
      expect(Math.sin(heading)).toBeCloseTo(1);
      expect(crew.position.z).toBeCloseTo(crew.eyeHeight+(up ? 2.83 : 0));
      expect(crew.footroom).toBeCloseTo(0);
      if (!up) break;
      crew.step(1,new Vector3(0,1,0),load);
      expect(crew.position.y-sternY).toBeCloseTo(6.9-radius);
      for (const side of [-1,1]) {
        crew.step(2.5,new Vector3(side,-1,0),load);
        expect(crew.position.x*side).toBeCloseTo(1.94-radius);
        expect(crew.position.y-sternY).toBeCloseTo(4.8+radius);
        expect(crew.position.z).toBeCloseTo(crew.eyeHeight+2.83);
        expect(crew.grounded).toBe(true);
      }
    }
    crew.step(8,new Vector3(0,1,0),load);
    expect(crew.position.y).toBeGreaterThan(marineHall.dockY);
    expect(ladder.action(crew)).toBeNull();
    if (armored) expect(crew.suit?.fuelKg).toBe(GOLIATH.fuelKg);
  });

  it.each([false,true])('walks from one lift through the cabin and back to the opposite lift with armor %s', armored => {
    const [start,end] = armored ? [freight,port] : [port,freight];
    const { crew,go,load } = approach(deck,start,armored);
    go(0,-20);
    // Both locker banks are reachable across the full hall, past the hoist lids.
    for (const side of [-1,1]) {
      go(side*14,-20);
      crew.step(2,new Vector3(side,0,0),load);
      expect(side*crew.position.x).toBeGreaterThan(15);
      expect(side*crew.position.x).toBeLessThan(16);
      go(0,-20);
    }
    go(0,cabinLayout.aisleY);
    crew.step(4,ventral,load);
    expect(crew.position.y).toBeLessThan(cabinLayout.backY+1);
    expect(crew.position.y).toBeGreaterThan(cabinLayout.backY-1);
    expect(crew.velocity.y).toBeCloseTo(0);
    go(0,0);
    if (deck.id === 'D09') {
      go(0,-3.43);
      go(end.x,-3.43);
    }
    go(end.x+end.side*.3,0);
    expect(nearbyLift(crew,end.yaw)).toBe(end);
    if (armored) expect(crew.suit?.fuelKg).toBe(GOLIATH.fuelKg);
  });

  it.each([-1,1])('blocks the pressure wall, ramp rail and cabin fittings on side %i', side => {
    const { crew } = enter(deck,hall);
    crew.position.x = side*3;
    crew.step(2,new Vector3(0,1,0),coast);
    expect(crew.position.y).toBeCloseTo(marineHall.innerY-.25);
    for (const y of [(marineHall.dockY+cabinLayout.hingeY)/2,cabinLayout.aisleY]) {
      crew.position.set(0,y,crew.eyeHeight);
      crew.step(2,new Vector3(side,0,0),coast);
      expect(side*crew.position.x).toBeGreaterThan(1.2);
      expect(side*crew.position.x).toBeLessThan(marineHall.dockHalf-.25);
      expect(crew.velocity.x).toBeCloseTo(0);
    }
  });

  it('holds a floating crew member below the ramp roof and behind the door lintel', () => {
    const { crew } = enter(deck,hall,false);
    crew.position.y = (marineHall.dockY+cabinLayout.hingeY)/2;
    crew.step(1,new Vector3(0,0,1),coast);
    expect(crew.position.z).toBeGreaterThan(2.22);
    expect(crew.position.z).toBeLessThan(marineHall.dockHead-.2);
    crew.step(2,ventral,coast);
    expect(crew.position.y).toBeGreaterThan(cabinLayout.rampDoorY);
    expect(crew.position.y).toBeLessThan(cabinLayout.hingeY+.5);
    expect(crew.velocity.y).toBeCloseTo(0);
  });

  it.each([false,true])('redirects cabin starts and seals the gate when the craft leaves with armor %s', armored => {
    expect(resolveStation(deck,chariot,false)).toBe(hall);
    for (const lift of liftStops) expect(resolveStation(deck,lift,false)).toBe(lift);
    const { crew } = enter(deck,chariot,true,false);
    expect(crew.position).toEqual(enter(deck,hall).crew.position);
    if (armored) crew.wear(new SuitPhysics(),coast);
    crew.step(7,ventral,coast);
    const radius = armored ? GOLIATH.radius : .25;
    expect(crew.position.y).toBeCloseTo(marineHall.dockY+marineHall.wall+radius);
    expect(crew.velocity.y).toBeCloseTo(0);
    expect(resolveStation(deck,chariot,true)).toBe(chariot);
    const returned = enter(deck,chariot,true,true).crew;
    expect(returned.position.y).toBeLessThan(cabinLayout.aftDoorY);
    returned.step(5,new Vector3(0,1,0),coast);
    expect(returned.position.y).toBeGreaterThan(marineHall.dockY);
  });
});
