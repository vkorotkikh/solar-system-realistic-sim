import { describe, expect, it } from 'vitest';
import { controlHardwareFor } from '../../control/controlHardware';
import { canDeploy, hardwareSummary } from '../../satelliteControlReadout';
import { driveList, everyPart, placeParts, rotate } from '../assembly';
import { drawPlan } from '../drawPlan';
import { massBudgetKg } from '../kit';
import { solidMeasure } from '../solids';
import { spacecraftModelById } from '../spacecraftCatalog';
import { detachedParts, envelopeM, massProperties, partMassesKg, type Part } from '../spacecraftModel';
import { TDRS_BUDGET_KG } from './tdrs';

describe('TDRS, built down to what is inside its bus', () => {
  const model = spacecraftModelById('tdrs');
  const parts = everyPart(model);
  const placed = placeParts(model);
  const named = (label: string): Part[] => parts.filter((part) => part.label === label);
  const at = (label: string) => placed.filter((part) => part.source.label === label);
  const hardware = controlHardwareFor(model)!;
  const fittings = model.fittings!.thrusters;

  it('is its published size: a 2.5 m cube, 13.6 m across its two antennas and 21 m across its wings', () => {
    const [x, y] = envelopeM(model);
    expect(x).toBeCloseTo(13.6, 6);
    expect(y).toBeCloseTo(21, 6);
    for (const label of ['zenith panel', 'Earth-facing panel']) {
      const [panel] = named(label);
      expect(panel.shape === 'box' && panel.sizeM.slice(0, 2)).toEqual([2.5, 2.5]);
    }
    expect(at('Earth-facing panel')[0].centreM[2] + 0.02 - (at('zenith panel')[0].centreM[2] - 0.02)).toBeCloseTo(2.5, 9);
    // Dry, derived: the launch mass less the propellant.
    expect(model.massKg).toBe(1_770);
    expect([...partMassesKg(model).values()].reduce((sum, mass) => sum + mass, 0)).toBeCloseTo(1_770, 6);
    expect(detachedParts(model)).toEqual([]);
  });

  it('carries two 4.6 m single-access dishes on booms east and west, each with its feed, sub-reflector and compartment', () => {
    for (const [name, side] of [['east', 1], ['west', -1]] as const) {
      const [antenna] = at(`${name} single-access antenna`);
      expect(antenna.shape.shape === 'dish' && 2 * antenna.shape.radiusM).toBe(4.6);
      expect(antenna.shape.shape === 'dish' && antenna.shape.axis).toBe('z');
      expect(antenna.shape.shape === 'dish' && antenna.shape.facing).toBe(1);
      expect(Math.sign(antenna.centreM[0])).toBe(side);
      // Its rim reaches 6.8 m out: 13.6 m across the pair.
      expect(Math.abs(antenna.centreM[0]) + 2.3).toBeCloseTo(6.8, 9);
      const [compartment] = at(`${name} single-access compartment`);
      const [reflector] = at(`${name} single-access sub-reflector`);
      // The compartment is behind the hub and the sub-reflector in front of the rim, on the dish's own axis.
      expect(compartment.centreM[2]).toBeLessThan(antenna.centreM[2]);
      expect(reflector.centreM[2]).toBeGreaterThan(antenna.centreM[2]);
      expect(compartment.centreM[0]).toBe(antenna.centreM[0]);
      expect(reflector.centreM[0]).toBe(antenna.centreM[0]);
      expect(at(`${name} sub-reflector strut`)).toHaveLength(3);
      expect(at(`${name} single-access boom`)).toHaveLength(1);
    }
  });

  it('has the 47 elements of its multiple-access array on the Earth-facing side, a 1.8 m dish to the ground and two omni antennas', () => {
    const receive = at('multiple-access receive element');
    const transmit = at('multiple-access transmit element');
    expect(receive).toHaveLength(32);
    expect(transmit).toHaveLength(15);
    for (const element of [...receive, ...transmit]) {
      expect(element.centreM[2]).toBeGreaterThan(1.25);
      expect(Math.abs(element.centreM[0])).toBeLessThan(1.25);
      expect(Math.abs(element.centreM[1])).toBeLessThan(1.25);
    }
    // No two elements share a place.
    expect(new Set([...receive, ...transmit].map((element) => element.centreM.map((value) => value.toFixed(3)).join())).size).toBe(47);
    const [ground] = at('space-to-ground antenna');
    expect(ground.shape.shape === 'dish' && 2 * ground.shape.radiusM).toBe(1.8);
    expect(ground.centreM[2]).toBeGreaterThan(1.25);
    expect(at('forward omni antenna')[0].centreM[2]).toBeGreaterThan(2.5);
    expect(at('aft omni antenna')[0].centreM[2]).toBeLessThan(-1.25);
    expect(at('Earth sensor')).toHaveLength(2);
    expect(at('Sun sensor').length).toBeGreaterThanOrEqual(2);
  });

  it('has a wing north and a wing south of three panels each, with cells on the outer panel and a third of the middle one', () => {
    for (const [name, side] of [['south solar wing', 1], ['north solar wing', -1]] as const) {
      const panels = placed.filter((part) => part.source.label.startsWith(`${name} panel`));
      expect(panels).toHaveLength(4);
      for (const panel of panels) expect(Math.sign(panel.centreM[1])).toBe(side);
      const area = (surface: string) => panels.filter((panel) => panel.source.surface === surface)
        .reduce((sum, panel) => sum + (panel.shape.shape === 'box' ? panel.shape.sizeM[0] * panel.shape.sizeM[1] : 0), 0);
      // Three equal panels: one and a third of them under cells, one and two thirds bare.
      expect(area('solar-cell') / (area('solar-cell') + area('array-back'))).toBeCloseTo((1 + 1 / 3) / 3, 9);
      // The cells are at the outer end.
      const out = (surface: string) => panels.filter((panel) => panel.source.surface === surface).map((panel) => Math.abs(panel.centreM[1]));
      expect(Math.min(...out('solar-cell'))).toBeGreaterThan(Math.max(...out('array-back')));
    }
    expect(canDeploy(model)).toBe(true);
    expect(driveList(model).filter((drive) => drive.drive?.kind === 'sun').map((drive) => drive.label).sort()).toEqual(['north solar wing', 'south solar wing']);
  });

  it('holds two fuel, two oxidiser and two helium tanks inside the bus', () => {
    for (const label of ['fuel tank 1', 'fuel tank 2', 'oxidiser tank 1', 'oxidiser tank 2', 'helium tank 1', 'helium tank 2']) {
      const [tank] = at(label);
      expect(tank.source.areaFactor).toBe(0);
      for (let k = 0; k < 3; k += 1) expect(Math.abs(tank.centreM[k])).toBeLessThan(1.25 - 0.15);
    }
    expect(new Set(['fuel tank 1', 'fuel tank 2', 'oxidiser tank 1', 'oxidiser tank 2'].map((label) => {
      const [tank] = at(label);
      return `${Math.sign(tank.centreM[0])},${Math.sign(tank.centreM[1])}`;
    })).size).toBe(4);
  });

  it('carries its engine and twelve 10 N thrusters on the faces published for them', () => {
    expect(fittings).toHaveLength(13);
    const [engine] = fittings.filter((one) => one.thrustN === 490);
    expect(engine.exhaust).toEqual([0, 0, -1]);
    expect(engine.role).toBe('main');
    const small = fittings.filter((one) => one.thrustN === 10);
    expect(small).toHaveLength(12);
    const north = small.filter((one) => one.exhaust[1] === -1);
    const zenith = small.filter((one) => one.exhaust[2] === -1);
    const east = small.filter((one) => one.exhaust[0] === 1);
    const west = small.filter((one) => one.exhaust[0] === -1);
    expect([north.length, zenith.length, east.length, west.length]).toEqual([4, 4, 2, 2]);
    // Eight near the corners of the north and zenith faces.
    for (const one of north) {
      expect(one.positionM[1]).toBeLessThan(-1.25);
      expect(Math.abs(one.positionM[0])).toBeGreaterThan(0.9);
      expect(Math.abs(one.positionM[2])).toBeGreaterThan(0.9);
    }
    for (const one of zenith) {
      expect(one.positionM[2]).toBeLessThan(-1.25);
      expect(Math.abs(one.positionM[0])).toBeGreaterThan(0.9);
      expect(Math.abs(one.positionM[1])).toBeGreaterThan(0.9);
    }
    // Two each on the east and west faces, near the centre of mass.
    const { centreOfMassM } = massProperties(model);
    for (const one of [...east, ...west]) {
      expect(Math.abs(one.positionM[0])).toBeGreaterThan(1.25);
      expect(Math.abs(one.positionM[1] - centreOfMassM[1])).toBeLessThan(0.4);
      expect(Math.abs(one.positionM[2] - centreOfMassM[2])).toBeLessThan(0.1);
    }
    // Each fires from the exit of the nozzle drawn for it.
    const bells = placed.filter((part) => / bell$/.test(part.source.label));
    expect(bells).toHaveLength(13);
    hardware.thrusters.forEach((thruster, index) => {
      const fitting = fittings[index];
      const bell = bells[index];
      const along = rotate(bell.rotation, [1, 0, 0]);
      const half = solidMeasure(bell.shape as never).highM[0];
      for (let k = 0; k < 3; k += 1) {
        expect(thruster.direction[k]).toBeCloseTo(-fitting.exhaust[k], 12);
        expect(bell.centreM[k] + half * along[k]).toBeCloseTo(fitting.positionM[k], 9);
      }
    });
    // A plume shield stands between each pair of east or west jets and the antenna boom above them.
    for (const [name, side] of [['east', 1], ['west', -1]] as const) {
      const [shield] = at(`${name} plume shield`);
      const jets = (side > 0 ? east : west).map((one) => one.positionM[2]);
      expect(shield.centreM[2]).toBeGreaterThan(Math.max(...jets));
      expect(shield.centreM[2]).toBeLessThan(0.95);
    }
  });

  it('steers on one gimballed momentum wheel, with a second drawn in reserve, both spinning about the pitch axis', () => {
    expect(hardware.momentum?.kind).toBe('gyros');
    expect(hardware.momentum?.count).toBe(1);
    expect(hardware.momentum?.momentumNms.estimated).toBe(true);
    expect(hardwareSummary(hardware)).toBe('1 gimballed momentum wheel · 13 thrusters');
    const wheels = model.fittings!.wheels;
    expect(wheels).toHaveLength(2);
    for (const wheel of wheels) {
      expect(Math.abs(wheel.axis[1])).toBe(1);
      for (let k = 0; k < 3; k += 1) expect(Math.abs(wheel.positionM[k])).toBeLessThan(1.25);
    }
    expect(at('momentum wheel gimbal ring')).toHaveLength(2);
    // The two that fire west are the push east the hardware lists.
    expect(hardware.reboostThrustN).toEqual({ value: 20, estimated: false });
    expect(at('inertial reference unit')).toHaveLength(1);
    expect(at('backup inertial reference unit')).toHaveLength(1);
  });

  it('weighs each subsystem as budgeted and closes with four panels that can be left off', () => {
    const budget = massBudgetKg(partMassesKg(model));
    for (const [group, massKg] of Object.entries(TDRS_BUDGET_KG)) expect(budget[group as keyof typeof budget]).toBeCloseTo(massKg, 9);
    expect(budget.other).toBe(0);
    for (const [part, value] of partMassesKg(model)) expect(`${part.label}: ${value > 0}`).toBe(`${part.label}: true`);
    const skin = parts.filter((part) => part.skin).map((part) => part.label).sort();
    expect(skin).toEqual(['east closeout panel', 'north radiator panel', 'south radiator panel', 'west closeout panel']);
    for (const label of ['fuel tank 1', 'battery pack', 'equipment shelf', 'heat pipe', 'momentum wheel 1 housing', 'Ku-band transmitter']) {
      expect(`${label}: ${named(label).every((part) => part.areaFactor === 0)}`).toBe(`${label}: true`);
    }
  });

  it('is drawn in under thirty pieces, with a plain stand-in for when it is small', () => {
    const plan = drawPlan(model);
    expect({ parts: parts.length, drives: driveList(model).length, pieces: plan.pieceCount, triangles: plan.triangleCount })
      .toEqual({ parts: 241, drives: 10, pieces: 26, triangles: 12_656 });
    const standIn = model.distant!;
    expect(everyPart(standIn).length).toBeLessThan(12);
    expect(drawPlan(standIn).triangleCount).toBeLessThan(600);
    const [x, y] = envelopeM(standIn);
    expect(x).toBeCloseTo(13.6, 6);
    expect(y).toBeCloseTo(21, 6);
  });
});
