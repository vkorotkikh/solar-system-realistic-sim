import { Group, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { deckSection, stackIndex } from '../../../../../backend/shipyard/Martian/assault-carrier/deckTour.mjs';
import { boardingDeck, carrierInterior, liftStops, nearbyLift, walkStations } from './carrierDeck';
import { SuitPhysics } from './suitPhysics';

const { enter, root } = carrierInterior();
const [port,freight] = liftStops;

describe.each([14,15,18,19])('D%i dorsal passage', number => {
  const deck = boardingDeck(number);
  const stop = walkStations[deck.id].find(s => s.name === 'Spine')!;
  it.each([false,true])('walks from Port to the dorsal bench and back to Freight with armor %s', armored => {
    expect(stop.y).toBeGreaterThan(26.25);
    const { crew } = enter(deck,port);
    const field = () => new Vector3(0,0,armored ? -3.73 : 0);
    if (armored) crew.wear(new SuitPhysics(),field);
    function go(x:number,y:number) {
      const target = new Vector3(x,y,crew.eyeHeight);
      for (let i=0; i<250 && crew.position.distanceTo(target)>.025; i++) {
        crew.step(.08,target.clone().sub(crew.position).clampLength(0,1),field);
      }
      expect(crew.grounded).toBe(true);
      const description = deck.id + ' at ' + [x,y] + (armored ? ' in armor' : ' in boots');
      expect(crew.position.distanceTo(target),description).toBeLessThan(.035);
    }
    go(0,0);
    go(stop.x,stop.y);
    go(0,30.4);
    crew.step(2,new Vector3(0,1,0),field);
    expect(crew.position.y).toBeGreaterThan(30.5);
    expect(crew.position.y).toBeLessThan(31.13);
    go(0,20);
    crew.step(2,new Vector3(-1,0,0),field);
    expect(crew.position.x).toBeLessThan(-.7);
    expect(crew.position.x).toBeGreaterThan(-1.5);
    go(0,20);
    go(0,0);
    go(freight.x+.3,0);
    expect(nearbyLift(crew,freight.yaw)).toBe(freight);
  });
});

it.each([16,17])('retains the closed dorsal pressure wall on D%i', number => {
  const deck = boardingDeck(number);
  expect(walkStations[deck.id].some(s => s.name === 'Spine')).toBe(false);
  const { crew } = enter(deck,walkStations[deck.id].findIndex(s => s.name === 'Utilities'));
  crew.step(2,new Vector3(0,1,0),() => new Vector3());
  expect(crew.position.y).toBeCloseTo(14.32);
});

it('selects each terminal roof as part of the room beneath and hides it on the next plan', () => {
  const section = deckSection(root,new Group());
  const cap = root.getObjectByName('Pressure decks and lift · Interior · Dorsal roof')!;
  for (const n of [13,17]) {
    const next = boardingDeck(n);
    section.show(false);
    section.highlight(next);
    expect(cap.visible).toBe(false);
    section.highlight(boardingDeck(n+1),true);
    expect(cap.visible).toBe(true);
    section.show(true);
    expect(stackIndex(next.z,cap)).toBe(n);
  }
  section.dispose();
});
