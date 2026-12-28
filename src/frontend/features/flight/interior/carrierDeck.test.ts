import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { boardingDeck, carrierDecks, carrierInterior, walkStations } from './carrierDeck';

const { enter, flightScreens, bridgeScreens } = carrierInterior();
const coast = () => new Vector3();

describe('Scirocco boarding', () => {
  it('uses the shipyard deck numbers and sends invalid requests to the bridge', () => {
    expect(carrierDecks).toHaveLength(20);
    expect(boardingDeck(1).name).toBe('Flight deck');
    expect(boardingDeck(2).name).toBe('Bridge / CIC');
    expect(boardingDeck(3).name).toBe('Crew quarters');
    for (const n of [11,12]) expect(boardingDeck(n).name).toBe('Marine quarters');
    expect(boardingDeck(13).name).toBe('Force Recon');
    for (const n of [0,-1,1.4,21,NaN,Infinity]) expect(boardingDeck(n)).toBe(boardingDeck(2));
  });

  it('reports distances from the 265 m hull’s stern while keeping walk coordinates local', () => {
    expect(boardingDeck(1)).toMatchObject({ z:165, stationM:193 });
    expect(boardingDeck(2)).toMatchObject({ z:158, stationM:186 });
    expect(boardingDeck(20)).toMatchObject({ z:86, stationM:114 });
    for (const deck of carrierDecks) expect(deck.stationM - deck.z).toBe(28);
  });

  it('separates the pilot, navigator and director displays from the CIC consoles', () => {
    expect(bridgeScreens).toHaveLength(36);
    expect(bridgeScreens.every(p => p.z > boardingDeck(2).z && p.z < boardingDeck(1).z)).toBe(true);
    expect(flightScreens).toHaveLength(3);
    for (const [i, [x,y]] of [[-2.48,10.435],[2.48,10.435],[0,6.685]].entries()) {
      expect(flightScreens[i].distanceTo(new Vector3(x,y,166.61))).toBeLessThan(.001);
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
    const bridge = enter(boardingDeck(2)).crew;
    bridge.step(4,new Vector3(0,0,1),coast);
    expect(bridge.position.z).toBeCloseTo(6.56);
    const bunks = enter(boardingDeck(3)).crew;
    bunks.position.set(6,8,1.65);
    bunks.step(2,new Vector3(0,-1,0),coast);
    expect(bunks.position.y).toBeCloseTo(6.67);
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
