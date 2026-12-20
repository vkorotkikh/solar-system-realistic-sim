import { Matrix3, Quaternion, Vector3 } from 'three';
import { Magazine, exitSeconds as delay, firingSeconds, setbackM } from './cycle.mjs';
import { accuracy, effectiveRange, practiceTracks, railLimits, scatter } from './accuracy.mjs';

export { railLimits };

const axis = new Vector3(0, 0, 1);
const degree = Math.PI / 180;
const { speed, lifetime, massKg: parcel } = railLimits;
const slew = 9 * degree;
const maxSlope = Math.tan(8 * degree);
export const names = practiceTracks.map(d => d.name);

// Keep the launch animation and free flight on the same magazine clock.
function exitIn({pending, magazine}) {
  if (!pending) return Infinity;
  return (magazine.phase === 'charging' ? delay : firingSeconds) - magazine.elapsed;
}

// The trainer knows the scripted path of each drone. The lead indicator
// previews its animation on the same virtual clock as the moving geometry.
function track(i, t, offset) {
  const phase = t * [.21, .18, .25][i] + i * 1.5;
  return new Vector3(
    [0, 2400, -2800][i] + 140 * Math.sin(phase),
    [0, 2600, -3200][i] + 90 * Math.sin(phase * 1.7),
    32_450 + offset + 12_000 * i + 22 * Math.cos(phase),
  );
}

function preview(gun, drone, time, body, exit, predict, offset) {
  const distance = drone.position.distanceTo(body.world(gun.pivot)) - gun.length;
  // The locked sight counts down to the committed crossing. A fresh
  // solution would move the lead ahead by another full charge each tick.
  if (gun.pending && gun.target === drone.index) {
    return {...gun.committed, distance, seconds: exitIn(gun) + gun.committed.flightSeconds};
  }
  const tracked = distance <= railLimits.trackingM;
  // The carriage stays fixed to a translating, rotating hull during charge.
  const hub = exit.world(gun.pivot);
  const length = gun.length - setbackM;
  let aim = drone.position.clone(), seconds = 0;
  for (let pass = 0; pass < 4; pass++) {
    seconds = Math.max(0, (aim.distanceTo(hub) - length) / speed);
    if (!predict || !tracked) break;
    const muzzle = aim.clone().sub(hub).setLength(length).add(hub);
    aim = track(drone.index, time + delay + seconds, offset).addScaledVector(exit.velocityAt(muzzle), -seconds);
  }
  const local = aim.clone().sub(hub).applyQuaternion(exit.orientation.clone().invert());
  const reachable = seconds <= lifetime;
  const { chance, sigma, spreadM } = accuracy(seconds, drone);
  // The error changes the rendered carriage and hence the actual flight.
  // Keep the nominal lead marker centred on the track.
  const error = scatter(sigma, gun.magazine.fired, Math.sign(gun.pivot.x));
  error.applyQuaternion(new Quaternion().setFromUnitVectors(axis, local.clone().normalize()));
  local.add(error);
  const within = Math.max(Math.abs(local.x), Math.abs(local.y)) < local.z * maxSlope;
  return {
    aim, seconds: seconds + delay, flightSeconds: seconds, distance,
    direction: within && tracked ? local.normalize() : axis.clone(), within,
    spreadM, effectiveM: drone.effectiveM, tracked, reachable,
    chance: predict && within && tracked && reachable ? chance : 0,
  };
}

// First entry into a moving practice sphere. The round can cross the whole
// drone in one tick, or expire partway through the drone's step.
function entry(start, end, drone, fraction) {
  const r = start.clone().sub(drone.previous);
  const outside = r.lengthSq() - drone.radius ** 2;
  if (outside <= 0) return 0;
  const atEnd = new Vector3().lerpVectors(drone.previous, drone.position, fraction);
  const delta = end.clone().sub(atEnd).sub(r);
  const closing = -r.dot(delta);
  if (closing <= 0) return null;
  const discriminant = closing ** 2 - delta.lengthSq() * outside;
  if (discriminant < 0) return null;
  const t = outside / (closing + Math.sqrt(discriminant));
  return t <= 1 ? t : null;
}

