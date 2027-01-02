import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { apparentGravity, Crew } from './crew';
import { GOLIATH, SuitPhysics } from './suitPhysics';

const zero = new Vector3();
const coast = () => zero;
const mars = () => new Vector3(0, 0, -.38 * 9.80665);
const burn = () => new Vector3(0, 0, -9.81);

describe('ship-frame acceleration', () => {
  it('combines thrust, centrifugal, Euler and Coriolis terms without changing the inputs', () => {
    const r = new Vector3(3, 4, 5);
    const v = new Vector3(2, 3, 4);
    const thrust = new Vector3(1, 2, 3);
    const spin = new Vector3(0, 0, 2);
    const alpha = new Vector3(0, 0, .5);
    const inputs = [r, v, thrust, spin, alpha];
    const before = inputs.map(v => v.clone());
    expect(apparentGravity(r, v, thrust, spin, alpha)).toEqual(new Vector3(25, 4.5, -3));
    expect(inputs).toEqual(before);
  });

  it('uses the full lever arm from the mass centre during a pitch manoeuvre', () => {
    const g = apparentGravity(new Vector3(0, 0, 200), zero, zero,
      new Vector3(0, .1, 0), new Vector3(0, .01, 0));
    expect(g).toEqual(new Vector3(-2, 0, 2));
  });

  it('keeps a free inertially stationary crew member still as the ship rotates beneath them', () => {
    const crew = new Crew([]);
    const spin = new Vector3(0, 0, .5);
    crew.velocity.y = -spin.z * crew.position.x;
    crew.step(2, zero, (p, v) => apparentGravity(p, v, zero, spin, zero));
    expect(crew.position.x).toBeCloseTo(4.8 * Math.cos(1), 4);
    expect(crew.position.y).toBeCloseTo(-4.8 * Math.sin(1), 4);
    expect(crew.velocity.length()).toBeCloseTo(2.4, 4);
  });
});

