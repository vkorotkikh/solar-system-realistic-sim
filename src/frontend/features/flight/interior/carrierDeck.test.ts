import { PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { scirocco } from '../vehicles';
import { boardingDeck, carrierDecks, carrierInterior, suitRack, walkStations } from './carrierDeck';
import { cabinLoads } from './carrierMarkings';
import { SuitPhysics } from './suitPhysics';
import { SuitCamera } from './suitCamera';

const { enter, flightScreens, racks } = carrierInterior();
const coast = () => new Vector3();

describe('Scirocco boarding', () => {
  it('uses the shipyard deck numbers and sends invalid requests to the bridge', () => {
    expect(carrierDecks).toHaveLength(20);
    expect(boardingDeck(1).name).toBe('Avionics');
    expect(boardingDeck(2).name).toBe('Briefing');
    expect(boardingDeck(9).name).toBe('Bridge / CIC');
    expect(boardingDeck(3).name).toBe('Crew quarters');
    for (const n of [11,12]) expect(boardingDeck(n).name).toBe('Marine quarters');
    expect(boardingDeck(13).name).toBe('Force Recon');
    for (const n of [0,-1,1.4,21,NaN,Infinity]) expect(boardingDeck(n)).toBe(boardingDeck(9));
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
    for (const deck of carrierDecks) expect(deck.stationM - deck.z).toBe(28);
  });

  it('keeps the three flight stations beside the armored command capsule', () => {
    expect(flightScreens).toHaveLength(3);
    for (const [i, [x,y]] of [[-14.41,6.685],[-9.45,6.685],[-11.93,2.935]].entries()) {
      expect(flightScreens[i].distanceTo(new Vector3(x,y,131.61))).toBeLessThan(.001);
    }
  });

  it.each(carrierDecks)('starts clear of fittings and can move on $id', deck => {
    const { crew, yaw } = enter(deck);
    const start = crew.position.clone();
    crew.step(.1,new Vector3(),coast);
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
        expect(crew.position,name).toEqual(start);
        crew.step(.4,new Vector3(Math.cos(yaw),Math.sin(yaw),0),coast);
        expect(crew.position.distanceTo(start),name).toBeGreaterThan(.27);
      });
    }
  });

  it('keeps the crew inside the pressure hull and clear of the lift', () => {
    const { crew } = enter(boardingDeck(1));
    crew.step(2,new Vector3(-1,0,0),coast);
    expect(crew.position.x).toBeCloseTo(2.25);
    crew.step(10,new Vector3(1,0,0),coast);
    expect(crew.position.x).toBeCloseTo(19.43);
    crew.position.set(15,13,1.65);
    crew.step(2,new Vector3(0,1,0),coast);
    expect(crew.position.y).toBeCloseTo(14.32);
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

  it('respects the raised bridge ceiling and cabin bunks', () => {
    const bridge = enter(boardingDeck(9)).crew;
    bridge.step(4,new Vector3(0,0,1),coast);
    expect(bridge.position.z).toBeLessThan(5.6);
    expect(bridge.position.z).toBeGreaterThan(4.1);
    const bunks = enter(boardingDeck(3)).crew;
    bunks.position.set(6,8,1.65);
    bunks.step(2,new Vector3(0,-1,0),coast);
    expect(bunks.position.y).toBeCloseTo(6.67);
  });

  it('climbs from the command table to the flight watch and returns underneath it', () => {
    const { crew } = enter(boardingDeck(9));
    const load = () => new Vector3(0,0,-3.73);
    function walkTo(x:number,y:number,eye = 1.65) {
      const target = new Vector3(x,y,eye);
      for (let i=0; i<100 && crew.position.distanceTo(target)>.05; i++) {
        const direction = target.clone().sub(crew.position).setZ(0);
        crew.step(.08,direction.clampLength(0,1),load);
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
    expect(crew.grounded).toBe(false);
  });

  it('walks in armor from the service aisle into all three cabins behind the racks', () => {
    const { crew } = enter(recon);
    const load = () => new Vector3(0,0,-3.73);
    crew.wear(new SuitPhysics(),load);
    function walkTo(x:number, y:number) {
      const target = new Vector3(x,y,crew.eyeHeight);
      for (let i=0; i<80 && crew.position.distanceTo(target)>.04; i++) {
        crew.step(.08,target.clone().sub(crew.position).clampLength(0,1),load);
      }
      expect(crew.position.distanceTo(target),'D13 at '+[x,y]).toBeLessThan(.05);
      expect(crew.grounded).toBe(true);
    }
    // Turn around the inboard end of the shop, then visit each bunk room.
    walkTo(3.45,5.96);
    walkTo(3.45,9.85);
    for (const x of [4.445,9.105,13.765]) {
      walkTo(x,9.85);
      walkTo(x,11.8);
      walkTo(x,9.85);
    }
  });

  it('settles at walk entries across the ship without losing the shared suit', () => {
    const suit = new SuitPhysics();
    const problems = [];
    for (const deck of carrierDecks) {
      const stations = walkStations[deck.id] ?? [{name:deck.name}];
      for (const [i, station] of stations.entries()) {
        const { crew } = enter(deck,i);
        crew.wear(suit,coast);
        const start = crew.position.clone();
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
