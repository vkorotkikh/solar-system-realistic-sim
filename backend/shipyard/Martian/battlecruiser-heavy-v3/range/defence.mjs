import { Vector3 } from 'three';
import { contact } from './exercise.mjs';

// Deliberately slow, short-lived tracers and scripted traffic for the
// shipyard exercise. These clocks have no connection to orbital flight.
const speed = 410, reach = 430, interval = .15;
const home = new Vector3(0, 0, 1);

function track(kind, start, end, duration, body, site) {
  const position = body.world(start);
  const velocity = body.world(end).sub(position).divideScalar(duration).add(body.velocity);
  const missile = kind === 'missile';
  return {
    position, previous:position.clone(), velocity, kind, site, duration,
    radius:missile ? 2 : 8, health:missile ? 3 : 14, result:'',
  };
}

// The trainer knows the constant velocity of its scripted contacts. Test
// the *predicted* point against the ship, including the current rail pose.
function lane(mount, threat, body, inverse, muzzleM) {
  const offset = threat.position.clone().sub(body.position).applyQuaternion(inverse).add(body.com).sub(mount.pivot);
  if (offset.length() > reach) return null;
  const motion = threat.velocity.clone().sub(body.velocity).applyQuaternion(inverse);
  const aim = offset.clone();
  for (let i = 0; i < 4; i++) {
    const t = Math.max(0, (aim.length() - muzzleM) / speed);
    aim.copy(offset).addScaledVector(motion, t);
  }
  const distance = aim.length();
  if (distance <= muzzleM || distance > reach || aim.dot(mount.up) < -.12 * distance) return null;
  return { mount, distance, aim:aim.add(mount.pivot) };
}

export class DefenceDrill {
  constructor(clearance, spec) {
    this.clearance = clearance;
    this.muzzleM = spec.muzzleM;
    this.reset();
  }

  reset() {
    this.automatic = true;
    this.rounds = [];
    this.threats = [];
    this.shots = this.hits = this.kills = 0;
    this.age = this.next = 0;
    this.holds = new Map();
    this.aims = new Map();
    this.cooldowns = new Map();
  }

  get active() { return this.threats.some(t => t.health > 0); }
  get busy() { return this.active || this.rounds.length > 0; }

  start(scenario, body, site) {
    if (this.busy || (scenario !== 'skiff' && !site)) return false;
    const enabled = this.automatic;
    this.reset();
    this.automatic = enabled;
    if (scenario !== 'skiff') {
      this.threats.push(track('missile', site.point.clone().addScaledVector(home, 520), site.point, 9, body, site));
    }
    if (scenario !== 'missile') {
      // Cross the sightline from the starboard shoulder past the moving rail.
      this.threats.push(track('skiff', new Vector3(200, -130, 750), new Vector3(-220, -14, 630), 14, body));
    }
    return true;
  }

  volley(body) {
    const inverse = body.orientation.clone().invert();
    this.holds.clear();
    this.aims.clear();
    if (!this.automatic) return;
    // Incoming missile first. A second contact can use other clear mounts.
    for (const threat of this.threats) {
      if (!threat.health) continue;
      const options = [];
      for (const station of this.clearance.stations) {
        if (this.aims.has(station)) continue;
        if (station.mesh?.geometry.index) continue; // Damaged casting
        const solution = lane(station, threat, body, inverse, this.muzzleM);
        if (solution) options.push(solution);
      }
      options.sort((a, b) => a.distance - b.distance);
      let assigned = 0;
      for (const { mount, aim } of options) {
        const obstacle = this.clearance.check(mount, aim);
        if (obstacle) {
          if (!this.holds.has(mount) || obstacle === 'rail') this.holds.set(mount, obstacle);
          continue;
        }
        if (assigned === 2) continue;
        this.holds.delete(mount);
        const direction = aim.sub(mount.pivot).normalize();
        this.aims.set(mount, direction);
        assigned++;
        // Each short burst is followed by a pause. Recheck the animated
        // geometry before every flash, even midway through the burst.
        const history = this.cooldowns.get(mount) ?? { next:0, shots:0 };
        if (history.next > this.age + 1e-8) continue;
        history.shots++;
        history.next = this.age + (history.shots % 4 ? interval : .75);
        this.cooldowns.set(mount, history);
        const world = direction.clone().applyQuaternion(body.orientation);
        const origin = body.world(mount.pivot).addScaledVector(world, this.muzzleM);
        this.rounds.push({origin, position:origin.clone(), velocity:world.multiplyScalar(speed).add(body.velocity), age:0});
        this.shots++;
      }
    }
  }

  step(dt, sim, notify) {
    if (sim.paused || !this.busy || !Number.isFinite(dt) || dt <= 0) return;
    // Split on volley boundaries. Contact uses the swept segment of both
    // objects, so a small missile cannot slip through a slow render frame.
    while (dt > 1e-9 && this.busy) {
      if (this.age + 1e-9 >= this.next) {
        this.volley(sim.body);
        this.next += interval;
      }
      let span = Math.min(dt, this.next - this.age);
      for (const target of this.threats) {
        if (target.health) span = Math.min(span, target.duration - this.age);
      }
      this.age += span;
      dt -= span;
      for (const t of this.threats) {
        t.previous.copy(t.position);
        if (t.health) t.position.addScaledVector(t.velocity, span);
      }
      this.rounds = this.rounds.filter(round => {
        const from = round.position.clone();
        const life = Math.min(span, reach/speed - round.age);
        round.position.addScaledVector(round.velocity, life);
        round.age += life;
        const target = this.threats.find(t => t.health && contact(from, round.position, t, life/span));
        if (!target) return round.age < reach/speed - 1e-9;
        this.hits++;
        if (--target.health === 0) {
          this.kills++;
          target.result = target.kind === 'missile' ? 'Intercepted' : 'Disabled';
        }
        notify('defence-hit', target);
        return false;
      });
      for (const t of this.threats) {
        if (!t.health || this.age < t.duration - 1e-9) continue;
        t.health = 0;
        if (t.site) {
          t.result = 'Impact';
          sim.impact({...t.site, kind:'blast', position:sim.body.world(t.site.point)}, notify);
        } else {
          t.result = 'Escaped';
          notify('escaped', t);
        }
      }
      if (!this.active) {
        this.aims.clear();
        this.holds.clear();
      }
    }
  }
}
