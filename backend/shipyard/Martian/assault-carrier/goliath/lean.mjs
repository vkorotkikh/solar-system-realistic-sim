import { Box3, MathUtils, Vector3 } from 'three';

// Rotate the visor about the hip. Feet, movement collisions and interaction
// distances remain at the unshifted stance, even in the chase camera.
const pivot = .84;
export const maxTilt = .46;
const body = new Box3(), point = new Vector3();

export function createLean(field) {
  const base = new Vector3(), shoulder = new Vector3(), tip = new Vector3();
  const padded = field.hall.clone().expandByScalar(-.26);
  let amount = 0;

  function update(eye,right,input,dt) {
    base.copy(eye);
    const desired = Number.isFinite(input) ? MathUtils.clamp(input,-1,1) : 0;
    const step = Number.isFinite(dt) ? MathUtils.clamp(dt,0,.1) : 0;
    amount = MathUtils.damp(amount,desired,15,step);
    if (Math.abs(amount-desired)<.002) amount = desired;
    if (!amount) return;
    // Check both head and near shoulder. Recheck the entire sweep after
    // turning or walking, even when the lean key has stayed down.
    shoulder.copy(base).z -= .38;
    function fits(fraction) {
      const angle = fraction*maxTilt;
      const dx = pivot*Math.sin(angle), drop = pivot*(1-Math.cos(angle));
      eye.copy(base).addScaledVector(right,dx);
      eye.z -= drop;
      if (field.confined(base,eye)) return false;
      tip.copy(shoulder).addScaledVector(right,.62*dx);
      tip.z -= drop*.62;
      return padded.containsPoint(tip) && !field.blocked(shoulder,tip,.26);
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

  return {base,update,get amount() { return amount; }};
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
