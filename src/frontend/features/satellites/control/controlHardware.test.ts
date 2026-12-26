import { describe, expect, it } from 'vitest';
import { allSpacecraftModels, spacecraftModelById } from '../models/spacecraftCatalog';
import { boundingRadiusM, massProperties } from '../models/spacecraftModel';
import type { Vec3 } from '../physics/vec';
import { WHEEL_LAYOUT, allocateThrusters, thrusterEffects, thrusterOutput } from './actuators';
import { bodyBox, controlHardwareFor, modelsWithListedHardware, type ControlHardware, type Rated } from './controlHardware';

const rated = (hardware: ControlHardware): Rated[] => [
  hardware.momentum?.momentumNms, hardware.momentum?.torqueNm, hardware.momentum?.clusterNms, hardware.reboostThrustN,
  hardware.torquerAm2, hardware.propellantKg, hardware.slewRateDegS
].filter((figure): figure is Rated => figure !== undefined);

describe('steering hardware', () => {
  it('is listed for models that exist, with sources, and says what is estimated', () => {
    const ids = new Set(allSpacecraftModels().map((model) => model.id));
    for (const id of modelsWithListedHardware()) {
      expect(ids.has(id)).toBe(true);
      const hardware = controlHardwareFor(spacecraftModelById(id));
      if (!hardware) throw new Error(`${id} has no hardware`);
      expect(hardware.sources.length).toBeGreaterThan(0);
      expect(hardware.basis).toMatch(/^Published: /);
      // Whatever is marked as an estimate is owned up to in words too, and the other way round.
      expect(rated(hardware).some((figure) => figure.estimated)).toBe(/Estimated: /.test(hardware.basis));
      for (const figure of rated(hardware)) expect(figure.value).toBeGreaterThan(0);
    }
  });

  it('gives the stations what is published for them', () => {
    const iss = controlHardwareFor(spacecraftModelById('iss'))!;
    expect(iss.momentum).toEqual({
      kind: 'gyros', count: 4, momentumNms: { value: 4_760, estimated: false }, torqueNm: { value: 258, estimated: false }
    });
    expect(iss.thrusters.filter((thruster) => /^Zvezda/.test(thruster.label))).toHaveLength(32);
    expect(iss.thrusters.filter((thruster) => /^Zvezda/.test(thruster.label)).every((thruster) => thruster.thrustN === 130)).toBe(true);
    expect(iss.propellantKg).toEqual({ value: 860, estimated: false });
    // 419,725 kg · 0.25 m/s / 288 s.
    expect(iss.reboostThrustN?.value).toBeCloseTo((419_725 * 0.25) / 288, 0);
    expect(iss.reboostThrustN?.estimated).toBe(true);

    const mir = controlHardwareFor(spacecraftModelById('mir'))!;
    expect(mir.momentum?.clusterNms).toEqual({ value: 5_700, estimated: false });
    expect(mir.momentum?.torqueNm.estimated).toBe(true);
    expect(mir.thrusters.filter((thruster) => /^core/.test(thruster.label))).toHaveLength(32);
    expect(mir.thrusters.filter((thruster) => /^core/.test(thruster.label)).every((thruster) => thruster.thrustN === 137)).toBe(true);
    expect(mir.thrusters.filter((thruster) => /Sofora/.test(thruster.label))).toHaveLength(2);

    const tiangong = controlHardwareFor(spacecraftModelById('tiangong'))!;
    expect(tiangong.momentum?.count).toBe(6);
    expect(tiangong.momentum?.momentumNms).toEqual({ value: 1_500, estimated: false });
    expect(tiangong.thrusters.filter((thruster) => /attitude/.test(thruster.label))).toHaveLength(22);
    expect(tiangong.thrusters.filter((thruster) => /orbit engine/.test(thruster.label))).toHaveLength(4);
    const hall = tiangong.thrusters.filter((thruster) => /Hall/.test(thruster.label));
    expect(hall.map((thruster) => [thruster.thrustN, thruster.ispS])).toEqual([[0.08, 1_600], [0.08, 1_600], [0.08, 1_600], [0.08, 1_600]]);
  });

  it('gives Hubble wheels and torquers and no thrusters, and Chandra its published wheels', () => {
    const hubble = controlHardwareFor(spacecraftModelById('hubble'))!;
    expect(hubble.thrusters).toHaveLength(0);
    expect(hubble.momentum?.count).toBe(4);
    expect(hubble.momentum?.torqueNm).toEqual({ value: 0.82, estimated: false });
    expect(hubble.torquerAm2).toEqual({ value: 3_500, estimated: false });
    // 90 degrees in 15 minutes.
    expect(hubble.slewRateDegS).toEqual({ value: 0.1, estimated: false });
    const chandra = controlHardwareFor(spacecraftModelById('chandra'))!;
    // The six wheels are drawn in the bus on the axes of the hexagonal layout, and spin about those.
    const { axes, ...wheels } = chandra.momentum!;
    expect(wheels).toEqual({
      kind: 'wheels', count: 6, layout: 'hexagonal', momentumNms: { value: 67.8, estimated: false }, torqueNm: { value: 0.14, estimated: false }
    });
    expect(axes).toHaveLength(6);
    WHEEL_LAYOUT.hexagonal().forEach((axis, index) => axis.forEach((value, k) => expect(axes![index][k]).toBeCloseTo(value, 12)));
    expect(chandra.thrusters).toHaveLength(12);
    expect(chandra.thrusters.every((thruster) => thruster.thrustN === 1.16)).toBe(true);
  });

  it('gives none to what cannot steer: spent stages, fragments, passive spheres, spinners', () => {
    for (const id of ['falcon-9-second-stage', 'rocket-body', 'debris-fragment', 'lageos-1', 'meteosat-second-generation']) {
      expect(controlHardwareFor(spacecraftModelById(id))).toBeNull();
    }
  });

  it('sizes wheels and thrusters for a body nothing is published for, and says it is all an estimate', () => {
    const model = spacecraftModelById('terra');
    const hardware = controlHardwareFor(model)!;
    expect(hardware.sources).toEqual([]);
    expect(hardware.basis).toMatch(/^Estimated throughout/);
    expect(rated(hardware).every((figure) => figure.estimated)).toBe(true);
    expect(hardware.thrusters).toHaveLength(12);
    expect(controlHardwareFor(model)).toBe(hardware);
  });

  it('sets every thruster on or near the body, pointing along a unit vector', () => {
    for (const model of allSpacecraftModels()) {
      const hardware = controlHardwareFor(model);
      if (!hardware) continue;
      const reach = boundingRadiusM(model) + 0.5;
      for (const thruster of hardware.thrusters) {
        expect(Math.hypot(...thruster.direction)).toBeCloseTo(1, 12);
        expect(Math.hypot(...thruster.positionM)).toBeLessThan(reach);
        expect(thruster.thrustN).toBeGreaterThan(0);
        expect(thruster.ispS).toBeGreaterThan(100);
      }
    }
    // The box of a body is the box of what is fixed to it: Hubble's tube and shroud, not its wings.
    const { halfM } = bodyBox(spacecraftModelById('hubble'));
    expect(halfM[0]).toBeGreaterThan(6);
    expect(halfM[1]).toBeLessThan(2.2);
    // Nor a boom: GOES-R's magnetometer boom reaches 10 m out, and no thruster sits on it.
    const goes = controlHardwareFor(spacecraftModelById('goes-r'))!;
    expect(Math.max(...goes.thrusters.map((thruster) => Math.abs(thruster.positionM[1])))).toBeLessThan(3);
  });

  it('can turn every steered body about any axis without pushing it, but for GOES-N and TDRS about two of their axes', () => {
    // GOES-N's twelve thrusters are published by the way they fire: north, aft, east and west. None fires south or to the
    // Earth, so about its east-west and north-south axes no two of them make a couple, and a turn comes with a push.
    // The relay satellites on the same bus carry the same set: north, zenith, east and west.
    const pushed: Record<string, readonly number[]> = { 'goes-n': [0, 1], tdrs: [0, 1] };
    for (const model of allSpacecraftModels()) {
      const hardware = controlHardwareFor(model);
      if (!hardware || hardware.thrusters.length === 0) continue;
      const effects = thrusterEffects(hardware.thrusters, massProperties(model).centreOfMassM);
      const attitudeOnly = (index: number) => hardware.thrusters[index].role === 'attitude';
      const largest = Math.max(...effects.torque.map((torque, index) => (attitudeOnly(index) ? Math.hypot(...torque) : 0)));
      for (const axis of [[1, 0, 0], [0, 1, 0], [0, 0, 1], [-1, 0, 0], [0, -1, 0], [0, 0, -1]] as Vec3[]) {
        const wanted: Vec3 = [axis[0] * largest * 0.05, axis[1] * largest * 0.05, axis[2] * largest * 0.05];
        const levels = allocateThrusters([], effects, { force: null, torque: wanted, allowed: attitudeOnly, armM: 5 });
        const force: Vec3 = [0, 0, 0];
        const torque: Vec3 = [0, 0, 0];
        thrusterOutput(force, torque, effects, levels);
        const along = torque[0] * axis[0] + torque[1] * axis[1] + torque[2] * axis[2];
        if (pushed[model.id]?.includes(axis.findIndex((value) => value !== 0))) {
          // It still turns the right way, weighed against the push that comes with it.
          expect(along / (largest * 0.05)).toBeGreaterThan(0.05);
          expect(along / (largest * 0.05)).toBeLessThan(0.5);
          expect(Math.hypot(...force)).toBeGreaterThan(0.05);
          continue;
        }
        expect(`${model.id} ${axis}: ${(along / (largest * 0.05)).toFixed(1)}`).toBe(`${model.id} ${axis}: 1.0`);
      }
    }
  });
});
