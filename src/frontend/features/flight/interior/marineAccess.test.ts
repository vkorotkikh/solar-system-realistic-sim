import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { boardingDeck, carrierInterior, liftStops, nearbyLift, suitRack, walkStations } from './carrierDeck';
import { SuitPhysics } from './suitPhysics';

const { enter, racks } = carrierInterior();
const central = liftStops.find(lift => !lift.side)!;
const sides = [-1,1];

function fromLift(number:number, armored:boolean) {
  const deck = boardingDeck(number);
  const { crew } = enter(deck,central);
  const field = () => new Vector3(0,0,armored ? -3.73 : 0);
  if (armored) crew.wear(new SuitPhysics(),field);

  function go(x:number,y:number) {
    const target = new Vector3(x,y,crew.eyeHeight);
    for (let i=0; i<150 && crew.position.distanceTo(target)>.035; i++) {
      crew.step(.08,target.clone().sub(crew.position).clampLength(0,1),field);
      expect(crew.grounded).toBe(true);
    }
    expect(crew.position.distanceTo(target),deck.id+' from '+crew.position.toArray()+' to '+[x,y]).toBeLessThan(.04);
  }

  function sideLift(side:number) {
    const stop = liftStops.find(lift => lift.side === side)!;
    go(stop.x + side*.3,0);
    expect(nearbyLift(crew,stop.yaw)).toBe(stop);
  }

  function cabins(side:number, passage:number) {
    for (const x of [4.445,9.105,13.765]) {
      go(side*x,passage);
      go(side*x,Math.sign(passage)*11.8);
      go(side*x,passage);
    }
  }

  const station = (name:string) => walkStations[deck.id].find(s => s.name === name)!;
  return { go, sideLift, station, cabins, crew };
}

describe.each([false,true])('Marine routes with armor %s', armored => {
  it('connects the D10 courts, presses and treadmills to all three lifts', () => {
    const { go, sideLift, station } = fromLift(10,armored);
    const run = station('Run'), strength = station('Strength'), drills = station('Drills');
    go(0,strength.y);
    for (const side of sides) {
      go(side*strength.x,strength.y);
      go(side*run.x,run.y);
      go(side*run.x,0);
      sideLift(side);
      go(side*drills.x,0);
      go(side*drills.x,drills.y);
      go(side*10.4,8);
      go(side*10.4,0);
      go(side*3.45,0);
      go(side*3.45,strength.y);
      go(0,strength.y);
    }
  });

  it.each([11,12])('reaches every D%i cabin via the central shaft and outer passages', number => {
    const { go, sideLift, station, cabins } = fromLift(number,armored);
    const passage = station('Quarters').y;
    for (const side of sides) {
      go(side*2.53,-3.95);
      for (const face of [1,-1]) {
        // Round the lift corner, then walk between the two squad tables.
        go(side*2.53,face*3.95);
        go(side*9.105,face*3.95);
        go(side*9.105,face*passage);
        cabins(side,face*passage);
        // Return on the outer route, past the end of the locker bank.
        go(side*14.9,face*passage);
        go(side*14.9,face*3.95);
        go(side*16.7,face*2.98);
        sideLift(side);
        go(side*2.53,0);
      }
      go(side*2.53,-3.95);
      go(0,-3.95);
    }
  });

  it('walks the D13 service aisle, both issue lanes and the reserve cabins', () => {
    const { go, crew, station, cabins } = fromLift(13,armored);
    const prep = station('Prep'), bench = station('Test bench');
    go(3.45,-4.85);
    go(3.45,5.95);
    expect(racks.size).toBe(12);
    for (const rack of racks.values()) {
      go(rack.position.x,5.95);
      const yaw = Math.sign(rack.position.y-5.95)*Math.PI/2;
      expect(suitRack(racks,crew,yaw)).toBe(rack);
    }
    go(3.45,5.95);
    go(3.45,-4.85);
    go(0,-4.85);
    for (const side of sides) {
      go(side*prep.x,-4.85);
      go(side*prep.x,prep.y);
      go(side*bench.x,bench.y);
      go(side*11.93,-3.34);
      go(side*11.93,-5.14);
      go(0,-4.85);
      go(0,-8.5);
      cabins(side,-8.5);
      go(0,-8.5);
      go(0,-4.85);
    }
  });
});
