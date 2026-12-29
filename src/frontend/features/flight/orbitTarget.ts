import { Vector3 } from 'three';
import { AU_M, DAY_SECONDS, G_SI } from '../../../constants';
import { PLANETARY_ROTATION, planetaryRotationFields } from '../../../data/planetaryRotation';
import { PLANETS, SUN } from '../../../data/planets';
import type { NavBody, OrbitTarget } from './guidance';

const DEG = Math.PI / 180;

/** Circular equatorial targets in the flight model's J2000 ecliptic frame.
 * The gravity and collision model only includes major bodies, excluding rings
 * (notably Saturn's) and moons.
 */
export function orbitTarget(body: NavBody, low = false): OrbitTarget {
  const planet = PLANETS.find(p => p.name === body.name);
  // Leave several radii of room for the approach and the final turn.
  const parkingRadius = 6 * body.radius;
  if (!planet || !PLANETARY_ROTATION[planet.id]) {
    return { radius: parkingRadius, normal: new Vector3(0, 0, 1), label: 'Parking' };
  }

  const spin = planetaryRotationFields(planet.id);
  const tilt = spin.axialTiltDeg * DEG;
  const lon = spin.spinAxisLongitudeDeg * DEG;
  const omega = spin.iauRotation.primeMeridianRateDegPerDay * DEG / DAY_SECONDS;
  const normal = new Vector3(Math.sin(tilt) * Math.cos(lon), Math.sin(tilt) * Math.sin(lon), Math.cos(tilt));
  // Venus and Uranus have negative rates. Pluto already uses the right-hand pole.
  if (omega < 0) normal.negate();

  if (low && ['mercury', 'venus', 'earth', 'mars'].includes(planet.id)) {
    return { radius: body.radius + 400_000, normal, label: 'Low orbit', low: true };
  }

  // Pluto's centre moves about the Pluto–Charon barycentre. At the synchronous
  // radius near Charon the missing lunar gravity causes severe drift. Stay low.
  if (planet.id === 'pluto') return { radius: 2 * body.radius, normal, label: 'Parking' };

  const radius = Math.cbrt(body.mu / (omega * omega));
  const perihelion = planet.orbit.aAu * AU_M * (1 - planet.orbit.e);
  const hill = perihelion * Math.cbrt(body.mu / (3 * G_SI * SUN.massKg));
  // Keep well inside the perihelion Hill sphere. Mercury and Venus spin too slowly.
  if (!(radius > body.radius && radius < 0.4 * hill)) {
    return { radius: parkingRadius, normal, label: 'Parking' };
  }
  const label = planet.id === 'earth' ? 'Geostationary' : planet.id === 'mars' ? 'Areostationary' : 'Synchronous';
  return { radius, normal, label };
}

/** Start terminal guidance far enough out to make a braking turn. */
export const approachRadius = (orbit: OrbitTarget) => Math.max(3 * orbit.radius, 120e6);