export function contact(start, end, drone, fraction = 1) {
  return entry(start, end, drone, fraction) !== null;
}

class Body {
  constructor(spec) {
    this.com = new Vector3(...spec.dryComM);
    this.dry = spec.dryMassKg;
    this.inverse = new Matrix3().set(...spec.dryInertiaKgM2.flat()).invert();
    this.position = this.com.clone();
    this.velocity = new Vector3();
    this.orientation = new Quaternion();
    this.momentum = new Vector3();
  }
  world(point) {
    return point.clone().sub(this.com).applyQuaternion(this.orientation).add(this.position);
  }
  spin(orientation = this.orientation) {
    return this.momentum.clone().applyQuaternion(orientation.clone().invert()).applyMatrix3(this.inverse);
  }
  velocityAt(point) {
    return this.spin().applyQuaternion(this.orientation).cross(point.clone().sub(this.position)).add(this.velocity);
  }
  impulse(point, impulse) {
    this.velocity.addScaledVector(impulse, 1 / this.mass);
    this.momentum.add(point.clone().sub(this.position).cross(impulse));
  }
  advance(dt) {
    this.position.addScaledVector(this.velocity, dt);
    if (!this.momentum.lengthSq()) return;
    // The spin in the rotating body frame changes over the charge. Sample
    // it at the midpoint so a full exit preview agrees with short ticks.
    const start = this.spin();
    const halfAngle = start.length() * dt / 2;
    const delta = new Quaternion().setFromAxisAngle(start.normalize(), halfAngle);
    const spin = this.spin(this.orientation.clone().multiply(delta));
    const angle = spin.length() * dt;
    this.orientation.multiply(delta.setFromAxisAngle(spin.normalize(), angle)).normalize();
  }
  release(guns) {
    // A simultaneous pair shares the pre-recoil velocity. Both impulses
    // change the velocity of the same remaining ship mass.
    const rounds = guns.map(gun => {
      const direction = gun.direction.clone().applyQuaternion(this.orientation);
      const position = this.world(gun.pivot).addScaledVector(direction, gun.length - setbackM);
      const velocity = this.velocityAt(position).addScaledVector(direction, speed);
      return {gun, direction, position, velocity};
    });
    const before = this.velocity.clone();
    this.mass -= rounds.length * parcel;
    for (const {position, velocity} of rounds) {
      this.impulse(position, before.clone().sub(velocity).multiplyScalar(parcel));
    }
    return rounds;
  }
  // Preview a new shot without disturbing the current exercise. Include any
  // already committed shot that leaves the other mount before this one.
  atExit(guns) {
    const next = Object.assign(Object.create(Body.prototype), this, {
      position: this.position.clone(), velocity: this.velocity.clone(),
      orientation: this.orientation.clone(), momentum: this.momentum.clone(),
    });
    let elapsed = 0;
    const exits = new Set(guns.map(exitIn).filter(t => t < delay));
    for (const at of [...exits].sort((a, b) => a - b)) {
      next.advance(at - elapsed);
      next.release(guns.filter(g => exitIn(g) === at));
      elapsed = at;
    }
    next.advance(delay - elapsed);
    return next;
  }
}

export class Exercise {
  constructor(spec, mounts, damage) {
    this.damage = damage;
    this.body = new Body(spec);
    this.guns = mounts.map(({pivot, length}) => ({
      pivot, length, magazine: new Magazine(), direction: axis.clone(),
      get pending() { return this.committed !== null; },
    }));
    this.drones = practiceTracks.map(drone => ({...drone, effectiveM: effectiveRange(drone)}));
    this.reset();
  }

