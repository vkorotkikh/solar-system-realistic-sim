import { PerspectiveCamera, Raycaster, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { capsuleScreens } from '../../../../../backend/shipyard/Martian/assault-carrier/capsuleConsoles.mjs';
import { avionicsPanels } from '../../../../../backend/shipyard/Martian/assault-carrier/operations.mjs';
import { watchPlatform } from '../../../../../backend/shipyard/Martian/assault-carrier/watchFloor.mjs';
import { scirocco } from '../vehicles';
import { boardingDeck, bridgeSeats, carrierDecks, carrierInterior, liftStops, nearbyLift, suitRack, walkStations } from './carrierDeck';
import { cabinLoads } from './carrierMarkings';
import { SuitPhysics } from './suitPhysics';
import { SuitCamera } from './suitCamera';

const { enter, flightScreens, racks, root } = carrierInterior();
const coast = () => new Vector3();
const aftDecks = carrierDecks.slice(20);
const [port,freight] = liftStops;

function fromLift(deck:typeof carrierDecks[number], armored:boolean, lift = port) {
  const { crew,yaw } = enter(deck,lift);
  expect(nearbyLift(crew,yaw)).toBe(lift);
  const load = armored ? () => new Vector3(0,0,-3.73) : coast;
  if (armored) crew.wear(new SuitPhysics(),load);
  function go(x:number, y:number) {
    const target = new Vector3(x,y,crew.eyeHeight);
    for (let i=0; i<210 && crew.position.distanceTo(target)>.05; i++) {
      crew.step(.08,target.clone().sub(crew.position).clampLength(0,1),load);
      expect(crew.grounded).toBe(true);
    }
    expect(crew.position.distanceTo(target),deck.id+' at '+[x,y]+' in '+(armored?'armor':'boots')).toBeLessThan(.06);
  }
  return { crew, go, load };
}

function fromWatch(turn = 0) {
  const { crew, yaw } = enter(boardingDeck(9),1);
  return { crew, forward:new Vector3(Math.cos(yaw+turn),Math.sin(yaw+turn),0) };
}

// Eye level on the slope joining the command floor and the raised watch.
function stairEye(y:number) {
  const { start, top, height } = watchPlatform;
  return 1.65 + height * Math.min(1,Math.max(0,(y-start)/(top-start)));
}

describe('Scirocco boarding', () => {
  it('uses the shipyard deck numbers and sends invalid requests to the bridge', () => {
    expect(carrierDecks).toHaveLength(25);
    expect(liftStops).toMatchObject([
      { name:'Port', side:-1, width:2 },
      { name:'Freight', side:1, width:3 },
    ]);
    expect(boardingDeck(1).name).toBe('Avionics');
    expect(boardingDeck(2).name).toBe('Briefing');
    expect(boardingDeck(9).name).toBe('Bridge / CIC');
    expect(boardingDeck(3).name).toBe('Crew quarters');
    for (const n of [11,12]) expect(boardingDeck(n).name).toBe('Marine quarters');
    expect(boardingDeck(13).name).toBe('Force Recon');
    expect(aftDecks.map(deck => deck.name)).toEqual([
      'Repair stores','Filter stores','Power switching','Pump service','Recovery',
    ]);
    for (const n of [0,-1,1.4,26,NaN,Infinity]) expect(boardingDeck(n)).toBe(boardingDeck(9));
  });

  it('includes Recon in the Marine complement for quarters, meals and daily air treatment', () => {
    const people = scirocco.crew.complement + (scirocco.marines ?? 0);
    expect(cabinLoads(people)).toEqual({ people: 550, oxygenKg: 462, carbonKg: 550 });
    expect(boardingDeck(6).note).toContain('550 aboard');
    for (const n of [11,12]) expect(boardingDeck(n).note).toContain('48 regular Marines');
    expect(boardingDeck(13).note).toContain('12 regular Marines and 12 Recon');
    expect(boardingDeck(13).note).toContain('24 spare berths');
  });

  it('reports distances from the 265 m hull’s stern while keeping walk coordinates local', () => {
    expect(boardingDeck(1)).toMatchObject({ z:165, stationM:193 });
    expect(boardingDeck(9)).toMatchObject({ z:130, stationM:158, height:7 });
    expect(boardingDeck(20)).toMatchObject({ z:86, stationM:114 });
    expect(aftDecks.map(deck => deck.stationM)).toEqual([107,103,99,95,91]);
    for (const [i,deck] of aftDecks.entries()) {
      expect(boardingDeck(21+i)).toBe(deck);
      expect(deck.id).toBe('D'+(21+i));
      expect(enter(deck).crew.ceiling).toBeCloseTo(i ? 3.76 : 3.52);
    }
    for (const deck of carrierDecks) expect(deck.stationM - deck.z).toBe(28);
  });

  it('shows the matching avionics panel from each D01 stop with a clear line of sight', () => {
    const deck = boardingDeck(1);
    const room = root.getObjectByName(deck.id)!;
    room.updateWorldMatrix(true,true);
    for (const [i,panel] of [avionicsPanels.receiver,avionicsPanels.tracking,avionicsPanels.diagnostics].entries()) {
      const { crew,yaw,pitch } = enter(deck,i);
      const eye = crew.position.clone();
      eye.z += deck.z;
      const center = new Vector3(panel.x,panel.y,deck.z + panel.z);
      const direction = center.clone().sub(eye);
      expect(direction.angleTo(new Vector3(Math.cos(yaw),Math.sin(yaw),Math.tan(pitch)))).toBeLessThan(.3);
      const hit = new Raycaster(eye,direction.normalize()).intersectObject(room)[0];
      expect(hit.point.distanceTo(center)).toBeLessThan(.01);
    }
  });

  it('walks in armor from Port to D01 tracking and diagnostics, stopping at the racks', () => {
    const { crew,go,load } = fromLift(boardingDeck(1),true);
    for (const {x,y} of walkStations.D01!.slice(1)) {
      go(x,0);
      go(x,y);
      const sign = Math.sign(y);
      crew.step(2,new Vector3(0,sign,0),load);
      expect(crew.position.y*sign).toBeGreaterThan(Math.abs(y));
      expect(crew.position.y*sign).toBeLessThan(avionicsPanels.receiver.y);
      go(x,0);
    }
  });

  it('can float over the D01 test bench up to the display', () => {
    const { crew } = enter(boardingDeck(1),2);
    const forward = new Vector3(0,1,0);
    crew.step(1.2,forward,coast);
    const bench = crew.position.y;
    crew.setBoots(false,coast);
    crew.position.z = 3.05;
    crew.step(1,forward,coast);
    expect(crew.position.y).toBeGreaterThan(bench+.4);
    expect(crew.position.y).toBeCloseTo(avionicsPanels.diagnostics.y-.25,1);
  });

  it('keeps the three flight stations beside the armored command capsule', () => {
    expect(flightScreens).toHaveLength(3);
    for (const [i, [x,y]] of [[-14.41,6.685],[-9.45,6.685],[-11.93,2.935]].entries()) {
      expect(flightScreens[i].distanceTo(new Vector3(x,y,131.61))).toBeLessThan(.001);
    }
  });

  it('faces each D09 seat toward its own display and releases it onto the same level', () => {
    const watch = (role:string) => capsuleScreens.find(p => p.kind === 'main' && p.role === role)!;
    const displays = [
      { name:'Navigator', screen:watch('nav'), upper:true },
      { name:'Watch pilot', screen:watch('helm'), upper:true },
      ...['Pilot','Flight navigator','Flight director'].map((name,i) => ({ name, screen:flightScreens[i], upper:false })),
    ];
    expect(bridgeSeats).toHaveLength(displays.length);
    for (const { name, screen, upper } of displays) {
      const seat = bridgeSeats.find(s => s.name === name)!;
      const stop = walkStations.D09!.find(s => s.name === seat.station);
      expect(stop,name).toBeDefined();
      expect(stop?.z ?? 0,name).toBeCloseTo(upper ? watchPlatform.height : 0);
      // Couch +Y faces the display. The seated eye sits 8 cm behind the anchor.
      const reach = upper ? 1.1 : 1.435;
      expect(screen.x,name).toBeCloseTo(seat.x - reach*Math.sin(seat.yaw),3);
      expect(screen.y,name).toBeCloseTo(seat.y + reach*Math.cos(seat.yaw),3);
      const rise = screen.z - (upper ? 0 : boardingDeck(9).z) - seat.z - 1.49;
      expect(rise,name).toBeCloseTo(upper ? 0 : .038,3);
      expect(Math.abs(Math.atan2(rise,reach+.08)-seat.pitch),name).toBeLessThan(65*Math.PI/360);
    }
  });

  it.each(carrierDecks)('starts clear of fittings and can move on $id', deck => {
    const { crew, yaw } = enter(deck);
    const start = crew.position.clone();
    crew.step(.1,new Vector3(),coast);
    expect(crew.boots).toBe(true);
    expect(crew.grounded).toBe(true);
    expect(crew.position).toEqual(start);
    crew.step(.4,new Vector3(Math.cos(yaw),Math.sin(yaw),0),coast);
    expect(crew.position.distanceTo(start)).toBeGreaterThan(.27);
  });

  it('keeps every alternate walk entry clear of the surrounding equipment', () => {
    for (const deck of carrierDecks) {
      walkStations[deck.id]?.forEach(({name}, i) => {
        const { crew, yaw } = enter(deck,i);
        const start = crew.position.clone();
        crew.step(.1,new Vector3(),coast);
        expect(crew.grounded,name).toBe(true);
        expect(crew.position,name).toEqual(start);
        crew.step(.4,new Vector3(Math.cos(yaw),Math.sin(yaw),0),coast);
        expect(crew.position.distanceTo(start),name).toBeGreaterThan(.27);
      });
    }
  });

  it.each(carrierDecks)('opens every lift on a clear landing inside $id, including in armor', deck => {
    for (const lift of liftStops) {
      const { crew,yaw } = enter(deck,lift);
      const { x,y } = crew.position;
      expect([x,y]).toEqual([lift.side*17,0]);
      expect(nearbyLift(crew,yaw)).toBe(lift);
      expect(nearbyLift(crew,yaw+Math.PI)).toBeUndefined();
      crew.wear(new SuitPhysics(),coast);
      crew.step(.1,new Vector3(),coast);
      expect(crew.position.toArray()).toEqual([x,y,crew.eyeHeight]);
      expect(crew.grounded).toBe(true);
      const forward = new Vector3(Math.cos(yaw),Math.sin(yaw),0);
      crew.step(.4,forward,coast);
      expect(lift.side*(crew.position.x-x)).toBeGreaterThan(.27);
    }
  });

  it.each(carrierDecks)('connects Port and Freight through the center of $id in boots and armor', deck => {
    for (const armored of [false,true]) {
      const [start,end] = armored ? [freight,port] : [port,freight];
      const { crew,go } = fromLift(deck,armored,start);
      // The protected D09 passage turns around the CIC and bridge walls.
      if (deck.id === 'D09') {
        go(start.x,-3.43);
        go(0,-3.43);
      }
      go(0,0);
      go(0,-4.35);
      expect(nearbyLift(crew,Math.PI/2)).toBeUndefined();
      go(0,0);
      if (deck.id === 'D09') {
        go(0,-3.43);
        go(end.x,-3.43);
      }
      go(end.x+end.side*.3,0);
      expect(nearbyLift(crew,end.yaw)).toBe(end);
    }
  });

  it('crosses the former shaft and stops at the closed freight door and pressure hull', () => {
    const { crew } = enter(boardingDeck(1));
    crew.step(2,new Vector3(-1,0,0),coast);
    expect(crew.position.x).toBeLessThan(-1.5);
    crew.step(10,new Vector3(1,0,0),coast);
    expect(crew.position.x).toBeCloseTo(19.3895); // Closed freight door in front of the shell.
    crew.position.set(15,13,1.65);
    crew.step(2,new Vector3(0,1,0),coast);
    expect(crew.position.y).toBeCloseTo(14.32);
  });

  it.each(aftDecks)('blocks the tank recesses on both sides of each corner on $id', deck => {
    const { crew } = enter(deck);
    for (const sx of [-1,1]) for (const sy of [-1,1]) {
      // Approach from the lift corridor, then from the service aisle.
      crew.position.set(sx*6,0,crew.eyeHeight);
      crew.step(2,new Vector3(0,sy,0),coast);
      expect(sy*crew.position.y).toBeCloseTo(2.85-.25);
      crew.position.set(sx*3.5,sy*4.35,crew.eyeHeight);
      crew.step(2,new Vector3(sx,0,0),coast);
      expect(sx*crew.position.x).toBeCloseTo(5.25-.25);
    }
  });

  it('faces the installed dorsal and ventral equipment from each aft service stop', () => {
    const names = [
      ['Plates','Shoring'], ['Cartridges','Filters'], ['Breakers','Feeders'],
      ['Test stands','Impellers'], ['Returns','Decontamination'],
    ];
    for (const [i,deck] of aftDecks.entries()) {
      const room = root.getObjectByName(deck.id)!;
      room.updateWorldMatrix(true,true);
      expect(walkStations[deck.id].map(stop => stop.name)).toEqual(names[i]);
      for (const [j,name] of names[i].entries()) {
        const { crew,yaw,pitch } = enter(deck,j);
        const eye = crew.position.clone();
        eye.z += deck.z;
        const direction = new Vector3(Math.cos(yaw),Math.sin(yaw),Math.tan(pitch)).normalize();
        const hit = new Raycaster(eye,direction).intersectObject(room)[0];
        const sign = j ? -1 : 1;
        expect(hit,name).toBeDefined();
        expect(sign*hit.point.x,name).toBeGreaterThan(2);
        expect(sign*hit.point.y,name).toBeGreaterThan(5.4);
      }
    }
  });

  it.each([-1,1])('can walk from engineering through hatch %i to both pumps and the central bridge', side => {
    const { crew } = enter(boardingDeck(20));
    const gravity = () => new Vector3(0,0,-3.73);
    const go = (x:number,y:number) => {
      const end = new Vector3(side*x,y,1.65);
      for (let i=0; i<100 && crew.position.distanceTo(end)>.055; i++) {
        const error = end.clone().sub(crew.position);
        crew.step(.1,error.clampLength(0,1),gravity);
      }
      expect(crew.position.distanceTo(end), 'walking to '+end.toArray()).toBeLessThan(.06);
      expect(crew.grounded).toBe(true);
    };
    go(0,6);
    go(10.39,6);
    crew.step(1,new Vector3(0,-1,0),gravity);
    expect(crew.position.y).toBeGreaterThan(4.86); // Guardrail stops a fall onto the headers.
    go(10.39,6);
    go(7.86,6);
    go(7.86,-6);
    go(10.39,-6);
    go(7.86,-6);
    go(7.86,-2.8);
    go(0,-2.8);
    go(0,-12.5);
  });

  it.each([-1,1])('stops on the sloping upper bulkhead at side %i', side => {
    const { crew } = enter(boardingDeck(1));
    const normal = new Vector3(side * 21,14.5,0).normalize();
    const wall = new Vector3(side * 17.94,14.57 - 1.74 * 21 / 14.5,1.65);
    crew.position.copy(wall).addScaledVector(normal,-1);
    crew.step(2,normal,coast);
    expect(crew.position.distanceTo(wall)).toBeCloseTo(.25);
  });

  it('keeps the D09 boarding aisle separated from command reserves', () => {
    const { crew } = enter(boardingDeck(9),walkStations.D09.findIndex(s => s.name === 'Boarding'));
    crew.step(.4,new Vector3(0,-1,0),coast);
    crew.step(2,new Vector3(1,0,0),coast);
    expect(crew.position.x).toBeGreaterThan(1.4);
    expect(crew.position.x).toBeLessThan(2);
    expect(crew.velocity.x).toBeCloseTo(0);
  });

  it.each([false,true])('walks from Freight through both enclosed CIC entrances and the separate bridge with armor %s', armored => {
    const { go } = fromLift(boardingDeck(9),armored,freight);
    const route = [
      [freight.x,-3.43],
      [6.52,-3.43],[6.52,6.2],[0,6.42], // Starboard corridor and CIC
      [-6.91,6.2],[-6.91,.4],[-9.23,.4], // Port collar and bridge aisle
      [-9.23,-3.43],[0,-3.43],[0,-10.65], // Protected passage to Chariot 03
    ];
    for (const [x,y] of route) go(x,y);
  });

  it.each([false,true])('visits D09 communications, damage control and both local reserves with armor %s', armored => {
    const { crew,go } = fromLift(boardingDeck(9),armored);
    const stop = (name:string) => walkStations.D09.find(s => s.name === name)!;
    const comms = stop('Comms'), response = stop('Response');
    go(port.x,-3.43);
    go(comms.x,-3.43);
    go(comms.x,comms.y);
    go(comms.x,response.y);
    go(response.x,response.y);
    go(comms.x,response.y);
    go(comms.x,-3.43);
    for (const {x,y} of [stop('Air'),stop('Water')]) {
      go(x,-3.43);
      go(x,y);
      go(x,-3.43);
    }
    go(port.x,-3.43);
    go(port.x-.3,0);
    expect(nearbyLift(crew,port.yaw)).toBe(port);
  });

  it.each([boardingDeck(20), ...aftDecks])('visits the service stops between Port and Freight on $id in boots and armor', deck => {
    for (const armored of [false,true]) {
      const { crew,go } = fromLift(deck,armored);
      const stops = walkStations[deck.id];
      go(0,0);
      if (deck.id === 'D20') {
        const control = stops.find(s => s.name === 'Control')!;
        const yard = stops.find(s => s.name === 'Switchyard')!;
        const service = stops.find(s => s.name === 'Service')!;
        go(control.x,control.y);
        go(0,yard.y);
        go(yard.x,yard.y);
        go(service.x,service.y);
      } else {
        const [dorsal,ventral] = stops;
        go(ventral.x,ventral.y);
        go(dorsal.x,dorsal.y);
      }
      go(0,0);
      go(freight.x+.3,0);
      expect(nearbyLift(crew,freight.yaw)).toBe(freight);
    }
  });

  it('keeps a floating crew member below the starboard corridor roof and inside its bulkhead', () => {
    const { crew } = enter(boardingDeck(9));
    crew.position.set(6.52,2,crew.eyeHeight);
    crew.setBoots(false,coast);
    crew.step(1,new Vector3(0,0,1),coast);
    expect(crew.position.z).toBeGreaterThan(2.2);
    expect(crew.position.z).toBeLessThan(2.8);
    crew.step(1.5,new Vector3(-1,0,0),coast);
    expect(crew.position.x).toBeGreaterThan(5.19);
    expect(crew.position.x).toBeLessThan(6);
  });

  it('respects the raised bridge ceiling and cabin bunks', () => {
    const bridge = enter(boardingDeck(9)).crew;
    bridge.step(4,new Vector3(0,0,1),coast);
    expect(bridge.position.z).toBeLessThan(5.6);
    expect(bridge.position.z).toBeGreaterThan(4.1);
    const bunks = enter(boardingDeck(3)).crew;
    bunks.position.set(6,8,1.65);
    bunks.step(2,new Vector3(0,-1,0),coast);
    expect(bunks.position.y).toBeCloseTo(7.2815); // Boot bench in the passage
    bunks.position.set(4.75,4.8,1.65);
    bunks.step(2,new Vector3(1,0,0),coast);
    expect(bunks.position.x).toBeCloseTo(5.779); // Bunks inside the cabin
  });

  it.each([
    { gravity:0, boots:true },
    { gravity:3.73, boots:true },
    { gravity:3.73, boots:false },
  ])('climbs from command to watch and returns underneath it at $gravity m/s² with boots $boots', ({gravity, boots}) => {
    const { crew } = enter(boardingDeck(9));
    const load = () => new Vector3(0,0,-gravity);
    if (!boots) crew.setBoots(false,load);
    function walkTo(x:number,y:number,eye = 1.65) {
      const target = new Vector3(x,y,eye);
      const onStairs = eye > crew.eyeHeight || crew.position.z > crew.eyeHeight;
      for (let i=0; i<100 && crew.position.distanceTo(target)>.05; i++) {
        const direction = target.clone().sub(crew.position).setZ(0);
        crew.step(.08,direction.clampLength(0,1),load);
        expect(crew.grounded).toBe(true);
        // Check the modeled slope in both directions, and the lower route
        // under the slab separately, even where the two paths share x,y.
        expect(crew.position.z).toBeCloseTo(onStairs ? stairEye(crew.position.y) : crew.eyeHeight,6);
      }
      expect(crew.position.distanceTo(target), 'walking to ' + target.toArray()).toBeLessThan(.06);
      expect(crew.grounded).toBe(true);
    }
    walkTo(1.82,3.7);
    walkTo(1.82,6.48);
    walkTo(0,6.48);
    walkTo(0,10.9,4.3);
    walkTo(0,6.48);
    walkTo(1.22,6.48);
    walkTo(1.22,9.99);
    walkTo(0,10.6);
  });

  it('brakes on the stairs in free fall and walks from Watch to the command table and back', () => {
    const { crew, forward } = fromWatch();
    expect(crew.position.z).toBeCloseTo(4.3);
    crew.step(.6,forward,coast);
    const moving = crew.position.clone();
    expect(moving.y).toBeLessThan(watchPlatform.top);
    expect(crew.velocity.y).toBeLessThan(0);
    crew.step(.8,new Vector3(),coast);
    const stopped = crew.position.clone();
    expect(stopped.y).toBeGreaterThan(watchPlatform.start);
    expect(stopped.z).toBeLessThan(moving.z);
    expect(stopped.z).toBeCloseTo(stairEye(stopped.y));
    expect(crew.grounded).toBe(true);
    expect(crew.velocity.length()).toBeCloseTo(0);
    crew.step(.5,new Vector3(),coast);
    expect(crew.position).toEqual(stopped);
    crew.step(2,forward,coast);
    expect(crew.position.z).toBeCloseTo(1.65);
    expect(crew.grounded).toBe(true);
    expect(crew.position.y).toBeLessThan(watchPlatform.start);
    expect(crew.position.y).toBeGreaterThan(5.32); // Blocked by the table.
    expect(crew.velocity.y).toBeCloseTo(0);
    crew.step(2,forward.negate(),coast);
    expect(crew.position.y).toBeGreaterThan(watchPlatform.top);
    expect(crew.position.z).toBeCloseTo(4.3);
    expect(crew.grounded).toBe(true);
  });

  it('walks down from the standing Navigator entry to Command while coasting', () => {
    const navigator = walkStations.D09!.findIndex(s => s.name === 'Navigator');
    const { crew } = enter(boardingDeck(9),navigator);
    expect(crew.position.z).toBeCloseTo(4.3);
    const downhill = new Vector3(0,-1,0);
    crew.step(1.25,downhill,coast);
    expect(crew.position.y).toBeGreaterThan(watchPlatform.start);
    expect(crew.position.y).toBeLessThan(watchPlatform.top);
    expect(crew.position.z).toBeCloseTo(stairEye(crew.position.y));
    expect(crew.grounded).toBe(true);
    crew.step(1.5,downhill,coast);
    expect(crew.position.y).toBeLessThan(watchPlatform.start);
    expect(crew.position.z).toBeCloseTo(1.65);
    expect(crew.grounded).toBe(true);
  });

  it('reverses on the stairs without losing contact or instantly canceling momentum', () => {
    const { crew, forward } = fromWatch();
    crew.step(.7,forward,coast);
    const turningHeight = crew.position.z;
    const reverse = forward.negate();
    crew.step(.2,reverse,coast);
    expect(crew.velocity.y).toBeLessThan(0);
    expect(crew.position.z).toBeLessThan(turningHeight);
    expect(crew.position.z).toBeCloseTo(stairEye(crew.position.y));
    expect(crew.grounded).toBe(true);
    crew.step(1.4,reverse,coast);
    expect(crew.position.y).toBeGreaterThan(watchPlatform.top);
    expect(crew.position.z).toBeCloseTo(4.3);
    expect(crew.grounded).toBe(true);
  });

  it.each([0,3.73])('follows the slope while sliding against a handrail at %f m/s²', gravity => {
    const { crew, forward } = fromWatch(Math.PI/12); // Brush the middle rail post.
    const field = () => new Vector3(0,0,-gravity);
    for (let i=0; i<120 && crew.position.y>watchPlatform.start; i++) {
      crew.step(1/60,forward,field);
      expect(crew.grounded).toBe(true);
      expect(crew.position.x).toBeLessThan(watchPlatform.stairWidth/2);
      expect(crew.position.z).toBeCloseTo(stairEye(crew.position.y),6);
    }
    expect(crew.position.y).toBeLessThanOrEqual(watchPlatform.start);
  });

  it.each([
    { surface:'stairs', drift:.8, minY:watchPlatform.start, maxY:watchPlatform.top },
    { surface:'lower deck', drift:1.7, minY:5.32, maxY:watchPlatform.start },
  ])('settles onto the $surface after floating from Watch with boots off', ({drift,minY,maxY}) => {
    const { crew, forward } = fromWatch();
    crew.setBoots(false,coast);
    crew.step(drift,forward,coast);
    const floating = crew.position.clone();
    expect(floating.y).toBeLessThan(maxY);
    expect(floating.z).toBeCloseTo(4.3);
    expect(crew.grounded).toBe(false);
    crew.setBoots(true,coast);
    expect(crew.position).toEqual(floating);
    crew.step(.5,new Vector3(),coast);
    expect(crew.grounded).toBe(false);
    expect(crew.position.z).toBeLessThan(floating.z);
    expect(crew.position.z).toBeGreaterThan(crew.eyeHeight);
    crew.step(2,new Vector3(),coast);
    expect(crew.grounded).toBe(true);
    expect(crew.position.y).toBeGreaterThan(minY);
    expect(crew.position.y).toBeLessThan(maxY);
    expect(crew.position.z).toBeCloseTo(stairEye(crew.position.y));
    expect(crew.velocity.length()).toBeCloseTo(0);
  });

  it.each([11,12])('stops at the squad tables on deck %i', number => {
    const squad = enter(boardingDeck(number)).crew;
    for (const side of [-1,1]) {
      squad.position.set(2.7,side*5.97,1.65);
      squad.step(2,new Vector3(1,0,0),coast);
      expect(squad.position.x).toBeCloseTo(6.916 - 2.94/2 - .25);
    }
  });

  it('keeps a clear aisle between the two banks of Force Recon suits', () => {
    const { crew } = enter(boardingDeck(13));
    crew.position.set(2.7,5.95,1.65);
    crew.step(9,new Vector3(1,0,0),coast);
    // Beyond the sixth pair of suits, the privacy screen closes the aisle.
    expect(crew.position.x).toBeGreaterThan(15.5);
    expect(crew.position.x).toBeLessThan(16.31);
  });
});

describe('Goliath boarding', () => {
  const recon = boardingDeck(13);
  it('preserves all twelve rack suits for individual removal from the aisle only', () => {
    expect(racks.size).toBe(12);
    const { crew } = enter(recon,1);
    for (const rack of racks.values()) {
      expect(rack.parent?.userData.deck).toBe('D13');
      const side = Math.sign(rack.position.y - 5.95);
      const face = side*Math.PI/2;
      crew.position.set(rack.position.x,5.95,crew.eyeHeight);
      expect(suitRack(racks,crew,face)).toBe(rack);
      crew.position.y = rack.position.y + side*1.7;
      expect(suitRack(racks,crew,face)).toBeUndefined();
    }
  });

  it.each([0,1])('equips at station %i and walks out of reach with the camera clear', index => {
    const { crew, yaw } = enter(recon,index);
    expect(suitRack(racks,crew,yaw)).toBeDefined();
    crew.setBoots(false,coast);
    const suit = new SuitPhysics();
    crew.wear(suit,coast);
    const camera = new PerspectiveCamera();
    camera.up.set(0,0,1);
    const mode = new SuitCamera();
    expect(mode.follow(camera,crew,Math.PI,-.19)).toBe(true);
    expect(camera.position.x - crew.position.x).toBeGreaterThan(2);
    crew.step(3,new Vector3(-1,0,0),coast);
    expect(crew.position.x).toBeLessThan(4);
    expect(suitRack(racks,crew,yaw)).toBeUndefined();
    expect(crew.suit).toBe(suit);
    expect(crew.grounded).toBe(true);
    crew.wear(undefined,coast);
    expect(crew.position.z).toBe(1.65);
    expect(crew.boots).toBe(false);
    expect(crew.grounded).toBe(false);
  });

  it('restores the default crew boots after leaving a suit with its magnets off', () => {
    const { crew } = enter(recon);
    crew.wear(new SuitPhysics(),coast);
    crew.setBoots(false,coast);
    expect(crew.grounded).toBe(false);
    crew.wear(undefined,coast);
    expect(crew.boots).toBe(true);
    expect(crew.grounded).toBe(true);
    expect(crew.position.z).toBe(1.65);
  });

  function armoredWalk(station = 0) {
    const { crew } = enter(recon,station);
    const load = () => new Vector3(0,0,-3.73);
    crew.wear(new SuitPhysics(),load);
    return function walkTo(x:number, y:number) {
      const target = new Vector3(x,y,crew.eyeHeight);
      for (let i=0; i<80 && crew.position.distanceTo(target)>.04; i++) {
        crew.step(.08,target.clone().sub(crew.position).clampLength(0,1),load);
      }
      expect(crew.position.distanceTo(target),'D13 at '+[x,y]).toBeLessThan(.05);
      expect(crew.grounded).toBe(true);
    };
  }

  it('walks in armor from the service aisle into all three cabins behind the racks', () => {
    const walkTo = armoredWalk();
    // Turn around the inboard end of the shop, then visit each bunk room.
    walkTo(3.45,5.96);
    walkTo(3.45,9.85);
    for (const x of [4.445,9.105,13.765]) {
      walkTo(x,9.85);
      walkTo(x,11.8);
      walkTo(x,9.85);
    }
  });

  it('walks in armor from the D13 racks across the passage to prep, testing and Chariot 02 boarding', () => {
    const stations = walkStations.D13!;
    const prep = stations.find(s => s.name === 'Prep')!;
    const bench = stations.find(s => s.name === 'Test bench')!;
    const lock = stations.find(s => s.name === 'Boarding')!;
    expect(walkStations.D09.some(s => s.name === prep.name || s.name === bench.name)).toBe(false);
    const walkTo = armoredWalk(stations.findIndex(s => s.name === 'Goliath'));
    walkTo(3.45,5.95);
    walkTo(3.45,0);
    walkTo(3.45,-4.85);
    walkTo(prep.x,-4.85);
    walkTo(prep.x,prep.y);
    walkTo(bench.x,bench.y);
    walkTo(11.93,-3.34);
    walkTo(11.93,-4.85);
    walkTo(prep.x,-4.85);
    walkTo(lock.x,-4.85);
    walkTo(lock.x,lock.y);
    walkTo(0,-11);
  });

  it('settles at walk entries across the ship without losing the shared suit', () => {
    const suit = new SuitPhysics();
    const problems = [];
    for (const deck of carrierDecks) {
      const stations = walkStations[deck.id] ?? [{name:deck.name}];
      for (const [i, station] of stations.entries()) {
        const { crew } = enter(deck,i);
        // The suit resolves shoulder overlap immediately, before the first step.
        const start = crew.position.clone();
        const feet = start.z - crew.eyeHeight;
        crew.wear(suit,coast);
        start.z = feet + crew.eyeHeight;
        if (crew.position.distanceTo(start) > .001) {
          problems.push([deck.id,station.name,'displaced on wear',start.toArray(),crew.position.toArray()]);
        }
        crew.step(.2,new Vector3(),coast);
        expect(crew.suit).toBe(suit);
        if (!crew.grounded || crew.position.distanceTo(start) > .01) {
          problems.push([deck.id,station.name,'unstable',start.toArray(),crew.position.toArray()]);
        }
        for (const o of crew.obstacles) {
          const {x,y,z} = crew.position;
          if ((o.minZ ?? 0) > z + .159 || (o.maxZ ?? Infinity) < z - crew.eyeHeight + .001) continue;
          const dx = x - o.x, dy = y - o.y;
          const ex = Math.max(0,Math.abs(dx*o.c + dy*o.s) - o.hx);
          const ey = Math.max(0,Math.abs(dy*o.c - dx*o.s) - o.hy);
          if (Math.hypot(ex,ey) < .474) {
            problems.push([deck.id,station.name,'overlap',start.toArray(),Math.hypot(ex,ey)]);
            break;
          }
        }
      }
    }
    expect(problems).toEqual([]);
  });
});
