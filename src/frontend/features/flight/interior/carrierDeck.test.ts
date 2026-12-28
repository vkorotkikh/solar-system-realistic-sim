import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { boardingDeck, carrierDecks, carrierInterior, walkStations } from './carrierDeck';

const { enter, screens } = carrierInterior();
const coast = () => new Vector3();

describe('Scirocco boarding', () => {
  it('uses the shipyard deck numbers and sends invalid requests to the bridge', () => {
    expect(carrierDecks).toHaveLength(20);
    expect(screens).toHaveLength(36);
    expect(boardingDeck(3).name).toBe('Crew quarters');
    expect(boardingDeck(11).name).toBe('Troop decks');
    for (const n of [0,-1,1.4,21,NaN,Infinity]) expect(boardingDeck(n).name).toBe('Bridge');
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

  it('respects the raised bridge ceiling, bunks and troop couches', () => {
    const bridge = enter(boardingDeck(2)).crew;
    bridge.step(4,new Vector3(0,0,1),coast);
    expect(bridge.position.z).toBeCloseTo(6.56);
    const bunks = enter(boardingDeck(3)).crew;
    bunks.position.set(6,8,1.65);
    bunks.step(2,new Vector3(0,-1,0),coast);
    expect(bunks.position.y).toBeCloseTo(6.67);
    const squad = enter(boardingDeck(11)).crew;
    squad.position.set(2.7,4.5,1.65);
    squad.step(2,new Vector3(1,0,0),coast);
    // The upper bay has 1 m wide couches centered on the same first row.
    expect(squad.position.x).toBeCloseTo(6 - .5 - .25);
    squad.position.set(2.7,-4.5,1.65);
    squad.step(2,new Vector3(1,0,0),coast);
    expect(squad.position.x).toBeCloseTo(5.065);
  });
});
