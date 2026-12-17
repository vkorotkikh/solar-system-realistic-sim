import { describe, expect, it, vi } from 'vitest';
import { Group, Line3, Vector3 } from 'three';
import { AU_KM } from '../../../constants';
import { OrbitalSatelliteSystem } from './satelliteSystem';

const JD = 2461352.5;

async function fallbackFleet() {
  // No TLE sources: the module's built-in ISS and GOES records, no network.
  const system = new OrbitalSatelliteSystem({ primaryId: 'earth', useInstancing: false, tleSources: {} });
  await system.initialize();
  system.update(JD);
  return system;
}
const markerAt = (system: OrbitalSatelliteSystem) => system.meshByIndex[0].position.clone();
const lineStart = (system: OrbitalSatelliteSystem) => {
  const attribute = [...system.orbitLineById.values()][0].geometry.getAttribute('position');
  return new Vector3().fromBufferAttribute(attribute, 0);
};

describe('OrbitalSatelliteSystem.setRadialOffsetAu', () => {
  it('moves markers outward by exactly the offset, keeping their direction', async () => {
    const system = await fallbackFleet();
    const before = markerAt(system);
    system.setRadialOffsetAu(0.03);
    system.update(JD);
    const after = markerAt(system);
    expect(after.length() - before.length()).toBeCloseTo(0.03, 9);
    expect(after.clone().normalize().distanceTo(before.clone().normalize())).toBeLessThan(1e-6);
    system.dispose();
  });

  it('moves orbit lines by the offset without compounding, and restores them at zero', async () => {
    const system = await fallbackFleet();
    const before = lineStart(system);
    system.setRadialOffsetAu(0.03);
    system.setRadialOffsetAu(0.03);
    expect(lineStart(system).length() - before.length()).toBeCloseTo(0.03, 6);
    system.setRadialOffsetAu(0);
    expect(lineStart(system).distanceTo(before)).toBeLessThan(1e-9);
    system.dispose();
  });
});

describe('OrbitalSatelliteSystem.dispose', () => {
  it('detaches the layer and releases its GPU resources', async () => {
    const system = await fallbackFleet();
    const parent = new Group();
    system.attachTo(parent);
    const disposed = vi.fn();
    system.markerGeometry.addEventListener('dispose', disposed);
    system.dispose();
    expect(parent.children).toHaveLength(0);
    expect(system.group.children).toHaveLength(0);
    expect(disposed).toHaveBeenCalled();
  });
});

it.each(['equatorial', 'ecliptic'])('keeps the %s guide on the moving J2 plane through time and mode changes', async frame => {
  const system = new OrbitalSatelliteSystem({
    useInstancing: false, tleSources: {},
    catalogSatellites: [{ id: 'iss-fixture', name: 'ISS fixture', epochJd: JD, aKm: 6788, e: 0.00057,
      iDeg: 51.64, ascendingNodeDeg: 31.2, argPeriapsisDeg: 145.3, meanAnomalyDeg: 325.7,
      meanMotionRevDay: 15.49, frame }]
  });
  await system.initialize();
  const line = system.orbitLineById.get('iss-fixture')!;
  const positions = line.geometry.getAttribute('position');
  const segment = new Line3();
  const point = new Vector3();
  for (const j2 of [true, false, true]) {
    system.setJ2Enabled(j2);
    for (const days of [4, 30, -4, 0]) {
      system.update(JD + days);
      system.group.updateMatrixWorld(true);
      const marker = markerAt(system);
      let miss = Infinity;
      for (let i = 1; i < positions.count; i++) {
        segment.start.fromBufferAttribute(positions, i - 1).applyMatrix4(line.matrixWorld);
        segment.end.fromBufferAttribute(positions, i).applyMatrix4(line.matrixWorld);
        segment.closestPointToPoint(marker, true, point);
        miss = Math.min(miss, marker.distanceTo(point) * AU_KM);
      }
      // Maximum sagitta for a 6788 km circle with 180 segments is 1.034 km.
      expect(miss).toBeLessThan(1.04);
    }
  }
  system.dispose();
});
