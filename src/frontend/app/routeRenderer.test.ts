import { Group, Line, Vector3, type BufferGeometry, type LineBasicMaterial } from 'three';
import { describe, expect, it, vi } from 'vitest';
import longTransfer from '../features/trajectory/fixtures/earth-mars-leg.json';
import { buildTransferCurvePoints } from '../features/trajectory/localPlanner';
import fastTransfer from './fixtures/earth-mars-30d.json';
import { clearRouteVisualization, plotRoute } from './routeRenderer';
import { createSimulationState } from './stateStore';

function hydrate(raw: typeof longTransfer) {
  return {
    ...raw,
    startPosition: new Vector3().fromArray(raw.startPosition),
    endPosition: new Vector3().fromArray(raw.endPosition),
    departureVelocityApprox: new Vector3().fromArray(raw.departureVelocityApprox),
    arrivalVelocityApprox: new Vector3().fromArray(raw.arrivalVelocityApprox)
  };
}

function target() {
  return {
    routeGroup: new Group(),
    simState: createSimulationState({ currentJulianDate: () => 2461600.5, defaultTimeScaleDaysPerSec: 1 }),
    statusRouteElement: { textContent: '' },
    bodyById: new Map([['earth', { name: 'Earth' }], ['mars', { name: 'Mars' }]]),
    buildTransferCurvePoints
  };
}

function direct(leg: { startPosition: Vector3; endPosition: Vector3 }) {
  return { bodyRoute: ['earth', 'mars'], legs: [leg] };
}

function renderedLine(group: Group, index = 0) {
  const line = group.children[index] as Line<BufferGeometry, LineBasicMaterial>;
  const positions = line.geometry.getAttribute('position');
  const points = Array.from({ length: positions.count }, (_, i) => new Vector3().fromBufferAttribute(positions, i));
  return { line, points, dates: line.userData.sampleJds as number[] | undefined };
}

function sweep(points: Vector3[]) {
  const radians = points.slice(1).reduce((sum, b, i) => {
    const a = points[i];
    return sum + Math.atan2(a.x * b.y - a.y * b.x, a.x * b.x + a.y * b.y);
  }, 0);
  return radians * 180 / Math.PI;
}