  reset() {
    this.time = this.hits = this.strikes = 0;
    this.selected = this.target = 0;
    this.predict = true;
    this.autoFire = false;
    this._rangeOffset = 0;
    this.paused = false;
    this.projectiles = [];
    this.incoming = null;
    const b = this.body;
    b.position.copy(b.com);
    b.velocity.set(0, 0, 0);
    b.orientation.identity();
    b.momentum.set(0, 0, 0);
    b.mass = b.dry;
    for (const d of this.drones) {
      d.position = track(d.index, 0, this.rangeOffset);
      d.previous = d.position.clone();
      d.health = 3;
    }
    for (const gun of this.guns) {
      gun.magazine.reset();
      b.mass += (gun.magazine.remaining + gun.magazine.reserve) * parcel;
      gun.direction.copy(axis);
      gun.committed = null;
      gun.target = null;
    }
    this.updateAim(1);
  }

  get shots() { return this.guns.reduce((sum, gun) => sum + gun.magazine.fired, 0); }
  get gun() { return this.guns[this.selected]; }
  get drone() { return this.drones[this.target]; }

  get canSetRange() { return !this.projectiles.length && !this.guns.some(g => g.pending); }
  get rangeOffset() { return this._rangeOffset; }
  set rangeOffset(value) {
    if (!Number.isFinite(value) || !this.canSetRange) return;
    this._rangeOffset = Math.min(railLimits.trackingM, Math.max(0, value));
    for (const d of this.drones) {
      d.position.copy(track(d.index, this.time, this.rangeOffset));
      d.previous.copy(d.position);
    }
    this.updateAim(0);
  }

  get canReplace() {
    return !this.paused && !this.drone.health && this.canSetRange;
  }

  replaceDrone() {
    if (!this.canReplace) return false;
    this.drone.health = 3;
    return true;
  }

  updateAim(dt, exiting = []) {
    const exit = this.body.atExit(this.guns);
    for (const gun of this.guns) {
      gun.solution = preview(gun, this.drone, this.time, this.body, exit, this.predict, this.rangeOffset);
      const { direction } = gun.solution;
      const angle = gun.direction.angleTo(direction);
      // The last slice of the launch stroke cannot also count as slew time.
      if (!gun.pending && dt > 0 && !exiting.includes(gun)) {
        if (angle <= slew * dt) gun.direction.copy(direction);
        else {
          const correction = new Quaternion().setFromUnitVectors(gun.direction, direction);
          gun.direction.applyQuaternion(new Quaternion().slerp(correction, slew * dt / angle)).normalize();
        }
      }
      gun.error = gun.direction.angleTo(direction);
    }
  }

  get lock() {
    const {tracked, reachable, within} = this.gun.solution;
    // At 250 km even one microradian of unfinished slew would add 25 cm.
    return this.drone.health > 0 && tracked && reachable && within && this.gun.error < 1e-7;
  }

  get autoHold() {
    const {tracked, reachable, within, chance} = this.gun.solution;
    if (this.paused) return 'Paused';
    if (!this.drone.health) return 'Disabled';
    if (!this.predict) return 'Lead off';
    if (!tracked) return 'Lost track';
    if (!reachable) return 'Out of range';
    if (!within) return 'Out of arc';
    if (!this.gun.magazine.loaded) return this.gun.magazine.phase === 'empty' ? 'Empty' : 'Cycling';
    if (!this.lock) return 'Slewing';
    if (chance < railLimits.minChance) return 'Low confidence';
    // Wait for the previous shot at the same drone, even across a battery switch.
    if (this.guns.some(g => g.pending && g.target === this.target) ||
        this.projectiles.some(p => p.target === this.target)) return 'Awaiting result';
    return '';
  }

  fire() {
    if (this.paused) return false;
    this.updateAim(0);
    if (!this.lock || !this.gun.magazine.fire()) return false;
    // Hold the carriage through both charge and launch even if the
    // operator switches mounts or targets before the shot leaves.
    this.gun.committed = this.gun.solution;
    this.gun.target = this.target;
    return true;
  }

