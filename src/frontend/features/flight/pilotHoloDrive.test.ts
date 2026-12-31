import { Quaternion, Vector3 } from 'three';
import { expect, it, vi } from 'vitest';
import { J2000_JD } from '../../../constants';
import { MarsFlight, ship } from './marsFlight';
import { pilotHoloDrive } from './pilotHoloDrive';
import { drawJets } from './pilotHoloEmitter';
import { arsia, ascraeus, kite, pavonis, scirocco } from './vehicles';

const free = () => [{ name: 'Mars', centre: new Vector3(), mu: 0, radius: 3_389_500 }];
const idle = { mode: 'idle', power: 0, jets: [] };

it.each([arsia, pavonis, ascraeus, scirocco, kite])('lights the actual $name nozzle lips and cuts immediately', vehicle => {
  const f = new MarsFlight(J2000_JD, free, vehicle);
  f.demand = .38;
  f.advance(1);
  const { mode, power, jets } = pilotHoloDrive(f);
  expect(mode).toBe('main');
  expect(power).toBeCloseTo(Math.sqrt(.38 / 1.38));
  expect(jets).toHaveLength(vehicle.nozzles.length);
  const z = (vehicle.nozzleStationM ?? 0) - vehicle.lengthM / 2;
  for (const [x, y] of vehicle.nozzles) {
    expect(jets).toContainEqual({ origin: new Vector3(x, y, z), direction: new Vector3(0, 0, -1) });
  }
  f.demand = 1;
  expect(pilotHoloDrive(f).jets).toBe(jets);
  f.demand = 0;
  expect(pilotHoloDrive(f)).toEqual(idle);
  if (!vehicle.brakes) {
    f.demand = -1;
    expect(pilotHoloDrive(f)).toEqual(idle);
  }
});

it('waits for Hyperion’s shutters, then fires four outward-canted brakes until cut', () => {
  const f = new MarsFlight(J2000_JD, free);
  const { travelSeconds, axialFraction, projectedCantDeg } = ship.brakes;
  f.setBrakes(true);
  f.advance(travelSeconds / 2);
  expect(f.requestedThrust).toBeGreaterThan(0);
  expect(pilotHoloDrive(f)).toEqual(idle);
  f.advance(travelSeconds / 2);
  const { mode, power, jets } = pilotHoloDrive(f);
  expect(f.axialG).toBeCloseTo(-2);
  expect(mode).toBe('reverse');
  expect(power).toBeCloseTo(1);
  expect(jets).toHaveLength(4);
  // Shoulder mouths in backend/shipyard/Martian/arsia_brakes.py, measured from the stern.
  const slope = Math.tan(projectedCantDeg * Math.PI / 180);
  const quadrants = new Set<string>();
  for (const { origin, direction } of jets) {
    quadrants.add([Math.sign(origin.x), Math.sign(origin.y)].join());
    for (const axis of ['x', 'y'] as const) {
      expect(Math.abs(origin[axis])).toBeCloseTo(44 / Math.SQRT2);
      expect(direction[axis] / direction.z).toBeCloseTo(Math.sign(origin[axis]) * slope, 6);
    }
    expect(origin.z).toBeCloseTo(283.25 - ship.lengthM / 2);
    expect(direction.length()).toBeCloseTo(1);
    expect(direction.z).toBeCloseTo(axialFraction, 6);
  }
  expect(quadrants.size).toBe(4);
  f.setBrakes(false);
  expect(f.brakeDoors).toBe(1);
  expect(pilotHoloDrive(f)).toEqual(idle);
  f.demand = 1;
  expect(pilotHoloDrive(f).mode).toBe('main');
});

