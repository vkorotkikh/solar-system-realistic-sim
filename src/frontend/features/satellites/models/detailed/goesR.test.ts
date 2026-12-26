import { describe, expect, it } from 'vitest';
import { thrusterEffects } from '../../control/actuators';
import { AttitudeSimulation } from '../../control/attitudeSimulation';
import { controlHardwareFor } from '../../control/controlHardware';
import { driveList, everyPart, placeParts, rotate } from '../assembly';
import { drawPlan } from '../drawPlan';
import { capsuleVolumeM3, massBudgetKg } from '../kit';
import { solidMeasure } from '../solids';
import { spacecraftModelById } from '../spacecraftCatalog';
import {
  detachedParts, envelopeM, massProperties, partMassesKg, partVolumeM3, projectedAreaM2, shadowAreaM2, type Part
} from '../spacecraftModel';

describe('GOES-R series, built down to what is inside its hull', () => {
  const model = spacecraftModelById('goes-r');
  const parts = everyPart(model);
  const placed = placeParts(model);
  const named = (label: string): Part[] => parts.filter((part) => part.label === label);
  const hardware = controlHardwareFor(model)!;

  it('stands 6.13 m from its engine to the top of its instruments and weighs its published 2,857 kg dry', () => {
    expect(envelopeM(model)[2]).toBeCloseTo(6.129, 3);
    expect(model.massKg).toBe(2_857);
    expect([...partMassesKg(model).values()].reduce((sum, mass) => sum + mass, 0)).toBeCloseTo(2_857, 6);
    expect(detachedParts(model)).toEqual([]);
  });

  it('holds its published tanks: 1,705 litres of hydrazine on the centre line, 657 of oxidiser 0.768 m either side, 167 of helium twice', () => {
    // The round tank each drawing stands for holds the published volume; drawn with flat sides it encloses a few per cent less.
    const round = (part: Part): number => {
      if (part.shape !== 'revolve') throw new Error(`${part.label} is not turned`);
      const along = part.profile.map((point) => point[0]);
      return capsuleVolumeM3(Math.max(...part.profile.map((point) => point[1])), Math.max(...along) - Math.min(...along)) * 1_000;
    };
    const drawn = (part: Part) => solidMeasure(part as never).volumeM3 * 1_000;
    const [fuel] = named('hydrazine tank');
    expect(fuel.centreM.slice(0, 2)).toEqual([0, 0]);
    expect(round(fuel) / 1_704.7).toBeGreaterThan(0.99);
    expect(round(fuel) / 1_704.7).toBeLessThan(1.01);
    expect(drawn(fuel) / round(fuel)).toBeGreaterThan(0.93);
    for (const [label, x] of [['east oxidiser tank', 0.7684], ['west oxidiser tank', -0.7684]] as const) {
      const [oxidiser] = named(label);
      expect(oxidiser.centreM[0]).toBe(x);
      expect(round(oxidiser) / 657).toBeGreaterThan(0.99);
      expect(round(oxidiser) / 657).toBeLessThan(1.01);
      expect(drawn(oxidiser) / round(oxidiser)).toBeGreaterThan(0.93);
    }
    for (const label of ['south helium tank', 'north helium tank']) expect(partVolumeM3(named(label)[0]) * 1_000).toBeCloseTo(167.6, 0);
  });

  it('carries every published thruster as a fitting: one engine, ten of 22 N, sixteen of 90 mN, four arcjets', () => {
    const fittings = model.fittings!.thrusters;
    const count = (test: (thrustN: number) => boolean) => fittings.filter((one) => test(one.thrustN ?? NaN)).length;
    expect(fittings).toHaveLength(31);
    expect(count((thrust) => thrust === 450)).toBe(1);
    expect(count((thrust) => thrust === 22)).toBe(10);
    expect(count((thrust) => thrust === 0.09)).toBe(16);
    expect(count((thrust) => thrust === 0.225)).toBe(4);
    // Eight small thrusters and the four arcjets are on the north panel; four small ones each on the east and west.
    const small = fittings.filter((one) => one.thrustN === 0.09);
    expect(small.filter((one) => one.positionM[1] < -1.15 && one.exhaust[1] < -0.9)).toHaveLength(8);
    expect(small.filter((one) => one.positionM[0] > 1.25 && one.exhaust[0] > 0.9)).toHaveLength(4);
    expect(small.filter((one) => one.positionM[0] < -1.25 && one.exhaust[0] < -0.9)).toHaveLength(4);
    for (const arcjet of fittings.filter((one) => one.thrustN === 0.225)) {
      expect(arcjet.exhaust).toEqual([0, -1, 0]);
      expect(arcjet.ispS).toBe(570);
    }
    // The engine is on the base, firing away from the Earth-facing end.
    const [engine] = fittings.filter((one) => one.thrustN === 450);
    expect(engine.exhaust).toEqual([0, 0, -1]);
    expect(engine.positionM[2]).toBeLessThan(-2.1);
  });

  it('fires each thruster from the exit of the nozzle drawn for it, pushing against its jet', () => {
    const bells = placed.filter((part) => / bell$/.test(part.source.label));
    expect(bells).toHaveLength(31);
    expect(hardware.thrusters).toHaveLength(31);
    hardware.thrusters.forEach((thruster, index) => {
      const fitting = model.fittings!.thrusters[index];
      expect(thruster.positionM).toEqual(fitting.positionM);
      for (let k = 0; k < 3; k += 1) expect(thruster.direction[k]).toBeCloseTo(-fitting.exhaust[k], 12);
      // The bell of the same index lies along the jet, its exit end at the fitting.
      const bell = bells[index];
      const along = rotate(bell.rotation, [1, 0, 0]);
      const half = solidMeasure(bell.shape as never).highM[0];
      for (let k = 0; k < 3; k += 1) {
        expect(along[k]).toBeCloseTo(fitting.exhaust[k], 9);
        expect(bell.centreM[k] + half * along[k]).toBeCloseTo(fitting.positionM[k], 9);
      }
    });
  });

  it('can turn about every axis both ways with its small thrusters alone', () => {
    const effects = thrusterEffects(hardware.thrusters, massProperties(model).centreOfMassM);
    const small = hardware.thrusters.map((thruster, index) => (thruster.role === 'attitude' ? effects.torque[index] : null)).filter(Boolean) as number[][];
    expect(small).toHaveLength(16);
    for (let axis = 0; axis < 3; axis += 1) {
      expect(small.some((torque) => torque[axis] > 0.05)).toBe(true);
      expect(small.some((torque) => torque[axis] < -0.05)).toBe(true);
    }
    // The four west-panel thrusters together are the push east the hardware lists.
    const east = hardware.thrusters.filter((thruster) => thruster.direction[0] > 0.9).reduce((sum, thruster) => sum + thruster.thrustN * thruster.direction[0], 0);
    expect(east).toBeCloseTo(hardware.reboostThrustN!.value, 2);
  });

  it('spins six wheels about the axes they are drawn on, in two clusters at the base on the north side', () => {
    const wheels = model.fittings!.wheels;
    expect(wheels).toHaveLength(6);
    expect(new Set(wheels.map((wheel) => Math.sign(wheel.positionM[0]))).size).toBe(2);
    for (const wheel of wheels) {
      expect(Math.hypot(...wheel.axis)).toBeCloseTo(1, 12);
      expect(wheel.positionM[1]).toBeLessThan(0);
      expect(wheel.positionM[2]).toBeLessThan(-0.9);
    }
    const housings = placed.filter((part) => / housing$/.test(part.source.label));
    housings.forEach((housing, index) => {
      const spin = rotate(housing.rotation, [1, 0, 0]);
      for (let k = 0; k < 3; k += 1) {
        expect(spin[k]).toBeCloseTo(wheels[index].axis[k], 12);
        expect(housing.centreM[k]).toBeCloseTo(wheels[index].positionM[k], 12);
      }
    });
    // The control physics takes those axes, and with six of them no direction is left without torque.
    expect(hardware.momentum?.axes).toEqual(wheels.map((wheel) => [...wheel.axis]));
    const store = new AttitudeSimulation(model, hardware).store as unknown as { axes: readonly (readonly number[])[] };
    expect(store.axes).toEqual(hardware.momentum!.axes);
    for (const direction of [[1, 0, 0], [0, 1, 0], [0, 0, 1]]) {
      const reach = wheels.reduce((sum, wheel) => sum + Math.abs(wheel.axis[0] * direction[0] + wheel.axis[1] * direction[1] + wheel.axis[2] * direction[2]), 0);
      expect(reach).toBeGreaterThan(2);
    }
  });

  it('has one wing of five panels of 1.357 by 3.923 m on the south side, and its boom on the east', () => {
    const panels = named('solar array panel');
    expect(panels).toHaveLength(5);
    for (const panel of panels) expect(panel.shape === 'box' && panel.sizeM.slice(0, 2)).toEqual([1.357, 3.923]);
    const wing = placed.filter((part) => part.source.label === 'solar array panel');
    expect(Math.min(...wing.map((part) => part.centreM[1]))).toBeGreaterThan(1.15);
    const [boom] = placed.filter((part) => part.source.label === 'magnetometer boom');
    expect(boom.centreM[0]).toBeGreaterThan(1.25);
    const [outboard] = placed.filter((part) => part.source.label === 'outboard magnetometer');
    expect(outboard.centreM[0] - 1.25).toBeCloseTo(8.56, 6);
    expect(placed.filter((part) => part.source.label === 'inboard magnetometer')[0].centreM[0] - 1.25).toBeCloseTo(6.35, 6);
  });

  it('weighs each subsystem as budgeted, with the published platform and core structure', () => {
    const budget = massBudgetKg(partMassesKg(model));
    const wanted = { structure: 470, propulsion: 175, attitude: 115, power: 395, thermal: 95, payload: 800, communications: 190, avionics: 617, other: 0 };
    for (const [group, massKg] of Object.entries(wanted)) expect(budget[group as keyof typeof budget]).toBeCloseTo(massKg, 9);
    const masses = partMassesKg(model);
    const mass = (test: RegExp) => [...masses].filter(([part]) => test.test(part.label)).reduce((sum, [, value]) => sum + value, 0);
    expect(mass(/^instrument platform$/)).toBe(145);
    expect(mass(/^core cylinder$|deck$|shear web$/)).toBeCloseTo(181, 9);
    for (const [part, value] of masses) expect(`${part.label}: ${value > 0}`).toBe(`${part.label}: true`);
  });

  it('balances toward its wing, as the published centre of mass does, with inertia of the published order', () => {
    const { centreOfMassM, inertiaKgM2 } = massProperties(model);
    // Published, deployed: 0.32 m toward the wing; 16,586, 8,641 and 12,694 kg m² with propellant aboard.
    expect(centreOfMassM[1]).toBeGreaterThan(0.2);
    expect(centreOfMassM[1]).toBeLessThan(0.45);
    expect(Math.abs(centreOfMassM[0])).toBeLessThan(0.1);
    expect(inertiaKgM2[0] / 16_585.6).toBeGreaterThan(0.6);
    expect(inertiaKgM2[0] / 16_585.6).toBeLessThan(1.1);
    expect(inertiaKgM2[1] / 8_641.4).toBeGreaterThan(0.8);
    expect(inertiaKgM2[1] / 8_641.4).toBeLessThan(1.3);
    expect(inertiaKgM2[2] / 12_694).toBeGreaterThan(0.5);
    expect(inertiaKgM2[2] / 12_694).toBeLessThan(1.1);
  });

  it('closes its hull with four panels that can be left off, and hides what is inside from the flow', () => {
    const skin = parts.filter((part) => part.skin).map((part) => part.label).sort();
    expect(skin).toEqual(['east blanket panel', 'north radiator panel', 'south radiator panel', 'west blanket panel']);
    // Tanks, wheels, boxes and pipes cast no shadow of their own.
    for (const label of ['hydrazine tank', 'east oxidiser tank', 'reaction wheel 1 housing', 'battery', 'heat pipe', 'power regulation unit']) {
      expect(`${label}: ${named(label).every((part) => part.areaFactor === 0)}`).toBe(`${label}: true`);
    }
    // Seen from the east the hull's own face is nearly all there is: the bus, the instruments above it and the wing edge-on.
    expect(shadowAreaM2(model, [1, 0, 0])).toBeLessThan(projectedAreaM2(model, [1, 0, 0]));
    expect(shadowAreaM2(model, [1, 0, 0])).toBeGreaterThan(2.3 * 4.2);
  });

  it('is drawn in under thirty pieces, with a plain stand-in for when it is small', () => {
    const plan = drawPlan(model);
    expect({ parts: parts.length, drives: driveList(model).length, pieces: plan.pieceCount, triangles: plan.triangleCount })
      .toEqual({ parts: 346, drives: 7, pieces: 28, triangles: 16_280 });
    const standIn = model.distant!;
    expect(everyPart(standIn).length).toBeLessThan(20);
    expect(drawPlan(standIn).triangleCount).toBeLessThan(600);
    const [x, , z] = envelopeM(standIn);
    expect(z).toBeCloseTo(6.129, 1);
    expect(x).toBeCloseTo(envelopeM(model)[0], 0);
  });
});
