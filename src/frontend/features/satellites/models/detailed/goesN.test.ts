import { describe, expect, it } from 'vitest';
import { allocateThrusters, thrusterEffects, thrusterOutput } from '../../control/actuators';
import { AttitudeSimulation } from '../../control/attitudeSimulation';
import { controlHardwareFor } from '../../control/controlHardware';
import { EARTH_MU_KM3_S2 } from '../../physics/constants';
import { classicalToCartesian } from '../../physics/elements';
import { sunPositionEciKm } from '../../physics/sunMoon';
import type { Vec3 } from '../../physics/vec';
import { canDeploy } from '../../satelliteControlReadout';
import { driveList, everyPart, placeParts, rotate } from '../assembly';
import { drawPlan } from '../drawPlan';
import { capsuleVolumeM3, massBudgetKg } from '../kit';
import { solidMeasure } from '../solids';
import { spacecraftModelById } from '../spacecraftCatalog';
import { detachedParts, envelopeM, massProperties, partHalfExtentM, partMassesKg, partVolumeM3, type Part } from '../spacecraftModel';
import { GOES_N_BUDGET_KG } from './goesN';

describe('GOES-N series, built down to what is inside its hull', () => {
  const model = spacecraftModelById('goes-n');
  const parts = everyPart(model);
  const placed = placeParts(model);
  const named = (label: string): Part[] => parts.filter((part) => part.label === label);
  const at = (label: string) => placed.filter((part) => part.source.label === label);
  const hardware = controlHardwareFor(model)!;
  const fittings = model.fittings!.thrusters;
  const called = (name: string) => fittings.find((one) => one.label.startsWith(`thruster ${name},`))!;

  it('is its published size: 2.9 m deep, 9.1 m from the Imager\'s port to the boom\'s tip, 8.4 m from the array\'s tip to the far radiator', () => {
    const [x, , z] = envelopeM(model);
    expect(x).toBeCloseTo(2.9, 6);
    expect(z).toBeCloseTo(9.1, 2);
    // The wing is on the south side (+Y here) and reaches 6.0 m from the body; the far radiator is the north one.
    const panels = [...at('solar array yoke panel'), ...at('solar array main panel')];
    // A panel's own length runs along the wing, which leaves the body along +Y.
    const tip = Math.max(...panels.map((panel) => panel.centreM[1] + partHalfExtentM(panel.shape as never)[0]));
    const [north] = at('north radiator panel');
    const [south] = at('south radiator panel');
    const far = north.centreM[1] - partHalfExtentM(north.shape as never)[1];
    const near = south.centreM[1] + partHalfExtentM(south.shape as never)[1];
    expect(tip - far).toBeCloseTo(8.4, 6);
    expect(tip - near).toBeCloseTo(6.0, 6);
    // From the engine's exit to the top of the Imager's port: the published 4.2 m.
    const [engine] = fittings.filter((one) => one.thrustN === 490);
    const top = Math.max(...at('Imager port').map((part) => part.centreM[2] + partHalfExtentM(part.shape as never)[2]));
    expect(top - engine.positionM[2]).toBeCloseTo(4.2, 6);
    expect(model.massKg).toBeCloseTo(1_545.7, 9);
    expect([...partMassesKg(model).values()].reduce((sum, mass) => sum + mass, 0)).toBeCloseTo(1_545.7, 6);
    expect(detachedParts(model)).toEqual([]);
  });

  it('holds four spherical tanks of 367.8 litres in the quarters of its cruciform, and two helium tanks of 42.6 litres', () => {
    const spheres = ['fuel tank 1', 'fuel tank 2', 'oxidiser tank 1', 'oxidiser tank 2'].map((label) => at(label)[0]);
    for (const tank of spheres) {
      expect(tank.shape.shape).toBe('sphere');
      expect(partVolumeM3(tank.source) * 1_000).toBeCloseTo(367.8, 6);
      expect(tank.source.areaFactor).toBe(0);
      // Inside the box, clear of the thrust tube.
      const radius = (tank.shape as { radiusM: number }).radiusM;
      expect(Math.abs(tank.centreM[0]) + radius).toBeLessThan(0.94 - 0.025);
      expect(Math.abs(tank.centreM[1]) + radius).toBeLessThan(1.2 - 0.025);
      expect(Math.hypot(tank.centreM[0], tank.centreM[1]) - radius).toBeGreaterThan(0.3);
    }
    // One to each quarter, the two of a kind on a diagonal so the load stays balanced.
    expect(new Set(spheres.map((tank) => `${Math.sign(tank.centreM[0])},${Math.sign(tank.centreM[1])}`)).size).toBe(4);
    expect(spheres[0].centreM[0]).toBe(-spheres[1].centreM[0]);
    expect(spheres[0].centreM[1]).toBe(-spheres[1].centreM[1]);
    for (const label of ['helium tank 1', 'helium tank 2']) {
      const [bottle] = named(label);
      if (bottle.shape !== 'revolve') throw new Error(`${label} is not turned`);
      const along = bottle.profile.map((point) => point[0]);
      const round = capsuleVolumeM3(Math.max(...bottle.profile.map((point) => point[1])), Math.max(...along) - Math.min(...along)) * 1_000;
      expect(round / 42.6).toBeGreaterThan(0.98);
      expect(round / 42.6).toBeLessThan(1.02);
    }
  });

  it('carries the engine and the twelve thrusters by corner post, as its propulsion schematic names them', () => {
    expect(fittings).toHaveLength(13);
    const [engine] = fittings.filter((one) => one.thrustN === 490);
    expect(engine.positionM.slice(0, 2)).toEqual([0, 0]);
    expect(engine.exhaust).toEqual([0, 0, -1]);
    const small = fittings.filter((one) => one.thrustN === 9.25);
    expect(small).toHaveLength(12);
    // North-east is +X, -Y in this frame.
    const post = (name: string) => {
      const { positionM } = called(name);
      return `${positionM[1] < 0 ? 'north' : 'south'}-${positionM[0] > 0 ? 'east' : 'west'}`;
    };
    for (const name of ['N2', 'A3', 'N4', 'E1']) expect(`${name} ${post(name)}`).toBe(`${name} north-east`);
    for (const name of ['N1', 'A1', 'N3', 'W1']) expect(`${name} ${post(name)}`).toBe(`${name} north-west`);
    for (const name of ['W2', 'A2']) expect(`${name} ${post(name)}`).toBe(`${name} south-west`);
    for (const name of ['E2', 'A4']) expect(`${name} ${post(name)}`).toBe(`${name} south-east`);
    for (const name of ['N1', 'N2', 'N3', 'N4']) expect(called(name).exhaust[1]).toBeLessThan(-0.95);
    for (const name of ['A1', 'A2', 'A3', 'A4']) expect(called(name).exhaust[2]).toBeLessThan(-0.95);
    for (const name of ['E1', 'E2']) expect(called(name).exhaust).toEqual([1, 0, 0]);
    for (const name of ['W1', 'W2']) expect(called(name).exhaust).toEqual([-1, 0, 0]);
    // None fires south, where the wing is, or toward the Earth, where the instruments look.
    for (const one of small) {
      expect(one.exhaust[1]).toBeLessThan(0.2);
      expect(one.exhaust[2]).toBeLessThan(0.01);
    }
  });

  it('fires each thruster from the exit of the nozzle drawn for it, pushing against its jet', () => {
    const bells = placed.filter((part) => / bell$/.test(part.source.label));
    expect(bells).toHaveLength(13);
    expect(hardware.thrusters).toHaveLength(13);
    hardware.thrusters.forEach((thruster, index) => {
      const fitting = fittings[index];
      expect(thruster.positionM).toEqual(fitting.positionM);
      for (let k = 0; k < 3; k += 1) expect(thruster.direction[k]).toBeCloseTo(-fitting.exhaust[k], 12);
      const bell = bells[index];
      const along = rotate(bell.rotation, [1, 0, 0]);
      const half = solidMeasure(bell.shape as never).highM[0];
      for (let k = 0; k < 3; k += 1) {
        expect(along[k]).toBeCloseTo(fitting.exhaust[k], 9);
        expect(bell.centreM[k] + half * along[k]).toBeCloseTo(fitting.positionM[k], 9);
      }
    });
  });

  it('turns about Z on a couple of east and west thrusters, and about its other axes only with a push', () => {
    const effects = thrusterEffects(hardware.thrusters, massProperties(model).centreOfMassM);
    const steer = (index: number) => hardware.thrusters[index].role === 'attitude';
    expect(hardware.thrusters.filter((_, index) => steer(index))).toHaveLength(12);
    const turn = (axis: readonly number[]) => {
      const levels = allocateThrusters([], effects, { force: null, torque: [axis[0] * 0.2, axis[1] * 0.2, axis[2] * 0.2], allowed: steer, armM: 2 });
      const force = [0, 0, 0] as [number, number, number];
      const torque = [0, 0, 0] as [number, number, number];
      thrusterOutput(force, torque, effects, levels);
      return { got: (torque[0] * axis[0] + torque[1] * axis[1] + torque[2] * axis[2]) / 0.2, push: Math.hypot(...force), levels };
    };
    for (const axis of [[0, 0, 1], [0, 0, -1]]) {
      const { got, push, levels } = turn(axis);
      expect(got).toBeGreaterThan(0.99);
      expect(push).toBeLessThan(1e-3);
      // The pair that fires is one east and one west thruster on opposite corners.
      const firing = hardware.thrusters.filter((_, index) => levels[index] > 1e-6).map((thruster) => thruster.label.slice(9, 11)).sort();
      expect(firing).toEqual(axis[2] > 0 ? ['E2', 'W1'] : ['E1', 'W2']);
    }
    for (const axis of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0]]) {
      const { got, push } = turn(axis);
      expect(got).toBeGreaterThan(0.05);
      expect(push).toBeGreaterThan(0.02);
    }
    // The two that fire west are the push east the hardware lists.
    expect(hardware.reboostThrustN).toEqual({ value: 18.5, estimated: false });
    expect((called('W1').thrustN ?? NaN) + (called('W2').thrustN ?? NaN)).toBe(18.5);
  });

  it('takes a knock back off its wheels with its thrusters: for a push about X or Y, for next to none about Z', () => {
    const aKm = 42_164;
    const n = Math.sqrt(EARTH_MU_KM3_S2 / aKm ** 3);
    const context = (t: number) => {
      const rKm: Vec3 = [0, 0, 0];
      const vKmS: Vec3 = [0, 0, 0];
      classicalToCartesian({ aKm, e: 0.0003, iRad: 0.001, raanRad: 0.5, argPeriapsisRad: 1, meanAnomalyRad: n * t }, rKm, vKmS);
      const jd = 2_461_400.5 + t / 86_400;
      return { jd, rKm, vKmS, sunKm: sunPositionEciKm([0, 0, 0], jd), driveStates: [], field: null };
    };
    const inertia = massProperties(model).inertiaKgM2;
    const knocked = (axis: number) => {
      const simulation = new AttitudeSimulation(model, hardware);
      simulation.start(context(0));
      // 120 N m s about one body axis: more than the four wheels hold along it without unloading.
      const rate: Vec3 = [0, 0, 0];
      rate[axis] = 120 / inertia[axis];
      simulation.disturb(rate);
      let fullest = 0;
      let unloaded = false;
      for (let t = 5; t <= 3_600; t += 5) {
        simulation.advance(context(t), 5);
        fullest = Math.max(fullest, simulation.storeFill);
        unloaded ||= simulation.mode === 'unloading';
      }
      return { simulation, fullest, unloaded };
    };
    for (const axis of [0, 1]) {
      const { simulation, fullest, unloaded } = knocked(axis);
      expect(fullest).toBeGreaterThan(0.8);
      expect(unloaded).toBe(true);
      expect(simulation.storeFill).toBeLessThan(0.4);
      expect(simulation.pointingErrorRad).toBeLessThan(0.001);
      expect(simulation.propellantUsedKg).toBeGreaterThan(0.03);
      expect(simulation.propellantUsedKg).toBeLessThan(0.055);
      expect(simulation.deltaVMS).toBeGreaterThan(0.035);
      expect(simulation.deltaVMS).toBeLessThan(0.06);
    }
    const about = knocked(2);
    expect(about.unloaded).toBe(true);
    expect(about.simulation.storeFill).toBeLessThan(0.4);
    expect(about.simulation.deltaVMS).toBeLessThan(0.003);
  });

  it('spins four wheels of 75 N m s outside its aft corners, about the axes they are drawn on', () => {
    const wheels = model.fittings!.wheels;
    expect(wheels).toHaveLength(4);
    expect(new Set(wheels.map((wheel) => `${Math.sign(wheel.positionM[0])},${Math.sign(wheel.positionM[1])}`)).size).toBe(4);
    for (const wheel of wheels) {
      expect(Math.hypot(...wheel.axis)).toBeCloseTo(1, 12);
      // Outside the body, at its aft end.
      expect(Math.abs(wheel.positionM[0])).toBeGreaterThan(0.94);
      expect(wheel.positionM[2]).toBeLessThan(-1);
      // Each axis leans out through its corner and aft.
      expect(Math.sign(wheel.axis[0])).toBe(Math.sign(wheel.positionM[0]));
      expect(Math.sign(wheel.axis[1])).toBe(Math.sign(wheel.positionM[1]));
      expect(wheel.axis[2]).toBeLessThan(0);
    }
    const housings = placed.filter((part) => /^reaction wheel \d housing$/.test(part.source.label));
    housings.forEach((housing, index) => {
      const spin = rotate(housing.rotation, [1, 0, 0]);
      for (let k = 0; k < 3; k += 1) {
        expect(spin[k]).toBeCloseTo(wheels[index].axis[k], 12);
        expect(housing.centreM[k]).toBeCloseTo(wheels[index].positionM[k], 12);
      }
    });
    expect(hardware.momentum).toEqual({
      kind: 'wheels', count: 4, layout: 'pyramid', momentumNms: { value: 75, estimated: false }, torqueNm: { value: 0.2, estimated: false },
      axes: wheels.map((wheel) => [...wheel.axis])
    });
    const store = new AttitudeSimulation(model, hardware).store as unknown as { axes: readonly (readonly number[])[] };
    expect(store.axes).toEqual(hardware.momentum!.axes);
    // With any one wheel lost the other three still reach every direction.
    const triple = (a: readonly number[], b: readonly number[], c: readonly number[]) => (
      a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0])
    );
    for (let lost = 0; lost < 4; lost += 1) {
      const [a, b, c] = wheels.filter((_, index) => index !== lost).map((wheel) => wheel.axis);
      expect(Math.abs(triple(a, b, c))).toBeGreaterThan(0.7);
    }
    expect(hardware.torquerAm2).toBeUndefined();
  });

  it('has one wing on the south side: a yoke panel of 2.311 by 1.832 m and a main panel of 2.705 by 3.868 m that fold', () => {
    const [yoke] = named('solar array yoke panel');
    const [main] = named('solar array main panel');
    expect(yoke.shape === 'box' && yoke.sizeM.slice(0, 2)).toEqual([1.832, 2.311]);
    expect(main.shape === 'box' && main.sizeM.slice(0, 2)).toEqual([3.868, 2.705]);
    expect(yoke.surface).toBe('solar-cell');
    expect(main.surface).toBe('solar-cell');
    for (const panel of [...at('solar array yoke panel'), ...at('solar array main panel')]) expect(panel.centreM[1]).toBeGreaterThan(1.2);
    // Published: the yoke swings out a quarter turn and the main panel opens half a turn.
    const drives = driveList(model).map((drive) => [drive.label, drive.drive?.kind, drive.drive?.kind === 'hinge' ? Math.abs(drive.drive.stowedDeg) : null]);
    expect(drives).toEqual([['solar array', 'sun', null], ['solar array yoke', 'hinge', 90], ['solar array main panel', 'hinge', 180]]);
    expect(canDeploy(model)).toBe(true);
    // The platform on the yoke carries the solar X-ray imager, looking the way the cells face.
    const [imager] = at('solar X-ray imager');
    const [cells] = at('solar array yoke panel');
    const looks = rotate(imager.rotation, [0, 0, 1]);
    const faces = rotate(cells.rotation, [0, 0, 1]);
    for (let k = 0; k < 3; k += 1) expect(looks[k]).toBeCloseTo(faces[k], 12);
  });

  it('stands the Imager and the Sounder side by side on an optical bench 2.9 m wide, with three star trackers and the inertial unit', () => {
    const [bench] = at('optical bench');
    expect(bench.shape.shape === 'box' && bench.shape.sizeM[0]).toBe(2.9);
    expect(bench.centreM[2]).toBeGreaterThan(1.45);
    for (const label of ['Imager', 'Sounder', 'inertial reference unit']) {
      const [one] = at(label);
      expect(one.centreM[2]).toBeGreaterThan(bench.centreM[2]);
      expect(Math.abs(one.centreM[0]) + partHalfExtentM(one.shape as never)[0]).toBeLessThanOrEqual(1.45);
    }
    expect(Math.sign(at('Imager')[0].centreM[0])).toBe(-Math.sign(at('Sounder')[0].centreM[0]));
    // Published: apertures of 31.1 cm.
    for (const label of ['Imager aperture', 'Sounder aperture']) {
      const [aperture] = named(label);
      expect(aperture.shape === 'cylinder' && 2 * aperture.radiusM).toBeCloseTo(0.311, 9);
    }
    const trackers = placed.filter((part) => /^star tracker \d baffle$/.test(part.source.label));
    expect(trackers).toHaveLength(3);
    // They look north and away from the Earth, and the coolers look north.
    for (const tracker of trackers) {
      const boresight = rotate(tracker.rotation, [1, 0, 0]);
      expect(boresight[1]).toBeLessThan(-0.7);
      expect(boresight[2]).toBeLessThan(-0.4);
    }
    for (const label of ['Imager radiant cooler', 'Sounder radiant cooler']) expect(at(label)[0].centreM[1]).toBeLessThan(-0.7);
  });

  it('reaches 8.5 m out on its magnetometer boom from the aft end, with two sensors 0.8 m apart', () => {
    const [outboard] = at('outboard magnetometer');
    const [inboard] = at('inboard magnetometer');
    const [canister] = at('magnetometer boom canister');
    const along = rotate(outboard.rotation, [1, 0, 0]);
    // The canister is 0.28 m long and stands on the aft panel: the boom's root is its near end.
    const root = canister.centreM.map((value, k) => value - 0.14 * along[k]);
    expect(root[2]).toBeCloseTo(-1.45, 9);
    // It leaves aft and to the north, away from the wing.
    expect(along[0]).toBeCloseTo(0, 12);
    expect(along[1]).toBeLessThan(-0.7);
    expect(along[2]).toBeLessThan(-0.6);
    const out = (p: readonly number[]) => (p[0] - root[0]) * along[0] + (p[1] - root[1]) * along[1] + (p[2] - root[2]) * along[2];
    expect(out(outboard.centreM)).toBeCloseTo(8.5, 9);
    expect(out(outboard.centreM) - out(inboard.centreM)).toBeCloseTo(0.8, 9);
  });

  it('weighs each subsystem as budgeted, with three battery packs aft and the particle sensors where published', () => {
    const budget = massBudgetKg(partMassesKg(model));
    for (const [group, massKg] of Object.entries(GOES_N_BUDGET_KG)) expect(budget[group as keyof typeof budget]).toBeCloseTo(massKg, 9);
    expect(budget.other).toBe(0);
    for (const [part, value] of partMassesKg(model)) expect(`${part.label}: ${value > 0}`).toBe(`${part.label}: true`);
    const packs = at('battery pack');
    expect(packs).toHaveLength(3);
    for (const pack of packs) expect(pack.centreM[2]).toBeLessThan(-1.45);
    expect(at('east proton and electron detector')[0].centreM[1]).toBeGreaterThan(1.2);
    expect(at('west proton and electron detector')[0].centreM[1]).toBeGreaterThan(1.2);
    expect(at('proton and alpha detector')[0].centreM[2]).toBeLessThan(-1.45);
    // It balances a little toward the wing and toward the instruments.
    const { centreOfMassM } = massProperties(model);
    expect(Math.abs(centreOfMassM[0])).toBeLessThan(0.1);
    expect(centreOfMassM[1]).toBeGreaterThan(0.05);
    expect(centreOfMassM[1]).toBeLessThan(0.4);
  });

  it('closes its hull with four panels that can be left off, and hides what is inside from the flow', () => {
    const skin = parts.filter((part) => part.skin).map((part) => part.label).sort();
    expect(skin).toEqual(['east closeout panel', 'north radiator panel', 'south radiator panel', 'west closeout panel']);
    for (const label of ['fuel tank 1', 'oxidiser tank 2', 'helium tank 1', 'thrust tube', 'heat pipe', 'power control unit', 'north cruciform web']) {
      expect(`${label}: ${named(label).every((part) => part.areaFactor === 0)}`).toBe(`${label}: true`);
    }
    // The wheels are outside the hull: they stay in the flow.
    expect(named('reaction wheel 1 housing')[0].skin).toBeUndefined();
  });

  it('is drawn in under thirty pieces, with a plain stand-in for when it is small', () => {
    const plan = drawPlan(model);
    expect({ parts: parts.length, drives: driveList(model).length, pieces: plan.pieceCount, triangles: plan.triangleCount })
      .toEqual({ parts: 220, drives: 3, pieces: 25, triangles: 13_312 });
    const standIn = model.distant!;
    expect(everyPart(standIn).length).toBeLessThan(12);
    expect(drawPlan(standIn).triangleCount).toBeLessThan(600);
    const [x, , z] = envelopeM(standIn);
    expect(x).toBeCloseTo(2.9, 6);
    expect(z).toBeCloseTo(envelopeM(model)[2], 0);
  });
});
