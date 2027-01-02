import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { lifeDoors } from '../../../../../backend/shipyard/Martian/assault-carrier/seals.mjs';
import { boardingDeck, carrierInterior, liftStops, nearbyLift, walkStations } from './carrierDeck';
import { GOLIATH, SuitPhysics } from './suitPhysics';

const { enter } = carrierInterior();
const deck = boardingDeck(8);
const [port,freight] = liftStops;
const airAisle = 7.79, wetAisle = -7.51;

function fromLift(start:typeof liftStops[number], armored:boolean) {
  const { crew, yaw } = enter(deck,start);
  const load = new Vector3(0,0,armored ? -3.73 : 0);
  const field = () => load;
  if (armored) crew.wear(new SuitPhysics(),field);
  expect(nearbyLift(crew,yaw)).toBe(start);

  // Walk the same maintenance circuit on each side. Positive x is outboard
  // toward the starting lift, negative x crosses to the other bank.
  function go(x:number,y:number) {
    const target = new Vector3(start.side*x,y,crew.eyeHeight);
    for (let i=0; i<210 && crew.position.distanceTo(target)>.03; i++) {
      crew.step(.08,target.clone().sub(crew.position).clampLength(0,1),field);
      expect(crew.grounded).toBe(true);
    }
    expect(crew.position.distanceTo(target),'D08 from '+crew.position.toArray()+' to '+target.toArray()).toBeLessThan(.04);
  }

  function station(name:string) {
    const stop = walkStations[deck.id].find(s => s.name === name);
    if (!stop) throw new Error('D08 missing '+name);
    go(Math.abs(stop.x),stop.y);
  }

  function exit(lift:typeof start) {
    go(start.side*(lift.x+lift.side*.3),lift.y);
    expect(nearbyLift(crew,lift.yaw)).toBe(lift);
  }

  return { crew, field, go, station, exit };
}

describe.each([false,true])('D08 life support with armor %s', armored => {
  const radius = armored ? GOLIATH.radius : .25;

  it.each(liftStops)('reaches the watch room, sample bench and air filters from $name', start => {
    const { go, station, exit } = fromLift(start,armored);
    station('Crossing');
    station('Air');
    go(7.85,4.56);
    station('Controls');
    go(4.14,5.14); // Local process controls.
    station('Samples');
    go(4.97,3.96); // Sample analyser on the opposite worktop.
    go(4.97,4.56);
    go(7.85,4.56);
    go(7.85,airAisle);
    go(7.55,airAisle); // Air sieve valve.
    station('Filters');
    go(0,airAisle);
    // The return duct pinches off the path behind the fan for a suit.
    // Use the rear spine door, then turn behind the duct to the riser.
    go(0,13.12);
    go(2.65,13.12);
    go(2.65,13.84);
    go(4.92,13.84);
    go(2.65,13.84);
    go(2.65,13.12);
    go(0,13.12);
    go(0,0);
    exit(start);
  });

  it.each(liftStops)('connects $name to the wet tanks, supplies and both service entries', start => {
    const { go, station, exit } = fromLift(start,armored);
    go(10.9,0);
    station('Water');
    go(9.04,-3.16); // Outer receiver hatch.
    go(9.04,wetAisle);
    go(5.11,-8.38); // Distiller sight glass.
    go(5.11,wetAisle);
    go(0,wetAisle);
    go(0,-13.6);
    go(0,-4.05);
    go(2.63,-4.05);
    station('Supplies');
    go(2.63,-2.69); // Respirator cabinet.
    go(2.63,-5.09); // Inner receiver hatch between the lockers and tanks.
    go(2.63,wetAisle);
    go(0,wetAisle);
    station('Service');
    go(0,0);
    exit(start === port ? freight : port);
  });

  it.each(liftStops)('passes the reserve gas racks at $name to the rear cassettes and motor breakers', start => {
    const { go, station, exit } = fromLift(start,armored);
    station('Reserve');
    go(16.72,10.9);
    go(16.35,11.79); // Turn inboard along the sloping cassette rack.
    go(14.94,13.16);
    go(16.35,11.79);
    go(16.72,10.9);
    // Take both cross aisles back through the centre past the pump bank.
    go(16.84,airAisle);
    go(0,airAisle);
    go(0,wetAisle);
    go(12.56,wetAisle);
    go(12.56,-4.11);
    go(12.56,wetAisle);
    go(16.84,wetAisle);
    go(16.84,-10.9);
    go(17.54,-10.9); // Pass between potable storage and the breaker handles.
    go(17.54,-13.34);
    go(17.54,-10.9);
    go(16.84,-10.9);
    go(16.84,0);
    exit(start);
  });

  it('can sidestep across each of the ten pressure doors and stops at both jambs', () => {
    const { crew, field, go } = fromLift(freight,armored);
    for (const cut of [-1.25,1.25]) {
      const doors = lifeDoors(cut);
      expect(doors).toHaveLength(5);
      for (const { x,half } of doors) {
        go(x,0);
        go(x,cut);
        for (const dx of [-1,1]) {
          crew.step(1.2,new Vector3(dx,0,0),field);
          expect(crew.position.x+dx*radius,'jamb at '+[x+dx*half,cut]).toBeCloseTo(x+dx*half,2);
          expect(crew.velocity.x).toBeCloseTo(0);
        }
        go(x,0);
      }
    }
  });

  it.each(liftStops)('blocks shortcuts through the watch enclosure and central passage walls on $name', start => {
    const { crew, field, go } = fromLift(start,armored);
    function wall(x:number,y:number,dx:number,face:number) {
      go(x,y);
      crew.step(1.2,new Vector3(start.side*dx,0,0),field);
      expect(start.side*crew.position.x+dx*radius,'wall at '+[face,y]).toBeCloseTo(face,1);
      expect(crew.velocity.x).toBeCloseTo(0);
      go(x,y);
    }
    go(7.85,0);
    wall(7.85,2.8,-1,5.704);
    go(7.85,0);
    for (const dy of [-1,1]) {
      go(4.14,0);
      crew.step(1.2,new Vector3(0,dy,0),field);
      expect(dy*crew.position.y+radius).toBeCloseTo(1.19,2);
      expect(crew.velocity.y).toBeCloseTo(0);
    }
    go(4.14,0);
    go(0,0);
    wall(0,4.56,1,1.35);
    wall(0,-5.62,1,1.35);
  });
});
