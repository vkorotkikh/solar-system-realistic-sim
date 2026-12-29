import { Vector3 } from 'three';
import type { CourseForecast, CoursePoint } from './courseTypes';

export interface ScopePoint {
  x: number;
  y: number;
  baseY: number; // foot of the perpendicular to the reference plane
  depth: number; // SVG units from the body centre, positive toward the observer
  time: number;
}

export interface CourseProjection {
  path: ScopePoint[];
  alternative: ScopePoint[];
  inward: Vector3; // unit vector from the ship to the reference
  closing: number; // m/s, positive toward the reference
  body: { x: number; y: number; radius: number; offscale: boolean };
  scale: number; // SVG units per metre
  tilt: number; // projected minor/major radius ratio of a circle in the orbital plane
  depth: (v: Vector3) => number;
  direction: (v: Vector3) => { x: number; y: number };
}

export const COURSE_FORESHORTENING = .65;

/** Body-relative orthographic view. A turn of the hull alone never turns the chart. */
export function projectCourse(report: CourseForecast, velocity: Vector3): CourseProjection | null {
  const { reference, path, alternative } = report;
  if (path.length < 2 || (alternative && alternative.path.length < 2) || !(reference.radius > 0)
      || !Number.isFinite(reference.radius)) return null;

  // Use the instantaneous orbital plane. For radial or stationary flight, fix
  // the otherwise undefined transverse direction to a pole of the inertial frame.
  const inward = new Vector3().subVectors(path[0].referenceCentre ?? reference.centre, path[0].position);
  const tangent = new Vector3().subVectors(velocity, reference.velocity);
  if (!(inward.lengthSq() > 0) || !Number.isFinite(inward.lengthSq() + tangent.lengthSq())) return null;
  const range = inward.length();
  inward.normalize();
  const closing = inward.dot(tangent);
  tangent.addScaledVector(inward, -closing);
  if (tangent.lengthSq() < .01) {
    const pole = Math.abs(inward.z) < .99 ? new Vector3(0, 0, 1) : new Vector3(1, 0, 0);
    tangent.crossVectors(inward, pole);
  }
  tangent.normalize();
  const normal = new Vector3().crossVectors(tangent, inward);
  // In a low encounter, look toward the near side of the approaching limb
  // so the vehicle, contact and escape remain in front of the sphere.
  const close = (!!report.hazard || report.mode === 'route') && reference.radius >= 100_000
    && range < 1.8 * reference.radius;
  // Take the same side of the orbital plane as the full Orbit camera
  // on approach, with prograde travel running to the right.
  if (close) normal.negate();
  const yaw = (close ? 112 : 12) * Math.PI / 180;
  const right = inward.clone().multiplyScalar(Math.cos(yaw)).addScaledVector(tangent, Math.sin(yaw));
  const across = new Vector3().crossVectors(normal, right);
  // Use one orthonormal camera for both the trajectories and the globe.
  // SVG y increases downward and depth increases toward the observer.
  // A steeper camera keeps the ship and escape clear of the apparent limb.
  const tilt = close ? .82 : COURSE_FORESHORTENING;
  const rise = Math.sqrt(1 - tilt ** 2);
  const down = across.clone().multiplyScalar(tilt).addScaledVector(normal, rise);
  const eye = across.clone().multiplyScalar(rise).addScaledVector(normal, -tilt);
  const direction = (v: Vector3) => ({ x: right.dot(v), y: down.dot(v) });
  const depth = (v: Vector3) => eye.dot(v);

  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  const relative = new Vector3();
  function project(points: CoursePoint[]) {
    return points.map(({ time, position, referenceCentre }) => {
      relative.subVectors(position, referenceCentre ?? reference.centre);
      if (!referenceCentre) relative.addScaledVector(reference.velocity, -time);
      const { x, y } = direction(relative);
      const baseY = tilt * across.dot(relative);
      minX = Math.min(minX, x);
      maxX = Math.max(maxX, x);
      minY = Math.min(minY, y, baseY);
      maxY = Math.max(maxY, y, baseY);
      return { time, x, y, baseY, depth: depth(relative) };
    });
  }

  const primary = project(path);
  // Preserve enough scale to resolve the threat. A powerful evasive burn
  // can travel many planet radii after the baseline has already hit. Let
  // its far end leave the chart instead of shrinking the approach to a dot.
  const pad = close ? -Infinity : .54 * reference.radius;
  const margin = Math.max(reference.radius, maxX - minX, maxY - minY) / 2;
  const alternateBounds = { left: minX - margin, top: minY - margin, right: maxX + margin, bottom: maxY + margin };
  const alternate = project(alternative?.path ?? []);
  const left = Math.min(Math.max(minX, alternateBounds.left), -pad);
  const top = Math.min(Math.max(minY, alternateBounds.top), -pad);
  const width = Math.max(Math.min(maxX, alternateBounds.right), pad) - left;
  const height = Math.max(Math.min(maxY, alternateBounds.bottom), pad) - top;
  // Bound magnification so the globe still has noticeable curvature even
  // when the forecast has only a few seconds left before contact.
  const full = Math.min(208 / width, 72 / height, 175 / reference.radius);
  if (!(full > 0 && Number.isFinite(full))) return null;

  // At interplanetary distances a few minutes' motion can be subpixel.
  // Frame the travel locally and leave space for the off-screen bearing.
  const span = Math.max(maxX - minX, maxY - minY);
  const offscale = !report.hazard && reference.radius * full < 5 && span * full < 20 && span > 1;
  const scale = offscale ? Math.min(180 / (maxX - minX), 65 / (maxY - minY)) : full;
  const x = (v: number) => offscale
    ? 110 + (v - minX - (maxX - minX) / 2) * scale
    : 124 + (v - left - width / 2) * scale;
  const y = (v: number) => offscale
    ? 72.5 + (v - minY - (maxY - minY) / 2) * scale
    : 76 + (v - top - height / 2) * scale;
  const body = { x: x(0), y: y(0), radius: reference.radius * scale, offscale };
  if (!(body.radius > 0) || !Number.isFinite(body.radius + Math.abs(body.x) + Math.abs(body.y))) return null;
  for (const points of [primary, alternate]) {
    let previous = -1;
    for (const point of points) {
      if (!Number.isFinite(point.time) || point.time < 0 || point.time <= previous) return null;
      previous = point.time;
      point.x = x(point.x);
      point.y = y(point.y);
      point.baseY = y(point.baseY);
      point.depth *= scale;
      if (![point.x, point.y, point.baseY, point.depth].every(Number.isFinite)) return null;
    }
  }
  return { path: primary, alternative: alternate, body, scale, tilt, depth, direction, inward, closing };
}
