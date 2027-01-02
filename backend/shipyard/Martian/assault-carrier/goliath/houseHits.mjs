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

// The practice suit has a high collar, wider sleeves and a staggered
// stance. Keep its armour separate from the mission damage zones.
const armour = [
  box(-.13,.15,0,.145,1.6,1.71),
  box(-.19,.21,0,.24,1.2,1.6),
  box(-.15,.17,0,.22,.88,1.2),
  box(-.1,.21,-.29,.10,1.23,1.61),
  box(-.04,.28,.27,.11,1.27,1.61),
  box(.2,.40,.07,.15,1.31,1.56),
];
const planted = [
  box(-.12,.18,-.136,.106,.12,.94),
  box(-.11,.22,.136,.106,.12,.94),
  box(-.14,.14,-.164,.09,0,.19),
  box(-.05,.24,.164,.09,0,.19),
];
const stepping = [];
for (const side of [-1,1]) stepping.push(
  box(-.11,.24,.14*side,.106,.42,.94),
  box(-.17,.28,.16*side,.10,.14,.54),
  box(-.22,.31,.17*side,.093,0,.2),
);
const movingHelmet = new Sphere(new Vector3(0,0,1.8),.17);
const local = new Ray(), point = new Vector3();

function rotate(v,c,s) {
  v.set(c*v.x+s*v.y,c*v.y-s*v.x,v.z);
}

function intersect(parts,nearest) {
  for (const part of parts) {
    if (part.containsPoint(local.origin)) return 0;
    if (local.intersectBox(part,point)) nearest = Math.min(nearest,local.origin.distanceToSquared(point));
  }
  return nearest;
}

function distanceSq(origin,direction,{position,yaw=0,speed,velocity},practice) {
  // Rotate the ray into the target frame once for all the upper body volumes.
  const c = Math.cos(yaw), s = Math.sin(yaw);
  const dx = origin.x-position.x, dy = origin.y-position.y;
  local.origin.set(c*dx+s*dy,c*dy-s*dx,origin.z);
  local.direction.set(c*direction.x+s*direction.y,c*direction.y-s*direction.x,direction.z);

  const walking = speed>.1;
  const head = practice && walking ? movingHelmet : helmet;
  if (head.containsPoint(local.origin)) return 0;
  let nearest = local.intersectSphere(head,point) ? local.origin.distanceToSquared(point) : Infinity;
  if (!practice) return intersect(walking ? moving : standing,nearest);
  nearest = intersect(armour,nearest);
  if (!walking) return intersect(planted,nearest);
  if (velocity) {
    // The practice rig turns its hips into a strafe while the torso keeps
    // aiming. Approximate that turn from velocity, independent of rendering.
    const along = c*velocity.x+s*velocity.y, across = c*velocity.y-s*velocity.x;
    const course = Math.atan2(along<0 ? -across : across,Math.abs(along));
    const angle = Math.max(-1.29,Math.min(1.29,course))*Math.min(1,speed);
    const a = Math.cos(angle), b = Math.sin(angle);
    rotate(local.origin,a,b);
    rotate(local.direction,a,b);
  }
  return intersect(stepping,nearest);
}

export function createHitTest(traceCover,practice=false) {
  // The caller supplies a unit direction and an endpoint at the hall or segment limit.
  return function traceHouse(origin,direction,targets,end) {
    if (!validDirection(direction)) return;
    traceCover(origin,direction,end);
    let hit, nearest = origin.distanceToSquared(end);
    for (const target of targets) {
      if (target.health<=0) continue;
      const distance = distanceSq(origin,direction,target,practice);
      if (distance<nearest) {
        nearest = distance;
        hit = target;
      }
    }
    if (hit) end.copy(origin).addScaledVector(direction,Math.sqrt(nearest));
    return hit;
  };
}

export const traceHouse = createHitTest(traceCover,true);