describe('movement on a deck', () => {
  it('preserves mission tags on independent collision boxes and computes axes from the current angle', () => {
    const gate = { kind:'skiff', x:1, y:2, hx:2, hy:.1, angle:Math.PI/2, minZ:0, maxZ:2.7, c:1, s:0 };
    const crew = new Crew([gate]);
    const wall = crew.obstacles[0];
    expect(wall).toMatchObject({ kind:'skiff', minZ:0, maxZ:2.7 });
    expect(wall.c).toBeCloseTo(0);
    expect(wall.s).toBeCloseTo(1);
    wall.x = 4;
    expect(gate.x).toBe(1);
  });

  it('starts at the selected sector and walks with bounded traction and braking', () => {
    const crew = new Crew([], 2);
    expect(crew.position.x).toBeCloseTo(0);
    expect(crew.position.y).toBeCloseTo(4.8);
    expect(crew.position.z).toBe(1.65);
    crew.step(.1, new Vector3(1, 0, 0), burn);
    expect(crew.velocity.x).toBeCloseTo(.981);
    crew.step(1, new Vector3(1, 0, 0), burn);
    expect(crew.velocity.x).toBeCloseTo(2.5);
    crew.step(.5, zero, burn);
    expect(crew.velocity.length()).toBeCloseTo(0);
    expect(crew.position.z).toBe(1.65);
    expect(crew.grounded).toBe(true);
  });

  it('jumps ballistically and lands once per press, even with a long frame', () => {
    const crew = new Crew([]);
    const up = new Vector3(0, 0, 1);
    crew.step(.25, up, burn);
    expect(crew.grounded).toBe(false);
    expect(crew.position.z).toBeCloseTo(1.65 + 2.6 * .25 - 9.81 * .25 ** 2 / 2);
    crew.step(1, up, burn);
    expect(crew.grounded).toBe(true);
    expect(crew.position.z).toBe(1.65);
    expect(crew.velocity.z).toBe(0);
    crew.step(.1, zero, burn);
    crew.step(.1, up, burn);
    expect(crew.velocity.z).toBeGreaterThan(0);
  });

  it('coasts after releasing a handrail, stops at the ceiling and drops when thrust resumes', () => {
    const crew = new Crew([]);
    crew.step(.3, new Vector3(0, 0, 1), coast);
    const height = crew.position.z;
    const speed = crew.velocity.z;
    expect(speed).toBeGreaterThan(0);
    expect(crew.grounded).toBe(false);
    crew.step(.5, zero, coast);
    expect(crew.position.z).toBeCloseTo(height + .5 * speed);
    crew.step(1, zero, coast);
    expect(crew.position.z).toBeCloseTo(3.14);
    expect(crew.velocity.z).toBe(0);
    crew.step(.2, zero, burn);
    expect(crew.position.z).toBeCloseTo(3.14 - .5 * 9.81 * .2 ** 2);
    crew.step(.5, zero, burn);
    expect(crew.grounded).toBe(true);
  });

  it('retains walking momentum at engine cutoff and can brake on a handrail', () => {
    const crew = new Crew([]);
    crew.step(1, new Vector3(1, 0, 0), burn);
    const x = crew.position.x;
    const speed = crew.velocity.x;
    crew.step(.5, zero, coast);
    expect(crew.grounded).toBe(false);
    expect(crew.position.x).toBeCloseTo(x + .5 * speed);
    crew.step(.5, new Vector3(-1, 0, 0), coast);
    expect(crew.velocity.x).toBeGreaterThan(0);
    expect(crew.velocity.x).toBeLessThan(speed);
  });

  it('slides when lateral acceleration exceeds available traction', () => {
    const crew = new Crew([]);
    crew.step(.5, zero, () => new Vector3(3, 0, -1));
    expect(crew.position.x).toBeCloseTo(4.8 + .25);
    expect(crew.velocity.x).toBeCloseTo(1);
  });

  it('stops at a thin oblique wall without losing tangential drift during a frame hitch', () => {
    const angle = Math.PI / 4;
    const normal = new Vector3(Math.cos(angle), Math.sin(angle), 0);
    const tangent = new Vector3(-normal.y, normal.x, 0);
    const crew = new Crew([{ x: 4.8 + normal.x, y: normal.y, hx: .01, hy: 3, angle }]);
    const start = crew.position.clone();
    crew.velocity.addScaledVector(normal, 80).add(tangent);
    crew.step(.75, zero, coast);
    const delta = crew.position.clone().sub(start);
    expect(delta.dot(normal)).toBeCloseTo(1 - .01 - .25);
    expect(delta.dot(tangent)).toBeCloseTo(.75);
    expect(crew.velocity.distanceTo(tangent)).toBeCloseTo(0);
  });

  it('resolves both contacts when walking into a corner', () => {
    const crew = new Crew([
      { x: 6, y: 0, hx: .05, hy: 2, angle: 0 },
      { x: 5, y: 1.2, hx: 2, hy: .05, angle: 0 },
    ]);
    crew.step(2, new Vector3(1, 1, 0).normalize(), burn);
    expect(crew.position.x).toBeCloseTo(5.7);
    expect(crew.position.y).toBeCloseTo(.9);
    expect(crew.velocity.length()).toBeCloseTo(0);
  });

  it('lets a drifting body slide into the corners along all eight hull flats', () => {
    for (let i = 0; i < 8; i++) {
      const angle = i * Math.PI / 4;
      const normal = new Vector3(Math.cos(angle), Math.sin(angle), 0);
      const tangent = new Vector3(-normal.y, normal.x, 0);
      const crew = new Crew([], i);
      crew.position.addScaledVector(tangent, 7);
      crew.velocity.copy(normal).multiplyScalar(30).add(tangent);
      crew.step(1, zero, coast);
      expect(crew.position.dot(normal)).toBeCloseTo(21.95 - .25);
      expect(crew.position.dot(tangent)).toBeCloseTo(8);
      expect(crew.velocity.distanceTo(tangent)).toBeCloseTo(0);
    }
  });
});

