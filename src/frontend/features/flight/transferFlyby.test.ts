import { expect, it } from 'vitest';
import { DAY_SECONDS, julianDateFromUnixMs, utcJulianDateToTdb } from '../../../constants';
import { createSolarSystemCatalog } from '../../../sim/catalog';
import { SolarSystemModel } from '../../../sim/solarSystemModel';
import { courseMargin } from './courseSweep';
import { MarsFlight, solarField } from './marsFlight';
import { approachRadius } from './orbitTarget';

const catalog = createSolarSystemCatalog();
const field = solarField(new SolarSystemModel(catalog), new Map(catalog.bodies.map(b => [b.id, b])));
const epoch = utcJulianDateToTdb(julianDateFromUnixMs(Date.UTC(2026, 11, 19)));

it.each([
  { cruiseG: 1, cutoff: 'early' },
  { cruiseG: 5, cutoff: 'late' },
])('coasts past Earth after $cutoff cutoff during $cruiseG g braking', ({ cruiseG, cutoff }) => {
  const f = new MarsFlight(epoch, field);
  f.setCruiseG(cruiseG);
  f.startNavigation('Earth', 'orbit', undefined, true);
  const pilot = f.pilot!;
  const handoff = approachRadius(pilot.orbit);

  // Sample the first braking thrust after the flip, or the final stretch before capture.
  while (pilot.active && f.elapsed < 6 * DAY_SECONDS) {
    const { range } = f.navigation;
    if (pilot.phase === 'Braking' && f.gravity > 0 && (cutoff === 'early' || range <= 1.5 * handoff)) break;
    f.advance(range > 3 * handoff ? 600 : 60);
  }
  expect(pilot.phase).toBe('Braking');
  expect(f.gravity).toBeGreaterThan(0);
  const { range, radialSpeed, speed } = f.navigation;
  expect(radialSpeed).toBeLessThan(0);
  expect(range).toBeGreaterThan(handoff);

  // Coast past the estimated crossing time with Earth moving under the solar ephemeris.
  const spent = f.spentDv;
  f.stopNavigation();
  f.advance(range / speed + 600);
  expect(f.spentDv).toBe(spent);
  expect(f.impact).toBeNull();
  expect(f.navigation.radialSpeed).toBeGreaterThan(0);
  expect(f.navigation.periapsisAltitude).toBeGreaterThan(courseMargin(pilot.target.radius));
  const position = f.position.clone().sub(pilot.target.centre);
  const velocity = f.velocity.clone().sub(pilot.target.velocity);
  expect(position.cross(velocity).dot(pilot.orbit.normal)).toBeGreaterThan(0);
}, 30_000);
