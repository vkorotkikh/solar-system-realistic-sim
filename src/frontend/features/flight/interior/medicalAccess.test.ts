import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { icuStations } from '../../../../../backend/shipyard/Martian/assault-carrier/medical.mjs';
import { boardingDeck, carrierInterior, liftStops, nearbyLift, walkStations } from './carrierDeck';
import { GOLIATH, SuitPhysics } from './suitPhysics';

const { enter } = carrierInterior();
const [port,freight] = liftStops;
const sides = [-1,1];
const wardAisle = 8.55;

function fromLift(number:number, armored:boolean, start:typeof port) {
  const deck = boardingDeck(number);
  const { crew, yaw } = enter(deck,start);
  const load = new Vector3(0,0,armored ? -3.73 : 0);
  const field = () => load;
  if (armored) crew.wear(new SuitPhysics(),field);
  expect(nearbyLift(crew,yaw)).toBe(start);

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

  function sideLift(lift:typeof port) {
    go(lift.x + lift.side*.3,lift.y);
    expect(nearbyLift(crew,lift.yaw)).toBe(lift);
  }

  if (number === 7 && start === port) station('Crossing');
  go(0,0);
  return { crew, field, go, station, sideLift };
}

describe.each([false,true])('Medical routes with armor %s', armored => {
  it.each(liftStops)('enters all eight D07 side rooms from $name and exits at the other lift', start => {
    const { go, station, sideLift } = fromLift(7,armored,start);
    for (const side of [start.side,-start.side]) {
      for (const x of [side*6.6,side*14]) {
        // Waiting rooms face the two triage rooms and two labs across the passage.
        go(x,0);
        if (x === 14) station('Waiting');
        go(x,1.68);
        go(x,0);
        if (x === -6.6) station('Triage');
        go(x,-1.68);
        go(x,0);
      }
    }
    sideLift(start === port ? freight : port);
  });

  it.each(liftStops)('reaches both sterilizers through the D07 supply door from $name', start => {
    const { go, station, sideLift } = fromLift(7,armored,start);
    go(0,-8);
    station('Sterile supply');
    go(0,-10.9);
    for (const side of sides) go(side,-10.9);
    go(0,-10.9);
    go(0,0);
    sideLift(start);
  });

  it('stops at the D07 partitions beside the eight side doors and sterile supply entrance', () => {
    const { crew, field, go } = fromLift(7,armored,port);
    const radius = armored ? GOLIATH.radius : .25;
    // Cross the same line as the door tests, but 1.5 m beside each opening.
    function checkWall(x:number,y:number,wall:number) {
      go(x,y);
      const direction = Math.sign(wall-y);
      crew.step(1.2,new Vector3(0,direction,0),field);
      expect(crew.position.y + direction*radius,'wall at '+[x,wall]).toBeCloseTo(wall,1);
      expect(crew.velocity.y).toBeCloseTo(0);
      go(x,y);
    }
    for (const x of [-12.5,-5.1,5.1,12.5]) {
      for (const side of sides) checkWall(x,0,side*1.02);
    }
    go(0,0);
    go(0,-5.49);
    for (const side of sides) checkWall(side*2.2,-5.49,-6.58);
  });

  it.each(sides)('visits all 15 ICU footboards on D07 side %i between lift stops', side => {
    const { go, station, sideLift } = fromLift(7,armored,side < 0 ? freight : port);
    go(0,wardAisle);
    go(side*4.3,wardAisle);
    station(side < 0 ? 'ICU' : 'Ward');

    const beds = icuStations.filter(b => Math.sign(b.x) === side).sort((a,b) => side*(a.x-b.x));
    expect(beds).toHaveLength(15);
    for (const { x, head, toward } of beds) {
      go(x,wardAisle);
      // Approach within 60 cm of the footboard, through the door for isolation beds.
      go(x,head+toward*3.48);
      go(x,wardAisle);
    }
    go(0,wardAisle);
    go(0,0);
    sideLift(side < 0 ? port : freight);
  });

  it('walks through both surgery doors to the tables and reaches the D07 imaging and recovery bays', () => {
    const { go, station } = fromLift(7,armored,freight);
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

  it('connects both D19 aid station doors to six beds, both lifts and the stores aisles', () => {
    const { go, station, sideLift } = fromLift(19,armored,freight);
    go(0,3.61);
    station('Aid station');
    for (let i=0; i<6; i++) {
      const x = -4.56-i*2.04;
      go(x,3.68);
      go(x,4.27);
      go(x,3.68);
    }
    go(-9.66,3.68);
    go(-9.66,0);
    sideLift(port);
    go(-17.3,8.81);
    station('Cold');
    go(0,8.81);
    go(0,0);
    go(0,-8);
    station('Racks');
    station('Crane');
    go(17.8,-8);
    station('Loading');
    sideLift(freight);
  });
});

it.each(sides)('gives attendants access to both sides of every ICU bed on D07 side %i', side => {
  const { go } = fromLift(7,false,side < 0 ? port : freight);
  go(0,wardAisle);
  const beds = icuStations.filter(b => Math.sign(b.x) === side);
  expect(beds.filter(b => b.isolated)).toHaveLength(2);
  for (const { x, head, toward } of beds) {
    // Turn beyond the retracted doors and the end cabinet, then walk
    // alongside the rails to the middle of the mattress.
    const turn = head+toward*3.28;
    go(x,wardAisle);
    go(x,turn);
    for (const sign of sides) {
      const aisle = x+sign*.85;
      go(aisle,turn);
      go(aisle,head+toward*1.68);
      go(aisle,turn);
    }
    go(x,turn);
    go(x,wardAisle);
  }
});
