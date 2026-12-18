import { PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { AU_KM } from '../../../constants';
import { createSolarSystemCatalog } from '../../../sim/catalog';
import { propagateKeplerOrbit } from '../../../sim/orbitMath';
import { CLOUD_LIFT_KM } from './cloudShell';
import { WGS84 } from './terrain/shape';
import {
  EARTH_RADIUS_KM as R, dollyAboutEarthHit, dollyDistanceKm, earthBodyRadiusAu,
  earthLocalKm, earthMoonRadiusAu, earthOccludes, earthOrbitRadiusAu,
  earthScaleAtAu, earthScaleAtKm, earthWorldAu, sweepEarthZoom, type EarthScale,
} from './earthScale';

const { bodies } = createSolarSystemCatalog();
const earth = bodies.find(body => body.id === 'earth')!;
const moon = bodies.find(body => body.parentId === 'earth')!;
const venus = bodies.find(body => body.id === 'venus')!;
const enlarged = earth.displayRadiusAu, realistic = earth.realRadiusAu!;
const centre = new Vector3(0.953, -0.343, 0.022);
const z = (distance: number) => new Vector3(0, 0, distance);

describe('Earth display conversion', () => {
  it('returns exact catalogue and physical endpoints even after large jumps', () => {
    expect(realistic).toBe(R / AU_KM);
    for (const r of [2.5, 20, 2, 12, 0, 1.1, 150]) {
      const radius = r >= 12 ? enlarged : realistic;
      const b = r >= 12 ? R / enlarged : AU_KM;
      for (const scale of [earthScaleAtKm(r * R, enlarged), earthScaleAtAu(r * radius, enlarged)]) {
        expect(scale.kmPerAu).toBe(b);
        expect(scale.radiusAu).toBe(radius);
        expect(scale.physicalShare).toBe(r >= 12 ? 0 : 1);
      }
      expect(earthScaleAtKm(r * R, realistic).kmPerAu).toBe(AU_KM);
      expect(earthScaleAtAu(r * realistic, realistic).kmPerAu).toBe(AU_KM);
    }
    const mid = earthScaleAtKm(7.25 * R, enlarged);
    expect(mid.physicalShare).toBe(0.5);
    expect(mid.kmPerAu).toBeCloseTo(Math.sqrt(AU_KM * R / enlarged), 7);
  });

  it('rejects invalid inputs before a non-finite pose can be published', () => {
    expect(() => earthScaleAtKm(NaN, enlarged)).toThrow(RangeError);
    expect(() => earthScaleAtAu(Infinity, realistic)).toThrow(RangeError);
    expect(() => earthScaleAtKm(-1, enlarged)).toThrow(RangeError);
    expect(() => earthScaleAtAu(0, 0)).toThrow(RangeError);
    expect(() => earthScaleAtAu(0.2, NaN)).toThrow(RangeError);
  });

  it('solves any inertial flyby without moving the eye or reversing the zoom', () => {
    let previousAu = 0, previousB = AU_KM;
    for (let step = 1; step <= 400; step++) {
      const km = step * 0.05 * R;
      const { distanceAu, kmPerAu } = earthScaleAtKm(km, enlarged);
      const solved = earthScaleAtAu(distanceAu, enlarged);
      expect(distanceAu).toBeGreaterThan(previousAu);
      expect(kmPerAu).toBeLessThanOrEqual(previousB);
      expect(solved.distanceAu).toBe(distanceAu);
      expect(Math.abs(solved.distanceKm - km)).toBeLessThan(1e-8);
      expect(Math.abs(solved.kmPerAu / kmPerAu - 1)).toBeLessThan(1e-13);
      previousAu = distanceAu;
      previousB = kmPerAu;
    }
  });

  it('preserves eye and offset target independently through repeated live scale changes', () => {
    for (const distance of [R + 0.1, R + 400, 2 * R, 2.5 * R, 6.3 * R, 12 * R, 20 * R]) {
      const eye = new Vector3(-1, 3, 2).setLength(distance);
      const target = new Vector3(72, 80, -161);
      const localEye = eye.clone(), localTarget = target.clone();
      for (let i = 0; i < 20; i++) {
        const scale = earthScaleAtKm(localEye.length(), i % 2 ? realistic : enlarged);
        for (const point of [localEye, localTarget]) {
          earthWorldAu(point, centre, scale, point);
          earthLocalKm(point, centre, scale, point);
        }
      }
      expect(localEye.distanceTo(eye)).toBeLessThan(1e-6);
      expect(localTarget.distanceTo(target)).toBeLessThan(1e-6);
    }
  });
});

describe('Earth zoom', () => {
  it('carries unused motion across 2R in both directions and discards blocked descent', () => {
    expect(dollyDistanceKm(5 * R, 0.4)).toBe(2 * R);
    const near = dollyDistanceKm(5 * R, 0.2);
    expect(near).toBeCloseTo(1.25 * R, 9);
    expect(dollyDistanceKm(near, 5)).toBeCloseTo(5 * R, 9);
    expect(dollyDistanceKm(near, 0.01, R + 400)).toBe(R + 400);
    expect(dollyDistanceKm(R + 400, 2)).toBeCloseTo(R + 1600, 9);
  });

  it('keeps a picked off-centre point on the same 4K pixel through the entire easing band', () => {
    const eye = z(14 * R), target = new Vector3(450, -730, 50);
    const hit = new Vector3(0.5, 0.2, 1).setLength(WGS84.equatorialKm + 3);
    const pixel = (eyeKm: Vector3, targetKm: Vector3, base: number) => {
      const camera = new PerspectiveCamera(58, 16 / 9, 1e-10, 20_000);
      const scale = earthScaleAtKm(eyeKm.length(), base);
      earthWorldAu(eyeKm, centre, scale, camera.position);
      camera.up.set(0.1, 0.95, -0.04).normalize();
      camera.lookAt(earthWorldAu(targetKm, centre, scale));
      camera.updateMatrixWorld();
      const ndc = earthWorldAu(hit, centre, scale).project(camera);
      return new Vector3(1920 * ndc.x, 1080 * ndc.y, 0);
    };
    for (const base of [enlarged, realistic]) {
      const before = pixel(eye, target, base);
      expect(before.length()).toBeGreaterThan(25);
      for (const factor of [0.75, 0.45, 0.11, 0.04, 0.001]) {
        const after = dollyAboutEarthHit(eye, target, hit, factor, R + 400);
        expect(after.eyeKm.length()).toBeGreaterThanOrEqual(R + 400 - 1e-8);
        expect(pixel(after.eyeKm, after.targetKm, base).distanceTo(before)).toBeLessThan(0.001);
      }
    }
  });

  it('stops at the first safety crossing even for a rejected far-side anchor', () => {
    const after = dollyAboutEarthHit(z(2 * R), z(0), z(-R), 0.001, 1.1 * R);
    expect(after.eyeKm.z).toBeCloseTo(1.1 * R, 9);
  });
});

describe('Earth foreground', () => {
  it('keeps the Moon and a 420 km satellite clear while restoring their exact physical orbits', () => {
    const moonRange = 384_400 / AU_KM, issRange = (R + 420) / AU_KM;
    const cloud = WGS84.equatorialKm + CLOUD_LIFT_KM;
    for (const r of [20, 12, 11, 9, 6.36, 4, 2.5, 1.01]) {
      const scale = earthScaleAtKm(r * R, enlarged);
      const moonRadius = earthMoonRadiusAu(scale, moon.displayRadiusAu);
      const moonOrbit = earthOrbitRadiusAu(scale, moonRange, moonRadius);
      const issOrbit = earthOrbitRadiusAu(scale, issRange);
      const venusRadius = earthBodyRadiusAu(scale, venus.displayRadiusAu, venus.realRadiusAu);
      expect((moonOrbit - moonRadius) * scale.kmPerAu).toBeGreaterThan(cloud);
      expect(issOrbit * scale.kmPerAu * Math.cos(Math.PI / 256)).toBeGreaterThan(cloud);
      expect(issOrbit * scale.kmPerAu).toBeLessThanOrEqual(R + 420 + 1e-9);
      expect(venusRadius).toBeGreaterThanOrEqual(venus.realRadiusAu!);
      expect(venusRadius).toBeLessThanOrEqual(venus.displayRadiusAu);
      expect(earthBodyRadiusAu(scale, 0.001, null)).toBe(0.001);
      if (r >= 12) {
        expect(moonRadius).toBe(moon.displayRadiusAu);
        expect(venusRadius).toBe(venus.displayRadiusAu);
      }
      if (r <= 2.5) {
        expect(moonRadius).toBe(moon.realRadiusAu);
        expect(moonOrbit).toBe(moonRange);
        expect(issOrbit).toBe(issRange);
        expect(venusRadius).toBe(venus.realRadiusAu);
      }
    }
  });

  it('occludes far anchors but allows a transit and an oblate polar limb', () => {
    const point = (distance: number) => centre.clone().add(z(distance * realistic));
    const eye = point(20);
    expect(earthOccludes(eye, point(-4), centre, realistic)).toBe(true);
    expect(earthOccludes(eye, point(2), centre, realistic)).toBe(false);
    expect(earthOccludes(eye, point(25), centre, realistic)).toBe(false);
    expect(earthOccludes(eye, eye, centre, realistic)).toBe(false);
    const north = new Vector3(0, 1, 0);
    const offset = north.clone().multiplyScalar((WGS84.polarKm + 1) / AU_KM);
    const grazing = point(-4).add(offset);
    eye.add(offset);
    expect(earthOccludes(eye, grazing, centre, realistic)).toBe(true);
    expect(earthOccludes(eye, grazing, centre, realistic, north)).toBe(false);
  });
});

describe('swept zoom against foreground bodies', () => {
  it('stops on the near side of a moving Moon for a single gesture in either direction', () => {
    const alignedMoon = (scale: EarthScale) => {
      const radiusAu = earthMoonRadiusAu(scale, moon.displayRadiusAu);
      const range = earthOrbitRadiusAu(scale, 384_400 / AU_KM, radiusAu);
      return { name: 'Moon', centreAu: centre.clone().add(z(range)), radiusAu };
    };
    for (const [from, to] of [[20, 1.1], [1.1, 20]]) {
      const start = z(from * R), end = z(to * R);
      const { fraction, name } = sweepEarthZoom(start, end, centre, enlarged, scale => [alignedMoon(scale)]);
      expect(name).toBe('Moon');
      const stopKm = start.clone().lerp(end, fraction);
      expect(stopKm.length() / R).toBeCloseTo(6.36, 1);
      const scale = earthScaleAtKm(stopKm.length(), enlarged);
      const body = alignedMoon(scale);
      const gap = earthWorldAu(stopKm, centre, scale).distanceTo(body.centreAu) - body.radiusAu;
      expect(gap).toBeGreaterThanOrEqual(0);
      expect(gap * scale.kmPerAu).toBeLessThan(0.001);
    }
  });

  it('resolves Venus first on the JD 2461352.5 transit even with a nearer-to-Earth blocker listed first', () => {
    const earthAu = new Vector3(), venusAu = new Vector3();
    for (const [body, out] of [[earth, earthAu], [venus, venusAu]] as const) {
      const orbit = body.orbit!;
      expect(propagateKeplerOrbit(orbit, 2_461_352.5 - orbit.epochJd, out)).toBe(true);
    }
    const dir = new Vector3().subVectors(venusAu, earthAu).normalize();
    const start = dir.clone().multiplyScalar(20 * R), end = dir.clone().multiplyScalar(1.1 * R);
    expect(earthOccludes(earthAu.clone().addScaledVector(dir, 20 * enlarged), venusAu, earthAu, enlarged)).toBe(false);
    const { fraction, name } = sweepEarthZoom(start, end, earthAu, enlarged, scale => [
      { name: 'Inner', centreAu: earthAu.clone().addScaledVector(dir, 0.01), radiusAu: 0.0001 },
      { name: 'Venus', centreAu: venusAu, radiusAu: earthBodyRadiusAu(scale, venus.displayRadiusAu, venus.realRadiusAu) },
    ]);
    expect(name).toBe('Venus');
    const stop = start.clone().lerp(end, fraction);
    expect(stop.length() / R).toBeGreaterThan(11);
    const scale = earthScaleAtKm(stop.length(), enlarged);
    const radiusAu = earthBodyRadiusAu(scale, venus.displayRadiusAu, venus.realRadiusAu);
    const gap = earthWorldAu(stop, earthAu, scale).distanceTo(venusAu) - radiusAu;
    expect(gap).toBeGreaterThanOrEqual(0);
    expect(gap * scale.kmPerAu).toBeLessThan(0.001);
  });

  it('allows a grazing miss while rejecting a chord with both endpoints clear', () => {
    const pass = (gapKm: number) => {
      const start = new Vector3(-9 * R, 0, 6 * R);
      const end = new Vector3(10 * R, 0, 6 * R);
      const body = new Vector3(0, 1_000 + gapKm, 6 * R).divideScalar(AU_KM).add(centre);
      return sweepEarthZoom(start, end, centre, realistic, () => [
        { name: 'Test body', centreAu: body, radiusAu: 1_000 / AU_KM },
      ]);
    };
    expect(pass(0.01)).toEqual({ fraction: 1 });
    expect(pass(-0.01).name).toBe('Test body');
  });
});
