import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { selectTransfer } from './directTransfer';
import fixture from './fixtures/earth-mars-leg.json';

function hydratedLeg() {
  const vector = (values: number[]) => new Vector3().fromArray(values);
  return {
    ...fixture,
    startPosition: vector(fixture.startPosition),
    endPosition: vector(fixture.endPosition),
    departureVelocityApprox: vector(fixture.departureVelocityApprox),
    arrivalVelocityApprox: vector(fixture.arrivalVelocityApprox),
  };
}

describe('the plotted transfer available to a ship camera', () => {
  // Value: protects=shared ephemeris; fails_when=sampling depends on frame order or mutable vectors; why_new=seek after rewind; seam=none; no_claim=powered burns
  it('samples absolute TDB dates in any order without extrapolation or aliasing', () => {
    const leg = hydratedLeg();
    const result = selectTransfer({ legs: [leg] });
    expect(result.kind).toBe('solved');
    if (result.kind !== 'solved') throw Error('The Lambert fixture must be playable');
    const { departJd, arriveJd } = result;
    expect([result.fromId, result.toId, departJd, arriveJd]).toEqual(['earth', 'mars', 2462101.5, 2462401.5]);
    expect(result.at(arriveJd)?.position.distanceTo(leg.endPosition)).toBeLessThan(1e-8);
    const mid = departJd + 150;
    // The Python backend sample was evaluated at half of the 300-day transfer.
    const expected = new Vector3(-1.261141066, -0.383278688, 0.042703031);
    expect(result.at(mid)?.position.distanceTo(expected)).toBeLessThan(1e-8);
    result.at(departJd)!.velocity.setScalar(0);
    leg.startPosition.setScalar(0);
    leg.departureVelocityApprox.setScalar(0);
    expect(result.at(mid)?.position.distanceTo(expected)).toBeLessThan(1e-8);
    for (const jd of [departJd - 0.01, arriveJd + 0.01, NaN, Infinity]) expect(result.at(jd)).toBeNull();
  });

  // Value: protects=honest controls; fails_when=sketch or missing geometry enables following; why_new=route-level eligibility; seam=none; no_claim=flybys
  it('distinguishes empty, illustrative, multi-leg and rejected paths', () => {
    const leg = hydratedLeg();
    const { fromId, toId, startPosition, endPosition } = leg;
    expect(selectTransfer(null).kind).toBe('empty');
    expect(selectTransfer({ legs: [] }).kind).toBe('empty');
    expect(selectTransfer({ legs: [{ fromId, toId, startPosition, endPosition }] }).kind).toBe('illustrative');
    expect(selectTransfer({ legs: [leg, leg] }).kind).toBe('multiple');
    expect(selectTransfer({ legs: [leg] }, false).kind).toBe('unavailable');
    expect(selectTransfer({ legs: [{ ...leg, departureVelocityApprox: new Vector3() }] }).kind).toBe('unavailable');
    expect(selectTransfer({ legs: [{ ...leg, stateContract: undefined }] }).kind).toBe('unavailable');
    expect(selectTransfer({ legs: [null] }).kind).toBe('unavailable');
  });
});
