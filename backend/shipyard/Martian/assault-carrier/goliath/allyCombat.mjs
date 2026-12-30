import { Ray, Vector3 } from 'three';
import { validDirection } from './houseTrace.mjs';
import { hitOperator } from './lean.mjs';

// Each wing controller supplies a live visor and handles its own magazine.
// Keep the same slot when a marine falls so bursts still hit the right suit.
export function createAllyCombat(field,{hz,rifle,trace,damage}) {
  const count = field?.plan?.kind==='ship' ? 3 : 1;
  const members = Array.from({length:count},() => ({visor:null,health:0,ready:0}));
  const eyes = Array(count);
  const memberAt = index => Number.isInteger(index) ? members[index] : undefined;
  const ray = new Ray(), point = new Vector3();
  const inside = v => v?.isVector3 && field.hall.containsPoint(v);

  function setWing(eye,hp=100,index=0) {
    const member = memberAt(index);
    if (!field?.plan || !member) return;
    if (eye!=null && (!eye.isVector3 || !Number.isInteger(hp) || hp<0 || hp>100)) return;
    member.visor = eye;
    member.health = eye ? hp : 0;
    member.ready = 0;
  }

  function liveEye(member) {
    return member?.health>0 && inside(member.visor) ? member.visor : null;
  }

  // Check the barrel as well as the downrange segment. The operator can
  // lean across either, while the other marines keep an upright stance.
  function crossesFriendly(from,to,playerEye,shooter) {
    ray.origin.copy(from);
    ray.direction.subVectors(to,from).normalize();
    const limit = from.distanceToSquared(to);
    if (hitOperator(ray,playerEye,field.lean,point) && from.distanceToSquared(point)<=limit) return true;
    for (const member of members) {
      if (member===shooter) continue;
      const eye = liveEye(member);
      if (eye && hitOperator(ray,eye,null,point) && from.distanceToSquared(point)<=limit) return true;
    }
    return false;
  }

  function fire(tick,muzzle,direction,playerEye,wingIndex=0) {
    const events = [];
    const shooter = memberAt(wingIndex), visor = liveEye(shooter);
    if (!visor || tick<shooter.ready || !inside(muzzle) || !inside(playerEye) ||
        !direction?.isVector3 || !validDirection(direction)) return events;
    if (field.blocked(visor,muzzle) || crossesFriendly(visor,muzzle,playerEye,shooter)) return events;
    const aim = direction.clone().normalize();
    const {hit,end} = trace(muzzle,aim);
    if (crossesFriendly(muzzle,end,playerEye,shooter)) return events;

    shooter.ready = tick+hz/rifle.rate;
    const impact = {type:'impact',weapon:'rifle',wing:true,wingIndex,position:end,damage:0};
    events.push({type:'shot',weapon:'rifle',wing:true,wingIndex,position:muzzle.clone(),end},impact);
    if (hit) damage(events,impact,hit,rifle.damage,aim);
    return events;
  }

  return {
    setWing,fire,
    reset() {
      for (let i=0;i<count;i++) setWing(members[i].visor,100,i);
    },
    hurt(amount,index=0) {
      const member = memberAt(index);
      if (liveEye(member)) member.health = Math.max(0,member.health-amount);
    },
    get eyes() {
      // Reuse this array at 120 Hz. Single-wing drills still pass one eye.
      let team = false;
      for (let i=0;i<count;i++) {
        eyes[i] = liveEye(members[i]);
        if (i && members[i].visor) team = true;
      }
      return team ? eyes : eyes[0];
    },
    getWingHealth(index=0) { return memberAt(index)?.health ?? 0; },
  };
}