describe('standard magnetic boots', () => {
  const forward = new Vector3(1, 0, 0);
  const up = new Vector3(0, 0, 1);
  const down = new Vector3(0, 0, -1);
  const equipped = () => new Crew([], 0, { boots: true });

  it('walks and brakes with finite grip in free fall and coasts on release', () => {
    expect(new Crew([]).boots).toBe(false);
    const crew = equipped();
    crew.step(.1, forward, coast);
    expect(crew.velocity.x).toBeCloseTo(.5);
    crew.step(1, forward, coast);
    expect(crew.velocity.x).toBeCloseTo(2.5);
    expect(crew.grounded).toBe(true);
    const x = crew.position.x;
    crew.setBoots(false, coast);
    expect(crew.grounded).toBe(false);
    crew.step(.4, zero, coast);
    expect(crew.position.x).toBeCloseTo(x + 1);
    crew.setBoots(true, coast);
    expect(crew.grounded).toBe(true);
    expect(crew.velocity.x).toBeCloseTo(2.5);
    crew.step(.1, zero, coast);
    expect(crew.velocity.x).toBeCloseTo(2);
    crew.step(1, zero, coast);
    expect(crew.velocity.length()).toBeCloseTo(0);
  });

  it('recaptures a slow tidal drift over time and holds against the outward tide', () => {
    const crew = equipped();
    const tide = () => new Vector3(0, 0, 1e-4);
    crew.setBoots(false, tide);
    crew.step(2, zero, tide);
    expect(crew.footroom).toBeCloseTo(2e-4, 9);
    crew.setBoots(true, tide);
    expect(crew.grounded).toBe(false);
    expect(crew.footroom).toBeCloseTo(2e-4, 9);
    crew.step(.001, zero, tide);
    expect(crew.footroom).toBeGreaterThan(0);
    expect(crew.velocity.z).toBeLessThan(0);
    crew.step(2, zero, tide);
    expect(crew).toMatchObject({ grounded: true, footroom: 0, velocity: { z: 0 } });
  });

  it('preserves lift momentum while switching aloft and recovers via the handrail', () => {
    const crew = equipped();
    crew.step(.2, up, coast);
    expect(crew.velocity.z).toBeCloseTo(.8);
    crew.setBoots(false, coast);
    crew.step(.4, zero, coast);
    crew.setBoots(true, coast);
    expect(crew.footroom).toBeCloseTo(.08 + .4 * .8);
    expect(crew.velocity.z).toBeCloseTo(.8);
    expect(crew.grounded).toBe(false);
    crew.step(.05, zero, coast);
    expect(crew.velocity.z).toBeCloseTo(.6);
    crew.step(2, zero, coast);
    expect(crew).toMatchObject({ grounded: true, footroom: 0 });
  });

  it('can pull down from the ceiling and regain contact without a burn', () => {
    const crew = equipped();
    crew.step(2, up, coast);
    expect(crew.position.z).toBeCloseTo(crew.ceiling - .2);
    crew.step(.1, down, coast);
    expect(crew.velocity.z).toBeCloseTo(-.4);
    expect(crew.grounded).toBe(false);
    crew.step(2, down, coast);
    expect(crew).toMatchObject({ grounded: true, velocity: { z: 0 } });
  });

  it('leaves a 0.38 g jump ballistic and lands only once per press', () => {
    const crew = equipped();
    crew.step(.5, up, mars);
    expect(crew.grounded).toBe(false);
    expect(crew.footroom).toBeCloseTo(2.6 * .5 + .5 * mars().z * .5 ** 2);
    crew.step(1.2, up, mars);
    expect(crew).toMatchObject({ grounded: true, footroom: 0 });
    crew.setBoots(false, mars);
    expect(crew.grounded).toBe(true);
    crew.step(.1, forward, mars);
    expect(crew.velocity.x).toBeCloseTo(-mars().z * .1);
  });

  it('loses grip as the outward acceleration rises and releases above the pull rating', () => {
    const crew = equipped();
    // A 5 m/s² magnetic load less 2 m/s² outward leaves 3 m/s² for braking.
    crew.step(.2, zero, () => new Vector3(8, 0, 2));
    expect(crew.velocity.x).toBeCloseTo((8 - 3) * .2);
    expect(crew.grounded).toBe(true);
    crew.step(.1, zero, () => new Vector3(0, 0, 6));
    expect(crew).toMatchObject({ boots: true, grounded: false });
    expect(crew.footroom).toBeGreaterThan(0);
    expect(crew.velocity.z).toBeGreaterThan(0);
  });

  it.each([true, false])('preserves the standard boots setting (%s) across suit toggles while paused', enabled => {
    const crew = equipped();
    const suit = new SuitPhysics();
    const start = crew.position.clone();
    crew.setBoots(enabled, coast);
    crew.wear(suit, coast);
    crew.setBoots(!enabled, coast);
    crew.step(0, up, coast);
    expect(crew).toMatchObject({ boots: !enabled, grounded: !enabled });
    crew.wear(undefined, coast);
    expect(suit.boots).toBe(!enabled);
    expect(crew).toMatchObject({ boots: enabled, grounded: enabled, position: start, velocity: zero });
  });
});