  get ready() { return !this.paused && this.gun.magazine.loaded && this.lock; }

  launch(gun, notify, departure = this.body.release([gun])[0]) {
    const { direction, position, velocity } = departure;
    // Freeze the visual pose at exit. Later slewing cannot steer a free round.
    const orientation = this.body.orientation.clone().multiply(new Quaternion().setFromUnitVectors(axis, gun.direction));
    const round = {
      mount: this.guns.indexOf(gun), target: gun.target, orientation, position, velocity, age: 0,
    };
    this.projectiles.push(round);
    gun.committed = null;
    notify('launch', {point: position.clone(), direction});
  }

  incomingTest(kind, point, normal, key) {
    if (this.paused || this.incoming) return false;
    const surface = this.body.world(point);
    const axis = normal.clone().applyQuaternion(this.body.orientation);
    this.incoming = {kind, point, normal, key, origin: surface.clone().addScaledVector(axis, 142), age: 0,
      position: surface.clone().addScaledVector(axis, 142)};
    return true;
  }

  impact(incoming, notify = () => {}) {
    const {point, normal, kind} = incoming;
    incoming.hit = this.damage?.strike(point, normal, kind, incoming.key);
    // An existing hole transfers no additional impulse to the missing plate.
    if (!incoming.hit || incoming.hit.parts) {
      const worldNormal = normal.clone().applyQuaternion(this.body.orientation);
      this.body.impulse(incoming.position, worldNormal.multiplyScalar(kind === 'blast' ? -3.6e6 : -1.2e6));
    }
    this.strikes++;
    notify('strike', incoming);
  }

  step(seconds, notify = () => {}) {
    if (this.paused || !Number.isFinite(seconds) || seconds <= 0) return;
    if (this.autoFire) this.updateAim(0);
    // Actuation and contact are sampled independently of the display FPS.
    for (let left = seconds; left > 1e-9;) {
      if (this.autoFire && !this.autoHold) this.fire();
      // Split precisely at exit, even when frames are not multiples of 1/120 s.
      let dt = Math.min(left, 1/120);
      for (const gun of this.guns) dt = Math.min(dt, exitIn(gun));
      left -= dt;
      this.time += dt;
      this.body.advance(dt);
      for (const d of this.drones) {
        d.previous.copy(d.position);
        d.position.copy(track(d.index, this.time, this.rangeOffset));
      }
      const incoming = this.incoming;
      if (incoming) {
        const {point} = incoming;
        incoming.age += dt;
        incoming.position.lerpVectors(incoming.origin, this.body.world(point), Math.min(1, incoming.age));
        if (incoming.age >= 1 - 1e-9) {
          this.incoming = null;
          this.impact(incoming, notify);
        }
      }
      this.projectiles = this.projectiles.filter(p => {
        const start = p.position.clone();
        const travel = Math.min(lifetime - p.age, dt);
        p.position.addScaledVector(p.velocity, travel);
        for (const d of this.drones) {
          if (!d.health) continue;
          const t = entry(start, p.position, d, travel / dt);
          if (t === null) continue;
          p.position.lerpVectors(start, p.position, t);
          p.age += t * travel;
          this.hits++;
          d.health--;
          notify('hit', {drone:d, point:p.position.clone(), direction:p.velocity.clone().normalize().negate()});
          return false;
        }
        p.age += travel;
        if (p.age < lifetime - 1e-9) return true;
        notify('miss');
        return false;
      });
      for (const gun of this.guns) gun.magazine.step(dt);
      const exiting = this.guns.filter(gun => gun.pending && gun.magazine.phase === 'cooling');
      if (exiting.length) {
        for (const round of this.body.release(exiting)) this.launch(round.gun, notify, round);
      }
      this.updateAim(dt, exiting);
    }
  }
}
