import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { AU_KM, MU_SUN_AU3_DAY2 } from '../../../constants';
import fixture from './fixtures/earth-mars-leg.json';
import { solvedLeg, twoBodyState } from './tripTrack';

function earthMarsLeg() {
  return {
    ...fixture,
    startPosition: new Vector3().fromArray(fixture.startPosition),
    endPosition: new Vector3().fromArray(fixture.endPosition),
    departureVelocityApprox: new Vector3().fromArray(fixture.departureVelocityApprox),
    arrivalVelocityApprox: new Vector3().fromArray(fixture.arrivalVelocityApprox)
  };
}

const circularSpeed = Math.sqrt(MU_SUN_AU3_DAY2);
const oneAu = new Vector3(1, 0, 0);
const circularVelocity = new Vector3(0, circularSpeed, 0);

describe('twoBodyState in heliocentric AU and AU/day', () => {
  // Value: protects=the departure state; fails_when=sampling mutates inputs or aliases them; why_new=repeated samples share the same leg; seam=none; no_claim=render buffers
  it('clones at zero days and leaves the inputs unchanged after propagation', () => {
    const { startPosition, departureVelocityApprox } = earthMarsLeg();
    const initial = twoBodyState(startPosition, departureVelocityApprox, 0);
    expect(initial.position).toEqual(startPosition);
    expect(initial.velocity).toEqual(departureVelocityApprox);
    expect(initial.position).not.toBe(startPosition);
    expect(initial.velocity).not.toBe(departureVelocityApprox);
    twoBodyState(startPosition, departureVelocityApprox, 150);
    expect(startPosition.toArray()).toEqual(fixture.startPosition);
    expect(departureVelocityApprox.toArray()).toEqual(fixture.departureVelocityApprox);
  });

  // Value: protects=the physical Mars transfer; fails_when=the midcourse arc or arrival state drifts; why_new=compares unrounded position and velocity; seam=none; no_claim=display offsets
  it('flies the solved 300-day Earth to Mars leg', () => {
    const { startPosition, departureVelocityApprox, endPosition, arrivalVelocityApprox } = earthMarsLeg();
    const middle = twoBodyState(startPosition, departureVelocityApprox, 150);
    const arrival = twoBodyState(startPosition, departureVelocityApprox, 300);
    expect(middle.position.distanceTo(new Vector3(-1.261141066, -0.383278688, 0.042703031))).toBeLessThan(1e-8);
    expect(arrival.position.distanceTo(endPosition)).toBeLessThan(1e-8);
    expect(arrival.velocity.distanceTo(arrivalVelocityApprox)).toBeLessThan(1e-10);
  });

  // Value: protects=direction and orbital phase; fails_when=the motion assumes a positive sweep; why_new=closed form over multiple revolutions; seam=none; no_claim=planet perturbations
  it.each([1, -1])('follows a circle at signed speed %i times circular speed', (direction) => {
    const speed = direction * circularSpeed;
    for (const days of [0, 100, 365.25, 1000]) {
      const { position, velocity } = twoBodyState(oneAu, new Vector3(0, speed, 0), days);
      const x = Math.cos(speed * days);
      const y = Math.sin(speed * days);
      expect(position.distanceTo(new Vector3(x, y, 0))).toBeLessThan(1e-12);
      expect(velocity.distanceTo(new Vector3(-speed * y, speed * x, 0))).toBeLessThan(1e-12);
      if (days === 100) expect(Math.sign(Math.atan2(position.y, position.x))).toBe(direction);
    }
  });

  // Value: protects=the escape boundary; fails_when=the Stumpff functions divide by zero; why_new=Barker's equation at unit half-angle tangent; seam=none; no_claim=escape burns
  it('reaches (0, 2, 0) at the parabolic escape time', () => {
    const speed = Math.sqrt(2 * MU_SUN_AU3_DAY2);
    const days = Math.sqrt(2 / MU_SUN_AU3_DAY2) * 4 / 3;
    const { position, velocity } = twoBodyState(oneAu, new Vector3(0, speed, 0), days);
    expect(position.distanceTo(new Vector3(0, 2, 0))).toBeLessThan(1e-9);
    expect(velocity.distanceTo(new Vector3(-speed / 2, speed / 2, 0))).toBeLessThan(1e-10);
  });

  // DOP853 references from backend/tests/test_planner_course.py, rtol 1e-13 and atol 1e-15.
  // Value: protects=long eccentric arcs; fails_when=unguarded Newton steps diverge; why_new=independent integration on both sides of escape; seam=none; no_claim=all conics
  it.each([
    [oneAu, new Vector3(0.003, 0.020, 0.004), 3000, new Vector3(-2.30727485958, 1.13571415760, 0.22714283152)],
    [oneAu, new Vector3(0.010, 0.030, 0.002), 3000, new Vector3(1.96890514749, 63.44829109241, 4.22988607283)],
    [new Vector3(-0.42, 0.17, -0.45), new Vector3(0.0008, -0.005, 0.0057), 2850,
      new Vector3(-0.31058801533, 0.05108068419, -0.25547930717)]
  ] as const)('matches independent integration for arc %#', (start, velocity, days, expected) => {
    expect(twoBodyState(start, velocity, days).position.distanceTo(expected)).toBeLessThan(1e-8);
  });

  // Value: protects=the hyperbolic flight clock; fails_when=the requested and solved durations are conflated; why_new=the Jupiter target is 94 km behind at day 100; seam=none; no_claim=ephemeris accuracy
  it('distinguishes day 100 from the Lambert solution time for Jupiter', () => {
    const start = new Vector3(0.3641040378864169, -0.9490920001360769, 5.929512824660447e-05);
    const velocity = new Vector3(-0.01515055244163254, 0.06305578776167756, -0.00022198026055535237);
    const target = new Vector3(-5.123160597557341, 1.7313843194070333, 0.10744197486821615);
    const expected50 = new Vector3(-2.1852507252600217, 0.8220269917017724, 0.04505065476926049);
    const expected100 = new Vector3(-5.123161198134896, 1.7313845051391823, 0.1074419876239697);
    const computedTofDays = 99.99998970864527; // solve_lambert_universal(start, target, 100)
    const day100 = twoBodyState(start, velocity, 100);
    expect(twoBodyState(start, velocity, 50).position.distanceTo(expected50)).toBeLessThan(1e-8);
    expect(day100.position.distanceTo(expected100)).toBeLessThan(1e-8);
    expect(day100.position.distanceTo(target) * AU_KM).toBeCloseTo(94.063, 2);
    expect(twoBodyState(start, velocity, computedTofDays).position.distanceTo(target)).toBeLessThan(1e-8);
    expect(solvedLeg({
      fromId: 'earth', toId: 'jupiter', departureJd: 2461600.5, arrivalJd: 2461700.5,
      startPosition: start, endPosition: target, departureVelocityApprox: velocity,
      arrivalVelocityApprox: new Vector3(-0.05835749309513798, 0.018047384595511133, 0.0012394633626704476),
      stateContract: fixture.stateContract
    })).not.toBeNull();
  });

  // Value: protects=bounded failure; fails_when=singular or overflowing states escape; why_new=finite inputs can produce nonfinite steps; seam=none; no_claim=radial collision paths
  it.each([
    [new Vector3(), circularVelocity, 0],
    [oneAu, new Vector3(), 1],
    [oneAu, new Vector3(0.01, 0, 0), 5],
    [new Vector3(Infinity, 0, 0), circularVelocity, 1],
    [oneAu, new Vector3(0, NaN, 0), 1],
    [oneAu, circularVelocity, -1],
    [oneAu, circularVelocity, NaN],
    [oneAu, circularVelocity, Infinity],
    [oneAu, circularVelocity, Number.MAX_VALUE],
    [oneAu, new Vector3(0, 1e150, 0), 10]
  ] as const)('rejects degenerate state or time %#', (position, velocity, days) => {
    expect(() => twoBodyState(position, velocity, days)).toThrow(RangeError);
  });
});