describe('doorway clearance', () => {
  const lintel = { x: 6.34, y: 0, hx: .27, hy: .85, angle: 0, minZ: 2.34 };
  const forward = new Vector3(1, 0, 0);
  const up = new Vector3(0, 0, 1);

  it('walks through a doorway even beneath its lower edges', () => {
    const crew = new Crew([{ ...lintel, minZ: 2.02 }]);
    crew.step(1.5, forward, burn);
    expect(crew.position.x).toBeGreaterThan(lintel.x + lintel.hx + .25);
    expect(crew.grounded).toBe(true);
  });

  it('hits the underside when jumping, then falls back without being ejected sideways', () => {
    const crew = new Crew([{ ...lintel, minZ: 2.02 }]);
    crew.position.x = lintel.x;
    crew.step(.1, up, burn);
    expect(crew.position.z).toBeCloseTo(2.02 - .2, 2);
    expect(crew.velocity.z).toBeLessThan(0);
    crew.step(.5, up, burn);
    expect(crew.grounded).toBe(true);
    expect(crew.position.x).toBe(lintel.x);
  });

  it('floats up to the lintel and can slide along its underside', () => {
    const crew = new Crew([lintel]);
    crew.position.x = lintel.x;
    crew.step(1, up, coast);
    expect(crew.position.z).toBeCloseTo(lintel.minZ - .2);
    expect(crew.velocity.z).toBe(0);
    expect(crew.position.x).toBe(lintel.x);
    crew.step(.75, forward, coast);
    expect(crew.position.x).toBeGreaterThan(lintel.x + lintel.hx + .25);
    crew.step(.25, up, coast);
    expect(crew.position.z).toBeGreaterThan(lintel.minZ - .2);
  });

  it('allows a grazing drift at exactly the available clearance', () => {
    const crew = new Crew([lintel]);
    crew.position.z = 2.14;
    crew.velocity.x = 2;
    crew.step(2, zero, coast);
    expect(crew.position.x).toBeCloseTo(8.8);
  });

  it('blocks a high-speed drift at head height until the crew descends below the lintel', () => {
    const crew = new Crew([lintel]);
    crew.position.z = lintel.minZ - .1;
    crew.velocity.set(60, 0, 0);
    crew.step(.5, zero, coast);
    expect(crew.position.x).toBeCloseTo(lintel.x - lintel.hx - .25);
    expect(crew.velocity.x).toBe(0);
    crew.step(.5, new Vector3(1, 0, -1).normalize(), coast);
    expect(crew.position.z).toBeLessThan(lintel.minZ - .2);
    crew.step(1, forward, coast);
    expect(crew.position.x).toBeGreaterThan(lintel.x + lintel.hx + .25);
  });
});

