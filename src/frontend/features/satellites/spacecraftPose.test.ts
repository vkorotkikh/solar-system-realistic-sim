import { describe, expect, it } from 'vitest';
import { spacecraftModelById } from './models/spacecraftCatalog';
import { projectedAreaM2 } from './models/spacecraftModel';
import { toBodyFrame } from './physics/attitude';
import { type ClassicalElements } from './physics/elements';
import { sunlitFraction } from './physics/shadow';
import { sunPositionEciKm } from './physics/sunMoon';
import { cross, dot, norm, scale, sub, type Vec3 } from './physics/vec';
import { createSpacecraftPose, pickModelsToShow, spacecraftPose } from './spacecraftPose';

const JD = 2_461_400.5;
const DEG = Math.PI / 180;
const issOrbit = (meanAnomalyDeg: number): ClassicalElements => ({
  aKm: 6_795, e: 0.0005, iRad: 51.64 * DEG, raanRad: 2.1, argPeriapsisRad: 0.4, meanAnomalyRad: meanAnomalyDeg * DEG
});
const unit = (v: Vec3): Vec3 => scale([0, 0, 0], v, 1 / norm(v));

/** Mean anomalies a quarter-degree apart around the orbit, split by whether the Sun is hidden. */
function aroundOrbit(): { lit: number[]; dark: number[] } {
  const lit: number[] = [];
  const dark: number[] = [];
  const pose = createSpacecraftPose();
  for (let degrees = 0; degrees < 360; degrees += 5) {
    spacecraftPose(pose, spacecraftModelById('iss'), issOrbit(degrees), JD);
    (pose.illumination > 0.99 ? lit : pose.illumination < 0.01 ? dark : []).push(degrees);
  }
  return { lit, dark };
}

describe('spacecraftPose', () => {
  it('gives a right-handed orthonormal body frame in both the equatorial and the scene frame', () => {
    for (const id of ['iss', 'gps-iii', 'hubble', 'lageos-1', 'falcon-9-second-stage']) {
      const pose = spacecraftPose(createSpacecraftPose(), spacecraftModelById(id), issOrbit(70), JD, 25_544);
      for (const [x, y, z] of [[pose.axes.x, pose.axes.y, pose.axes.z], [pose.xEcliptic, pose.yEcliptic, pose.zEcliptic]]) {
        expect(norm(x)).toBeCloseTo(1, 12);
        expect(norm(y)).toBeCloseTo(1, 12);
        expect(dot(x, y)).toBeCloseTo(0, 12);
        const handed = cross([0, 0, 0], x, y);
        expect(dot(handed, z)).toBeCloseTo(1, 12);
      }
    }
  });

  it('keeps a nadir-pointing spacecraft facing the Earth with +X along its flight', () => {
    const pose = spacecraftPose(createSpacecraftPose(), spacecraftModelById('iss'), issOrbit(200), JD);
    expect(dot(pose.axes.z, unit(pose.rKm))).toBeCloseTo(-1, 12);
    expect(dot(pose.axes.x, unit(pose.vKmS))).toBeGreaterThan(0.999999);
    expect(pose.illumination).toBe(sunlitFraction(pose.rKm, sunPositionEciKm([0, 0, 0], JD)));
  });

  it('turns the ISS arrays toward the Sun in daylight: they catch more light than at any fixed drive angle', () => {
    const { lit } = aroundOrbit();
    expect(lit.length).toBeGreaterThan(20);
    const model = spacecraftModelById('iss');
    const pose = spacecraftPose(createSpacecraftPose(), model, issOrbit(lit[Math.floor(lit.length / 2)]), JD);
    const sunBody = unit(toBodyFrame([0, 0, 0], pose.axes, sub([0, 0, 0], pose.sunKm, pose.rKm)));
    const tracked = projectedAreaM2(model, sunBody, pose.jointAnglesRad);
    for (let k = 1; k < 8; k += 1) {
      const turned = pose.jointAnglesRad.map((angle) => angle + (k * Math.PI) / 8);
      expect(tracked).toBeGreaterThanOrEqual(projectedAreaM2(model, sunBody, turned) - 1e-6);
    }
  });

  it('feathers the ISS arrays edge-on to the flight direction in Earth’s shadow', () => {
    const { dark } = aroundOrbit();
    expect(dark.length).toBeGreaterThan(10);
    const model = spacecraftModelById('iss');
    const pose = spacecraftPose(createSpacecraftPose(), model, issOrbit(dark[Math.floor(dark.length / 2)]), JD);
    const flow: Vec3 = [1, 0, 0];
    const feathered = projectedAreaM2(model, flow, pose.jointAnglesRad);
    for (let k = 1; k < 8; k += 1) {
      const turned = pose.jointAnglesRad.map((angle) => angle + (k * Math.PI) / 8);
      expect(feathered).toBeLessThanOrEqual(projectedAreaM2(model, flow, turned) + 1e-6);
    }
  });

  it('leaves a fixed array at zero and gives a tumbling body the same axis for the same seed', () => {
    const starlink = spacecraftPose(createSpacecraftPose(), spacecraftModelById('starlink-v2-mini'), issOrbit(10), JD);
    expect(starlink.jointAnglesRad.every((angle) => angle === 0)).toBe(true);
    const stage = spacecraftModelById('falcon-9-second-stage');
    const first = spacecraftPose(createSpacecraftPose(), stage, issOrbit(10), JD, 41_000);
    const again = spacecraftPose(createSpacecraftPose(), stage, issOrbit(190), JD, 41_000);
    const other = spacecraftPose(createSpacecraftPose(), stage, issOrbit(10), JD, 41_001);
    expect(again.axes.z).toEqual(first.axes.z);
    expect(dot(other.axes.z, first.axes.z)).toBeLessThan(0.999);
  });
});

describe('pickModelsToShow', () => {
  const candidates = [
    { index: 0, apparentRadiusPx: 2 }, { index: 1, apparentRadiusPx: 40 },
    { index: 2, apparentRadiusPx: 9 }, { index: 3, apparentRadiusPx: 9 }, { index: 4, apparentRadiusPx: 0.1 }
  ];

  it('draws the largest first and drops those below the pixel floor', () => {
    expect(pickModelsToShow(candidates, -1, 8, 4)).toEqual([1, 2, 3]);
    expect(pickModelsToShow(candidates, -1, 2, 4)).toEqual([1, 2]);
    expect(pickModelsToShow(candidates, -1, 8, 100)).toEqual([]);
  });

  it('always draws the followed satellite, however small, and counts it against the limit', () => {
    expect(pickModelsToShow(candidates, 4, 8, 4)).toEqual([4, 1, 2, 3]);
    expect(pickModelsToShow(candidates, 4, 2, 4)).toEqual([4, 1]);
    expect(pickModelsToShow(candidates, 2, 0, 4)).toEqual([2]);
  });
});
