import { describe, expect, it } from 'vitest';
import { Vector3 } from 'three';
import { MU_SUN_AU3_DAY2 } from '../../../constants';
import earthMarsLeg from './fixtures/earth-mars-leg.json';
import { buildTransferCurvePoints, describeRoute, planInterplanetaryRoute } from './localPlanner';

function projectedSweepDegrees(points: Vector3[]) {
  const radians = points.slice(1).reduce((sum, p, i) => {
    const q = points[i];
    return sum + Math.atan2(q.x * p.y - q.y * p.x, q.x * p.x + q.y * p.y);
  }, 0);
  return radians * 180 / Math.PI;
}

describe('transfer curve samples', () => {
  // Value: protects=solved course and elapsed times; fails_when=the line takes a shortcut; why_new=endpoint checks miss the wrong arc; seam=none; no_claim=drawing refinement
  it('follows the 300-day Earth–Mars orbit at equal time intervals', () => {
    const leg = {
      ...earthMarsLeg,
      startPosition: new Vector3().fromArray(earthMarsLeg.startPosition),
      endPosition: new Vector3().fromArray(earthMarsLeg.endPosition),
      departureVelocityApprox: new Vector3().fromArray(earthMarsLeg.departureVelocityApprox),
      arrivalVelocityApprox: new Vector3().fromArray(earthMarsLeg.arrivalVelocityApprox)
    };
    const points = buildTransferCurvePoints(leg, 90);
    expect(points).toHaveLength(91);
    expect(projectedSweepDegrees(points)).toBeCloseTo(211.742076, 4);
    // Independent positions from backend/planner/course.py two_body at days 50, 150 and 250.
    expect(points[0]).toEqual(leg.startPosition);
    expect(points[15].distanceTo(new Vector3(-0.477908300, 0.912441955, 0.036768715))).toBeLessThan(1e-8);
    expect(points[45].distanceTo(new Vector3(-1.261141066, -0.383278688, 0.042703031))).toBeLessThan(1e-8);
    expect(points[75].distanceTo(new Vector3(-0.488410264, -1.384049356, -0.007511721))).toBeLessThan(1e-8);
    expect(points[90].distanceTo(leg.endPosition)).toBeLessThan(1e-8);
  });

  // Value: protects=retrograde closed orbits; fails_when=coincident endpoints collapse a solved leg; why_new=an orbit and a sketch can have identical endpoints; seam=none; no_claim=catalog positions
  it('keeps a full reverse revolution when only the sketch would collapse', () => {
    const speed = Math.sqrt(MU_SUN_AU3_DAY2);
    const endpoints = { startPosition: new Vector3(1, 0, 0), endPosition: new Vector3(1, 0, 0) };
    const leg = {
      ...endpoints,
      fromId: 'a',
      toId: 'b',
      departureJd: 2462101.5,
      arrivalJd: 2462101.5 + 2 * Math.PI / speed,
      departureVelocityApprox: new Vector3(0, -speed, 0),
      arrivalVelocityApprox: new Vector3(0, -speed, 0),
      stateContract: earthMarsLeg.stateContract
    };
    const points = buildTransferCurvePoints(leg, 12);
    expect(points).toHaveLength(13);
    expect(projectedSweepDegrees(points)).toBeCloseTo(-360, 8);
    expect(buildTransferCurvePoints(endpoints, 12)).toEqual([endpoints.startPosition, endpoints.endPosition]);
  });

  // Value: protects=offline prograde sketches; fails_when=the curve reverses or dips inward; why_new=positions alone do not define an orbit; seam=none; no_claim=physical trajectory
  it('unwraps a position-only sketch through +212° from 1 to 1.5 AU', () => {
    const angle = 212 * Math.PI / 180;
    const startPosition = new Vector3(1, 0, 0);
    const endPosition = new Vector3(1.5 * Math.cos(angle), 1.5 * Math.sin(angle), 0);
    const points = buildTransferCurvePoints({ startPosition, endPosition }, 90);
    expect(points).toHaveLength(91);
    expect(points[0]).toEqual(startPosition);
    expect(points[90]).toEqual(endPosition);
    expect(projectedSweepDegrees(points)).toBeCloseTo(212, 8);
    expect(Math.min(...points.map(point => point.length()))).toBeGreaterThanOrEqual(1);
    expect(points[45].length()).toBeCloseTo(1.25, 12);
  });

  // Value: protects=sketch interpolation; fails_when=height bends the projected radius; why_new=planar sketches cannot expose it; seam=none; no_claim=ephemeris
  it('changes longitude, cylindrical radius and height evenly across the ±180° wrap', () => {
    const startPosition = new Vector3(-1, 1, -0.5);
    const endPosition = new Vector3(-2, -2, 1);
    const points = buildTransferCurvePoints({ startPosition, endPosition }, 4);
    expect(projectedSweepDegrees(points)).toBeCloseTo(90, 8);
    expect(points[2].distanceTo(new Vector3(-1.5 * Math.SQRT2, 0, 0.25))).toBeLessThan(1e-12);
  });

  // Value: protects=usable line geometry; fails_when=invalid points reach the line; why_new=the planner can receive malformed state; seam=none; no_claim=renderer status
  it('returns no samples for invalid endpoints or an invalid segment count', () => {
    const endPosition = new Vector3(1, 0, 0);
    const partial = new Vector3(0, 1, 0);
    Object.assign(partial, { x: null });
    for (const startPosition of [new Vector3(), new Vector3(1, 0, NaN), new Vector3(Infinity, 0, 1), partial]) {
      expect(buildTransferCurvePoints({ startPosition, endPosition })).toEqual([]);
    }
    const startPosition = new Vector3(0, 0, -1);
    expect(buildTransferCurvePoints({ startPosition, endPosition: new Vector3(0, 0, 1) })).toEqual([]);
    expect(buildTransferCurvePoints({ startPosition, endPosition }, 0)).toEqual([]);
  });
});

