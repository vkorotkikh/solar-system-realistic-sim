import { Vector3 } from 'three';
import type { CatalogBody } from '../../../sim/catalog';

const OUTER_SYSTEMS = new Set(['jupiter', 'saturn', 'uranus', 'neptune', 'pluto']);

/** Keep framing and closest approach proportional in display and AU scale. */
export function planetViewDistances(radius: number, body?: Pick<CatalogBody, 'id' | 'parentId'>, aspect = 1) {
  if (!Number.isFinite(radius) || radius <= 0) {
    throw new RangeError('Planet radius must be finite and positive');
  }
  // Show cloud detail on selection and allow for the outer edges of the rings.
  let framing = 20;
  const outer = !!body && (OUTER_SYSTEMS.has(body.id) || OUTER_SYSTEMS.has(body.parentId ?? ''));
  if (outer) {
    const radii = body.id === 'saturn' ? 7 : body.id === 'uranus' ? 6 : 5;
    framing = radii / Math.max(0.1, Math.min(1, aspect));
    // At larger ranges a portrait camera could land inside enlarged Pluto.
    if (body.parentId === 'pluto') framing = Math.min(framing, 11);
  }
  return { focus: radius * framing, minimum: radius * 1.1, outer };
}

/** Start an inspection on the sunlit side without altering the Sun or the body's spin. */
export function outerViewDirection(body: CatalogBody, towardsSun: Vector3): Vector3 {
  const eye = towardsSun.clone().normalize();
  if (body.id === 'saturn' || body.id === 'uranus') {
    const tilt = (body.axialTiltDeg ?? 0) * Math.PI / 180;
    const lon = (body.spinAxisLongitudeDeg ?? 0) * Math.PI / 180;
    const pole = new Vector3(Math.sin(tilt) * Math.cos(lon), Math.sin(tilt) * Math.sin(lon), Math.cos(tilt));
    // See the illuminated face even during a ring-plane crossing.
    return eye.addScaledVector(pole, eye.dot(pole) >= 0 ? 0.48 : -0.48).normalize();
  }
  // Voyager principally imaged the southern hemispheres of the Uranian moons.
  // Give that coverage a little more screen area in the opening view.
  if (body.parentId === 'uranus') eye.z -= 0.42;
  // Leave a visible terminator without changing the actual lighting.
  return eye.normalize().applyAxisAngle(new Vector3(0, 0, 1), Math.PI / 6);
}
