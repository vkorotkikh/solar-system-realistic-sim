import { Vector3 } from 'three';
import type { Source } from './marsFlight';

export type Orbiter = { position: Vector3; velocity: Vector3; impact: string | null; trail: Vector3[] };

// The forecast and live helm apply the same ignition tolerances in rad and rad/s.
export function routeAligned(turnRemaining: number, spin: number) {
  return turnRemaining <= .002 && spin <= .001;
}

/** Re-sample the velocity bearing through reversal. Coarser steps can turn a
 * small speed error into a different steering order late in a forecast. */
export function bearingStep(relativeSpeed: number, acceleration: number) {
  return acceleration ? Math.max(.05, .005 * relativeSpeed / acceleration) : Infinity;
}

/** A powered turn can change heading much faster than the steering jets
 * alone. Keep sampling the bow through final alignment before taking 5 s
 * steps. Small steady orbital rates still permit the normal cruise cadence. */
export function steeringStep(angle: number, spin: number, mixed: boolean) {
  if (angle > .01 || spin > .01) return mixed ? .1 : .5;
  return mixed && angle > .0001 ? .5 : 5;
}

function cube(n: number) { return n * n * n; }

export function acceleration(position: Vector3, sources: Source[]) {
  const result = new Vector3();
  const d = new Vector3();
  for (const { centre, mu, radius } of sources) {
    d.subVectors(centre, position);
    result.addScaledVector(d, mu / cube(Math.max(d.length(), radius)));
    // The origin moves with Mars. Subtract the acceleration of that origin.
    if (centre.lengthSq()) result.addScaledVector(centre, -mu / cube(centre.length()));
  }
  return result;
}

// Intersect a whole relative step. A fast crossing can have both endpoints above the surface.
function contact(start: Vector3, end: Vector3, radius: number) {
  const delta = end.sub(start);
  const c = start.lengthSq() - radius * radius;
  if (c <= 0) return 0;
  const b = start.dot(delta);
  const discriminant = b * b - delta.lengthSq() * c;
  if (b >= 0 || discriminant < 0) return Infinity;
  return c / (Math.sqrt(discriminant) - b);
}

// Velocity Verlet, using the same moving gravity sources and swept contact test for each hull.
export function advanceOrbit(craft: Orbiter, dt: number, from: Source[], to: Source[], thrust = new Vector3()) {
  const { position, velocity } = craft;
  const vHalf = velocity.clone().addScaledVector(acceleration(position, from).add(thrust), dt / 2);
  const next = position.clone().addScaledVector(vHalf, dt);
  let fraction = 1;
  for (let i = 0; i < to.length; i++) {
    const hit = contact(position.clone().sub(from[i].centre), next.clone().sub(to[i].centre), to[i].radius);
    if (hit <= fraction) {
      fraction = hit;
      craft.impact = to[i].name;
    }
  }
  position.lerp(next, fraction);
  if (craft.impact) velocity.addScaledVector(vHalf.sub(velocity), 2 * fraction);
  else velocity.copy(vHalf).addScaledVector(acceleration(next, to).add(thrust), dt / 2);
  return fraction;
}
