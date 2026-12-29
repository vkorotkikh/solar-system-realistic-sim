import { Vector3 } from 'three';
import { DAY_SECONDS } from '../../../constants';
import type { CoursePoint } from './courseTypes';
import type { NavBody } from './guidance';
import { advanceOrbit, type Field, type MarsFlight } from './marsFlight';
import { DriveThermal } from './thermal';

export const HORIZON = 600;
const SAMPLE = 60;
const STEP = 5; // MarsFlight's maximum substep

export type CourseFrame = { time: number; sources: NavBody[] };
export type CourseBurn = { direction: Vector3; acceleration: number; delay: number; duration: number };

function interpolate(from: NavBody[], to: NavBody[], fraction: number) {
  return from.map((body, i) => {
    const { centre, velocity } = to[i];
    return {
      ...body,
      centre: body.centre.clone().lerp(centre, fraction),
      velocity: body.velocity.clone().lerp(velocity, fraction),
    };
  });
}

/** Share a single set of moving gravity sources across all trial courses. */
export function courseFrames(f: MarsFlight, field: Field): CourseFrame[] {
  const epoch = f.julianDate;
  if (![epoch, f.elapsed, f.position.lengthSq(), f.velocity.lengthSq()].every(Number.isFinite)) {
    throw new Error('Invalid flight snapshot');
  }
  const frames: CourseFrame[] = [];
  const hasVelocity: boolean[] = [];
  for (let time = 0; time <= HORIZON; time += SAMPLE) {
    const sample = field(epoch + time / DAY_SECONDS);
    const previous = frames.at(-1)?.sources;
    if (!sample.length || (previous && sample.length !== previous.length)
      || new Set(sample.map(s => s.name)).size !== sample.length) {
      throw new Error('Inconsistent flight bodies');
    }
    const sources = sample.map((body, i) => {
      const { name, radius, mu, centre, velocity } = body;
      const before = previous?.[i];
      if (!name || !Number.isFinite(radius) || radius <= 0 || !Number.isFinite(mu) || mu < 0
        || !Number.isFinite(centre.lengthSq()) || (velocity && !Number.isFinite(velocity.lengthSq()))
        || (before && (name !== before.name || radius !== before.radius || mu !== before.mu))) {
        throw new Error('Invalid flight body');
      }
      // Reject jumps at ephemeris boundaries. With continuous data the mean
      // endpoint velocity predicts each minute's displacement to within metres.
      if (before && hasVelocity[i] && velocity) {
        const predicted = before.centre.clone().addScaledVector(before.velocity, SAMPLE / 2)
          .addScaledVector(velocity, SAMPLE / 2);
        if (predicted.distanceTo(centre) > 100) throw new Error('Discontinuous flight ephemeris');
      }
      hasVelocity[i] = !!velocity;
      return { ...body, centre: centre.clone(), velocity: velocity?.clone() ?? new Vector3() };
    });
    if (previous) {
      for (let dt = STEP; dt < SAMPLE; dt += STEP) {
        frames.push({ time: time - SAMPLE + dt, sources: interpolate(previous, sources, dt / SAMPLE) });
      }
    }
    frames.push({ time, sources });
  }
  return frames;
}

/** Hold the delivered axial acceleration in inertial space until the fuel runs out. */
export function heldBurn(f: MarsFlight): CourseBurn | null {
  const brakes = f.brakesSelected ? f.vehicle.brakes : undefined;
  if (!f.requestedThrust || (brakes && f.brakeDoors < 1)) return null;
  // The flight's thrust gauge updates thermal.limited. Query a detached plant.
  const thermal = new DriveThermal(f.vehicle);
  thermal.reactor.temperature = f.thermal.reactor.temperature;
  thermal.nozzle.temperature = f.thermal.nozzle.temperature;
  const nozzle = thermal.limit(f.requestedThrust, 0) / f.mass;
  if (!nozzle) return null;
  return {
    direction: f.bow.clone().multiplyScalar(brakes ? -1 : 1),
    acceleration: nozzle * (brakes?.axialFraction ?? 1),
    delay: 0,
    duration: Math.min(HORIZON, f.remainingDv / nozzle),
  };
}

export function propagateCourse(f: MarsFlight, frames: CourseFrame[], burn: CourseBurn | null) {
  const craft: Parameters<typeof advanceOrbit>[0] = {
    position: f.position.clone(), velocity: f.velocity.clone(), impact: null, trail: [],
  };
  const path: CoursePoint[] = [{ time: 0, position: craft.position.clone() }];
  const coast = new Vector3();
  const thrust = burn ? burn.direction.clone().multiplyScalar(burn.acceleration) : coast;
  const start = burn?.delay ?? 0;
  const stop = start + (burn?.duration ?? 0);
  for (let i = 1; i < frames.length && !craft.impact; i++) {
    const frame = frames[i];
    let { time, sources } = frames[i - 1];
    // Split on ignition and cutoff, retaining one output point per shared frame.
    while (time < frame.time && !craft.impact) {
      const until = Math.min(frame.time, time < start ? start : time < stop ? stop : Infinity);
      const next = until === frame.time ? frame.sources
        : interpolate(sources, frame.sources, (until - time) / (frame.time - time));
      const acceleration = time >= start && time < stop ? thrust : coast;
      const fraction = advanceOrbit(craft, until - time, sources, next, acceleration);
      time = fraction === 1 ? until : time + (until - time) * fraction;
      sources = next;
    }
    if (!Number.isFinite(craft.position.lengthSq())) throw new Error('Invalid projected position');
    path.push({ time, position: craft.position.clone() });
  }
  return { path, velocity: craft.velocity, impact: craft.impact };
}
