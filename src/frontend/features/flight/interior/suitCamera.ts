import { Box3, Ray, Vector3, type PerspectiveCamera } from 'three';
import type { Crew } from './crew';

const distance = 2.32;
const margin = .14; // Protect the full near plane, including the wide edges.

/** Sweep the camera boom against the same local boxes as the Marine. */
export class SuitCamera {
  visor = false;
  blocked = false;
  private readonly ray = new Ray();
  private readonly bounds = new Box3();
  private readonly hit = new Vector3();
  private readonly aim = new Vector3();
  private readonly back = new Vector3();

  // Returns false when the caller should use the normal eye camera.
  follow(camera: PerspectiveCamera, crew: Crew, yaw: number, pitch: number, eye = crew.position) {
    if (this.visor) return false;
    const { ray, bounds, hit, aim, back } = this;
    // Sweep from the displaced chest so leaning near a wall cannot push
    // the boom through it after the clearance test.
    aim.copy(crew.position).lerp(eye,.62);
    aim.z += 1.36 - crew.eyeHeight;
    // Flatten the boom before it hits the deck or ceiling.
    const z = Math.max(margin-aim.z, Math.min(crew.ceiling-margin-aim.z, -distance*Math.sin(pitch)));
    const horizontal = Math.sqrt(1 - (z/distance)**2);
    back.set(-Math.cos(yaw)*horizontal, -Math.sin(yaw)*horizontal, z/distance);

    let clear = distance;
    for (const o of crew.obstacles) {
      const dx = aim.x - o.x, dy = aim.y - o.y;
      const x = dx*o.c + dy*o.s, y = dy*o.c - dx*o.s;
      if (Math.abs(x) > clear + o.hx + margin || Math.abs(y) > clear + o.hy + margin) continue;
      ray.origin.set(x,y,aim.z);
      ray.direction.set(back.x*o.c + back.y*o.s, back.y*o.c - back.x*o.s, back.z);
      bounds.min.set(-o.hx-margin,-o.hy-margin,(o.minZ ?? 0)-margin);
      bounds.max.set(o.hx+margin,o.hy+margin,(o.maxZ ?? crew.ceiling)+margin);
      if (bounds.containsPoint(ray.origin)) { clear = 0; break; }
      if (ray.intersectBox(bounds,hit)) clear = Math.min(clear,ray.origin.distanceTo(hit));
    }
    // Hysteresis avoids flickering between views as we brush a corner.
    this.blocked = clear * horizontal < (this.blocked ? 1.16 : .94);
    if (this.blocked) return false;
    camera.position.copy(aim).addScaledVector(back,clear);
    camera.lookAt(aim);
    return true;
  }
}