describe('split-level compartment', () => {
  const terrace = { halfWidth: 3.87, start: 7.25, top: 9.72, end: 12.94, height: 2.65, stairWidth: 1.38, underside: 2.44 };
  const upper = 1.65 + terrace.height;
  const forward = new Vector3(0, 1, 0);
  const up = new Vector3(0, 0, 1);
  const bounds = { ceiling: 6.76, terrace };

  it.each([[0, coast], [.38, mars]] as const)('leaves an open edge smoothly and reaches the lower deck at %d g', (_, field) => {
    const crew = new Crew([], 0, { ...bounds, boots: true });
    const backward = forward.clone().negate();
    crew.position.set(2, terrace.top + .1, upper);
    crew.velocity.y = -2.5;
    for (let tick = 0; tick < 24; tick++) {
      const y = crew.position.y;
      crew.step(1 / 120, backward, field);
      // Clearing the slab must not push the body sideways by its radius.
      expect(Math.abs(crew.position.y - y)).toBeLessThanOrEqual(2.5 / 120 + 1e-9);
    }
    expect(crew.position.y).toBeLessThan(terrace.top);
    expect(crew.grounded).toBe(false);
    expect(crew.position.z).toBeLessThan(upper);
    expect(crew.footroom).toBeGreaterThan(2);
    crew.step(3, backward, field);
    expect(crew.grounded).toBe(true);
    expect(crew.position.z).toBe(crew.eyeHeight);
  });

  it('walks up and back down the stair with continuous floor contact', () => {
    const crew = new Crew([], 0, bounds);
    crew.position.set(0, 6.8, 1.65);
    for (const direction of [1, -1]) {
      for (let i = 0; i < 30; i++) {
        crew.step(.05, forward.clone().multiplyScalar(direction), burn);
        const progress = (crew.position.y - terrace.start) / (terrace.top - terrace.start);
        expect(crew.position.z).toBeCloseTo(1.65 + terrace.height * Math.max(0, Math.min(1, progress)));
        expect(crew.grounded).toBe(true);
      }
      crew.step(.5, zero, burn);
      expect(crew.position.z).toBeCloseTo(direction === 1 ? upper : 1.65);
    }
  });

  it('measures sole clearance above the watch and never registers steps as landings', () => {
    const crew = new Crew([], 0, bounds);
    const suit = new SuitPhysics();
    crew.position.set(0, 6.8, 1.65);
    crew.wear(suit, burn);
    crew.step(1.7, forward, burn);
    crew.step(.5, zero, burn);
    expect(crew.position.z).toBeCloseTo(crew.eyeHeight + terrace.height);
    expect(crew.footroom).toBe(0);
    expect(suit.impactId).toBe(0);
    suit.requestJump();
    crew.step(.25, zero, burn);
    expect(crew.footroom).toBeCloseTo(crew.position.z - crew.eyeHeight - terrace.height);
    expect(crew.footroom).toBeGreaterThan(0);
    crew.step(1, zero, burn);
    expect(crew.footroom).toBe(0);
    expect(suit.impactId).toBe(1);
    crew.step(2, forward.clone().negate(), burn);
    expect(crew.position.z).toBe(crew.eyeHeight);
    expect(suit.impactId).toBe(1);
  });

  it('walks under the watch, hits its underside in freefall and returns to the lower floor', () => {
    const crew = new Crew([], 0, bounds);
    crew.position.set(1.4, 8, 1.65);
    crew.step(1.2, forward, burn);
    crew.step(.5, zero, burn);
    expect(crew.position.y).toBeGreaterThan(terrace.top);
    expect(crew.position.z).toBe(1.65);
    crew.step(1, up, coast);
    expect(crew.position.z).toBeCloseTo(terrace.underside - .2);
    expect(crew.velocity.z).toBe(0);
    crew.step(.5, zero, burn);
    expect(crew.position.z).toBe(1.65);
  });

  it('lands on the watch and walks over the lower consoles without crossing its guardrail', () => {
    const crew = new Crew([
      { x: 1, y: 11, hx: .4, hy: .3, angle: 0, maxZ: 2.02 },
      { x: 2, y: 11, hx: .02, hy: .8, angle: 0, minZ: 2.65, maxZ: 3.65 },
    ], 0, bounds);
    crew.position.set(0, 11, 6.2);
    crew.step(1, zero, burn);
    expect(crew.position.z).toBeCloseTo(upper);
    crew.step(2, new Vector3(1, 0, 0), burn);
    expect(crew.position.x).toBeCloseTo(2 - .02 - .25);
    expect(crew.position.z).toBeCloseTo(upper);
    expect(crew.grounded).toBe(true);
    crew.step(.2, up, burn);
    expect(crew.position.z).toBeGreaterThan(upper);
    crew.step(.6, zero, burn);
    expect(crew.position.z).toBeCloseTo(upper);
  });

  it('cannot pass through the stairs from the side or the pit beneath the watch', () => {
    const crew = new Crew([], 0, bounds);
    crew.position.set(2, 9, 1.65);
    crew.step(1, new Vector3(-1, 0, 0), burn);
    expect(crew.position.x).toBeCloseTo(terrace.stairWidth / 2 + .25);
    crew.position.set(0, 11, 1.65);
    crew.step(1, forward.clone().negate(), burn);
    expect(crew.position.y).toBeCloseTo(terrace.top + .25);
    expect(crew.position.z).toBe(1.65);
  });
});

