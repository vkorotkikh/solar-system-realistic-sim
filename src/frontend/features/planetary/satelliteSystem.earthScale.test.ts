import { BufferAttribute, CircleGeometry, Group, Line3, Matrix4, PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { AU_KM } from '../../../constants';
import { CLOUD_LIFT_KM, CLOUD_RENDER_ORDER } from '../earth/cloudShell';
import { EARTH_RADIUS_KM, earthOrbitRadiusAu, earthScaleAtKm } from '../earth/earthScale';
import { WGS84 } from '../earth/terrain/shape';
import { propagateAroundPrimary } from './satellitePropagationCore';
import { OrbitalSatelliteSystem } from './satelliteSystem';

const JD = 2_461_352.5;
const displayRadiusAu = 0.03352378857;
const enlarged = earthScaleAtKm(12 * EARTH_RADIUS_KM, displayRadiusAu);
const trueScale = earthScaleAtKm(1.5 * EARTH_RADIUS_KM, displayRadiusAu);

async function fleet() {
  const system = new OrbitalSatelliteSystem({ useInstancing: false, tleSources: {} });
  await system.initialize();
  return system;
}

describe('Earth foreground satellites', () => {
  it('keeps the enlarged ISS and every chord above the WGS84 cloud envelope throughout one orbit', async () => {
    const system = await fleet();
    expect(system.dataNote).toContain('sample orbits');
    const iss = system.satellites[0];
    const line = system.orbitLineById.get(iss.id)!;
    const positions = line.geometry.getAttribute('position');
    const edge = new Line3(), centre = new Vector3(), closest = new Vector3();
    let minimumKm = Infinity;
    for (let step = 0; step < 360; step++) {
      const jd = JD + step / (360 * iss.meanMotionRevDay);
      system.update(jd, { earthScale: enlarged });
      expect(system.altitudeExaggerated).toBe(true);
      const marker = system.meshByIndex[0].position;
      expect(marker.length() * enlarged.kmPerAu).toBeCloseTo(WGS84.equatorialKm + CLOUD_LIFT_KM + 1, 8);
      const anchor = new Vector3().fromBufferAttribute(positions, (positions.count - 1) / 2);
      expect(anchor.distanceTo(marker) * enlarged.kmPerAu).toBeLessThan(0.001);
      edge.end.fromBufferAttribute(positions, 0);
      for (let i = 1; i < positions.count; i++) {
        edge.start.copy(edge.end);
        edge.end.fromBufferAttribute(positions, i);
        // The anchor coincides with a sample when the frame falls exactly on a grid tick.
        const nearest = edge.start.equals(edge.end) ? edge.end : edge.closestPointToPoint(centre, true, closest);
        const rangeKm = nearest.length() * enlarged.kmPerAu;
        minimumKm = Math.min(minimumKm, rangeKm);
      }
    }
    expect(minimumKm).toBeGreaterThan(WGS84.equatorialKm + CLOUD_LIFT_KM);
    system.dispose();
  });

  it('reprojects raw states exactly once across scale reversals, seeks, pauses and J2 changes', async () => {
    const system = await fleet();
    system.setRadialOffsetAu(0.03); // An old scene offset must never enter the physical conversion.
    const original = system.meshByIndex[0];
    system.update(JD);
    const offsetPosition = original.position.clone();
    const middle = earthScaleAtKm(6.3 * EARTH_RADIUS_KM, displayRadiusAu);
    const raw = new Vector3(), shown = new Vector3();
    for (const [jd, earthScale, j2] of [
      [JD, enlarged, true], [JD, middle, true], [JD, trueScale, true],
      [JD + 0.01, trueScale, true], [JD - 0.01, trueScale, true], [JD - 50, trueScale, true],
      [JD - 50, trueScale, false], [JD, middle, false], [JD, enlarged, true],
    ] as const) {
      system.setJ2Enabled(j2);
      system.update(jd, { earthScale });
      if (earthScale === trueScale) expect(system.altitudeExaggerated).toBe(false);
      system.satellites.forEach((satellite, index) => {
        const geometry = system.orbitLineById.get(satellite.id)!.geometry;
        const points = geometry.getAttribute('position');
        const mid = (points.count - 1) / 2;
        const rate = (points.count - 2) * satellite.meanMotionRevDay;
        const left = Math.floor((jd - satellite.epochJd) * rate);
        let maxErrorKm = 0;
        for (let i = 0; i < points.count; i++) {
          const sample = left + (i - mid) + (i < mid ? 1 : 0);
          const t = i === mid ? jd : satellite.epochJd + sample / rate;
          propagateAroundPrimary(satellite, t, j2, system.primaryModel, raw);
          raw.setLength(earthOrbitRadiusAu(earthScale, raw.length()));
          if (i === mid) expect(raw.distanceTo(system.meshByIndex[index].position)).toBeLessThan(1e-14);
          shown.fromBufferAttribute(points, i);
          maxErrorKm = Math.max(maxErrorKm, raw.distanceTo(shown) * earthScale.kmPerAu);
        }
        expect(maxErrorKm, satellite.name).toBeLessThan(0.004);
      });
    }
    system.update(JD);
    expect(original.position.distanceTo(offsetPosition)).toBeLessThan(1e-14);
    system.dispose();
  });

  it('keeps buffers stable when paused or hidden and refreshes on resuming orbit display', async () => {
    const system = await fleet();
    const line = system.orbitLineById.get(system.satellites[0].id)!;
    const position = line.geometry.attributes.position as BufferAttribute;
    system.update(JD, { earthScale: enlarged });
    const version = position.version;
    system.update(JD, { earthScale: { ...enlarged } });
    expect(position.version).toBe(version);
    system.setOrbitVisibility(false);
    system.update(JD + 1, { earthScale: trueScale });
    expect(position.version).toBe(version);
    expect(line.visible).toBe(false);
    system.setOrbitVisibility(true);
    system.update(JD + 1, { earthScale: trueScale });
    expect(line.geometry.attributes.position).toBe(position);
    expect(position.version).toBeGreaterThan(version);
    expect(line.visible).toBe(true);
    const marker = new Vector3().fromBufferAttribute(position, (position.count - 1) / 2);
    expect(marker.distanceTo(system.meshByIndex[0].position) * AU_KM).toBeLessThan(0.001);
    system.dispose();
  });

  it.each([true, false])('projects a flat depth-tested 3 CSS px radius in a rotated parent, instanced=%s', async useInstancing => {
    const system = new OrbitalSatelliteSystem({
      tleSources: {}, useInstancing, markerPixelSize: { preferred: 3 },
      catalogSatellites: [{ aKm: 6800, e: 0.001, iDeg: 51.6 }],
    });
    await system.initialize();
    const parent = new Group();
    parent.position.set(0.3, 0.6, -0.3);
    parent.rotation.set(0.1, -0.2, 0.4);
    system.attachTo(parent);
    system.update(JD, { earthScale: trueScale });
    const target = parent.localToWorld(new Vector3().fromArray(system.currentPositionsAu));
    const camera = new PerspectiveCamera(58, 1.6, 1e-10, 2);
    camera.zoom = 1.6;
    camera.updateProjectionMatrix();
    camera.position.copy(target).add(new Vector3(1, 2, 3).setLength(2000 / AU_KM));
    camera.lookAt(target);
    camera.updateMatrixWorld();
    const viewportHeight = 900;
    system.update(JD, { earthScale: trueScale, camera, viewportHeight });
    expect(system.nearestForegroundAu * AU_KM).toBeCloseTo(2000, 3);

    parent.updateMatrixWorld();
    const marker = system.markerInstancedMesh ?? system.meshByIndex[0];
    expect(marker.geometry).toBeInstanceOf(CircleGeometry);
    expect(marker.material).toMatchObject({ transparent: true, depthTest: true });
    expect(marker.renderOrder).toBeGreaterThan(CLOUD_RENDER_ORDER);
    const matrix = new Matrix4();
    system.markerInstancedMesh?.getMatrixAt(0, matrix);
    matrix.premultiply(marker.matrixWorld);
    const edge = new Vector3(1, 0, 0).applyMatrix4(matrix).project(camera);
    const centre = new Vector3().applyMatrix4(matrix).project(camera);
    expect((edge.x - centre.x) * camera.aspect * viewportHeight / 2).toBeCloseTo(3, 5);
    expect(edge.z).toBeCloseTo(centre.z, 10);
    camera.rotateY(Math.PI);
    system.update(JD, { earthScale: trueScale, camera, viewportHeight });
    expect(system.nearestForegroundAu).toBe(Infinity);
    let releases = 0;
    marker.geometry.addEventListener('dispose', () => releases++);
    system.markerInstancedMesh?.addEventListener('dispose', () => releases++);
    system.dispose();
    expect(releases).toBe(useInstancing ? 2 : 1);
  });

  it('does not move a different primary when the shared frame has a local Earth scale', async () => {
    const system = new OrbitalSatelliteSystem({ primaryId: 'mars', tleSources: {} });
    await system.initialize();
    system.update(JD);
    const before = system.meshByIndex[0].position.clone();
    system.update(JD, { earthScale: enlarged });
    expect(system.meshByIndex[0].position).toEqual(before);
    system.dispose();
  });
});
