import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { AU_M, DAY_SECONDS, J2000_JD } from '../../../constants';
import { createSolarSystemCatalog } from '../../../sim/catalog';
import { SolarSystemModel } from '../../../sim/solarSystemModel';
import { MarsFlight, solarField } from './marsFlight';

const mars = { name: 'Mars', centre: new Vector3(), radius: 3_389_500, mu: 4.282837362e13 };

describe('Mars flight instruments', () => {
  it('separates radial motion, transverse motion and thrust from the commanded heading', () => {
    const f = new MarsFlight(J2000_JD, () => [mars]);
    const orbit = f.navigation;
    expect(orbit.radialSpeed).toBeCloseTo(0);
    expect(orbit.transverseSpeed).toBeCloseTo(orbit.circularSpeed);
    expect(orbit.periapsisAltitude).toBeCloseTo(f.altitude);
    expect(orbit.radialAcceleration).toBeCloseTo(0, 9);
    expect(orbit.bodyGravity).toBeGreaterThan(2);
    f.steer('inward');
    f.velocity.set(3000, 4000, 0);
    f.demand = .38; // Still pointing across the radius at the start of the turn.
    const outbound = f.navigation;
    expect(outbound.speed).toBe(5000);
    expect(outbound.radialSpeed).toBe(3000);
    expect(outbound.transverseSpeed).toBe(4000);
    expect(outbound.radialAcceleration).toBeCloseTo(4000 ** 2 / f.position.x - orbit.bodyGravity, 9);
    f.velocity.x = -3000;
    expect(f.navigation.radialSpeed).toBe(-3000);
    expect(f.navigation.speed).toBe(outbound.speed);
  });

  it('reverses a hot outward coast under sustained inward thrust without a second flip', () => {
    const f = new MarsFlight(J2000_JD, () => [mars]);
    f.steer('inward');
    f.advance(220);
    f.propellant = 144_919_000;
    f.position.setLength(mars.radius + 156_441_200);
    f.velocity.copy(f.position).setLength(2196);
    f.thermal.nozzle.temperature = 1250;
    f.demand = 1;
    expect(f.mass).toBe(417_623_000);
    expect(f.gravity).toBeCloseTo(1, 4);
    expect(f.navigation.escapeSpeed).toBeCloseTo(732, 0);
    expect(f.navigation.periapsisAltitude).toBeCloseTo(-mars.radius, 3);
    const start = f.altitude;
    const a = f.navigation.radialAcceleration;
    expect(a).toBeCloseTo(-9.8083, 2);
    f.advance(150);
    expect(f.navigation.radialSpeed).toBeGreaterThan(0);
    expect(Math.abs(f.altitude - start - (2196 * 150 + .5 * a * 150 ** 2))).toBeLessThan(50);
    f.advance(75);
    expect(f.navigation.radialSpeed).toBeLessThan(0);
    expect(f.altitude - start).toBeCloseTo(246_000, -3);
    f.advance(600);
    expect(f.altitude).toBeLessThan(start);
    expect(f.demand).toBe(1);
    expect(f.thermal.limited).toBe(false);
  });

  it('adds the moving Mars velocity as a vector and keeps solar gravity differential', () => {
    const bodies = createSolarSystemCatalog();
    const model = new SolarSystemModel(bodies);
    const field = solarField(model, new Map(bodies.bodies.map(b => [b.id,b])));
    const f = new MarsFlight(J2000_JD, field);
    f.position.set(159_830_700, 0, 0);
    f.velocity.set(0, -2200, 800);
    const span = 60 / DAY_SECONDS;
    const position = (offset: number) => model.sampleBodyStateAt('mars', J2000_JD + offset)!.position;
    const vMars = position(span).sub(position(-span)).multiplyScalar(AU_M / (2 * span * DAY_SECONDS));
    const { solar, radialAcceleration, bodyGravity } = f.navigation;
    expect(solar!.bodySpeed).toBeCloseTo(vMars.length(), 2);
    expect(solar!.shipSpeed).toBeCloseTo(vMars.clone().add(f.velocity).length(), 2);
    expect(solar!.bodyAngularSpeed).toBeCloseTo(position(0).normalize().cross(vMars).length() /
      (position(0).length() * AU_M), 12);
    expect(bodyGravity).toBeCloseTo(mars.mu / f.position.lengthSq(), 12);
    const sun = field(J2000_JD).find(body => body.name === 'Sun')!;
    const d = sun.centre.clone().sub(f.position);
    const tide = sun.mu * (d.x / d.length() ** 3 - sun.centre.x / sun.centre.length() ** 3);
    expect(radialAcceleration).toBeCloseTo(f.velocity.lengthSq() / f.position.x - bodyGravity + tide, 8);
    f.advance(600);
    expect(f.navigation.solar!.bodySpeed).not.toBe(solar!.bodySpeed);
  });
});
