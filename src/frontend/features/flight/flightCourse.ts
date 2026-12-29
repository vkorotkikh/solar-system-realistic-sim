import type { Vector3 } from 'three';
import { suggestCourse } from './courseManeuver';
import { courseFrames, heldBurn, propagateCourse, type CourseBurn } from './coursePropagation';
import { courseMargin, sweepCourse } from './courseSweep';
import { courseTraffic } from './courseTraffic';
import type { CourseForecast, CoursePoint, CourseReference } from './courseTypes';
import type { NavBody } from './guidance';
import type { Field, MarsFlight } from './marsFlight';

// If the closest sample is still inbound, do not simply postpone an impact
// beyond the horizon. A closed parking orbit, however, can still pass clear.
function clearsPeriapsis(position: Vector3, velocity: Vector3, body?: NavBody) {
  if (!body?.mu) return false;
  const r = position.clone().sub(body.centre);
  const v = velocity.clone().sub(body.velocity);
  const h = r.clone().cross(v);
  const eccentricity = v.cross(h).divideScalar(body.mu).sub(r.normalize()).length();
  return h.lengthSq() / (body.mu * (1 + eccentricity)) > body.radius + courseMargin(body.radius);
}

/** A held-vector estimate. Never advance live vehicles or run the flight director. */
export function predictCourse(f: MarsFlight, field: Field): CourseForecast | null {
  if (f.impact) return null;
  try {
    const frames = courseFrames(f, field);
    const traffic = courseTraffic(f, frames);
    const bodies: CourseReference[][] = frames.map(({ sources }, i) =>
      traffic[i].length ? [...sources, ...traffic[i]] : sources);
    const navigation = bodies[0].find(b => f.pilot ? b.name === f.pilot.target.name : !b.centre.lengthSq());
    if (!navigation) return null;

    // A final contact can cut a step short. Match every body to the same instant.
    function centreAt(i: number, time: number, body: number) {
      const centre = bodies[i][body].centre;
      if (time === frames[i].time) return centre;
      const start = frames[i - 1].time;
      return bodies[i - 1][body].centre.clone().lerp(centre, (time - start) / (frames[i].time - start));
    }

    function evaluate(burn: CourseBurn | null, target?: string) {
      const { path, impact, velocity } = propagateCourse(f, frames, burn);
      const last = path.length - 1;
      const end = path[last].time;
      const samples = impact ? bodies.slice(0, last + 1) : bodies;
      if (impact) {
        samples[last] = bodies[last].map((b, j) => ({ ...b, centre: centreAt(last, end, j) }));
      }
      const result = sweepCourse(path, samples, target);
      // The integrator's contact can round to just above the surface on the shortened leg.
      if (impact && result.hazard?.kind !== 'impact') {
        const body = bodies[0].find(b => b.name === impact)!;
        result.hazard = { body, kind: 'impact', time: end, clearance: 0 };
      }
      const unresolved = result.stillClosing &&
        !clearsPeriapsis(path[last].position, velocity, frames[last].sources.find(s => s.name === target));
      return { ...result, path, unresolved };
    }

    const held = heldBurn(f);
    const { path, hazard } = evaluate(held);
    const reference = hazard?.body ?? navigation;
    const alternative = hazard && suggestCourse(f, hazard, burn => evaluate(burn, reference.name));

    // Traffic is advisory only in the simulation. Stop its displayed track at first contact too.
    if (hazard?.kind === 'impact' && hazard.time < path.at(-1)!.time) {
      const i = path.findIndex(p => p.time >= hazard.time);
      if (i > 0) {
        const previous = path[i - 1];
        const fraction = (hazard.time - previous.time) / (path[i].time - previous.time);
        path[i].position.lerp(previous.position, 1 - fraction);
        path[i].time = hazard.time;
      }
      path.length = i + 1;
    }
    const index = bodies[0].findIndex(b => b.name === reference.name);
    const mapIndex = bodies[0].indexOf(navigation);
    const attachCentre = (p: CoursePoint, i: number) => {
      p.referenceCentre = centreAt(i, p.time, index);
      if (f.pilot && mapIndex !== index) p.mapCentre = centreAt(i, p.time, mapIndex);
    };
    path.forEach(attachCentre);
    alternative?.path.forEach(attachCentre);
    return {
      elapsed: f.elapsed, horizon: frames.at(-1)!.time, mode: held ? 'hold' : 'coast',
      reference, path, hazard, alternative,
    };
  } catch {
    // A missing or discontinuous ephemeris is an unavailable forecast, never a clear route.
    return null;
  }
}
