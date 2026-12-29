import { Ray, Vector3 } from 'three';
import { validDirection } from './houseTrace.mjs';
import { hitOperator } from './lean.mjs';

// The wing controller supplies one live visor position and handles the
// magazine. The drill owns hit resolution and the clock for both rifles.
export function createAllyCombat(field,{hz,rifle,trace,damage}) {
  let visor, health = 0, ready = 0;
  const ray = new Ray(), point = new Vector3();
  const inside = v => v?.isVector3 && field.hall.containsPoint(v);

  function setWing(eye,hp=100) {
    if (!field?.plan) return;
    if (eye!=null && (!eye.isVector3 || !Number.isInteger(hp) || hp<0 || hp>100)) return;
    visor = eye;
    health = visor ? hp : 0;
    ready = 0;
  }

  function liveEye() {
    return health>0 && inside(visor) ? visor : null;
  }

  // A crossing operator can be between shoulder and muzzle as well as
  // downrange. Use the same leaning hit volumes as incoming UNN fire.
  function crossesPlayer(from,to,eye) {
    ray.origin.copy(from);
    ray.direction.subVectors(to,from).normalize();
    return hitOperator(ray,eye,field.lean,point) &&
      from.distanceToSquared(point)<=from.distanceToSquared(to);
  }

  function fire(tick,muzzle,direction,playerEye) {
    const events = [];
    if (tick<ready || !liveEye() || !inside(muzzle) || !inside(playerEye) ||
        !direction?.isVector3 || !validDirection(direction)) return events;
    if (field.blocked(visor,muzzle) || crossesPlayer(visor,muzzle,playerEye)) return events;
    const aim = direction.clone().normalize();
    const {hit,end} = trace(muzzle,aim);
    if (crossesPlayer(muzzle,end,playerEye)) return events;

    ready = tick+hz/rifle.rate;
    const impact = {type:'impact',weapon:'rifle',wing:true,position:end,damage:0};
    events.push({type:'shot',weapon:'rifle',wing:true,position:muzzle.clone(),end},impact);
    if (hit) damage(events,impact,hit,rifle.damage,aim);
    return events;
  }

  return {
    setWing,fire,
    reset() { setWing(visor); },
    hurt(amount) { if (liveEye()) health = Math.max(0,health-amount); },
    get eye() { return liveEye(); },
    get health() { return health; },
  };
}
