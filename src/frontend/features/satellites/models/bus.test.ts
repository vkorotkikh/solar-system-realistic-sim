import { describe, expect, it } from 'vitest';
import { WHEEL_LAYOUT, allocateThrusters, thrusterEffects, thrusterOutput } from '../control/actuators';
import { controlHardwareFor } from '../control/controlHardware';
import type { Vec3 } from '../physics/vec';
import { everyPart, placeParts } from './assembly';
import { BUS_DRY_SHARE, fittedOut, hasBusBody } from './bus';
import { drawPlan } from './drawPlan';
import { capsuleVolumeM3, massBudgetKg } from './kit';
import { box, cylinder } from './partBuilders';
import { allSpacecraftModels, spacecraftModelById } from './spacecraftCatalog';
import {
  detachedParts, envelopeM, massProperties, partHalfExtentM, partMassesKg, spacecraftProperties,
  type Part, type PartGroup, type SpacecraftModel
} from './spacecraftModel';

function plain(parts: Part[], fields: Partial<SpacecraftModel> = {}): SpacecraftModel {
  return {
    id: 'plain', name: 'plain craft', kind: 'earth-observation', massKg: 1_000, massBasis: 'representative', sources: [],
    assumptions: 'A test body.', attitude: 'nadir', cd: 2.2, cr: 1.3, parts, joints: [], ...fields
  };
}

/**
 * The models of the catalogue that were given a bus, each with the plain model it was built from. A bus leaves its
 * thrusters' thrust to the hardware table; the satellites built from their own published layouts give it themselves.
 */
const fitted = allSpacecraftModels().filter((model) => (
  model.distant !== undefined && hasBusBody(model.distant) && model.fittings?.thrusters.some((jet) => jet.thrustN === undefined)
));
/** The parts the bus added: everything the plain model did not have. */
const busParts = (model: SpacecraftModel): Part[] => {
  const before = new Set(everyPart(model.distant!));
  return everyPart(model).filter((part) => !before.has(part));
};
const sum = (values: Iterable<number>): number => [...values].reduce((total, value) => total + value, 0);

