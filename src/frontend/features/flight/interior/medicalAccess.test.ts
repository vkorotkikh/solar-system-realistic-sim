import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { icuStations } from '../../../../../backend/shipyard/Martian/assault-carrier/medical.mjs';
import { boardingDeck, carrierInterior, liftStops, nearbyLift, walkStations } from './carrierDeck';
import { SuitPhysics } from './suitPhysics';

const { enter } = carrierInterior();
const central = liftStops.find(lift => !lift.side)!;
const sides = [-1,1];

function fromLift(number:number, armored:boolean) {
  const deck = boardingDeck(number);
  const { crew } = enter(deck,central);
  const load = new Vector3(0,0,armored ? -3.73 : 0);
  const field = () => load;
  if (armored) crew.wear(new SuitPhysics(),field);

  function go(x:number,y:number) {
    const target = new Vector3(x,y,crew.eyeHeight);
    for (let i=0; i<150 && crew.position.distanceTo(target)>.03; i++) {
      crew.step(.08,target.clone().sub(crew.position).clampLength(0,1),field);
      expect(crew.grounded).toBe(true);
    }
    expect(crew.position.distanceTo(target),deck.id+' from '+crew.position.toArray()+' to '+[x,y]).toBeLessThan(.04);
  }

  function station(name:string) {
    const stop = walkStations[deck.id].find(s => s.name === name);
    if (!stop) throw new Error(deck.id+' missing '+name);
    go(stop.x,stop.y);
  }

  function sideLift(side:number) {
    const lift = liftStops.find(l => l.side === side)!;
    go(lift.x + side*.3,0);
    expect(nearbyLift(crew,lift.yaw)).toBe(lift);
  }

  return { go, station, sideLift };
}

describe.each([false,true])('Medical routes with armor %s', armored => {
  it.each(sides)('reaches all 15 ICU footboards on D07 side %i from the central and side lifts', side => {
    const { go, station, sideLift } = fromLift(7,armored);
    const corner = side*2.55;
    go(corner,-5.4);
    go(corner,0);
    sideLift(side);
    go(corner,0);
    go(corner,8.12);
    station(side < 0 ? 'ICU' : 'Ward');

    const beds = icuStations.filter(b => Math.sign(b.x) === side).sort((a,b) => side*(a.x-b.x));
    expect(beds).toHaveLength(15);
    for (const { x, head, toward } of beds) {
      go(x,8.12);
      // Approach within 60 cm of the footboard, through the door for isolation beds.
      go(x,head+toward*3.48);
      go(x,8.12);
    }
  });

  it('walks through both surgery doors to the tables and reaches the D07 imaging and recovery bays', () => {
    const { go, station } = fromLift(7,armored);
    go(0,-5.49);
    station('Imaging');
    go(7.64,-8.98); // Beside the scanner couch, inboard of the crash cart.
    go(7.64,-5.49);
    station('Trauma');
    for (const side of [1,-1]) {
      const x = side*11.95;
      go(side*15.66,-5.35); // Scrub before entering each theatre.
      go(x,-5.49);
      go(x,-9.4);
      go(x,-7.56);
      go(side*13.55,-7.56);
      go(x,-7.56);
      go(x,-5.49);
    }

    station('Recovery');
    // Use the side aisle of each pair of long-term beds.
    for (const y of [-8.05,-10.15,-12.25]) {
      go(-6.35,y);
      for (const side of sides) go(-6.35+side*1.88,y);
      go(-6.35,y);
    }
  });

  it('connects both D19 aid station doors to six beds, all three lifts and cold stores', () => {
    const { go, station, sideLift } = fromLift(19,armored);
    go(0,-3);
    go(-2.53,-3);
    go(-2.53,3.61);
    station('Aid station');
    for (let i=0; i<6; i++) {
      const x = -4.56-i*2.04;
      go(x,3.68);
      go(x,4.27);
      go(x,3.68);
    }
    go(-9.66,3.68);
    go(-9.66,0);
    sideLift(-1);
    go(-17.3,8.81);
    station('Cold');
    go(2.53,8.81);
    go(2.53,0);
    sideLift(1);
  });
});

it.each(sides)('gives attendants access to both sides of every ICU bed on D07 side %i', side => {
  const { go } = fromLift(7,false);
  go(side*2.55,-5.4);
  go(side*2.55,8.12);
  const beds = icuStations.filter(b => Math.sign(b.x) === side);
  expect(beds.filter(b => b.isolated)).toHaveLength(2);
  for (const { x, head, toward } of beds) {
    // Turn beyond the retracted doors and the end cabinet, then walk
    // alongside the rails to the middle of the mattress.
    const turn = head+toward*3.28;
    go(x,8.12);
    go(x,turn);
    for (const sign of sides) {
      const aisle = x+sign*.85;
      go(aisle,turn);
      go(aisle,head+toward*1.68);
      go(aisle,turn);
    }
    go(x,turn);
    go(x,8.12);
  }
});
