import { AdditiveBlending, Group, Matrix4, Mesh, SpriteMaterial, Vector3, type ShaderMaterial } from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createSolarFlareEvent, SolarFlareManager } from './solarFlares';
import { SOLAR_RADIUS_AU, coronalToDisplay } from './solarDisplayScale';
import { solarSurfaceToEclipticMatrix } from './solarFrame';
import { solarFeaturesInSurfaceFrame, solarFlareParamsInSurfaceFrame, validatedSolarLayerFrames } from './solarGeometryContract';
import type { SolarPhysicsStatePayload } from './solarPhysicsClient';
import captured from '../../../../backend/tests/fixtures/solar_frames/synthetic_state_2451552.json';
import reference from '../../../../backend/tests/fixtures/solar_frames/cspice_solar_frame.json';

const payload = () => structuredClone(captured) as unknown as SolarPhysicsStatePayload;

afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe('flare and CME lifetime', () => {
  beforeEach(() => {
    // The flare sprite draws a gradient on a canvas; node has none.
    vi.stubGlobal('document', {
      createElement: () => ({ getContext: () => ({ createRadialGradient: () => ({ addColorStop() {} }), fillRect() {} }) })
    });
  });

  function cmeEvent(angularWidthDeg: number, latitudeRad = 0, longitudeRad = 0) {
    const event = createSolarFlareEvent({
      latitudeRad,
      longitudeRad,
      sunRadiusAu: SOLAR_RADIUS_AU,
      angularWidthDeg,
    });
    const cme = event.group.children.find((child): child is Mesh => child instanceof Mesh);
    if (!cme) throw new Error('CME mesh was not created');
    return { event, cme };
  }

  function cmeGeometryStats(cme: Mesh) {
    const position = cme.geometry.getAttribute('position');
    const index = cme.geometry.getIndex();
    if (!index) throw new Error('CME geometry must be indexed');

    const a = new Vector3(), b = new Vector3(), c = new Vector3();
    const edgeAb = new Vector3(), edgeAc = new Vector3(), triangleCentroid = new Vector3();
    const weightedCentroid = new Vector3();
    let area = 0;
    for (let i = 0; i < index.count; i += 3) {
      a.fromBufferAttribute(position, index.getX(i));
      b.fromBufferAttribute(position, index.getX(i + 1));
      c.fromBufferAttribute(position, index.getX(i + 2));
      const triangleArea = edgeAb.subVectors(b, a).cross(edgeAc.subVectors(c, a)).length() * 0.5;
      triangleCentroid.copy(a).add(b).add(c).multiplyScalar(1 / 3);
      weightedCentroid.addScaledVector(triangleCentroid, triangleArea);
      area += triangleArea;
    }

    const directions = Array.from({ length: position.count }, (_, i) =>
      new Vector3().fromBufferAttribute(position, i).normalize().applyQuaternion(cme.quaternion)
    );
    return {
      area,
      centroidDirection: weightedCentroid.normalize().applyQuaternion(cme.quaternion),
      directions,
    };
  }

  it.each([
    ['enlarged', 0.3755],
    ['realistic', SOLAR_RADIUS_AU],
  ])('outlives its first frame at the %s scale and expires after its flash', (_scale, sunRadiusAu) => {
    const flare = createSolarFlareEvent({ latitudeRad: 0.2, longitudeRad: 0, sunRadiusAu, intensity: 0.5 });

    flare.update(1 / 60);
    flare.update(1);
    expect(flare.isExpired()).toBe(false);

    flare.update(60);
    expect(flare.isExpired()).toBe(true);
  });

  it('grows the CME to its peak extent on the D3 display scale, not past it', () => {
    const sunRadiusAu = 0.3755;
    const flare = createSolarFlareEvent({ latitudeRad: 0, longitudeRad: 0, sunRadiusAu, intensity: 0.5, peakExtentSolarRadii: 4.74 });
    const cme = flare.group.children.find((child): child is Mesh => child instanceof Mesh);
    const { uniforms } = cme?.material as ShaderMaterial;
    const flashDurationSec = 15 + 0.5 * 20;

    const reachAu = uniforms.uStartRadius.value + uniforms.uVelocityAuPerSec.value * flashDurationSec;
    expect(reachAu).toBeCloseTo(coronalToDisplay(4.74, sunRadiusAu), 9);
    expect(reachAu).toBeLessThanOrEqual(1.6 * sunRadiusAu);
  });

  it('roots a single depth-tested arcade in both admitted magnetic polarities', () => {
    const manager = new SolarFlareManager(new Group(), new Group());
    const feature = captured.corona.features[0];
    manager.spawnFeatureFlare(feature, SOLAR_RADIUS_AU);
    const { arcade, surfaceSprite } = manager.events[0];
    expect(arcade.parent).toBe(manager.surfaceGroup);
    expect(arcade.material).toMatchObject({
      depthTest: true, depthWrite: false, transparent: true, blending: AdditiveBlending
    });
    expect(surfaceSprite.scale.x).toBeLessThan(0.15 * SOLAR_RADIUS_AU);
    const position = arcade.geometry.getAttribute('position');
    const uv = arcade.geometry.getAttribute('uv');
    const source = new Vector3().fromArray(feature.base_dir).normalize();
    const sink = new Vector3().fromArray(feature.paired_dir).normalize();
    const roots = [[], []] as [number[], number[]];
    let peak = 0;
    const sample = new Vector3();
    for (let i = 0; i < position.count; i++) {
      sample.fromBufferAttribute(position, i);
      const t = uv.getX(i);
      if (t === 0 || t === 1) {
        expect(sample.length()).toBeCloseTo(1, 6);
        roots[t].push(sample.distanceTo(t === 0 ? source : sink));
      }
      peak = Math.max(peak, sample.length());
    }
    for (const distances of roots) {
      expect(Math.min(...distances)).toBeLessThan(1e-6);
      expect(Math.max(...distances)).toBeLessThan(source.distanceTo(sink) / 3);
      expect(Math.max(...distances)).toBeGreaterThan(0);
    }
    expect(peak).toBeGreaterThan(1.03);
    expect(peak).toBeLessThan(1.2);
    manager.dispose();
  });

  it('keeps a synthetic polar arcade finite and local when no paired direction exists', () => {
    const { event } = cmeEvent(45, Math.PI / 2);
    const position = event.arcade.geometry.getAttribute('position');
    const north = new Vector3(0, 1, 0);
    let maxAngle = 0;
    for (let i = 0; i < position.count; i++) {
      maxAngle = Math.max(maxAngle, north.angleTo(new Vector3().fromBufferAttribute(position, i)));
    }
    expect(maxAngle).toBeGreaterThan(0.08);
    expect(maxAngle).toBeLessThan(0.17);
    event.dispose();
  });

  it('rescales a paused event without advancing its light curve, rotation or expansion', () => {
    const manager = new SolarFlareManager(new Group(), new Group());
    manager.spawnFeatureFlare(captured.corona.features[0], SOLAR_RADIUS_AU);
    const event = manager.events[0];
    const cme = event.group.children[0] as Mesh;
    const { uniforms } = cme.material as ShaderMaterial;
    const axis = cme.quaternion.clone();
    const duration = 15 + event.intensity * 20;
    manager.update(0.15 * duration, 0, SOLAR_RADIUS_AU);
    expect(event.getSurfaceEnvelope()).toBeCloseTo(1, 8);
    for (const r of [0.246, SOLAR_RADIUS_AU]) {
      manager.update(0, 0, r);
      expect(event.getSurfaceEnvelope()).toBeCloseTo(1, 8);
      expect(event.arcade.material.uniforms.uAge.value).toBeCloseTo(0.15);
      expect(event.arcade.material.uniforms.uHeightScale.value).toBeCloseTo(r === 0.246 ? 0.15 : 1);
      expect(event.arcade.scale.x).toBeCloseTo(r, 9);
      expect(event.surfaceSprite.position.length() / r).toBeCloseTo(1.003);
      expect(cme.quaternion.equals(axis)).toBe(true);
      expect(uniforms.uStartRadius.value).toBe(r);
      expect(uniforms.uElapsedSec.value / duration).toBeCloseTo(0.15);
      expect(uniforms.uStartRadius.value + duration * uniforms.uVelocityAuPerSec.value)
        .toBeCloseTo(coronalToDisplay(captured.corona.features[0].peak_extent_solar_radii, r), 9);
    }
    manager.update(0.85 * duration, 0, SOLAR_RADIUS_AU);
    expect(event.getSurfaceEnvelope()).toBeCloseTo(0, 8);
    manager.dispose();
  });

  it('does not duplicate an active feature after its cooldown or add random flares to a model snapshot', () => {
    const manager = new SolarFlareManager(new Group(), new Group());
    const feature = { ...captured.corona.features[0], brightness: 1, emergence: 1, peak_extent_solar_radii: 4.8 };
    const state = { ...payload(), corona: { features: [feature] } };
    const random = vi.spyOn(manager, 'spawnRandomFlare').mockImplementation(() => {});
    vi.spyOn(Math, 'random').mockReturnValue(0);
    manager.update(1, 0.8, SOLAR_RADIUS_AU, state, 0);
    manager.update(20, 0.8, SOLAR_RADIUS_AU, state, 20);
    expect(manager.events.map(event => event.featureId)).toEqual([feature.id]);
    expect(random).not.toHaveBeenCalled();
    manager.update(1, 0.8, SOLAR_RADIUS_AU, null, 21);
    expect(random).toHaveBeenCalledOnce();
    manager.dispose();
  });

  it('does not replay a completed eruption from the same TDB snapshot, even across a gap', () => {
    const manager = new SolarFlareManager(new Group(), new Group());
    const feature = { ...captured.corona.features[0], brightness: 1, emergence: 1 };
    const state = { ...payload(), corona: { features: [feature] } };
    manager.update(1, 0.8, SOLAR_RADIUS_AU, state, 1);
    expect(manager.events).toHaveLength(1);
    manager.update(60, 0, SOLAR_RADIUS_AU, null, 61);
    expect(manager.events).toHaveLength(0);
    manager.update(1, 0.8, SOLAR_RADIUS_AU, structuredClone(state), 62);
    expect(manager.events).toHaveLength(0);
    manager.update(1, 0.8, SOLAR_RADIUS_AU, { ...state, epoch_jd_tdb: state.epoch_jd_tdb + 1 }, 63);
    expect(manager.events.map(event => event.featureId)).toEqual([feature.id]);
    manager.dispose();
  });

  it('keeps the feature cooldown across epochs and admits new launches only when motion resumes', () => {
    const manager = new SolarFlareManager(new Group(), new Group());
    const feature = { ...captured.corona.features[0], brightness: 0.56, emergence: 0.56, peak_extent_solar_radii: 3.128 };
    const state = { ...payload(), corona: { features: [feature] } };
    const next = { ...state, epoch_jd_tdb: state.epoch_jd_tdb + 1 };
    manager.update(0, 0.8, SOLAR_RADIUS_AU, state, 0);
    expect(manager.events).toHaveLength(1);
    // Duration 31.944 s and cooldown 34.48 s. A new epoch cannot bypass either.
    manager.update(32, 0.8, SOLAR_RADIUS_AU, next, 32);
    manager.update(1, 0.8, SOLAR_RADIUS_AU, next, 33);
    expect(manager.events).toHaveLength(0);
    manager.update(2, 0.8, SOLAR_RADIUS_AU, next, 35);
    const event = manager.events[0];
    const age = event.arcade.material.uniforms.uAge.value;
    const extra = { ...next, corona: { features: [{ ...feature, id: 'other' }] } };
    for (const dt of [0, -1, NaN]) {
      manager.update(dt, 0.8, 0.246, extra, 35);
      expect(manager.events).toHaveLength(1);
      expect(event.arcade.material.uniforms.uAge.value).toBe(age);
      expect(event.arcade.scale.x).toBe(0.246);
    }
    manager.update(0.1, 0.8, 0.246, extra, 35.1);
    expect(manager.events.map(e => e.featureId)).toEqual([feature.id, 'other']);
    manager.dispose();
  });

  it('keeps four synchronized launches bounded and includes all four flashes on the surface', () => {
    const manager = new SolarFlareManager(new Group(), new Group());
    const features = Array.from({ length: 5 }, (_, i) => ({
      ...captured.corona.features[0], id: String(i), brightness: 1, emergence: 1,
      base_dir: [Math.cos(i), 0, -Math.sin(i)], paired_dir: [Math.cos(i), 0.1, -Math.sin(i)]
    }));
    manager.update(1, 0.8, SOLAR_RADIUS_AU, { ...payload(), corona: { features } }, 1);
    expect(manager.events).toHaveLength(4);
    const params = manager.getActiveFlaresParams();
    expect(params).toHaveLength(16);
    for (let i = 0; i < 4; i++) {
      expect(params[i * 4]).toBeCloseTo(i);
      expect(params[i * 4 + 2]).toBeGreaterThan(0);
    }
    manager.dispose();
  });

  it('refills expired slots from all remaining ranked CMEs in the same snapshot', () => {
    const manager = new SolarFlareManager(new Group(), new Group());
    const features = Array.from({ length: 7 }, (_, i) => ({
      ...captured.corona.features[0], id: String(i), brightness: 0.7 + i * 0.05, emergence: 1
    }));
    const state = { ...payload(), corona: { features: [...features, features[0]] } };
    manager.update(0, 0.8, SOLAR_RADIUS_AU, state, 0);
    expect(manager.events.map(event => event.featureId)).toEqual(['6', '5', '4', '3']);

    manager.update(60, 0.8, SOLAR_RADIUS_AU, state, 60);
    expect(manager.events).toHaveLength(0);
    manager.update(1, 0.8, SOLAR_RADIUS_AU, state, 61);
    expect(manager.events.map(event => event.featureId)).toEqual(['2', '1', '0']);
    manager.dispose();
  });

  it('keeps explicit zero emergence quiet and ignores malformed model features without inventing a flare', () => {
    const manager = new SolarFlareManager(new Group(), new Group());
    const feature = { ...captured.corona.features[0], brightness: 1, emergence: 1 };
    const features = [
      { ...feature, brightness: 0.75, emergence: 0, peak_extent_solar_radii: 1.3 },
      { ...feature, brightness: NaN },
      { ...feature, emergence: '1' },
      { ...feature, expansion_speed_kms: Infinity },
      { ...feature, peak_extent_solar_radii: 'Infinity' },
      { ...feature, peak_extent_solar_radii: Number.MAX_VALUE },
      { ...feature, base_dir: [0, 0, 0] },
      { ...feature, paired_dir: [1, null, 0] }
    ];
    vi.spyOn(Math, 'random').mockReturnValue(0);
    manager.update(11, 0.4, SOLAR_RADIUS_AU, { ...payload(), corona: { features } }, 11);
    expect(manager.events).toHaveLength(0);
    expect(manager.featureCooldowns.size).toBe(0);
    manager.update(1, 0.4, SOLAR_RADIUS_AU, { ...payload(), corona: { features: [feature] } }, 12);
    expect(manager.events.map(e => e.featureId)).toEqual([feature.id]);
    manager.dispose();
  });

  it('centers a 60-degree CME cap on an arbitrary launch normal with a 30-degree rim', () => {
    const latitudeRad = Math.asin(1 / Math.sqrt(3));
    const { event, cme } = cmeEvent(60, latitudeRad, -Math.PI / 4);
    const launchNormal = new Vector3(1, 1, 1).normalize();
    const { centroidDirection, directions } = cmeGeometryStats(cme);

    expect(centroidDirection.distanceTo(launchNormal)).toBeLessThan(1e-6);
    const maxAngleDeg = Math.max(...directions.map(direction => direction.angleTo(launchNormal))) * 180 / Math.PI;
    expect(maxAngleDeg).toBeCloseTo(30, 5);

    event.dispose();
  });

  it('covers a rotationally symmetric cap rather than a longitude lune', () => {
    const { event, cme } = cmeEvent(60, Math.PI / 2);
    const { area, directions } = cmeGeometryStats(cme);
    const tangentX = directions.map(direction => direction.x);
    const tangentZ = directions.map(direction => direction.z);

    for (const projection of [tangentX, tangentZ]) {
      const min = Math.min(...projection);
      const max = Math.max(...projection);
      expect(max).toBeGreaterThan(0.49);
      expect(min).toBeLessThan(-0.49);
      expect(max).toBeCloseTo(-min, 6);
    }
    const exactCapArea = 2 * Math.PI * (1 - Math.cos(Math.PI / 6));
    expect(Math.abs(area / exactCapArea - 1)).toBeLessThan(0.01);

    event.dispose();
  });

  it('derives shared CME geometry from its quantized width instead of the first caller', () => {
    const first = cmeEvent(94, Math.PI / 2);
    const second = cmeEvent(86, Math.PI / 2);
    expect(first.cme.geometry).toBe(second.cme.geometry);

    const up = new Vector3(0, 1, 0);
    const { directions } = cmeGeometryStats(first.cme);
    const maxAngleDeg = Math.max(...directions.map(direction => direction.angleTo(up))) * 180 / Math.PI;
    expect(maxAngleDeg).toBeCloseTo(45, 5);

    first.event.dispose();
    second.event.dispose();
  });

  it('depth-tests an actual far-side feature flare against the solar disk', () => {
    const fixed = new Group();
    const surface = new Group();
    const manager = new SolarFlareManager(fixed, surface);
    manager.spawnFeatureFlare({
      id: 'far-side-flare',
      base_dir: [-1, 0, 0],
      brightness: 1,
      emergence: 1,
      peak_extent_solar_radii: 2,
      expansion_speed_kms: 800,
    }, SOLAR_RADIUS_AU, 0.5, 1);

    expect(manager.events).toHaveLength(1);
    const sprite = manager.events[0].surfaceSprite;
    surface.updateMatrixWorld(true);
    const spriteWorld = sprite.getWorldPosition(new Vector3());
    const camera = new Vector3(5 * SOLAR_RADIUS_AU, 0, 0);
    const nearDiskSurface = new Vector3(SOLAR_RADIUS_AU, 0, 0);
    expect(spriteWorld.x).toBeLessThan(-SOLAR_RADIUS_AU);
    expect(camera.distanceTo(spriteWorld)).toBeGreaterThan(camera.distanceTo(nearDiskSurface));

    expect(sprite.material).toBeInstanceOf(SpriteMaterial);
    expect(sprite.material).toMatchObject({
      depthTest: true,
      depthWrite: false,
      transparent: true,
      blending: AdditiveBlending,
    });

    manager.dispose();
  });

  function physicsEvent(launchOffsetDays = 0) {
    const root = new Group(), fixed = new Group(), surface = new Group();
    root.add(fixed, surface);
    const epoch = captured.epoch_jd_tdb;
    fixed.quaternion.setFromRotationMatrix(solarSurfaceToEclipticMatrix(2451545));
    surface.quaternion.setFromRotationMatrix(solarSurfaceToEclipticMatrix(epoch + launchOffsetDays));
    const feature = captured.corona.features[0];
    const input = new Vector3().fromArray(feature.base_dir);
    const paired = new Vector3().fromArray(feature.paired_dir);
    const raw = { ...payload(), corona: { features: [{ ...feature, brightness: 1, emergence: 1 }] } };
    const state = solarFeaturesInSurfaceFrame(raw, validatedSolarLayerFrames(raw).cme);
    const manager = new SolarFlareManager(fixed, surface);
    manager.update(1, 0.5, SOLAR_RADIUS_AU, state, 0);
    expect(manager.events).toHaveLength(1);
    const event = manager.events[0];
    const cme = event.group.children.find((child): child is Mesh => child instanceof Mesh)!;
    root.updateMatrixWorld(true);
    const rows = reference.cases.find(c => c.input_frame === 'SOLAR_EQUATORIAL_J2000')!.matrix_row_major;
    const fixedReference = new Matrix4().set(
      ...[...rows[0], 0, ...rows[1], 0, ...rows[2], 0, 0, 0, 0, 1] as Parameters<Matrix4['set']>
    );
    const expectedWorld = (days: number, direction = input) => direction.clone()
      .applyMatrix4(new Matrix4().makeRotationZ(days * 14.1844 * Math.PI / 180)).transformDirection(fixedReference);
    return { root, fixed, surface, epoch, manager, event, cme, expectedWorld, paired };
  }

  it('isolates thermal replay from the illustrative CME, arcade and surface shader', () => {
    const { manager, event } = physicsEvent();
    const initial = manager.getActiveFlaresParams();
    expect(initial.some(value => value !== 0)).toBe(true);
    for (const visible of [false, true]) {
      manager.setIllustrationsVisible(visible);
      expect([event.group, event.arcade, event.surfaceSprite].every(mesh => mesh.visible === visible)).toBe(true);
      expect(manager.getActiveFlaresParams()).toEqual(visible ? initial : initial.map(() => 0));
    }
    manager.dispose();
  });

  it.each([0, 3])('co-rotates a physics flare while keeping its CME at the day %s launch orientation', launchOffsetDays => {
    const { root, fixed, surface, epoch, manager, event, cme, expectedWorld, paired } = physicsEvent(launchOffsetDays);
    expect(event.surfaceSprite?.parent).toBe(surface);
    expect(event.arcade.parent).toBe(surface);
    expect(event.group.parent).toBe(fixed);
    const launchAxis = new Vector3(0, 1, 0).transformDirection(cme.matrixWorld);
    expect(launchAxis.distanceTo(expectedWorld(launchOffsetDays))).toBeLessThan(2e-10);
    expect(event.surfaceSprite.getWorldPosition(new Vector3()).normalize().distanceTo(launchAxis)).toBeLessThan(2e-10);
    const anchor = [event.longitude, event.latitude];

    surface.quaternion.setFromRotationMatrix(solarSurfaceToEclipticMatrix(epoch + launchOffsetDays + 8));
    // A subsequent payload must not reinterpret this already-active event's anchor.
    manager.update(1, 0, SOLAR_RADIUS_AU, { ...payload(), epoch_jd_tdb: epoch + 8, corona: { features: [] } }, 1);
    root.updateMatrixWorld(true);
    const spriteDirection = event.surfaceSprite.getWorldPosition(new Vector3()).normalize();
    expect(spriteDirection.distanceTo(expectedWorld(launchOffsetDays + 8))).toBeLessThan(2e-10);
    const points = event.arcade.geometry.getAttribute('position');
    const uv = event.arcade.geometry.getAttribute('uv');
    const sinkDirection = expectedWorld(launchOffsetDays + 8, paired);
    const errors = [Infinity, Infinity];
    for (let i = 0; i < points.count; i++) {
      const t = uv.getX(i);
      if (t !== 0 && t !== 1) continue;
      const world = new Vector3().fromBufferAttribute(points, i).transformDirection(event.arcade.matrixWorld);
      errors[t] = Math.min(errors[t], world.distanceTo(t === 0 ? spriteDirection : sinkDirection));
    }
    expect(Math.max(...errors)).toBeLessThan(1e-6);
    expect(spriteDirection.angleTo(launchAxis) * 180 / Math.PI).toBeGreaterThan(100);
    expect(new Vector3(0, 1, 0).transformDirection(cme.matrixWorld).distanceTo(launchAxis)).toBeLessThan(2e-10);
    expect([event.longitude, event.latitude]).toEqual(anchor);
    const params = solarFlareParamsInSurfaceFrame(manager.getActiveFlaresParams());
    const shaderDirection = new Vector3(Math.cos(params[1]) * Math.cos(params[0]), Math.sin(params[1]), Math.cos(params[1]) * Math.sin(params[0]))
      .transformDirection(surface.matrixWorld);
    expect(shaderDirection.distanceTo(spriteDirection)).toBeLessThan(2e-10);
    manager.dispose();
  });

  it.each(['expiry', 'dispose'])('removes both event parents and disposes owned resources once on %s', cleanup => {
    const { fixed, surface, manager, event, cme } = physicsEvent();
    expect(event.surfaceSprite?.parent).toBe(surface);
    const spriteDisposed = vi.fn(), cmeDisposed = vi.fn();
    const arcadeMaterialDisposed = vi.fn(), arcadeGeometryDisposed = vi.fn();
    event.arcade.material.addEventListener('dispose', arcadeMaterialDisposed);
    event.arcade.geometry.addEventListener('dispose', arcadeGeometryDisposed);
    event.surfaceSprite.material.addEventListener('dispose', spriteDisposed);
    (cme.material as ShaderMaterial).addEventListener('dispose', cmeDisposed);
    if (cleanup === 'expiry') manager.update(60, 0, SOLAR_RADIUS_AU);
    else manager.dispose();
    expect(manager.events).toHaveLength(0);
    expect(fixed.children).toHaveLength(0);
    expect(surface.children).toHaveLength(0);
    manager.dispose();
    event.dispose();
    expect(spriteDisposed).toHaveBeenCalledTimes(1);
    expect(cmeDisposed).toHaveBeenCalledTimes(1);
    expect(arcadeMaterialDisposed).toHaveBeenCalledTimes(1);
    expect(arcadeGeometryDisposed).toHaveBeenCalledTimes(1);
  });
});