describe('a body built as a bus', () => {
  const body = box('body', 'gold-foil', [0.2, -0.1, 0.3], [2.0, 1.8, 2.6]);
  const dish = box('instrument', 'silver-foil', [0.2, -0.1, 1.9], [1, 1, 0.6]);
  const before = plain([body, dish]);
  const after = fittedOut(before);

  it('fills the box the body filled, weighs what it weighed, and leaves the other parts as they were', () => {
    const was = envelopeM(before);
    envelopeM(after).forEach((length, axis) => expect(length).toBeCloseTo(was[axis], 9));
    expect(after.massKg).toBe(1_000);
    const masses = partMassesKg(after);
    expect(sum(masses.values())).toBeCloseTo(1_000, 6);
    expect(masses.get(dish)).toBeCloseTo(partMassesKg(before).get(dish)!, 9);
    expect(sum(busParts(after).map((part) => masses.get(part)!))).toBeCloseTo(partMassesKg(before).get(body)!, 6);
    expect(after.parts).toContain(dish);
    expect(after.parts).not.toContain(body);
    expect(detachedParts(after)).toEqual([]);
    expect(after.assumptions).toMatch(/^A test body\. Inside the body, .* usual layout/);
  });

  it('keeps the plain model as the stand-in drawn from afar', () => {
    expect(after.distant).toEqual({ ...before, id: 'plain-distant' });
    expect(after.distant!.distant).toBeUndefined();
    expect(drawPlan(after.distant!).triangleCount).toBe(24);
    expect(drawPlan(after).triangleCount).toBeGreaterThan(3_000);
  });

  it('closes with eight panels that can be left off: four sides, radiators on the two that face along Y, and four cut corners', () => {
    const skin = after.parts.filter((part) => part.skin);
    expect(skin.map((part) => part.label).sort()).toEqual([
      'aft closeout panel', 'corner closeout panel', 'corner closeout panel', 'corner closeout panel', 'corner closeout panel',
      'forward closeout panel', 'port radiator panel', 'starboard radiator panel'
    ]);
    const radiator = skin.find((part) => part.label === 'port radiator panel')!;
    expect(radiator.surface).toBe('mirror');
    expect(radiator.group).toBe('thermal');
    expect(radiator.centreM[1]).toBeLessThan(-0.9);
    // What is inside casts no shadow of its own.
    const inside = busParts(after).filter((part) => /tank|shelf|web|post|battery|bracket|reaction wheel/.test(part.label) && !/skirt/.test(part.label));
    expect(inside.length).toBeGreaterThan(20);
    expect(inside.every((part) => part.areaFactor === 0)).toBe(true);
    // Cut corners and all, it presents what the box presented, to a few parts in a hundred.
    const was = spacecraftProperties({ ...before, assemblies: [] });
    const now = spacecraftProperties(after);
    expect(now.dragAreaM2 / was.dragAreaM2).toBeGreaterThan(0.97);
    expect(now.dragAreaM2 / was.dragAreaM2).toBeLessThan(1.03);
  });

  it('sets twelve thrusters in the cut corners, inside the box: eight fire along X, four along Z, none along Y', () => {
    const jets = after.fittings!.thrusters;
    expect(jets).toHaveLength(12);
    expect(jets.filter((jet) => Math.abs(jet.exhaust[0]) === 1)).toHaveLength(8);
    expect(jets.filter((jet) => Math.abs(jet.exhaust[2]) === 1)).toHaveLength(4);
    expect(jets.every((jet) => jet.exhaust[1] === 0 && jet.role === 'attitude')).toBe(true);
    for (const jet of jets) {
      // The exit is on the face the jet leaves through, and clear of the other faces.
      body.sizeM.forEach((size, axis) => {
        const off = Math.abs(jet.positionM[axis] - body.centreM[axis]);
        if (Math.abs(jet.exhaust[axis]) === 1) {
          expect(off).toBeLessThanOrEqual(size / 2 + 1e-9);
          expect(off).toBeGreaterThan(size / 2 - 0.1);
        } else expect(off).toBeLessThan(size / 2 - 0.02);
      });
      // No thrust is given: the hardware table rates it.
      expect(jet.thrustN).toBeUndefined();
    }
    // Every nozzle is drawn where its fitting says.
    const placed = placeParts(after);
    for (const jet of jets) {
      const bell = placed.find((part) => part.source.label === `${jet.label} bell`)!;
      const half = partHalfExtentM(bell.shape)[0];
      const axis = jet.exhaust.findIndex((value) => value !== 0);
      expect(bell.centreM[axis] + jet.exhaust[axis] * half).toBeCloseTo(jet.positionM[axis], 9);
    }
  });

  it('turns about any axis on its thrusters without pushing itself', () => {
    const hardware = controlHardwareFor(after)!;
    expect(hardware.thrusters).toHaveLength(12);
    hardware.thrusters.forEach((thruster, index) => {
      const fitting = after.fittings!.thrusters[index];
      expect(thruster.positionM).toEqual(fitting.positionM);
      fitting.exhaust.forEach((value, axis) => expect(thruster.direction[axis]).toBeCloseTo(-value, 12));
    });
    const effects = thrusterEffects(hardware.thrusters, massProperties(after).centreOfMassM);
    const largest = Math.max(...effects.torque.map((torque) => Math.hypot(...torque)));
    for (const axis of [[1, 0, 0], [0, 1, 0], [0, 0, 1], [-1, 0, 0], [0, -1, 0], [0, 0, -1]] as Vec3[]) {
      const wanted: Vec3 = [axis[0] * largest * 0.05, axis[1] * largest * 0.05, axis[2] * largest * 0.05];
      const levels = allocateThrusters([], effects, { force: null, torque: wanted, allowed: () => true, armM: 5 });
      const force: Vec3 = [0, 0, 0];
      const torque: Vec3 = [0, 0, 0];
      thrusterOutput(force, torque, effects, levels);
      // The torque asked for, to within the little the allocation gives up to spare propellant, and no force with it.
      torque.forEach((value, k) => expect(Math.abs(value - wanted[k])).toBeLessThan(0.01 * largest * 0.05));
      expect(Math.hypot(...force)).toBeLessThan(1e-4 * hardware.thrusters[0].thrustN);
    }
  });

  it('spins four wheels on the floor of its equipment bay, about the axes the control physics gives four wheels', () => {
    const wheels = after.fittings!.wheels;
    expect(wheels).toHaveLength(4);
    WHEEL_LAYOUT.pyramid().forEach((axis, index) => axis.forEach((value, k) => expect(wheels[index].axis[k]).toBeCloseTo(value, 12)));
    // One in each quadrant, at one height.
    expect(new Set(wheels.map((wheel) => `${Math.sign(wheel.positionM[0] - 0.2)},${Math.sign(wheel.positionM[1] + 0.1)}`)).size).toBe(4);
    expect(new Set(wheels.map((wheel) => wheel.positionM[2].toFixed(6))).size).toBe(1);
    const hardware = controlHardwareFor(after)!;
    expect(hardware.momentum!.count).toBe(4);
    expect(hardware.momentum!.axes).toHaveLength(4);
    // Three along the body axes, or six, when asked.
    expect(fittedOut(before, { wheels: 3 }).fittings!.wheels.map((wheel) => wheel.axis)).toEqual(WHEEL_LAYOUT.orthogonal());
    const six = fittedOut(before, { wheels: 6 });
    expect(six.fittings!.wheels).toHaveLength(6);
    expect(detachedParts(six)).toEqual([]);
  });

  it('holds hydrazine in one tank on the centre line, sized for the propellant the mass basis names', () => {
    const wet = fittedOut(plain([body], { massBasis: 'at launch, including 154 kg of propellant' }));
    const [tank] = wet.parts.filter((part) => part.label === 'hydrazine tank');
    expect(tank.shape).toBe('revolve');
    expect([tank.centreM[0], tank.centreM[1]]).toEqual([0.2, -0.1]);
    const [, radius] = tank.shape === 'revolve' ? tank.profile[Math.floor(tank.profile.length / 2)] : [0, 0];
    // 154 kg at 1,004 kg/m³, filled to nine tenths: a sphere of 0.170 m³.
    expect(capsuleVolumeM3(radius, 2 * radius)).toBeCloseTo(154 / 1_004 / 0.9, 6);
    const dry = 1_000 - 154;
    expect(partMassesKg(wet).get(tank)).toBeCloseTo(154 + 0.4 * BUS_DRY_SHARE.propulsion * dry, 6);
    // With no propellant in the mass, a tank is still drawn, for 8 % of the spacecraft's mass, and weighs only its shell.
    const [empty] = after.parts.filter((part) => part.label === 'hydrazine tank');
    expect(partMassesKg(after).get(empty)).toBeCloseTo(0.4 * BUS_DRY_SHARE.propulsion * partMassesKg(before).get(body)!, 6);
    expect(wet.parts.some((part) => part.label === 'thrust tube')).toBe(false);
    expect(wet.parts.filter((part) => part.label === 'battery pack')).toHaveLength(4);
  });

  it('gives a body with an apogee engine four tanks round a thrust tube, and helium', () => {
    const engine = cylinder('apogee engine nozzle', 'dark', 'z', [0.2, -0.1, -1.2], 0.4, 0.18);
    const geo = fittedOut(plain([body, engine], { massBasis: 'at launch', massKg: 3_000 }));
    const labels = geo.parts.map((part) => part.label);
    for (const label of ['fuel tank 1', 'fuel tank 2', 'oxidiser tank 1', 'oxidiser tank 2', 'helium tank 1', 'helium tank 2', 'thrust tube', 'launch adapter ring']) {
      expect(labels.filter((each) => each === label)).toHaveLength(1);
    }
    const masses = partMassesKg(geo);
    const tank = (label: string): Part => geo.parts.find((part) => part.label === label)!;
    // Half the launch mass is propellant, in equal volumes: the oxidiser is the heavier by 1,440 to 880.
    const propellant = 1_500;
    expect(sum(['fuel tank 1', 'fuel tank 2', 'oxidiser tank 1', 'oxidiser tank 2'].map((label) => masses.get(tank(label))!)))
      .toBeCloseTo(propellant + 4 * 0.08 * BUS_DRY_SHARE.propulsion * busDry(geo, propellant), 6);
    expect((masses.get(tank('oxidiser tank 1'))! - masses.get(tank('fuel tank 1'))!) / propellant).toBeCloseTo((1_440 - 880) / (1_440 + 880) / 2, 9);
    // Opposite tanks hold the same, so the load is balanced.
    expect(tank('fuel tank 1').centreM[0] - 0.2).toBeCloseTo(-(tank('fuel tank 2').centreM[0] - 0.2), 9);
    expect(tank('fuel tank 1').centreM[1] + 0.1).toBeCloseTo(-(tank('fuel tank 2').centreM[1] + 0.1), 9);
    expect(detachedParts(geo)).toEqual([]);
  });

  it('shares its mass by subsystem, the propellant with the propulsion', () => {
    const masses = partMassesKg(after);
    const bus = new Map(busParts(after).map((part) => [part, masses.get(part)!]));
    const budget = massBudgetKg(bus);
    const busKg = partMassesKg(before).get(body)!;
    for (const group of Object.keys(BUS_DRY_SHARE) as PartGroup[]) expect(budget[group]).toBeCloseTo(BUS_DRY_SHARE[group] * busKg, 6);
    expect(budget.other).toBe(0);
    expect(sum(Object.values(BUS_DRY_SHARE))).toBeCloseTo(1, 12);
  });

  it('draws the launch ring in a recess, or a flush deck where a part stands on the foot of the stack', () => {
    expect(after.parts.some((part) => part.label === 'launch adapter ring')).toBe(true);
    const boom = box('boom', 'bare-metal', [1.0, -0.1, -1.3], [0.08, 0.08, 0.6]);
    const flush = fittedOut(plain([body, boom]));
    expect(flush.parts.some((part) => part.label === 'launch adapter ring')).toBe(false);
    expect(detachedParts(flush)).toEqual([]);
    const was = envelopeM(plain([body, boom]));
    envelopeM(flush).forEach((length, axis) => expect(length).toBeCloseTo(was[axis], 9));
  });

  it('stacks a long body along its length', () => {
    const long = fittedOut(plain([box('body', 'gold-foil', [0, 0, 0], [4.2, 1.3, 1.3])]));
    const ring = placeParts(long).find((part) => part.source.label === 'launch adapter ring')!;
    expect(ring.shape.shape === 'revolve' && ring.shape.axis).toBe('x');
    expect(ring.centreM[0]).toBeLessThan(-2);
    expect(long.fittings!.thrusters.filter((jet) => Math.abs(jet.exhaust[0]) === 1)).toHaveLength(8);
    expect(envelopeM(long).map((length) => Number(length.toFixed(9)))).toEqual([4.2, 1.3, 1.3]);
  });

  it('keeps a round body round: one tube of skin the size of the cylinder, with the thrusters in the corners of its box', () => {
    const drum = cylinder('body', 'gold-foil', 'x', [0, 0, 0], 4, 1);
    const round = fittedOut(plain([drum]));
    const skin = round.parts.filter((part) => part.skin);
    expect(skin).toHaveLength(1);
    expect(skin[0].shape === 'cylinder' && [skin[0].axis, skin[0].lengthM, skin[0].radiusM, skin[0].openEnded]).toEqual(['x', 4, 1, true]);
    expect(envelopeM(round).map((length) => Number(length.toFixed(9)))).toEqual([4, 2, 2]);
    // The tube casts the cylinder's shadow, and nothing else of the bus adds a disc to it.
    const was = spacecraftProperties(plain([drum], { assemblies: [] }));
    const now = spacecraftProperties(round);
    expect(now.dragAreaM2 / was.dragAreaM2).toBeGreaterThan(0.999);
    expect(now.dragAreaM2 / was.dragAreaM2).toBeLessThan(1.02);
    for (const jet of round.fittings!.thrusters) {
      expect(Math.hypot(jet.positionM[1], jet.positionM[2])).toBeGreaterThan(1);
      expect(Math.max(Math.abs(jet.positionM[1]), Math.abs(jet.positionM[2]))).toBeLessThanOrEqual(1 + 1e-9);
    }
    expect(detachedParts(round)).toEqual([]);
  });

  it('refuses a body it cannot build: a drum that spins, a cone, or something that is not a body', () => {
    expect(hasBusBody(plain([cylinder('body', 'gold-foil', 'z', [0, 0, 0], 2, 1)], { attitude: 'spin' }))).toBe(false);
    expect(hasBusBody(plain([cylinder('body', 'gold-foil', 'z', [0, 0, 0], 2, 1, { endRadiusM: 0.5 })]))).toBe(false);
    expect(hasBusBody(plain([box('telescope', 'gold-foil', [0, 0, 0], [1, 1, 1])]))).toBe(false);
    expect(() => fittedOut(plain([box('telescope', 'gold-foil', [0, 0, 0], [1, 1, 1])]))).toThrow(/one box or one cylinder/);
    expect(() => fittedOut(before, { orbitThrusters: 4, stack: 'x' })).toThrow(/orbit thrusters/);
  });
});