describe('Goliath service armor', () => {
  it('keeps feet and velocity continuous across equipment changes', () => {
    const crew = new Crew([]);
    const suit = new SuitPhysics();
    crew.velocity.set(1,0,0);
    crew.wear(suit,coast);
    expect(crew.grounded).toBe(true);
    expect(crew.position.z).toBe(GOLIATH.eyeHeight);
    expect(crew.velocity.x).toBe(1);
    crew.step(.1,new Vector3(0,0,1),coast);
    const fuel = suit.fuelKg;
    expect(fuel).toBeLessThan(GOLIATH.fuelKg);
    const feet = crew.position.z - crew.eyeHeight;
    const velocity = crew.velocity.clone();
    expect(feet).toBeGreaterThan(0);
    crew.wear(undefined,coast);
    expect(crew.grounded).toBe(false);
    expect(crew.position.z).toBeCloseTo(feet + 1.65);
    expect(crew.velocity).toEqual(velocity);
    crew.wear(suit,coast);
    expect(crew.suit?.fuelKg).toBe(fuel);
    expect(crew.position.z).toBeCloseTo(feet + GOLIATH.eyeHeight);
  });

  it('limits the wider shoulders against a wall and restores clearance on doff', () => {
    const crew = new Crew([{ x:6,y:0,hx:.1,hy:1,angle:0 }]);
    crew.position.x = 5.65;
    crew.wear(new SuitPhysics(),coast);
    expect(crew.position.x).toBeCloseTo(5.9 - GOLIATH.radius);
    crew.step(2,new Vector3(1,0,0),coast);
    expect(crew.position.x).toBeCloseTo(5.9 - GOLIATH.radius);
    crew.wear(undefined,coast);
    crew.step(.6,new Vector3(1,0,0),coast);
    expect(crew.position.x).toBeCloseTo(5.65);
  });

  it.each([2.42,3.76])('cuts jets when the helmet touches an overhead at %d m and returns under thrust', z => {
    const overhead = { x:4.8,y:0,hx:1,hy:1,angle:0,minZ:z };
    const crew = new Crew(z < 3 ? [overhead] : [],0,{ceiling:3.76});
    const suit = new SuitPhysics();
    crew.wear(suit,coast);
    const up = new Vector3(0,0,1);
    crew.step(1,up,coast);
    expect(crew.position.z).toBeCloseTo(z - GOLIATH.headClearance);
    expect(crew.grounded).toBe(false);
    expect(crew.velocity.z).toBe(0);
    const fuel = suit.fuelKg;
    crew.step(.5,up,coast);
    expect(suit.fuelKg).toBe(fuel);
    crew.step(1,zero,burn);
    expect(crew.position.z).toBe(GOLIATH.eyeHeight);
    expect(crew.grounded).toBe(true);
  });
});