describe('route rendering', () => {
  // Value: protects=prograde wrap and dates; fails_when=a fast turn is skipped; why_new=90 equal-time segments alias this Kepler solution; seam=none; no_claim=thermal feasibility
  it('refines the 30-day Kepler transfer at perihelion while retaining every original sample', () => {
    // solve_direct_lambert(ALL_BODIES, from_id="earth", to_id="mars", departure_jd=2461600.5,
    //                      arrival_jd=2461630.5, ephemeris_provider="kepler", prograde=True)["solution"]
    const leg = hydrate(fastTransfer);
    const raw = buildTransferCurvePoints(leg, 90);
    expect(raw).toHaveLength(91);
    expect(sweep(raw)).toBeCloseTo(-60.883184, 4);
    const view = target();
    const suffix = plotRoute({ ...view, route: direct(leg) });
    const { points, dates } = renderedLine(view.routeGroup);
    expect(sweep(points)).toBeCloseTo(299.116816, 3);
    expect(points).toHaveLength(94);
    expect(dates).toHaveLength(points.length);
    const h = leg.startPosition.clone().cross(leg.departureVelocityApprox);
    for (let i = 1; i < points.length; i++) {
      expect(dates![i]).toBeGreaterThan(dates![i - 1]);
      expect(points[i - 1].dot(points[i])).toBeGreaterThan(0);
      expect(points[i - 1].clone().cross(points[i]).dot(h)).toBeGreaterThan(0);
    }
    raw.forEach((point, i) => {
      const index = dates!.indexOf(leg.departureJd + i * 30 / 90);
      expect(points[index].distanceTo(point)).toBeLessThan(1e-7);
    });
    // backend.planner.course.two_body at elapsed day 11.625, between samples 34 and 35.
    const added = points[dates!.indexOf(2461612.125)];
    expect(added.distanceTo(new Vector3(-0.001189491926, 0.007559581813, 0.000000260185))).toBeLessThan(1e-9);
    expect(suffix).toBe('');
    expect(view.statusRouteElement.textContent).toBe('Route: Earth -> Mars');
    const transfer = view.simState.transfer;
    if (transfer.kind !== 'solved') throw new Error('Expected a playable transfer');
    points.forEach((point, i) => {
      expect(transfer.at(dates![i])!.position.distanceTo(point)).toBeLessThan(1e-7);
    });
  });

  // Value: protects=retrograde winding; fails_when=refinement assumes ecliptic north; why_new=mirrors the fast pass; seam=none; no_claim=solver choice
  it('refines a retrograde transfer in the direction of its angular momentum', () => {
    const leg = hydrate(fastTransfer);
    for (const state of [leg.startPosition, leg.endPosition, leg.departureVelocityApprox, leg.arrivalVelocityApprox]) {
      state.y *= -1;
    }
    leg.pathSense = 'retrograde';
    const view = target();
    expect(plotRoute({ ...view, route: direct(leg) })).toBe('');
    expect(sweep(renderedLine(view.routeGroup).points)).toBeCloseTo(-299.116816, 3);
  });

  // Value: protects=solved route at its original epochs; fails_when=endpoint motion changes the line; why_new=checks actual Three.js geometry; seam=none; no_claim=rendered pixels
  it('keeps the 300-day track and day 150 fixed after the supplied endpoints move', () => {
    const leg = hydrate(longTransfer);
    const view = target();
    plotRoute({ ...view, route: direct(leg) });
    leg.startPosition.set(0, 1, 0);
    leg.endPosition.set(0, 2, 0);
    const { points, dates } = renderedLine(view.routeGroup);
    expect(sweep(points)).toBeCloseTo(211.742076, 4);
    expect(dates![45]).toBe(2462251.5);
    expect(points[45].distanceTo(new Vector3(-1.261141066, -0.383278688, 0.042703031))).toBeLessThan(1e-7);
  });

  // Value: protects=mixed itinerary labels; fails_when=one solved leg hides a sketch; why_new=combines two route types; seam=none; no_claim=multi-leg playback
  it('dates only solved lines and marks the whole mixed route illustrative', () => {
    const leg = hydrate(longTransfer);
    const sketch = { startPosition: leg.endPosition, endPosition: leg.startPosition };
    const route = { bodyRoute: ['earth', 'mars', 'earth'], legs: [leg, sketch] };
    const view = target();
    expect(plotRoute({ ...view, route })).toBe(' · Illustrative path');
    expect(view.statusRouteElement.textContent).toBe('Route: Earth -> Mars -> Earth · Illustrative path');
    expect(view.simState.transfer.kind).toBe('multiple');
    expect(renderedLine(view.routeGroup).dates).toHaveLength(91);
    expect(renderedLine(view.routeGroup, 1).dates).toBeUndefined();
  });

  // Value: protects=honest fallback; fails_when=corrupt velocity still gets dates; why_new=checks visual classification; seam=none; no_claim=wire hydration
  it('shows a sketch without timing when a velocity is corrupt', () => {
    const leg = hydrate(longTransfer);
    leg.arrivalVelocityApprox.z = NaN;
    const view = target();
    expect(plotRoute({ ...view, route: direct(leg) })).toBe(' · Illustrative path');
    expect(view.statusRouteElement.textContent).toBe('Route: Earth -> Mars · Illustrative path');
    expect(view.simState.transfer.kind).toBe('unavailable');
    expect(renderedLine(view.routeGroup).dates).toBeUndefined();
  });

  // Value: protects=coincident sketches; fails_when=untouched vertices reach the Sun; why_new=tests actual buffer capacity; seam=none; no_claim=physical solution
  it('allocates only two vertices for coincident sketch endpoints', () => {
    const point = new Vector3(1, 2, 3);
    const view = target();
    plotRoute({ ...view, route: direct({ startPosition: point, endPosition: point }) });
    expect(view.simState.transfer.kind).toBe('illustrative');
    expect(renderedLine(view.routeGroup).points).toEqual([point, point]);
  });

  // Value: protects=unavailable status; fails_when=unresolved arcs become valid-looking geometry; why_new=exercises renderer aborts; seam=none; no_claim=solver precision
  it.each(['empty', 'nonfinite', 'partial', 'overflow', 'depth limit', 'duplicate date'])('omits a line with %s samples', (failure) => {
    const leg = hydrate(longTransfer);
    if (failure === 'duplicate date') {
      leg.arrivalJd = leg.departureJd + 1e-9;
      leg.endPosition.copy(leg.startPosition);
      leg.arrivalVelocityApprox.copy(leg.departureVelocityApprox);
    }
    const view = target();
    plotRoute({ ...view, route: direct(hydrate(fastTransfer)) });
    expect(view.simState.transfer.kind).toBe('solved');
    const samples = buildTransferCurvePoints(leg, 90);
    if (failure === 'empty') samples.length = 0;
    if (failure === 'nonfinite') samples[1].x = Infinity;
    if (failure === 'partial') Object.assign(samples[1], { z: null });
    if (failure === 'overflow') samples[1].x = 1e40;
    if (failure === 'depth limit') samples[1].copy(samples[0]);
    expect(plotRoute({ ...view, route: direct(leg), buildTransferCurvePoints: () => samples })).toBe(' · Path unavailable');
    expect(view.statusRouteElement.textContent).toBe('Route: Earth -> Mars · Path unavailable');
    expect(view.simState.transfer.kind).toBe('unavailable');
    expect(view.routeGroup.children).toHaveLength(0);
  });

  // Value: protects=route resource lifetime; fails_when=clear or replacement leaks or double-disposes; why_new=observes geometry and material ownership; seam=none; no_claim=GPU residency
  it('releases replaced and cleared lines exactly once and clears the route state', () => {
    const view = target();
    const track = (leg: ReturnType<typeof hydrate>) => {
      const route = direct(leg);
      plotRoute({ ...view, route });
      expect(view.simState.route).toBe(route);
      expect(view.routeGroup.children).toHaveLength(1);
      const { line } = renderedLine(view.routeGroup);
      return [vi.spyOn(line.geometry, 'dispose'), vi.spyOn(line.material, 'dispose')];
    };
    const before = track(hydrate(longTransfer));
    const after = track(hydrate(fastTransfer));
    for (const dispose of before) expect(dispose).toHaveBeenCalledTimes(1);
    for (const dispose of after) expect(dispose).not.toHaveBeenCalled();
    clearRouteVisualization(view);
    clearRouteVisualization(view);
    for (const dispose of [...before, ...after]) expect(dispose).toHaveBeenCalledTimes(1);
    expect(view.routeGroup.children).toHaveLength(0);
    expect(view.simState.route).toBeNull();
    expect(view.simState.transfer.kind).toBe('empty');
    expect(view.statusRouteElement.textContent).toBe('Route: none');
  });
});
