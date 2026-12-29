import type { NavBody } from './guidance';
import type { MarsFlight } from './marsFlight';

/** Independent of the 600 s sampled leg. Use instantaneous orbital energy
 * and angular momentum to detect a future surface crossing on coast. */
export function coastImpact(f: MarsFlight, bodies: NavBody[]) {
  const r = f.position.clone(), v = f.velocity.clone();
  for (const b of bodies) {
    if (!(b.mu > 0)) continue;
    r.subVectors(f.position, b.centre);
    v.subVectors(f.velocity, b.velocity);
    const distance = r.length();
    const closing = -r.dot(v) / distance;
    // Outside the local model, qualify only fast inbound approaches.
    if (distance > 6 * b.radius && distance - b.radius > closing * 1800) continue;
    const twiceEnergy = v.lengthSq() - 2 * b.mu / distance;
    if (closing <= 0 && twiceEnergy >= 0) continue;
    const contactSpeedSq = twiceEnergy + 2 * b.mu / b.radius;
    if (r.cross(v).lengthSq() <= b.radius * b.radius * contactSpeedSq) return b;
  }
}
