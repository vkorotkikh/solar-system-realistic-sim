import { Vector3 } from 'three';
import { expect, it } from 'vitest';
import { J2000_JD } from '../../../constants';
import { predictCourse } from './flightCourse';
import { MarsFlight } from './marsFlight';
import { createPilotThrottle, driveAssistStatus, throttleControls } from './pilotThrottle';
import { arsia, ascraeus, kite, pavonis, scirocco } from './vehicles';

const field = () => [{ name: 'Mars', centre: new Vector3(), radius: 3_389_500, mu: 42828.37362e9 }];
const flight = (ship = arsia) => new MarsFlight(J2000_JD, field, ship);

it.each([arsia, pavonis, ascraeus, scirocco, kite])('steps from coast to the $name command limit and back', ship => {
  const f = flight(ship);
  const throttle = createPilotThrottle();
  expect(throttle.command(f, 'less')).toBe(false);
  for (let i = 1; i <= 10; i++) {
    throttle.command(f, 'more');
    expect(f.demand).toBe(i / 10);
  }
  for (let i = 2; i <= ship.maxGravityG; i++) {
    throttle.command(f, 'more');
    expect(f.demand).toBe(i);
  }
  expect(throttle.command(f, 'more')).toBe(false);
  expect(f.demand).toBe(ship.maxGravityG);
  for (let i = 0; i < ship.maxGravityG + 9; i++) throttle.command(f, 'less');
  expect(f.demand).toBe(0);
});

it('keeps the last positive manual request per flight, including drawer settings', () => {
  const f = flight();
  const throttle = createPilotThrottle();
  throttle.command(f, 'toggle');
  expect(f.demand).toBe(.38);
  throttle.command(f, 'more');
  expect(f.demand).toBe(.48);
  throttle.command(f, 'toggle');
  expect(f.demand).toBe(0);
  throttle.command(f, 'toggle');
  expect(f.demand).toBe(.48);
  throttle.burn(f, .97);
  throttle.command(f, 'more');
  expect(f.demand).toBe(1);
  throttle.burn(f, 1.04);
  throttle.command(f, 'less');
  expect(f.demand).toBe(1);
  throttle.burn(f, 3.52);
  throttle.burn(f, 0);
  expect(throttle.resume(f)).toBe(3.52);
  expect(throttle.resume(flight())).toBe(.38);
});

it('trims the selected brake bank while the doors open, without crossing into a forward burn', () => {
  const f = flight();
  const throttle = createPilotThrottle();
  throttle.burn(f, 2);
  throttle.command(f, 'brake');
  expect(f.heading).toBe('manual');
  expect(f.demand).toBe(-2);
  expect(throttle.command(f, 'more')).toBe(false);
  throttle.command(f, 'less');
  expect(f.demand).toBe(-1.9);
  expect(f.axialG).toBeCloseTo(0);
  throttle.command(f, 'more');
  expect(f.demand).toBe(-2);
  for (let i = 0; i < 20; i++) throttle.command(f, 'less');
  expect(f.demand).toBe(0);
  expect(throttle.command(f, 'less')).toBe(false);
  throttle.command(f, 'brake');
  throttle.command(f, 'brake');
  expect(f.demand).toBe(0);
  throttle.command(f, 'toggle');
  expect(f.demand).toBe(2);
});

it('lets the pilot trim past 2 g in tenths and stop at the exact light-ship limit', () => {
  const f = flight();
  const throttle = createPilotThrottle();
  f.propellant /= 2;
  expect(f.brakeMaxG).toBe(2.45);
  throttle.burn(f, 3);
  throttle.command(f, 'brake');
  expect(f.demand).toBe(-2);
  for (const g of [2.1, 2.2, 2.3, 2.4, 2.45]) {
    expect(throttle.command(f, 'more')).toBe(true);
    expect(f.demand).toBe(-g);
  }
  expect(throttle.command(f, 'more')).toBe(false);
  for (let hundredths = 235; hundredths > 100; hundredths -= 10) {
    expect(throttle.command(f, 'less')).toBe(true);
    expect(f.demand).toBe(-hundredths / 100);
  }
  for (const g of [1, .9]) {
    expect(throttle.command(f, 'less')).toBe(true);
    expect(f.demand).toBe(-g);
  }
  throttle.command(f, 'brake');
  throttle.command(f, 'toggle');
  expect(f.demand).toBe(3);
});

it('requires an explicit increase when more braking becomes available and respects refill', () => {
  const f = flight();
  const throttle = createPilotThrottle();
  throttle.command(f, 'brake');
  f.advance(f.vehicle.brakes!.travelSeconds + .1);
  expect(throttleControls(f).more).toBe(false);
  f.propellant /= 2;
  expect(f.demand).toBe(-2);
  expect(throttle.command(f, 'more')).toBe(true);
  expect(f.demand).toBe(-2.1);
  f.refillPropellant();
  expect(f.demand).toBe(-2);
  expect(throttle.command(f, 'more')).toBe(false);
  expect(throttle.command(f, 'less')).toBe(true);
  expect(f.demand).toBe(-1.9);
});

