import { Box3, MathUtils, Vector3 } from 'three';

// Rotate the visor about the hip. Feet, movement collisions and interaction
// distances remain at the unshifted stance, even in the chase camera.
const pivot = .84;
export const maxTilt = .46;
const body = new Box3(), point = new Vector3();

export function createLean(field) {
  const padded = field.hall.clone().expandByScalar(-.26);
  return controller((base,eye,shoulder,tip) => !field.confined(base,eye)
    && padded.containsPoint(tip) && !field.blocked(shoulder,tip,.26));
}

// Sweep a disc along a finite segment in the obstacle's local axes. The
// squared distance to a rectangle is convex. If neither endpoint is closest,
// project the box onto the line normal to find the perpendicular gap.
function reachesBox(x,y,dx,dy,hx,hy,radius,length) {
  const ax = x-MathUtils.clamp(x,-hx,hx), ay = y-MathUtils.clamp(y,-hy,hy);
  if (ax*dx+ay*dy>=0) return ax*ax+ay*ay<radius*radius;
  const bx = x+dx-MathUtils.clamp(x+dx,-hx,hx), by = y+dy-MathUtils.clamp(y+dy,-hy,hy);
  if (bx*dx+by*dy<=0) return bx*bx+by*by<radius*radius;
  return Math.abs(x*dy-y*dx)<hx*Math.abs(dy)+hy*Math.abs(dx)+radius*length;
}

// Read the live Crew solids each time. Stair heights can change while the
// key is held. A low range screen also has a separate visual top (height).
export function createObstacleLean(obstacles) {
  // Dense decks contain thousands of fittings. Cull once per pose so a
  // blocked lean can refine the contact without rescanning the entire deck.
  const nearby = [], shoulderRadius = .24, reach = pivot*Math.sin(maxTilt)+shoulderRadius;
  function collect(base) {
    nearby.length = 0;
    for (const box of obstacles) {
      const span = box.hx+box.hy+reach;
      if (!box.open && Math.abs(base.x-box.x)<=span && Math.abs(base.y-box.y)<=span) nearby.push(box);
    }
  }

  function blocked(from,to,radius) {
    const dx = to.x-from.x, dy = to.y-from.y, length = Math.hypot(dx,dy);
    for (const box of nearby) {
      if (from.z+radius<=(box.minZ ?? 0)
        || to.z-radius>=(box.maxZ ?? box.height ?? Infinity)) continue;
      const x = from.x-box.x, y = from.y-box.y;
      const c = box.c ?? Math.cos(box.angle ?? 0), s = box.s ?? Math.sin(box.angle ?? 0);
      if (reachesBox(x*c+y*s,y*c-x*s,dx*c+dy*s,dy*c-dx*s,box.hx,box.hy,radius,length)) return true;
    }
    return false;
  }
  // Leave a centimetre inside a walking crew member's 25 cm contact
  // radius so they can lean away even when pressed against a corner.
  return controller((base,eye,shoulder,tip) =>
    !blocked(base,eye,.12) && !blocked(shoulder,tip,shoulderRadius),collect);
}

function controller(clear,collect) {
  const base = new Vector3(), shoulder = new Vector3(), tip = new Vector3(), lateral = new Vector3();
  let amount = 0;

  function reset() {
    amount = 0;
    base.set(0,0,0);
  }

  function update(eye,right,input,dt) {
    base.copy(eye);
    const desired = Number.isFinite(input) ? MathUtils.clamp(input,-1,1) : 0;
    const step = Number.isFinite(dt) ? MathUtils.clamp(dt,0,.1) : 0;
    amount = MathUtils.damp(amount,desired,15,step);
    if (Math.abs(amount-desired)<.002) amount = desired;
    if (!amount) return;
    lateral.set(right.x,right.y,0);
    const length = lateral.length();
    if (!Number.isFinite(length) || !length) {
      amount = 0;
      return;
    }
    lateral.divideScalar(length);
    collect?.(base);
    // Check both head and near shoulder. Recheck the entire sweep after
    // turning or walking, even when the lean key has stayed down.
    shoulder.copy(base).z -= .38;
    function fits(fraction) {
      const angle = fraction*maxTilt;
      const dx = pivot*Math.sin(angle), drop = pivot*(1-Math.cos(angle));
      eye.copy(base).addScaledVector(lateral,dx);
      eye.z -= drop;
      tip.copy(shoulder).addScaledVector(lateral,.62*dx);
      tip.z -= drop*.62;
      return clear(base,eye,shoulder,tip);
    }
    if (fits(amount)) return;
    let low = 0, high = amount;
    for (let i=0;i<7;i++) {
      const mid = (low+high)/2;
      if (fits(mid)) low = mid;
      else high = mid;
    }
    amount = low;
    fits(amount);
  }

  return {base,update,reset,get amount() { return amount; }};
}

// Test the nearer of the exposed head, tilted trunk and planted legs. The
// old full-height hit box moving with the visor could expose both boots to
// a shot when only the head was actually around a corner.
export function hitOperator(ray,eye,stance,end) {
  let nearest = Infinity;
  function section(x,y,low,high,radius) {
    body.min.set(x-radius,y-radius,Math.max(0,low));
    body.max.set(x+radius,y+radius,high);
    if (!ray.intersectBox(body,point)) return;
    const distance = point.distanceToSquared(ray.origin);
    if (distance<nearest) {
      end.copy(point);
      nearest = distance;
    }
  }
  if (stance?.amount) {
    const {base} = stance;
    section(base.x,base.y,base.z-2.048,base.z-.77,.27);
    section(MathUtils.lerp(base.x,eye.x,.58),MathUtils.lerp(base.y,eye.y,.58),
      base.z-.77,eye.z-.15,.27);
    section(eye.x,eye.y,eye.z-.15,eye.z+.14,.16);
  } else section(eye.x,eye.y,eye.z-2.048,eye.z+.14,.27);
  return nearest<Infinity;
}