it.each(['reverse', 'assist'])('sizes each lit brake mouth independently during %s', mode => {
  const f = new MarsFlight(J2000_JD, free);
  f.setBrakes(true);
  f.advance(ship.brakes.travelSeconds);
  const brakes = pilotHoloDrive(f).jets;
  const mainShares = [.125, .25, .25, .375], brakeShares = [0, .125, .375, .5];
  const assist = mode === 'assist';
  f.demand = assist ? 1 : -f.brakeMaxG / 2;
  // Hold the delivered shares fixed through the door interlock check below.
  vi.spyOn(f, 'driveFractions', 'get').mockReturnValue(assist ? mainShares : brakeShares);
  vi.spyOn(f, 'assistBrakeG', 'get').mockReturnValue(assist ? f.brakeMaxG / 2 : 0);
  vi.spyOn(f, 'assistBrakeFractions', 'get').mockReturnValue(assist ? brakeShares : undefined);
  const drive = pilotHoloDrive(f);
  expect(drive.mode).toBe(assist ? 'main' : 'reverse');
  expect((drive.assist ?? drive).jets).toBe(brakes);
  const ellipse = vi.fn(), translate = vi.fn();
  const ctx = {
    globalAlpha: 1, save() {}, restore() {}, translate, rotate() {}, beginPath() {}, fill() {}, ellipse,
    moveTo() {}, lineTo() {}, quadraticCurveTo() {}, stroke() {},
    createLinearGradient: () => ({ addColorStop() {} }),
  } as unknown as CanvasRenderingContext2D;
  drawJets(ctx, new Quaternion(), 1, drive, true);
  expect(translate).toHaveBeenCalledTimes(3);
  for (const [i, power] of [.5, Math.sqrt(.75), 1].entries()) {
    const [x, y] = arsia.brakes!.mountsM[i + 1];
    expect(translate.mock.calls[i]).toEqual([x, -y]);
    expect(ellipse.mock.calls[2 * i][3]).toBeCloseTo(2 + 2.4 * power);
  }
  drawJets(ctx, new Quaternion(), 1, drive, false);
  expect(translate).toHaveBeenCalledTimes(assist ? 7 : 3);
  if (!assist) return;
  for (const [i, share] of mainShares.entries()) {
    const [x, y] = arsia.nozzles[i];
    const g = (1 + f.assistBrakeG) * 4 * share;
    expect(translate.mock.calls[i + 3]).toEqual([x, -y]);
    expect(ellipse.mock.calls[2 * (i + 3)][3]).toBeCloseTo(2 + 2.4 * Math.sqrt(g / (1 + g)));
  }
  expect(pilotHoloDrive(f).jets).toBe(drive.jets);
  f.brakeDoors = .99;
  expect(pilotHoloDrive(f).assist).toBeUndefined();
  expect(pilotHoloDrive(f).power).toBeCloseTo(Math.sqrt(.5));
});

it('scales both plumes to delivered acceleration and leaves the live heat warning alone', () => {
  const f = new MarsFlight(J2000_JD, free, { ...arsia, thrustN: 1e9 });
  f.demand = 1;
  const g = f.vehicle.thrustN / f.mass / f.vehicle.standardGravity;
  expect(f.driveLimit).toBe('rated');
  f.thermal.limited = true;
  expect(pilotHoloDrive(f).power).toBeCloseTo(Math.sqrt(g / (1 + g)));
  expect(f.thermal.limited).toBe(true);
  f.setBrakes(true);
  f.advance(ship.brakes.travelSeconds);
  expect(pilotHoloDrive(f).power).toBeCloseTo(Math.sqrt(g * ship.brakes.axialFraction / f.brakeCapacityG));
  f.thermal.nozzle.temperature = 1300;
  f.thermal.limited = false;
  expect(pilotHoloDrive(f)).toEqual(idle);
  expect(f.thermal.limited).toBe(false);
});

it.each(['bay', 'impact', 'dry', 'heat', 'invalid'])('keeps the drive dark with an inhibited command (%s)', reason => {
  const f = new MarsFlight(J2000_JD, free);
  if (reason === 'bay') expect(f.operateBay('vent')).toBeNull();
  if (reason === 'impact') f.impact = 'Mars';
  if (reason === 'dry') f.propellant = 0;
  if (reason === 'heat') f.thermal.reactor.temperature = 1300;
  f.demand = reason === 'invalid' ? NaN : 1;
  expect(pilotHoloDrive(f)).toEqual(idle);
});
