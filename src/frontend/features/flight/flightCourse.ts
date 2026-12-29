import type { Vector3 } from 'three';
import { coastImpact } from './coastRisk';
import { suggestCourse } from './courseManeuver';
import { courseFrames, propagateCourse, type CourseBurn } from './coursePropagation';
import { courseMargin, sweepCourse } from './courseSweep';
import { courseTraffic } from './courseTraffic';
import type { CourseForecast, CoursePoint, CourseReference } from './courseTypes';
import type { NavBody } from './guidance';
import type { Field, MarsFlight } from './marsFlight';

// An inbound trial can merely delay impact. Near a planet, even an outbound
// bound orbit returns to periapsis. Escaping burns need no return-pass check.
function unresolvedPass(position: Vector3, velocity: Vector3, closing: boolean, body?: NavBody) {
  if (!body?.mu) return closing;
  const r = position.clone().sub(body.centre);
  const v = velocity.clone().sub(body.velocity);
  if (!closing && (r.length() > 6 * body.radius || v.lengthSq() >= 2 * body.mu / r.length())) return false;
  const h = r.clone().cross(v);
  const eccentricity = v.cross(h).divideScalar(body.mu).sub(r.normalize()).length();
  return h.lengthSq() / (body.mu * (1 + eccentricity)) <= body.radius + courseMargin(body.radius);
}

/** Forecast current steering and throttle without issuing any future guidance commands. */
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

    function evaluate(burn: CourseBurn | 'hold' | null, target?: string) {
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
      const sources = frames[last].sources;
      const unresolved = !!target && (unresolvedPass(path[last].position, velocity, result.stillClosing,
        sources.find(s => s.name === target)) || sources.some(s => s.name !== target &&
        path[last].position.distanceToSquared(s.centre) < (6 * s.radius) ** 2 &&
        unresolvedPass(path[last].position, velocity, false, s)));
      return { ...result, path, unresolved };
    }

    const held = f.requestedThrust > 0 ? 'hold' : null;
    const route = f.route;
    const { path, hazard } = evaluate(route ? {
      direction: f.aim, acceleration: route.gravityG * f.vehicle.standardGravity,
      delay: Math.max(0, route.start - f.elapsed), duration: route.end - Math.max(route.start, f.elapsed),
    } : held);
    const coast = coastImpact(f, frames[0].sources);
    const projectedReference = !held && !f.pilot?.active ? coast : undefined;
    const reference = hazard?.body ?? projectedReference ?? navigation;
    const alternative = hazard && !route && !f.pilot?.active
      ? suggestCourse(f, hazard, frames, path, burn => evaluate(burn, reference.name)) : undefined;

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
      elapsed: f.elapsed, horizon: frames.at(-1)!.time, mode: route ? 'route' : held ? 'hold' : 'coast',
      coastImpact: coast?.name, guided: f.pilot?.active,
      reference, path, hazard, alternative,
    };
  } catch {
    // A missing or discontinuous ephemeris is an unavailable forecast, never a clear route.
    return null;
  }
}
