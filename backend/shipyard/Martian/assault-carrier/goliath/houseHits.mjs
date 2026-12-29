import { Box3, Ray, Sphere, Vector3 } from 'three';
import { traceCover, validDirection } from './houseTrace.mjs';

// Upright humanoid in metres, +X forward, +Y left, Z above the deck.
// Allow room for the strides and raised arms without closing the leg gap.
function box(back,front,y,halfWidth,bottom,top) {
  return new Box3(new Vector3(back,y-halfWidth,bottom),new Vector3(front,y+halfWidth,top));
}
function volumes(stride) {
  const parts = [
    box(-.09,.09,0,.09,1.6,1.73),     // neck
    box(-.18,.18,0,.24,1.2,1.6),      // chest
    box(-.14,.14,0,.21,.88,1.2),      // pelvis
    box(.14,.35,-.15,.12,1.21,1.58),  // marker grip
    box(-.05,.17,-.34,.105,1.18,1.4), // right elbow
    box(.10,.28,.17,.1,1.22,1.5),     // supporting arm
  ];
  for (const side of [-1,1]) {
    parts.push(
      box(-.09,.16,.30*side,.09,1.22,1.61),              // upper arm
      box(-.09-stride,.14+stride,.145*side,.09,.12,.94), // leg
      box(-.11-stride,.20+stride,.15*side,.095,0,.14),   // boot
    );
  }
  return parts;
}

const helmet = new Sphere(new Vector3(0,0,1.82),.15);
const standing = volumes(0), moving = volumes(.105);
const local = new Ray(), point = new Vector3();

function distanceSq(origin,direction,{position,yaw=0,speed}) {
  // Rotate the ray into the target frame once for all the body volumes.
  const c = Math.cos(yaw), s = Math.sin(yaw);
  const dx = origin.x-position.x, dy = origin.y-position.y;
  local.origin.set(c*dx+s*dy,c*dy-s*dx,origin.z);
  local.direction.set(c*direction.x+s*direction.y,c*direction.y-s*direction.x,direction.z);

  if (helmet.containsPoint(local.origin)) return 0;
  let nearest = local.intersectSphere(helmet,point) ? local.origin.distanceToSquared(point) : Infinity;
  for (const part of speed>.1 ? moving : standing) {
    if (part.containsPoint(local.origin)) return 0;
    if (local.intersectBox(part,point)) nearest = Math.min(nearest,local.origin.distanceToSquared(point));
  }
  return nearest;
}

export function createHitTest(traceCover) {
  // The caller supplies a unit direction and an endpoint at the hall or segment limit.
  return function traceHouse(origin,direction,targets,end) {
    if (!validDirection(direction)) return;
    traceCover(origin,direction,end);
    let hit, nearest = origin.distanceToSquared(end);
    for (const target of targets) {
      if (target.health<=0) continue;
      const distance = distanceSq(origin,direction,target);
      if (distance<nearest) {
        nearest = distance;
        hit = target;
      }
    }
    if (hit) end.copy(origin).addScaledVector(direction,Math.sqrt(nearest));
    return hit;
  };
}

export const traceHouse = createHitTest(traceCover);