it('starts with assist on and toggles it independently of the burn on supported ships', () => {
  const throttle = createPilotThrottle();
  const f = flight(scirocco);
  expect(throttle.command(f, 'brake')).toBe(false);
  expect(f.driveAssist).toBe(true);
  expect(driveAssistStatus(f, throttleControls(f).mix)).toBe('On');
  expect(throttle.command(f, 'mix')).toBe(true);
  expect(f.driveAssist).toBe(false);
  expect(driveAssistStatus(f, throttleControls(f).mix)).toBe('Off');
  expect(f.demand).toBe(0);
  throttle.command(f, 'more');
  throttle.command(f, 'mix');
  expect(f.driveAssist).toBe(true);
  expect(f.demand).toBe(.1);
  expect(throttle.command(flight(kite), 'mix')).toBe(false);
});

it.each([
  { action: 'toggle', axial: .38, reading: 'Brakes 2.00 g' },
  { action: 'brake', axial: -1.9, reading: 'Mains 0.10 g' },
] as const)('shows $reading after the doors open and clears it on cut', ({ action, axial, reading }) => {
  const f = flight();
  const throttle = createPilotThrottle();
  const status = () => driveAssistStatus(f, throttleControls(f).mix);
  throttle.command(f, action);
  if (action === 'brake') throttle.command(f, 'less');
  f.nudge(Math.PI / 3, 0);
  f.advance(f.vehicle.brakes!.travelSeconds);
  expect(status()).toBe('On');
  f.advance(.1);
  expect(status()).toBe(reading);
  expect(f.brakesSelected).toBe(action === 'brake');
  expect(f.axialG).toBeCloseTo(axial);
  throttle.command(f, 'toggle');
  expect(status()).toBe('On');
  expect(f.demand).toBe(0);
});

it('keeps small counterthrust pulses visible in either direction', () => {
  const status = (assistBrakeG: number, assistMainG: number) =>
    driveAssistStatus({ driveAssist: true, assistBrakeG, assistMainG }, true);
  expect(status(.001, 0)).toBe('Brakes <0.01 g');
  expect(status(.276, 0)).toBe('Brakes 0.28 g');
  expect(status(0, .001)).toBe('Mains <0.01 g');
  expect(status(0, .276)).toBe('Mains 0.28 g');
});

function expectInterlock(f: MarsFlight) {
  const throttle = createPilotThrottle();
  const before = f.demand;
  const assist = f.driveAssist;
  expect(Object.values(throttleControls(f)).every(enabled => !enabled)).toBe(true);
  expect(driveAssistStatus(f, throttleControls(f).mix)).toBe('Locked');
  for (const action of ['more', 'less', 'toggle', 'brake', 'mix'] as const) {
    expect(throttle.command(f, action)).toBe(false);
  }
  expect(f.demand).toBe(before);
  expect(f.driveAssist).toBe(assist);
}

it('blocks manual requests while dry, damaged, operating the hangar or launching a dropship', () => {
  const dry = flight(), wreck = flight(), hangar = flight(), carrier = flight(scirocco);
  dry.propellant = 0;
  wreck.impact = 'Mars';
  hangar.operateBay('vent');
  carrier.launchDrop(0);
  for (const f of [dry, wreck, hangar, carrier]) {
    expectInterlock(f);
    expect(createPilotThrottle().burn(f, 1)).toBe(false);
  }
});

it('protects guidance while keeping the existing cruise and deliberate cut commands', () => {
  const throttle = createPilotThrottle();
  const f = flight();
  throttle.burn(f, .75);
  f.startNavigation('Mars', 'orbit');
  expect(f.pilot?.active).toBe(true);
  expectInterlock(f);
  throttle.burn(f, 2);
  expect(f.cruiseG).toBe(2);
  expect(f.pilot?.active).toBe(true);
  throttle.burn(f, 0);
  expect(f.pilot?.active).toBe(false);
  expect(throttle.resume(f)).toBe(.75);
});

it('leaves a pending escape burn intact until an explicit cut', () => {
  const f = flight();
  f.steer('inward');
  f.advance(180);
  f.demand = 5;
  f.advance(45);
  f.demand = 0;
  f.flyRoute(predictCourse(f, field)!);
  const route = f.route;
  expect(route).toBeDefined();
  expectInterlock(f);
  const throttle = createPilotThrottle();
  expect(throttle.burn(f, 1)).toBe(false);
  expect(f.route).toBe(route);
  throttle.burn(f, 0);
  expect(f.route).toBeUndefined();
  expect(f.demand).toBe(0);
});

it('offers assist on a future single-main ship with multiple brake engines', () => {
  const f = flight({ ...kite, brakes: arsia.brakes, maxGravityG: .25 });
  const throttle = createPilotThrottle();
  expect(f.driveAssist).toBe(true);
  expect(throttle.command(f, 'mix')).toBe(true);
  expect(f.driveAssist).toBe(false);
  expect(throttle.resume(f)).toBe(.25);
});
