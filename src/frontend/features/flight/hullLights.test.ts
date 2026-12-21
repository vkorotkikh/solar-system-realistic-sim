import {
  AdditiveBlending, BoxGeometry, Group, InstancedMesh, Matrix4, Mesh,
  MeshStandardMaterial, Plane, Raycaster, Vector3,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { expect, it, vi } from 'vitest';
import { attachHullLights } from './hullLights';

it('recovers each luminous strip from a merged batch, including rotated and longitudinal lenses', () => {
  const hull = new Group();
  const lenses = new Mesh(mergeGeometries([
    new BoxGeometry(8, .14, 1).rotateZ(Math.PI / 4).translate(12, -45, 380),
    new BoxGeometry(.2, .5, 4).translate(-42, 2, 223),
  ]), new MeshStandardMaterial());
  lenses.userData.key = 'running-ice';
  lenses.material.clippingPlanes = [new Plane()];
  lenses.material.clipIntersection = true;
  hull.add(lenses);
  attachHullLights(hull);

  expect(lenses.children).toHaveLength(1);
  const glow = lenses.children[0] as InstancedMesh;
  expect(glow).toBeInstanceOf(InstancedMesh);
  expect(glow.count).toBe(2);
  const transform = new Matrix4();
  const axis = new Vector3();
  glow.getMatrixAt(0, transform);
  expect(new Vector3().setFromMatrixPosition(transform).toArray()).toEqual([12, -45, 380]);
  axis.setFromMatrixColumn(transform, 0);
  expect(axis.length()).toBeCloseTo(4);
  expect(axis.x).toBeCloseTo(axis.y);
  expect(axis.setFromMatrixColumn(transform, 1).length()).toBeCloseTo(.5);
  glow.getMatrixAt(1, transform);
  expect(new Vector3().setFromMatrixPosition(transform).toArray()).toEqual([-42, 2, 223]);
  expect(Math.abs(axis.setFromMatrixColumn(transform, 0).z)).toBeCloseTo(2);
  expect(axis.setFromMatrixColumn(transform, 1).length()).toBeCloseTo(.25);

  expect(glow.material).toMatchObject({
    blending: AdditiveBlending, transparent: true, depthTest: true, depthWrite: false,
    clipping: true, clippingPlanes: lenses.material.clippingPlanes, clipIntersection: true,
  });
  expect(glow.castShadow).toBe(false);
  const ray = new Raycaster(new Vector3(0, 2.1, 223), new Vector3(-1, 0, 0));
  expect(ray.intersectObject(lenses).map(hit => hit.object)).toEqual([lenses]);
  const release = vi.spyOn(glow, 'dispose');
  glow.geometry.dispose();
  expect(release).toHaveBeenCalledOnce();
});

it('leaves armour, existing beacons and other hulls alone', () => {
  const hull = new Group();
  for (const key of ['running-armour', 'tips', 'beacon']) {
    const part = new Mesh(new BoxGeometry());
    part.userData.key = key;
    hull.add(part);
  }
  attachHullLights(hull);
  expect(hull.getObjectsByProperty('type', 'Mesh')).toEqual(hull.children);
});