describe('solvedLeg', () => {
  // Value: protects=a stable physical snapshot; fails_when=source mutations reach later samples; why_new=the hydrated route can be reused; seam=none; no_claim=route lifecycle
  it('copies the four spacecraft vectors of a qualified solution', () => {
    const leg = earthMarsLeg();
    const solved = solvedLeg(leg);
    expect(solved).not.toBeNull();
    for (const field of ['startPosition', 'endPosition', 'departureVelocityApprox', 'arrivalVelocityApprox'] as const) {
      expect(solved![field]).toEqual(leg[field]);
      expect(solved![field]).not.toBe(leg[field]);
    }
  });

  // Value: protects=the planner coverage interval; fails_when=boundary epochs are excluded; why_new=same physical leg at both limits; seam=none; no_claim=body locations at shifted dates
  it.each([2447892.5, 2469807.5 - 300])('accepts a covered transfer starting at %f', (departureJd) => {
    expect(solvedLeg({ ...earthMarsLeg(), departureJd, arrivalJd: departureJd + 300 })).not.toBeNull();
  });

  // Value: protects=simulator dates and identifiers; fails_when=invalid metadata is accepted; why_new=physical closure alone cannot qualify metadata; seam=none; no_claim=body catalog
  it('requires two body IDs and finite increasing epochs within the planning interval', () => {
    expect(solvedLeg(null)).toBeNull();
    expect(solvedLeg(fixture)).toBeNull();
    const leg = earthMarsLeg();
    for (const invalid of [
      { fromId: 1 }, { toId: ' ' }, { departureJd: NaN }, { arrivalJd: Infinity },
      { departureJd: String(leg.departureJd) }, { arrivalJd: leg.departureJd },
      { arrivalJd: leg.departureJd - 1 },
      { departureJd: 2447892, arrivalJd: 2448192 }, { departureJd: 2469508, arrivalJd: 2469808 }
    ]) {
      expect(solvedLeg({ ...leg, ...invalid })).toBeNull();
    }
  });

  // Value: protects=the planner reference frame; fails_when=any required state contract field is ignored; why_new=all seven fields can change independently; seam=none; no_claim=future contract versions
  it('requires the declared heliocentric geometric state contract', () => {
    const leg = earthMarsLeg();
    expect(solvedLeg({ ...leg, stateContract: undefined })).toBeNull();
    for (const key of Object.keys(leg.stateContract)) {
      const stateContract = { ...leg.stateContract, [key]: 'unsupported' };
      expect(solvedLeg({ ...leg, stateContract })).toBeNull();
    }
  });

  // Value: protects=both endpoint states; fails_when=malformed or absent vectors qualify; why_new=zero arrival velocity can pass positional closure; seam=none; no_claim=network hydration
  it.each(['startPosition', 'endPosition', 'departureVelocityApprox', 'arrivalVelocityApprox'])(
    'rejects missing, malformed, zero and nonfinite %s', (field) => {
      const leg = earthMarsLeg();
      const partial = Object.assign(new Vector3(0, 1, 2), { x: null });
      for (const vector of [undefined, {}, new Vector3(), partial, new Vector3(0, 1, Infinity), new Vector3(1, NaN, 0)]) {
        expect(solvedLeg({ ...leg, [field]: vector })).toBeNull();
      }
    }
  );

  // Value: protects=physical consistency; fails_when=the velocity is reversed or overflows propagation; why_new=nonzero vectors can still be corrupt; seam=none; no_claim=burn feasibility
  it('rejects inconsistent spacecraft velocities and propagation failures', () => {
    const leg = earthMarsLeg();
    expect(solvedLeg({ ...leg, departureVelocityApprox: leg.departureVelocityApprox.clone().negate() })).toBeNull();
    expect(solvedLeg({ ...leg, arrivalVelocityApprox: leg.arrivalVelocityApprox.clone().negate() })).toBeNull();
    expect(solvedLeg({ ...leg, departureVelocityApprox: new Vector3(0, 1e150, 0) })).toBeNull();
  });

  // Value: protects=endpoint closure; fails_when=the 1e-5 AU cutoff changes; why_new=the solver has a nonzero time residual; seam=none; no_claim=landing
  it('requires the propagated endpoint within 1e-5 AU', () => {
    const leg = earthMarsLeg();
    const shifted = (offset: number) => leg.endPosition.clone().addScaledVector(oneAu, offset);
    expect(solvedLeg({ ...leg, endPosition: shifted(0.99e-5) })).not.toBeNull();
    expect(solvedLeg({ ...leg, endPosition: shifted(1.01e-5) })).toBeNull();
  });
});