/** The dry mass of a fitted model's bus, given the propellant it carries. */
function busDry(model: SpacecraftModel, propellantKg: number): number {
  const masses = partMassesKg(model);
  return sum(busParts(model).map((part) => masses.get(part)!)) - propellantKg;
}

describe('the buses of the catalogue', () => {
  it('are built for 52 models: every three-axis satellite with a plain body but the private constellations', () => {
    expect(fitted).toHaveLength(52);
    for (const id of ['starlink-v1.5', 'starlink-v2-mini', 'oneweb', 'iridium', 'geo-comsat']) {
      expect(spacecraftModelById(id).fittings).toBeUndefined();
      expect(spacecraftModelById(id).distant).toBeUndefined();
    }
    // The spinning drums and XMM-Newton are built out by builders of their own.
    for (const id of ['meteosat-second-generation', 'fengyun-2', 'dsp', 'xmm-newton']) {
      expect(fitted.map((model) => model.id)).not.toContain(id);
      expect(spacecraftModelById(id).distant).toBeDefined();
    }
    for (const id of ['himawari', 'gps-iii', 'galileo', 'landsat-8', 'noaa-poes', 'metop', 'wgs', 'sentinel-1', 'envisat', 'chandra', 'tess']) {
      expect(fitted.map((model) => model.id)).toContain(id);
    }
  });

  it('keep every model its size, its mass and what its other parts weigh', () => {
    for (const model of fitted) {
      const was = envelopeM(model.distant!);
      envelopeM(model).forEach((length, axis) => expect(`${model.id} ${length.toFixed(6)}`).toBe(`${model.id} ${was[axis].toFixed(6)}`));
      const masses = partMassesKg(model);
      expect(sum(masses.values())).toBeCloseTo(model.massKg, 6);
      // Every other part is still there under its name, at the mass it had.
      const now = new Map<string, number>();
      for (const [part, mass] of masses) now.set(`${part.label} ${mass.toFixed(6)}`, (now.get(`${part.label} ${mass.toFixed(6)}`) ?? 0) + 1);
      for (const [part, mass] of partMassesKg(model.distant!)) {
        if (part === model.distant!.parts[0]) continue;
        const key = `${part.label} ${mass.toFixed(6)}`;
        expect(`${model.id}: ${key} ${(now.get(key) ?? 0) > 0}`).toBe(`${model.id}: ${key} true`);
        now.set(key, (now.get(key) ?? 0) - 1);
      }
      expect(model.distant!.distant).toBeUndefined();
    }
  });

  it('balance about the middle of the body, as the plain box did, and turn much as it did', () => {
    let far = 0;
    for (const model of fitted) {
      const was = massProperties(model.distant!);
      const now = massProperties(model);
      const body = model.distant!.parts[0];
      const longest = body.shape === 'box' ? Math.max(...body.sizeM) : body.shape === 'cylinder' ? Math.max(body.lengthM, 2 * body.radiusM) : 0;
      const moved = Math.hypot(...now.centreOfMassM.map((value, axis) => value - was.centreOfMassM[axis]));
      // A short stack has its tank on the lower deck with everything else over it: a tenth of the body's length at most.
      expect(`${model.id} ${moved < 0.11 * longest}`).toBe(`${model.id} true`);
      if (moved > 0.03 * longest) far += 1;
      for (let axis = 0; axis < 3; axis += 1) {
        // Full tanks at the middle of a long body bring its mass in: Meteosat Third Generation loses most, 29 %.
        expect(now.inertiaKgM2[axis] / was.inertiaKgM2[axis]).toBeGreaterThan(0.6);
        expect(now.inertiaKgM2[axis] / was.inertiaKgM2[axis]).toBeLessThan(1.3);
      }
    }
    // All but three short ones (NavIC, Fermi, TESS) stay within three parts in a hundred of the body's length.
    expect(far).toBe(3);
  });

  it('present to the flow what the plain bodies of the design families presented, within 3 %', () => {
    for (const model of fitted) {
      // The plain models of the first set had no assemblies and were measured as plain sums: see the docs.
      if (!model.distant!.assemblies) continue;
      const ratio = spacecraftProperties(model).dragAreaM2 / spacecraftProperties(model.distant!).dragAreaM2;
      expect(`${model.id} ${ratio > 0.97 && ratio < 1.03}`).toBe(`${model.id} true`);
    }
  });

  it('carry twelve drawn thrusters rated by the hardware table, and the wheels it lists', () => {
    for (const model of fitted) {
      const attitude = model.fittings!.thrusters.filter((jet) => jet.role === 'attitude');
      expect(attitude).toHaveLength(12);
      const hardware = controlHardwareFor(model);
      // Envisat is dead and tumbles: its bus is drawn, and nothing steers it.
      if (!hardware) continue;
      expect(hardware.thrusters.filter((thruster) => thruster.role === 'attitude').map((thruster) => thruster.positionM))
        .toEqual(attitude.map((jet) => jet.positionM));
      expect(hardware.momentum!.count).toBe(model.fittings!.wheels.length);
    }
    expect(controlHardwareFor(spacecraftModelById('envisat'))).toBeNull();
    // Published thrusts stay as the table has them.
    const sentinel = controlHardwareFor(spacecraftModelById('sentinel-2'))!;
    expect(sentinel.thrusters.every((thruster) => thruster.thrustN === 1 && thruster.ispS === 220)).toBe(true);
    // GPS IIF: twelve of 4.5 N, and four of 22.2 N drawn on the aft side that push it forward.
    const gps = controlHardwareFor(spacecraftModelById('gps-iif'))!;
    expect(gps.thrusters.filter((thruster) => thruster.thrustN === 4.5)).toHaveLength(12);
    const orbit = gps.thrusters.filter((thruster) => thruster.role === 'translation');
    expect(orbit).toHaveLength(4);
    expect(orbit.every((thruster) => thruster.thrustN === 22.2 && thruster.direction[0] === 1 && thruster.positionM[0] === -1.2)).toBe(true);
    expect(orbit.map((thruster) => thruster.positionM)).toEqual(
      spacecraftModelById('gps-iif').fittings!.thrusters.filter((jet) => jet.role === 'translation').map((jet) => jet.positionM)
    );
    // Landsat 8 and Chandra have six wheels each.
    for (const id of ['landsat-8', 'chandra']) {
      const six = controlHardwareFor(spacecraftModelById(id))!.momentum!;
      expect(six.count).toBe(6);
      WHEEL_LAYOUT.hexagonal().forEach((axis, index) => axis.forEach((value, k) => expect(six.axes![index][k]).toBeCloseTo(value, 12)));
    }
  });

  it('stay within what a spacecraft up close may cost to draw', () => {
    for (const model of fitted) {
      const plan = drawPlan(model);
      expect(`${model.id} ${plan.triangleCount < 9_500}`).toBe(`${model.id} true`);
      expect(`${model.id} ${plan.pieceCount <= 34}`).toBe(`${model.id} true`);
      expect(everyPart(model).length).toBeLessThan(260);
    }
  });
});