function testBody(id: string, radiusAu: number) {
  return {
    id,
    name: id,
    massKg: 5.0e24,
    radiusKm: 6_000,
    type: 'planet',
    orbit: {},
    testRadiusAu: radiusAu
  };
}

function fixture(ids = ['earth', 'mars']) {
  const bodies = ids.map((id, index) => testBody(id, 1 + index * 0.2));
  const bodyById = new Map(bodies.map((body) => [body.id, body]));
  const model = {
    sampleBodyStateAt(id: string) {
      const body = bodyById.get(id);
      if (!body) throw new Error(`Unknown body: ${id}`);
      return {
        position: new Vector3(body.testRadiusAu, 0, 0),
        velocity: new Vector3(0, 0.01 / Math.sqrt(body.testRadiusAu), 0)
      };
    }
  };
  return { model, bodyById };
}

describe('bounded local trajectory fallback', () => {
  it('rejects a moon origin with a structured empty outcome', () => {
    const { model, bodyById } = fixture(['moon', 'mars']);
    Object.assign(bodyById.get('moon')!, { type: 'moon' });

    const result = planInterplanetaryRoute(model, bodyById, {
      fromId: 'moon',
      toId: 'mars',
      departureJd: 2_460_000,
      maxAssists: 0,
      assistPool: []
    });

    expect(result).toEqual({
      best: null,
      alternatives: []
    });
  });

  it('rejects a moon destination with a structured empty outcome', () => {
    const { model, bodyById } = fixture(['earth', 'moon']);
    Object.assign(bodyById.get('moon')!, { type: 'moon' });

    const result = planInterplanetaryRoute(model, bodyById, {
      fromId: 'earth',
      toId: 'moon',
      departureJd: 2_460_000,
      maxAssists: 0,
      assistPool: []
    });

    expect(result).toEqual({
      best: null,
      alternatives: []
    });
  });

  it('continues to plan a valid planet-to-planet route', () => {
    const { model, bodyById } = fixture();

    const result = planInterplanetaryRoute(model, bodyById, {
      fromId: 'earth',
      toId: 'mars',
      departureJd: 2_460_000,
      maxAssists: 0,
      assistPool: []
    });

    expect(result.best?.bodyRoute).toEqual(['earth', 'mars']);
    expect(result.alternatives).toEqual([]);
    expect(result.search?.configuredFrontierCompleted).toBe(true);
  });

  it('preserves an explicitly empty assist pool', () => {
    const { model, bodyById } = fixture();
    const result = planInterplanetaryRoute(model, bodyById, {
      fromId: 'earth',
      toId: 'mars',
      departureJd: 2_460_000,
      maxAssists: 3,
      assistPool: []
    });

    expect(result.best?.bodyRoute).toEqual(['earth', 'mars']);
    expect(result.search?.estimatedRouteCount).toBe(1);
    expect(result.search?.evaluatedTopologies).toBe(1);
    expect(result.search?.topologySpaceExhaustive).toBe(true);
    expect(result.search?.searchSpaceExhaustive).toBe(false);
    expect(result.best?.legs[0].pathLengthAu).toBeCloseTo(0.2, 12);
    expect(result.best?.pathMetric).toBe('endpoint_chord_sum');
  });

  it('rejects duplicate assists instead of silently deduplicating them', () => {
    const { model, bodyById } = fixture(['earth', 'mars', 'venus']);
    expect(() =>
      planInterplanetaryRoute(model, bodyById, {
        fromId: 'earth',
        toId: 'mars',
        departureJd: 2_460_000,
        maxAssists: 1,
        assistPool: ['venus', 'venus']
      })
    ).toThrow(/duplicate/i);
  });

  it('rejects an oversized assist pool before evaluating routes', () => {
    const assistIds = Array.from({ length: 9 }, (_, index) => `assist-${index}`);
    const { model, bodyById } = fixture(['earth', 'mars', ...assistIds]);
    expect(() =>
      planInterplanetaryRoute(model, bodyById, {
        fromId: 'earth',
        toId: 'mars',
        departureJd: 2_460_000,
        maxAssists: 1,
        assistPool: assistIds
      })
    ).toThrow(/limited to 8/i);
  });

  it('rejects assist depth outside the published local limit', () => {
    const { model, bodyById } = fixture();
    expect(() =>
      planInterplanetaryRoute(model, bodyById, {
        fromId: 'earth',
        toId: 'mars',
        departureJd: 2_460_000,
        maxAssists: 4,
        assistPool: []
      })
    ).toThrow(/0 through 3/i);
  });

  it('fails closed for an assist without physical flyby parameters', () => {
    const { model, bodyById } = fixture(['earth', 'mars', 'massless']);
    Object.assign(bodyById.get('massless')!, { massKg: null });

    expect(() =>
      planInterplanetaryRoute(model, bodyById, {
        fromId: 'earth',
        toId: 'mars',
        departureJd: 2_460_000,
        maxAssists: 1,
        assistPool: ['massless']
      })
    ).toThrow(/ineligible assist/i);
  });

  it('does not certify a requested local flyby without Lambert endpoint velocities', () => {
    const { model, bodyById } = fixture(['earth', 'venus', 'mars']);
    const result = planInterplanetaryRoute(model, bodyById, {
      fromId: 'earth',
      toId: 'mars',
      departureJd: 2_460_000,
      objective: 'max_assist',
      maxAssists: 1,
      assistPool: ['venus']
    });

    const returnedRoutes = [result.best, ...result.alternatives].filter(Boolean);
    expect(returnedRoutes).toHaveLength(1);
    expect(returnedRoutes[0]?.bodyRoute).toEqual(['earth', 'mars']);
    expect(returnedRoutes[0]?.assists).toEqual([]);
    expect(result.search).toMatchObject({
      configuredFrontierCompleted: false,
      topologySpaceExhaustive: false,
      estimatedRouteCount: 2,
      evaluatedTopologies: 1,
      terminationReason: 'assisted_routes_disabled_without_lambert_endpoint_velocities'
    });
  });

  it('does not certify flybys from the default assist pool and retains a direct route', () => {
    const { model, bodyById } = fixture([
      'mercury',
      'venus',
      'earth',
      'mars',
      'jupiter',
      'saturn'
    ]);
    const result = planInterplanetaryRoute(model, bodyById, {
      fromId: 'earth',
      toId: 'mars',
      departureJd: 2_460_000,
      objective: 'max_assist'
    });

    expect(result.best?.bodyRoute).toEqual(['earth', 'mars']);
    expect(result.best?.assists).toEqual([]);
    expect(result.alternatives).toEqual([]);
    expect(result.search).toMatchObject({
      configuredFrontierCompleted: false,
      topologySpaceExhaustive: false,
      estimatedRouteCount: 5,
      evaluatedTopologies: 1,
      terminationReason: 'assisted_routes_disabled_without_lambert_endpoint_velocities'
    });
  });

  it('rejects an unknown objective instead of silently treating it as distance', () => {
    const { model, bodyById } = fixture();
    expect(() =>
      planInterplanetaryRoute(model, bodyById, {
        fromId: 'earth',
        toId: 'mars',
        departureJd: 2_460_000,
        objective: 'cheapest',
        maxAssists: 0,
        assistPool: []
      })
    ).toThrow(/objective/i);
  });

  it('labels chord distance and assist deflection without implying flown path or delta-v', () => {
    const bodyById = new Map([
      ['earth', { name: 'Earth' }],
      ['venus', { name: 'Venus' }],
      ['mars', { name: 'Mars' }]
    ]);
    const description = describeRoute(
      {
        bodyRoute: ['earth', 'venus', 'mars'],
        assists: [
          {
            bodyId: 'venus',
            assistGainKmS: 1.25,
            feasible: true,
            requiredTurnDeg: 20,
            maxTurnDeg: 40
          }
        ],
        objective: 'min_distance',
        totalTimeDays: 200,
        totalPathLengthAu: 1.7,
        totalDeltaVKmS: 5.2,
        totalAssistGainKmS: 1.25
      },
      bodyById
    );

    expect(description).toContain('Endpoint chord-distance metric');
    expect(description).toContain('velocity deflection estimate');
    expect(description).not.toContain('Total transfer path');
    expect(description).not.toContain('Estimated gravity-assist gain');
  });
});
