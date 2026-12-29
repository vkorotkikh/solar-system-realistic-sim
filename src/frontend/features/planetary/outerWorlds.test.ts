import { Mesh, MeshStandardMaterial, RepeatWrapping, SphereGeometry, Texture } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { createSolarSystemCatalog } from '../../../sim/catalog';
import { createOuterWorlds, OUTER_MAPS } from './outerWorlds';
import { planetViewDistances } from './planetView';

const catalog = createSolarSystemCatalog().bodies;
const bodies = new Map(catalog.map(b => [b.id, b]));
function target(id: string) {
  const mesh = new Mesh(new SphereGeometry(1, 16, 12), new MeshStandardMaterial({color: 'tan'}));
  mesh.scale.setScalar(bodies.get(id)!.displayRadiusAu);
  return mesh;
}

describe('outer world inspection', () => {
  it('frames closeups in either scale and leaves room for the rings, including portrait', () => {
    for (const body of catalog.filter(b => b.id in OUTER_MAPS || b.name === 'Charon')) {
      for (const radius of [body.displayRadiusAu, body.realRadiusAu!]) {
        const {focus, minimum} = planetViewDistances(radius, body, 1.5);
        expect(focus / radius).toBeLessThan(10);
        expect(minimum).toBeCloseTo(1.1 * radius, 14);
        const portrait = planetViewDistances(radius, body, .5).focus;
        const edge = body.id === 'saturn' ? 2.42 : body.id === 'uranus' ? 2.04 : 1.04;
        expect(Math.asin(radius * edge / portrait)).toBeLessThan(Math.atan(.5 * Math.tan(Math.PI * 29 / 180)));
      }
    }
  });
  it('applies surface detail, physical flattening and rings without stretching orbital scale', async () => {
    const meshes = new Map(Object.keys(OUTER_MAPS).map(id => [id, target(id)]));
    const configure = vi.fn();
    const loadAsync = vi.fn(async (url: string) => { const t = new Texture(); t.name = url; return t; });
    const pack = createOuterWorlds(bodies, meshes, {loadAsync}, configure);
    await pack.ready;
    expect(configure).toHaveBeenCalledTimes(5);
    for (const [id, mesh] of meshes) {
      const body = bodies.get(id)!;
      expect(mesh.geometry.parameters.widthSegments).toBeGreaterThanOrEqual(128);
      mesh.geometry.computeBoundingBox();
      const {max} = mesh.geometry.boundingBox!;
      expect(max.x * body.radiusKm!).toBeCloseTo(body.equatorialRadiusKm!, 1);
      expect(max.y * body.radiusKm!).toBeCloseTo(body.polarRadiusKm!, 1);
      if (id !== 'pluto') expect(max.y).toBeLessThan(max.x);
      expect(mesh.scale.x).toEqual(body.displayRadiusAu);
      expect(mesh.material.map?.name).toContain('/textures/surfaces/' + id + '_');
      expect(mesh.material.map?.wrapS).toBe(RepeatWrapping);
      expect(mesh.material.color.getHex()).toEqual(0xffffff);
      expect(mesh.children.length).toEqual(id === 'saturn' || id === 'uranus' ? 1 : 0);
    }
    const release = vi.fn();
    meshes.get('saturn')!.material.map!.addEventListener('dispose', release);
    pack.dispose();
    expect(release).toHaveBeenCalledOnce();
    expect(meshes.get('saturn')!.children).toHaveLength(0);
  });
  it('disposes late arrivals without mutating a retired scene', async () => {
    const mesh = target('pluto');
    const texture = new Texture();
    const release = vi.spyOn(texture, 'dispose');
    const pack = createOuterWorlds(bodies, new Map([['pluto', mesh]]), {loadAsync: async () => texture}, vi.fn());
    pack.dispose();
    await pack.ready;
    expect(release).toHaveBeenCalledOnce();
    expect(mesh.material.map).toBeNull();
  });
});
