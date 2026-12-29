import { courseMargin } from './courseSweep';
import type { NavBody } from './guidance';
import type { MarsFlight } from './marsFlight';

/** Independent of the 600 s sampled leg. Use instantaneous orbital energy
 * and angular momentum to detect a future surface crossing on coast.
 * A trial must also clear the guard on the next pass. */
export function coastImpact(f: Pick<MarsFlight, 'position' | 'velocity'>, bodies: NavBody[],
  trial?: { target: string; coast?: string }) {
  const r = f.position.clone(), v = f.velocity.clone();
  for (const b of bodies) {
    if (!(b.mu > 0)) continue;
    r.subVectors(f.position, b.centre);
    v.subVectors(f.velocity, b.velocity);
    const distance = r.length();
    const closing = -r.dot(v) / distance;
    // Keep known threats even if a trial only delays the crossing. For
    // unrelated distant bodies, qualify only fast inbound approaches.
    if (b.name !== trial?.target && b.name !== trial?.coast &&
      distance > 6 * b.radius && distance - b.radius > closing * 1800) continue;
    const twiceEnergy = v.lengthSq() - 2 * b.mu / distance;
    if (closing <= 0 && twiceEnergy >= 0) continue;
    const radius = b.radius + (trial ? courseMargin(b.radius) : 0);
    const contactSpeedSq = twiceEnergy + 2 * b.mu / radius;
    if (distance <= radius || r.cross(v).lengthSq() <= radius * radius * contactSpeedSq) return b;
  }
}
