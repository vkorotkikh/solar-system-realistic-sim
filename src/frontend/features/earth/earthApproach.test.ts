import { BufferGeometry, Float32BufferAttribute, Group, LineLoop, PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { AU_KM } from '../../../constants';
import { createSolarSystemCatalog, type CatalogBody } from '../../../sim/catalog';
import { moonRangeAu } from '../planetary/moonScale';
import { createEarthApproach } from './earthApproach';
import {
  EARTH_RADIUS_KM as R, earthMoonRadiusAu, earthOrbitRadiusAu, earthScaleAtKm, sweepEarthZoom,
} from './earthScale';

const catalog = createSolarSystemCatalog();
const earth = catalog.bodies.find(body => body.id === 'earth')!;
const moon = catalog.bodies.find(body => body.parentId === 'earth')!;
const sun = catalog.bodies.find(body => body.id === 'sun')!;
const jupiter = catalog.bodies.find(body => body.id === 'jupiter')!;
const io = catalog.bodies.find(body => body.name === 'Io')!;
const centre = new Vector3(-0.73, 0.67, 0.04);
const raw = new Vector3(0, 0, 384_400 / AU_KM);

function scene(terrainNavigation = true, cameraOwned?: () => boolean) {
  const bodies = [sun, earth, moon, jupiter, io];
  const bodyNodes = new Map(bodies.map(body => [body.id, new Group()]));
  const bodyMeshes = new Map(bodies.map(body => [body.id, new Group()]));
  const earthNode = bodyNodes.get(earth.id)!, moonNode = bodyNodes.get(moon.id)!;
  earthNode.position.copy(centre);
  earthNode.add(moonNode);
  moonNode.position.copy(raw);
  const ioNode = bodyNodes.get(io.id)!;
  bodyNodes.get(jupiter.id)!.position.set(4, 1, 0);
  bodyNodes.get(jupiter.id)!.add(ioNode);
  ioNode.position.x = 421_700 / AU_KM;
  const camera = new PerspectiveCamera();
  const controls = { target: centre.clone(), minDistance: 1.1 * earth.displayRadiusAu };
  const simState = { focusedBodyId: earth.id, followBodyId: null as string | null };
  const tree = { setRadius: vi.fn() }, moonTree = { setRadius: vi.fn() };
  bodyMeshes.get(moon.id)!.userData.quadtree = moonTree;
  const orbit = new LineLoop(new BufferGeometry().setAttribute('position',
    new Float32BufferAttribute([...raw.toArray(), raw.z, 0, 0, 0, raw.z, 0], 3)));
  const ioOrbit = new LineLoop(new BufferGeometry().setAttribute('position',
    new Float32BufferAttribute(ioNode.position.toArray(), 3)));
  const physical = { active: false };
  const bodyBaseRadiusAu = (body: CatalogBody) => physical.active ? body.realRadiusAu! : body.displayRadiusAu;
  const onScaleChange = vi.fn();
  const approach = createEarthApproach({
    camera, controls, tree, bodyNodes, bodyMeshes, catalog: { bodies }, bodyBaseRadiusAu,
    orbitLineByBodyId: new Map([[moon.id, orbit], [io.id, ioOrbit]]), simState, terrainNavigation, cameraOwned, onScaleChange,
  });
  function eyeAt(r: number) {
    const scale = earthScaleAtKm(r * R, bodyBaseRadiusAu(earth));
    camera.position.copy(centre);
    camera.position.z += scale.distanceAu;
  }
  eyeAt(20);
  return {
    approach, eyeAt, physical, camera, controls, bodyMeshes, tree, moonTree,
    earthNode, moonNode, ioNode, orbit, ioOrbit, simState, onScaleChange,
  };
}

describe('Earth scene presentation', () => {
  it('drops enlarged Saturn markers in flight and restores them on return to the map', () => {
    const s = scene();
    const satellite = catalog.bodies.find(body => body.parentId === 'saturn' && body.realRadiusAu === null)!;
    s.physical.active = true;
    s.eyeAt(1e6);
    s.approach.apply(true);
    expect(s.approach.radiusAu(satellite) * AU_KM).toBeCloseTo(satellite.displayRadiusEstimateKm!, 8);
    s.physical.active = false;
    s.eyeAt(1e6);
    s.approach.apply(true);
    expect(s.approach.radiusAu(satellite)).toBe(satellite.displayRadiusAu);
  });

  it('leaves zoom limits to the ship while following it near Earth', () => {
    let flying = true;
    const s = scene(true, () => flying);
    s.physical.active = true;
    s.eyeAt(6.6);
    s.controls.minDistance = .4 / AU_KM;
    s.approach.apply(true);
    expect(s.controls.minDistance).toBe(.4 / AU_KM);
    flying = false;
    s.approach.apply(true);
    expect(s.controls.minDistance).toBe(1e-12);
  });

  it('uses the final scale for every radius, bearing and orbit point without accumulating offsets', () => {
    const s = scene();
    const eventRelative = raw.clone().setX(0.00003);
    s.moonNode.position.copy(eventRelative);
    s.approach.apply(true);
    for (const r of [20, 9, 6.36, 2, 9, 20]) {
      s.eyeAt(r);
      const scale = s.approach.apply()!;
      const lunarRadius = earthMoonRadiusAu(scale, moon.displayRadiusAu);
      expect(s.tree.setRadius).toHaveBeenLastCalledWith(scale.radiusAu);
      expect(s.moonTree.setRadius).toHaveBeenLastCalledWith(lunarRadius);
      expect(s.bodyMeshes.get(sun.id)!.scale.x).toBe(s.approach.radiusAu(sun));
      expect(s.moonNode.position.length()).toBeCloseTo(earthOrbitRadiusAu(scale, eventRelative.length(), lunarRadius), 14);
      expect(s.moonNode.position.clone().normalize().distanceTo(eventRelative.clone().normalize())).toBeLessThan(1e-14);
      const jupiterRadius = s.approach.radiusAu(jupiter);
      expect(s.ioNode.position.x).toBeCloseTo(moonRangeAu(421_700 / AU_KM, jupiter, jupiterRadius), 14);
      expect(s.bodyMeshes.get(io.id)!.scale.x / jupiterRadius).toBeCloseTo(io.radiusKm! / jupiter.radiusKm!, 14);
      expect(s.ioOrbit.geometry.getAttribute('position').getX(0)).toBeCloseTo(s.ioNode.position.x, 6);
      const blocker = s.approach.blockers(scale).find(body => body.name === io.name)!;
      expect(blocker.centreAu.distanceTo(s.ioNode.getWorldPosition(new Vector3()))).toBeLessThan(1e-14);
      expect(blocker.radiusAu).toBe(s.bodyMeshes.get(io.id)!.scale.x);
      expect(s.orbit.geometry.getAttribute('position').getZ(0)).toBeCloseTo(earthOrbitRadiusAu(scale, raw.z, lunarRadius), 8);
      const before = s.moonNode.position.clone(), calls = s.onScaleChange.mock.calls.length;
      s.approach.apply();
      expect(s.moonNode.position).toEqual(before);
      expect(s.onScaleChange).toHaveBeenCalledTimes(calls);
    }
    expect(s.approach.radiusAu(sun)).toBe(sun.displayRadiusAu);
  });

  it('updates a refreshed orbit with no camera motion and uses the saved unshifted loop', () => {
    const s = scene();
    const scale = s.approach.apply(true)!;
    const next = 400_000 / AU_KM;
    s.orbit.userData.trueLoop[2] = next;
    const attr = s.orbit.geometry.getAttribute('position');
    attr.setZ(0, 0.1234);
    attr.needsUpdate = true;
    s.approach.apply();
    expect(attr.getZ(0)).toBeCloseTo(earthOrbitRadiusAu(scale, next, s.approach.radiusAu(moon)), 8);
    s.physical.active = true;
    s.eyeAt(20);
    s.approach.apply();
    expect(attr.getZ(0)).toBeCloseTo(next, 9);
    expect(s.moonNode.position.distanceTo(raw)).toBeLessThan(1e-15);
    expect(s.approach.radiusAu(moon)).toBe(moon.realRadiusAu);
  });

  it('sweeps and clips against the moving visible Moon while ignoring a hidden Moon', () => {
    const s = scene();
    s.approach.apply(true);
    const move = () => sweepEarthZoom(
      new Vector3(0, 0, 20 * R), new Vector3(0, 0, 1.1 * R), centre, earth.displayRadiusAu, s.approach.blockers,
    );
    expect(move().name).toBe(moon.name);
    s.eyeAt(2);
    const scale = s.approach.apply()!;
    const blocker = s.approach.blockers(scale).find(body => body.name === moon.name)!;
    expect(blocker.centreAu.distanceTo(s.moonNode.getWorldPosition(new Vector3()))).toBeLessThan(1e-15);
    expect(s.approach.nearestForegroundAu()).toBeCloseTo(s.camera.position.distanceTo(blocker.centreAu) - blocker.radiusAu, 14);
    s.moonNode.visible = false;
    expect(move()).toEqual({ fraction: 1 });
    expect(s.approach.nearestForegroundAu()).toBeGreaterThan(0.5);
  });

  it('keeps an exact Moon follow offset through an event and zoom, then leaves Focus inertial', () => {
    const s = scene();
    s.approach.apply(true);
    s.simState.focusedBodyId = moon.id;
    s.simState.followBodyId = moon.id;
    const offset = new Vector3(0.004, 0.0002, 0.007);
    s.moonNode.getWorldPosition(s.controls.target);
    s.camera.position.copy(s.controls.target).add(offset);
    for (const event of [0, 0.00004, -0.00001]) {
      s.moonNode.position.copy(raw).setX(event);
      s.approach.apply(true);
      s.approach.apply();
      expect(s.moonNode.getWorldPosition(new Vector3()).distanceTo(s.controls.target)).toBeLessThan(1e-13);
      expect(s.camera.position.clone().sub(s.controls.target).distanceTo(offset)).toBeLessThan(1e-13);
    }
    s.simState.followBodyId = null;
    const before = s.camera.position.clone();
    s.moonNode.position.copy(raw).setY(0.0001);
    s.approach.apply(true);
    s.approach.apply();
    expect(s.camera.position).toEqual(before);
  });

  it('restores the active limit, respects lunar presets and drops an unavailable Earth', () => {
    const s = scene();
    s.approach.apply(true);
    expect(s.controls.minDistance).toBe(1e-12);
    s.eyeAt(25);
    s.approach.apply();
    expect(s.controls.minDistance).toBe(1.1 * earth.displayRadiusAu);
    s.simState.focusedBodyId = sun.id;
    s.controls.minDistance = 0.01;
    s.eyeAt(9);
    s.approach.apply();
    expect(s.controls.minDistance).toBe(1e-12);
    s.earthNode.visible = false;
    expect(s.approach.apply()).toBeUndefined();
    expect(s.controls.minDistance).toBe(0.01);
    expect(s.approach.nearestForegroundAu()).toBe(Infinity);
    s.earthNode.visible = true;
    s.physical.active = true;
    s.simState.focusedBodyId = s.simState.followBodyId = moon.id;
    const lunarMinimum = (moon.radiusKm! + 11) / AU_KM;
    s.controls.minDistance = lunarMinimum;
    s.controls.target.copy(centre).add(raw);
    s.camera.position.copy(s.controls.target).add(new Vector3(0, 0, (moon.radiusKm! + 15) / AU_KM));
    s.approach.apply();
    expect(s.controls.minDistance).toBe(lunarMinimum);
    expect(s.camera.position.distanceTo(s.controls.target) * AU_KM).toBeCloseTo(moon.radiusKm! + 15, 6);
  });

  it('keeps the local 1.1R limit when terrain navigation is disabled', () => {
    const s = scene(false);
    s.approach.apply(true);
    expect(s.controls.minDistance).toBeCloseTo(1.1 * R / AU_KM, 15);
  });
});
