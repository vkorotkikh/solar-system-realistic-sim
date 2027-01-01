import type { PerspectiveCamera, Vector3 } from 'three';
import { AU_M } from '../../../constants';
import type { CourseReference } from './courseTypes';
import type { MarsFlight } from './marsFlight';

interface CueBounds {
  width: number;
  height: number;
  left: number;
  top: number;
  right: number;
  bottom: number;
}

interface PilotCue {
  kind: 'visible' | 'edge' | 'aft';
  x: number;
  y: number;
  angle: number;
  degrees: number;
}

function unit(vector: Vector3, minimum = 0) {
  const length = vector.length();
  return Number.isFinite(length) && length > minimum ? vector.divideScalar(length) : null;
}

/** The flight path follows COM velocity. The body marker follows the scene from the pilot's eye. */
export function pilotDirections(
  flight: MarsFlight, camera: PerspectiveCamera, marsWorld: Vector3, reference?: CourseReference,
) {
  if (flight.impact) return { velocity: null, aim: null, body: null };
  // A local hazard may differ from the navigation destination. Resolve the
  // current frame without changing the pilot's target or commanded attitude.
  const target = reference ? flight.navBody(reference.name) ?? reference : flight.pilot?.target;
  const velocity = flight.velocity.clone();
  const centre = marsWorld.clone();
  if (target) {
    velocity.sub(target.velocity);
    centre.addScaledVector(target.centre, 1 / AU_M);
  }
  return {
    velocity: unit(velocity, .1),
    aim: unit(flight.aim.clone()),
    body: unit(centre.sub(camera.position)),
  };
}

/** Project onto the canvas in CSS pixels. Angles run clockwise from screen right. */
export function projectPilotCue(direction: Vector3, camera: PerspectiveCamera, bounds: CueBounds): PilotCue | null {
  const { width, height, left, top, right, bottom } = bounds;
  const p = camera.projectionMatrix.elements;
  const cx = width * (1 - p[8]) / 2;
  const cy = height * (1 + p[9]) / 2;
  if (!(0 <= left && left < cx && cx < right && right <= width)) return null;
  if (!(0 <= top && top < cy && cy < bottom && bottom <= height)) return null;
  if (!(p[0] > 0 && p[5] > 0 && camera.quaternion.lengthSq() > 0)) return null;

  const ray = unit(direction.clone().applyQuaternion(camera.quaternion.clone().invert()));
  if (!ray) return null;
  const degrees = Math.atan2(Math.hypot(ray.x, ray.y), -ray.z) * 180 / Math.PI;
  const dx = ray.x * p[0] * width / 2;
  const dy = -ray.y * p[5] * height / 2;
  if (!Number.isFinite(dx) || !Number.isFinite(dy)) return null;
  if (degrees >= 179.5) return { kind: 'aft', x: cx, y: cy, angle: 0, degrees };

  // Clip before perspective division. Dividing by negative depth first would
  // reverse the arrow as the bearing crosses the plane through the eye.
  const edgeDepth = Math.max(
    dx / (dx > 0 ? right - cx : left - cx),
    dy / (dy > 0 ? bottom - cy : top - cy),
  );
  const depth = Math.max(-ray.z, edgeDepth);
  return {
    kind: -ray.z >= edgeDepth ? 'visible' : 'edge',
    x: cx + dx / depth,
    y: cy + dy / depth,
    angle: Math.atan2(dy, dx),
    degrees,
  };
}
