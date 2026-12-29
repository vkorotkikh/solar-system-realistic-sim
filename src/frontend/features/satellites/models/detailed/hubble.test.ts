import { describe, expect, it } from 'vitest';
import { AttitudeSimulation } from '../../control/attitudeSimulation';
import { controlHardwareFor } from '../../control/controlHardware';
import { driveList, everyPart, placeParts, rotate } from '../assembly';
import { drawPlan } from '../drawPlan';
import { massBudgetKg } from '../kit';
import { solidMeasure } from '../solids';
import { spacecraftModelById } from '../spacecraftCatalog';
import { detachedParts, envelopeM, massProperties, partHalfExtentM, partMassesKg, projectedAreaM2, shadowAreaM2, type Part } from '../spacecraftModel';
import { HUBBLE_BUDGET_KG } from './hubble';

const DEG = Math.PI / 180;

describe('Hubble, built down to what is inside its shells', () => {
  const model = spacecraftModelById('hubble');
  const parts = everyPart(model);
  const placed = placeParts(model);
  const named = (label: string): Part[] => parts.filter((part) => part.label === label);
  const at = (label: string) => placed.filter((part) => part.source.label === label);
  const hardware = controlHardwareFor(model)!;
  /** Where along the line of sight a part starts and ends, m. */
  const span = (label: string): [number, number] => {
    const [part] = at(label);
    const half = partHalfExtentM(part.shape as never)[0];
    return [part.centreM[0] - half, part.centreM[0] + half];
  };
  /** Clock angle of a point round the line of sight, degrees, the way the bays are counted. */
  const clock = (p: readonly number[]): number => ((Math.atan2(-p[1], p[2]) / DEG) + 360) % 360;

  it('is made of its four published sections, 13 m from bulkhead to rim, and weighs its published 11,110 kg', () => {
    const [aft, shroudEnd] = span('aft shroud');
    const [, baysEnd] = span('equipment section barrel');
    const [, shellEnd] = span('forward shell');
    const [, rim] = span('light shield');
    expect(shroudEnd - aft).toBeCloseTo(3.5, 9);
    expect(baysEnd - shroudEnd).toBeCloseTo(1.56, 9);
    expect(shellEnd - baysEnd).toBeCloseTo(3.96, 9);
    expect(rim - shellEnd).toBeCloseTo(4.0, 9);
    // Published 13.2 m: the four sections come to 13.02 m, and the antenna on the aft bulkhead makes up the rest.
    expect(rim - aft).toBeCloseTo(13.02, 9);
    // Across: 4.27 m at the aft shroud, 3.08 m and 3.05 m along the tube.
    const radius = (label: string) => Math.max(...(named(label)[0] as { profile: readonly (readonly number[])[] }).profile.map((point) => point[1]));
    expect(2 * radius('aft shroud')).toBeCloseTo(4.27, 9);
    expect(2 * radius('forward shell')).toBeCloseTo(3.08, 9);
    expect(2 * radius('light shield')).toBeCloseTo(3.05, 9);
    expect(model.massKg).toBe(11_110);
    expect([...partMassesKg(model).values()].reduce((sum, mass) => sum + mass, 0)).toBeCloseTo(11_110, 6);
    expect(detachedParts(model)).toEqual([]);
    // As it stands, door open and wings out: the open door adds 3 m to the length.
    const [x, y, z] = envelopeM(model);
    expect(x).toBeCloseTo(16.22, 2);
    expect(y).toBeCloseTo(10.88, 2);
    expect(z).toBeCloseTo(6.8, 2);
  });

  it('holds its published optics: a 2.4 m primary of 818 kg with a 0.6 m hole, and a 0.3 m secondary 4.907 m in front', () => {
    const [primary] = named('primary mirror');
    const [secondary] = named('secondary mirror');
    if (primary.shape !== 'revolve' || secondary.shape !== 'revolve') throw new Error('the mirrors are turned parts');
    const radii = primary.profile.map((point) => point[1]);
    expect(2 * Math.max(...radii)).toBe(2.4);
    expect(2 * Math.min(...radii)).toBe(0.6);
    expect(primary.massKg).toBe(818);
    expect(2 * Math.max(...secondary.profile.map((point) => point[1]))).toBeCloseTo(0.31, 9);
    const face = span('primary mirror')[1];
    expect(span('secondary mirror')[0] - face).toBeCloseTo(4.907, 9);
    // The main ring holds the mirror: 2.9 m across, 0.38 m deep, 544 kg.
    const [ring] = named('main ring');
    expect(2 * partHalfExtentM(ring as never)[1]).toBeCloseTo(2.9, 2);
    expect(span('main ring')[1] - span('main ring')[0]).toBeCloseTo(0.38, 9);
    expect(ring.massKg).toBe(544);
    // The truss runs from the ring to the secondary; the main baffle stands 4.8 m off the ring inside it.
    expect(span('metering truss')[0]).toBeCloseTo(face, 9);
    expect(span('metering truss')[1] - span('metering truss')[0]).toBeCloseTo(4.9, 9);
    expect(span('main baffle')[1] - span('main baffle')[0]).toBeCloseTo(4.8, 9);
    expect(span('central baffle')[1] - span('central baffle')[0]).toBeCloseTo(3.0, 9);
    // All of it inside the shells, and out of the flow.
    for (const label of ['primary mirror', 'secondary mirror', 'main ring', 'metering truss', 'main baffle', 'focal plane structure']) {
      expect(`${label}: ${named(label).every((part) => part.areaFactor === 0 && !part.skin)}`).toBe(`${label}: true`);
    }
  });

  it('puts the instruments behind the primary: four of 0.9 by 0.9 by 2.2 m from the focus aft, and four round the focus', () => {
    const face = span('primary mirror')[1];
    const axial = ['Advanced Camera for Surveys', 'Space Telescope Imaging Spectrograph', 'Cosmic Origins Spectrograph', 'near-infrared camera'];
    for (const label of axial) {
      const [instrument] = named(label);
      expect(instrument.shape === 'box' && instrument.sizeM).toEqual([2.2, 0.9, 0.9]);
      // Published: the focus is 1.5 m behind the primary.
      expect(face - span(label)[1]).toBeGreaterThan(1.3);
      expect(face - span(label)[1]).toBeLessThan(1.5);
      expect(span(label)[0]).toBeGreaterThan(span('aft shroud')[0]);
    }
    expect(named('Advanced Camera for Surveys')[0].massKg).toBe(397);
    expect(named('Space Telescope Imaging Spectrograph')[0].massKg).toBe(374);
    // Three guidance sensors of 220 kg and one camera, a quarter turn apart, between the ring and the axial instruments.
    const radial = [...at('fine guidance sensor'), ...at('Wide Field Camera 3')];
    expect(radial.map((part) => Math.round(clock(part.centreM))).sort((a, b) => a - b)).toEqual([0, 90, 180, 270]);
    for (const part of at('fine guidance sensor')) expect(part.source.massKg).toBe(220);
    for (const part of radial) {
      expect(part.centreM[0]).toBeLessThan(span('main ring')[0]);
      expect(part.centreM[0]).toBeGreaterThan(span('Advanced Camera for Surveys')[1]);
    }
    // Rate sensors and star trackers on the -V3 side, three of each.
    expect(at('rate sensor unit')).toHaveLength(3);
    for (const unit of at('rate sensor unit')) expect(unit.centreM[2]).toBeLessThan(-1);
    const trackers = placed.filter((part) => /^fixed-head star tracker \d baffle$/.test(part.source.label));
    expect(trackers).toHaveLength(3);
    for (const tracker of trackers) expect(rotate(tracker.rotation, [1, 0, 0])[2]).toBeLessThan(-0.85);
  });

  it('has twelve bays round its equipment section, with what each is published to hold', () => {
    const doors = new Set(parts.filter((part) => / door$/.test(part.label) && /bay/.test(part.label)).map((part) => part.label));
    expect([...doors].sort()).toEqual([
      'bay 1 door', 'bay 10 door', 'bay 2 door', 'bay 3 door', 'bay 4 door', 'bay 5 door', 'bay 6 door', 'bay 7 door', 'bay 8 door', 'bay 9 door',
      'trunnion bay door'
    ]);
    // A bay is a twelfth of a turn: what it holds lies within fifteen degrees of the middle of its door.
    const [from, to] = span('equipment section barrel');
    const bayOf = (part: { centreM: readonly number[] }): string => {
      const angle = clock(part.centreM);
      const door = [...doors].flatMap((label) => at(label)).reduce((best, one) => {
        const off = (angle: number, other: number) => Math.abs(((angle - other + 540) % 360) - 180);
        return off(angle, clock(one.centreM)) < off(angle, clock(best.centreM)) ? one : best;
      });
      return door.source.label.replace(' door', '');
    };
    const holds = (label: string): string[] => at(label).map(bayOf).sort();
    expect(holds('battery')).toEqual(['bay 2', 'bay 2', 'bay 2', 'bay 3', 'bay 3', 'bay 3']);
    expect(holds('flight computer')).toEqual(['bay 1']);
    expect(holds('data management unit')).toEqual(['bay 1']);
    expect(holds('power control unit')).toEqual(['bay 4']);
    expect(holds('transponder')).toEqual(['bay 5', 'bay 5']);
    expect(holds('mechanism control unit')).toEqual(['bay 7']);
    expect(holds('pointing and safemode electronics')).toEqual(['bay 8']);
    expect(holds('instrument control and data handling unit')).toEqual(['bay 10']);
    expect(holds('trunnion fitting')).toEqual(['trunnion bay', 'trunnion bay']);
    // The trunnion bays lie between bays 4 and 5 and between bays 10 and 1.
    const middle = (label: string) => {
      const strips = at(label);
      return clock(strips[Math.floor(strips.length / 2)].centreM);
    };
    expect(Math.round(middle('bay 5 door') - middle('bay 4 door'))).toBe(60);
    expect(Math.round(middle('bay 1 door') + 360 - middle('bay 10 door'))).toBe(60);
    // Every box sits between the barrel and the doors, within the section's length.
    for (const label of ['battery', 'power control unit', 'flight computer', 'transponder', 'wheel drive electronics']) {
      for (const part of at(label)) {
        const out = Math.hypot(part.centreM[1], part.centreM[2]);
        expect(out).toBeGreaterThan(1.53);
        expect(out).toBeLessThan(2.1);
        expect(part.centreM[0]).toBeGreaterThan(from);
        expect(part.centreM[0]).toBeLessThan(to);
        expect(part.source.areaFactor).toBe(0);
      }
    }
  });

  it('spins four wheels in bays 6 and 9, each twenty degrees off the plane across the line of sight', () => {
    const wheels = model.fittings!.wheels;
    expect(wheels).toHaveLength(4);
    expect(model.fittings!.thrusters).toHaveLength(0);
    const bay6 = clock(at('bay 6 door')[1].centreM);
    const bay9 = clock(at('bay 9 door')[1].centreM);
    expect(bay9 - bay6).toBeCloseTo(90, 9);
    wheels.forEach((wheel, index) => {
      expect(Math.hypot(...wheel.axis)).toBeCloseTo(1, 12);
      // Published: 20 degrees off the plane across the optical axis.
      expect(Math.abs(Math.asin(wheel.axis[0])) / DEG).toBeCloseTo(20, 9);
      // In its bay: the first two in bay 6, the others in bay 9, between the barrel and the door.
      expect(clock(wheel.positionM)).toBeGreaterThan((index < 2 ? bay6 : bay9) - 15);
      expect(clock(wheel.positionM)).toBeLessThan((index < 2 ? bay6 : bay9) + 15);
      const out = Math.hypot(wheel.positionM[1], wheel.positionM[2]);
      expect(out).toBeGreaterThan(1.53 + 0.2);
      expect(out).toBeLessThan(2.135 - 0.2);
      // Its axis points out through that bay's door.
      expect(clock(wheel.axis)).toBeCloseTo(index < 2 ? bay6 : bay9, 9);
    });
    // The two of a bay lean opposite ways along the line of sight.
    expect(wheels[0].axis[0]).toBeCloseTo(-wheels[1].axis[0], 12);
    expect(wheels[2].axis[0]).toBeCloseTo(-wheels[3].axis[0], 12);
    // Each housing is drawn where its wheel spins and about the same axis: 59 cm across (published).
    const housings = placed.filter((part) => /^reaction wheel \d housing$/.test(part.source.label));
    expect(housings).toHaveLength(4);
    housings.forEach((housing, index) => {
      const spin = rotate(housing.rotation, [1, 0, 0]);
      for (let k = 0; k < 3; k += 1) {
        expect(spin[k]).toBeCloseTo(wheels[index].axis[k], 12);
        expect(housing.centreM[k]).toBeCloseTo(wheels[index].positionM[k], 12);
      }
      expect(2 * solidMeasure(housing.shape as never).highM[1]).toBeCloseTo(0.59, 2);
    });
    const masses = partMassesKg(model);
    const wheelKg = [...masses].filter(([part]) => /^reaction wheel 1 /.test(part.label)).reduce((sum, [, kg]) => sum + kg, 0);
    expect(wheelKg).toBeCloseTo(45, 9);
  });

  it('steers on those wheels alone: the control physics takes the drawn axes, and any three of them reach every direction', () => {
    const wheels = model.fittings!.wheels;
    expect(hardware.thrusters).toHaveLength(0);
    expect(hardware.momentum?.axes).toEqual(wheels.map((wheel) => [...wheel.axis]));
    const store = new AttitudeSimulation(model, hardware).store as unknown as { axes: readonly (readonly number[])[] };
    expect(store.axes).toEqual(hardware.momentum!.axes);
    const triple = (a: readonly number[], b: readonly number[], c: readonly number[]) => (
      a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0])
    );
    // With any one wheel lost the other three still span space, as the telescope has flown.
    for (let lost = 0; lost < 4; lost += 1) {
      const [a, b, c] = wheels.filter((_, index) => index !== lost).map((wheel) => wheel.axis);
      expect(Math.abs(triple(a, b, c))).toBeGreaterThan(0.3);
    }
    // Four torquer bars of 2.5 m and 45 kg round the forward shell, a quarter turn apart; two magnetometers at the rim.
    const bars = at('magnetic torquer bar');
    expect(bars.map((bar) => Math.round(clock(bar.centreM))).sort((a, b) => a - b)).toEqual([45, 135, 225, 315]);
    for (const bar of bars) {
      expect(bar.shape.shape === 'rod' && Math.hypot(...bar.shape.spanM)).toBeCloseTo(2.5, 9);
      expect(bar.source.massKg).toBe(45);
    }
    expect(at('magnetometer')).toHaveLength(2);
    expect(at('coarse Sun sensor')).toHaveLength(5);
  });

  it('weighs each subsystem as budgeted and turns like the telescope its mass properties report describes', () => {
    const budget = massBudgetKg(partMassesKg(model));
    for (const [group, massKg] of Object.entries(HUBBLE_BUDGET_KG)) expect(budget[group as keyof typeof budget]).toBeCloseTo(massKg, 9);
    expect(budget.other).toBe(0);
    expect(HUBBLE_BUDGET_KG.propulsion).toBe(0);
    for (const [part, value] of partMassesKg(model)) expect(`${part.label}: ${value > 0}`).toBe(`${part.label}: true`);
    // Published: each wing 290 kg.
    const wings = [...partMassesKg(model)].filter(([part]) => /^solar panel$|^array /.test(part.label)).reduce((sum, [, kg]) => sum + kg, 0);
    expect(wings / 2).toBeGreaterThan(270);
    expect(wings / 2).toBeLessThan(310);
    // Published after the 2002 servicing mission, wings a quarter turn from rest: 37,058, 86,955 and 93,524 kg m².
    const { inertiaKgM2, centreOfMassM } = massProperties(model, [Math.PI / 2]);
    expect(inertiaKgM2[0] / 37_058).toBeGreaterThan(0.97);
    expect(inertiaKgM2[0] / 37_058).toBeLessThan(1.03);
    expect(inertiaKgM2[1] / 86_955).toBeGreaterThan(0.97);
    expect(inertiaKgM2[1] / 86_955).toBeLessThan(1.03);
    expect(inertiaKgM2[2] / 93_524).toBeGreaterThan(0.97);
    expect(inertiaKgM2[2] / 93_524).toBeLessThan(1.03);
    // It balances near the primary mirror, on the line of sight.
    expect(Math.abs(centreOfMassM[0] - span('primary mirror')[0])).toBeLessThan(0.6);
    expect(Math.hypot(centreOfMassM[1], centreOfMassM[2])).toBeLessThan(0.15);
  });

  it('has two wings of 7.1 by 2.6 m in four panels each, two dishes on +V3 and -V3, and a door open 105 degrees', () => {
    const panels = at('solar panel');
    expect(panels).toHaveLength(8);
    for (const side of [1, -1]) {
      const wing = panels.filter((panel) => Math.sign(panel.centreM[1]) === side);
      expect(wing).toHaveLength(4);
      const low = [0, 1].map((k) => Math.min(...wing.map((panel) => panel.centreM[k] - partHalfExtentM(panel.shape as never)[k])));
      const high = [0, 1].map((k) => Math.max(...wing.map((panel) => panel.centreM[k] + partHalfExtentM(panel.shape as never)[k])));
      expect(high[0] - low[0]).toBeCloseTo(7.1, 9);
      expect(high[1] - low[1]).toBeCloseTo(2.6, 9);
    }
    expect(driveList(model).map((drive) => drive.label)).toEqual(['solar arrays']);
    expect(at('high-gain antenna').map((part) => Math.sign(part.centreM[2])).sort()).toEqual([-1, 1]);
    for (const part of at('high-gain antenna')) expect(part.shape.shape === 'dish' && 2 * part.shape.radiusM).toBe(1.3);
    const [door] = at('aperture door');
    const normal = rotate(door.rotation, [1, 0, 0]);
    expect(Math.acos(normal[0]) / DEG).toBeCloseTo(105, 9);
    expect(2 * solidMeasure(door.shape as never).highM[1]).toBeCloseTo(3.0, 1);
  });

  it('closes with shells, doors and bands that can be left off, and hides what is inside from the flow', () => {
    const skin = new Set(parts.filter((part) => part.skin).map((part) => part.label));
    for (const label of ['aft shroud', 'aft bulkhead', 'forward shell', 'light shield', 'bay 6 door', 'bay 9 door', 'axial instrument door']) {
      expect(`${label}: ${skin.has(label)}`).toBe(`${label}: true`);
    }
    for (const label of ['primary mirror', 'battery', 'reaction wheel 1 housing', 'fine guidance sensor', 'magnetic torquer bar', 'high-gain antenna']) {
      expect(`${label}: ${skin.has(label)}`).toBe(`${label}: false`);
    }
    // End on, the telescope shows the disc of its aft shroud, the wings edge-on and the dishes: not the sum of what is inside.
    const endOn = shadowAreaM2(model, [1, 0, 0]);
    expect(endOn).toBeGreaterThan(Math.PI * 2.135 ** 2);
    expect(endOn).toBeLessThan(Math.PI * 2.135 ** 2 + 6);
    expect(endOn).toBeLessThan(0.5 * projectedAreaM2(model, [1, 0, 0]));
  });

  it('is drawn in under twenty pieces, with a plain stand-in for when it is small', () => {
    const plan = drawPlan(model);
    expect({ parts: parts.length, drives: driveList(model).length, pieces: plan.pieceCount, triangles: plan.triangleCount })
      .toEqual({ parts: 263, drives: 1, pieces: 19, triangles: 14_148 });
    const standIn = model.distant!;
    expect(everyPart(standIn).length).toBeLessThan(12);
    expect(drawPlan(standIn).triangleCount).toBeLessThan(600);
    expect(standIn.massKg).toBe(model.massKg);
    const [, y, z] = envelopeM(standIn);
    expect(y).toBeCloseTo(envelopeM(model)[1], 1);
    expect(z).toBeCloseTo(envelopeM(model)[2], 0);
  });
});
