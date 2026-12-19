import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { insideMagnetopause, magnetopause } from './boundary';
import { EARTH_RADIUS_KM, EQUATORIAL_FIELD_NT } from './field';
import { ESCAPE_RE, LAUNCH_RE, MAX_SEGMENTS, protonSpeedReSec, traceProton, type ProtonInput } from './protons';

const incident: ProtonInput = {
  startRe: new Vector3(LAUNCH_RE, 0, 0),
  direction: new Vector3(-1, 0, 0),
  energyMeV: 100,
  north: new Vector3(0, 0, 1),
  boundary: magnetopause({ speedKmS: 400, densityCm3: 5, bzNt: 0 }),
  fieldOn: true,
};
const shell = 1 + 100 / EARTH_RADIUS_KM;
const energies = [0.1, 1, 10, 100, 1000];

describe('energetic proton trajectories', () => {
  it.each(energies)('recovers %s MeV from the ballistic flight speed', energyMeV => {
    const { timesSec, points, outcome } = traceProton({ ...incident, energyMeV, fieldOn: false });
    expect(outcome).toBe('atmosphere');
    expect(points).toHaveLength(2);
    const speed = (LAUNCH_RE - shell) / timesSec[1];
    expect(speed).toBeCloseTo(protonSpeedReSec(energyMeV), 11);
    const beta = speed * EARTH_RADIUS_KM / 299792.458;
    expect(938.27208943 * (1 / Math.sqrt(1 - beta ** 2) - 1)).toBeCloseTo(energyMeV, 9);
  });

  it('stops field-off protons at the first 100 km crossing with relativistic timing', () => {
    const startRe = new Vector3(20, 0.5, 0);
    const direction = new Vector3(-7, 0, 0);
    const { outcome, points, timesSec } = traceProton({ ...incident, startRe, direction, fieldOn: false });
    const x = Math.sqrt(shell ** 2 - 0.5 ** 2);
    expect(outcome).toBe('atmosphere');
    expect(points).toHaveLength(2);
    expect(points[0]).toEqual(new Vector3(20, 0.5, 0));
    expect(points[0]).not.toBe(startRe);
    expect(points[1].distanceTo(new Vector3(x, 0.5, 0))).toBeLessThan(1e-12);
    expect(timesSec[0]).toBe(0);
    expect(timesSec[1]).toBeCloseTo((20 - x) / 20.14844564, 8);
    expect(direction.x).toBe(-7);
  });

  it('distinguishes a tangent ray from a near miss and terminates either way', () => {
    const ray = (y: number) => traceProton({ ...incident, fieldOn: false, startRe: new Vector3(20, y, 0) });
    const grazing = ray(shell);
    expect(grazing.outcome).toBe('atmosphere');
    expect(grazing.points.at(-1)!.x).toBeCloseTo(0, 9);
    const miss = ray(shell + 1e-6);
    expect(miss.outcome).toBe('escaped');
    expect(miss.points.at(-1)!.length()).toBeCloseTo(ESCAPE_RE, 12);
    expect(miss.points.at(-1)!.x).toBeLessThan(0);
  });

  it('leaves an outgoing particle entirely outside the magnetopause undeflected', () => {
    const direction = new Vector3(1, 0.3, 0.6);
    const trace = traceProton({ ...incident, direction });
    const control = traceProton({ ...incident, direction, fieldOn: false });
    expect(trace.outcome).toBe('escaped');
    expect(trace.points).toHaveLength(2);
    expect(trace.points[1].distanceTo(control.points[1])).toBeLessThan(1e-12);
    expect(trace.timesSec[1]).toBeCloseTo(control.timesSec[1], 12);
  });

  it('terminates down the tail even while still inside the magnetopause', () => {
    const startRe = new Vector3(-20, 0, 0);
    const { points, outcome } = traceProton({ ...incident, startRe });
    const last = points.at(-1)!;
    expect(outcome).toBe('escaped');
    expect(last.x).toBeLessThan(startRe.x);
    expect(last.y).toBeGreaterThan(0);
    expect(last.length()).toBeCloseTo(ESCAPE_RE, 10);
    expect(insideMagnetopause(incident.boundary, last)).toBe(true);
  });

  it('does not step through an already terminal starting point', () => {
    const startRe = new Vector3();
    expect(traceProton({ ...incident, startRe })).toEqual({
      points: [startRe], timesSec: [0], outcome: 'atmosphere',
    });
    startRe.set(ESCAPE_RE + 1, 0, 0);
    expect(traceProton({ ...incident, startRe })).toEqual({
      points: [startRe], timesSec: [0], outcome: 'escaped',
    });
  });

  it.each(energies)('reproduces the analytic equatorial turn at %s MeV', energyMeV => {
    const { points, outcome } = traceProton({ ...incident, energyMeV });
    expect(outcome).toBe('escaped');
    // The first magnetic kick is at most half a 0.8%-of-r step past the edge.
    const nose = incident.boundary.noseRe;
    expect(points[1].x).toBeLessThanOrEqual(nose);
    expect(points[1].x).toBeGreaterThanOrEqual(0.996 * nose - 1e-6);
    expect(points[1].y).toBe(0);
    expect(points[2].y).toBeGreaterThan(0); // positive proton, −X × +Z
    expect(points.every(p => p.z === 0)).toBe(true);
    expect(points.slice(1, -1).every(p => insideMagnetopause(incident.boundary, p))).toBe(true);
    expect(points.at(-1)!.length()).toBeCloseTo(ESCAPE_RE, 10);
    expect(points.at(-1)!.x).toBeGreaterThan(0);

    // On the magnetic equator, d(r × u)_z/dr = −k/r² for unit tangent u.
    // Integrate from the nose with radial incidence. At the turning point
    // r = (r × u)_z = k(1/r − 1/nose). Compute k independently via Bρ = p/q.
    const momentumGeV = Math.sqrt(energyMeV * (energyMeV + 2 * 938.27208943)) / 1000;
    const rigidityTm = momentumGeV / 0.299792458;
    const k = EQUATORIAL_FIELD_NT * 1e-9 * EARTH_RADIUS_KM * 1000 / rigidityTm;
    const b = k / (2 * incident.boundary.noseRe);
    const exact = Math.sqrt(k + b ** 2) - b;
    const sampled = Math.min(...points.map(p => p.length()));
    expect(Math.abs(sampled - exact)).toBeLessThan(1e-3);
  });

  it.each(energies)('converges on the %s MeV exit as steps are halved', energyMeV => {
    const exits = [1, 0.5, 0.25, 0.125].map(scale => {
      const trace = traceProton({ ...incident, energyMeV }, scale);
      expect(trace.outcome).toBe('escaped');
      return trace.points.at(-1)!;
    });
    const coarse = exits[0].distanceTo(exits[1]);
    const fine = exits[1].distanceTo(exits[2]);
    const finer = exits[2].distanceTo(exits[3]);
    expect(coarse).toBeLessThan(0.003);
    expect(fine).toBeLessThan(coarse);
    expect(fine).toBeLessThan(0.001);
    expect(finer).toBeLessThan(0.4 * fine);
  });

  it('resolves a grazing magnetopause exit without a spurious extra orbit', () => {
    const grazing = {
      ...incident,
      energyMeV: 25,
      startRe: new Vector3(LAUNCH_RE, -0.9, -2.65),
      north: new Vector3(Math.sin(14 / 30), 0, Math.cos(14 / 30)),
      boundary: magnetopause({ speedKmS: 700, densityCm3: 20, bzNt: -15 }),
    };
    const trace = traceProton(grazing);
    const refined = traceProton(grazing, 1 / 16);
    expect(trace.outcome).toBe('escaped');
    expect(refined.outcome).toBe('escaped');
    expect(trace.points.at(-1)!.distanceTo(refined.points.at(-1)!)).toBeLessThan(0.1);
  });

  it.each(energies)('conserves speed across a three-dimensional %s MeV deflection', energyMeV => {
    const north = new Vector3(0.45, 0, 1).normalize();
    const { points, timesSec, outcome } = traceProton({ ...incident, north, energyMeV });
    expect(outcome).toBe('escaped');
    expect(points.some(p => Math.abs(p.z) > 1)).toBe(true);
    expect(points.length).toBe(timesSec.length);
    const speeds = points.slice(1).map((p, i) => p.distanceTo(points[i]) / (timesSec[i + 1] - timesSec[i]));
    expect(Math.min(...speeds)).toBeCloseTo(protonSpeedReSec(energyMeV), 5);
    expect(Math.max(...speeds)).toBeCloseTo(protonSpeedReSec(energyMeV), 5);
  });

  it('can bend a straight-line miss into the 100 km shell', () => {
    const tilt = 25 * Math.PI / 180;
    const input = {
      ...incident,
      startRe: new Vector3(LAUNCH_RE, -1.5, 2.5),
      north: new Vector3(Math.sin(tilt), 0, Math.cos(tilt)),
      energyMeV: 1000,
    };
    expect(traceProton({ ...input, fieldOn: false }).outcome).toBe('escaped');
    const trace = traceProton(input);
    const refined = traceProton(input, 0.25);
    expect(trace.outcome).toBe('atmosphere');
    expect(refined.outcome).toBe('atmosphere');
    expect(trace.points.slice(0, -1).every(p => p.length() > shell)).toBe(true);
    const end = trace.points.at(-1)!;
    expect(end.length()).toBeCloseTo(shell, 10);
    expect(end.distanceTo(refined.points.at(-1)!)).toBeLessThan(0.0001);
  });

  it.each([0.1, 10])('allows access along the dipole axis even at %s MeV', energyMeV => {
    const north = new Vector3(1, 0, 0);
    const trace = traceProton({ ...incident, north, energyMeV });
    expect(trace.outcome).toBe('atmosphere');
    expect(trace.points.at(-1)!.x).toBeCloseTo(shell, 12);
    expect(trace.timesSec.at(-1)).toBeCloseTo((LAUNCH_RE - shell) / protonSpeedReSec(energyMeV), 8);
  });

  it('stops an unresolved orbit at the work limit without calling it an escape', () => {
    const startRe = new Vector3(2, 0, 0);
    const direction = new Vector3(0, 1, 0);
    const { outcome, points, timesSec } = traceProton({ ...incident, startRe, direction });
    expect(outcome).toBe('limit');
    expect(points.length).toBe(MAX_SEGMENTS + 1);
    expect(points.every(p => p.length() > shell && p.length() < ESCAPE_RE)).toBe(true);
    expect(timesSec.every((t, i) => Number.isFinite(t) && (i === 0 || t > timesSec[i - 1]))).toBe(true);
  });

  it.each([
    { energyMeV: 0.099 }, { energyMeV: 1001 }, { energyMeV: NaN },
    { startRe: new Vector3(Infinity, 0, 0) }, { direction: new Vector3() }, { north: new Vector3(0, 0, 2) },
  ])('rejects invalid parameters %o', invalid => {
    expect(() => traceProton({ ...incident, ...invalid })).toThrow(RangeError);
  });
});
