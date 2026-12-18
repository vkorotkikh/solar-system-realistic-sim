import { PerspectiveCamera, Texture, Vector3 } from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { surfacePoint } from './terrain/shape';
import { CLOUD_LIFT_KM, cloudOpacity } from './cloudShell';
import { PlanetQuadtree } from './quadtreeLOD';

const trees: PlanetQuadtree[] = [];
afterEach(() => { for (const tree of trees.splice(0)) tree.dispose(); });

function earthWithClouds(radius = 0.01) {
  const tree = new PlanetQuadtree('earth', radius, new PerspectiveCamera(), 'earth');
  trees.push(tree);
  const clouds = new Texture();
  tree.setSurfaceMaps({ albedo: new Texture(), clouds });
  return { tree, clouds };
}

describe('Earth cloud shell', () => {
  it('draws the cloud map on a see-through shell just above the ground, inside the spinning Earth', () => {
    const { tree, clouds } = earthWithClouds();
    const shell = tree.clouds!.mesh;
    expect(shell.parent).toBe(tree.group);
    expect(shell.material.uniforms.uCloudMap.value).toBe(clouds);
    expect(shell.material.transparent).toBe(true);
    expect(shell.material.depthWrite).toBe(false);
    // Before the default see-through objects: orbit lines write depth, so drawn first they cut
    // slits through the clouds. After the background layers: belts at -4/-5, the sky further back.
    expect(shell.renderOrder).toBeLessThan(0);
    expect(shell.renderOrder).toBeGreaterThan(-4);
    // Every vertex 10 km above the ellipsoid along its local vertical, which the map is read by.
    const position = shell.geometry.getAttribute('position'), normal = shell.geometry.getAttribute('normal');
    expect(shell.scale.x).toBe(1);
    for (let i = 0; i < position.count; i += 97) {
      const expected = surfacePoint([normal.getX(i), normal.getY(i), normal.getZ(i)], CLOUD_LIFT_KM);
      expect(Math.hypot(position.getX(i) - expected[0], position.getY(i) - expected[1], position.getZ(i) - expected[2])).toBeLessThan(1e-3);
    }
  });

  it('fades out as the camera comes down from 100 km to 50 km', () => {
    expect([400, 100, 87.5, 75, 50, 30].map(cloudOpacity)).toEqual([1, 1, 0.75, 0.5, 0, 0]);
    const { tree } = earthWithClouds();
    const shell = tree.clouds!;
    expect(shell.mesh.material.uniforms.uOpacity.value).toBe(1);
    expect(shell.mesh.material.fragmentShader).toMatch(/gl_FragColor = vec4\(.*\* uOpacity\)/);
    shell.setOpacity(0.5);
    expect([shell.mesh.material.uniforms.uOpacity.value, shell.mesh.visible]).toEqual([0.5, true]);
    shell.setOpacity(0);
    expect(shell.mesh.visible).toBe(false);
    shell.setOpacity(1);
    expect([shell.mesh.material.uniforms.uOpacity.value, shell.mesh.visible]).toEqual([1, true]);
    shell.shown = false;
    shell.setOpacity(1);
    expect(shell.mesh.visible).toBe(false);
  });

  it('follows the sun through the tree', () => {
    const { tree } = earthWithClouds();
    tree.setLightDirection(new Vector3(0, 3, 0));
    expect(tree.clouds!.mesh.material.uniforms.uLightDirection.value.toArray()).toEqual([0, 1, 0]);
  });

  it('is released with the tree', () => {
    const { tree } = earthWithClouds();
    const { geometry, material } = tree.clouds!.mesh;
    const released = vi.fn();
    geometry.addEventListener('dispose', released);
    material.addEventListener('dispose', released);
    tree.dispose();
    expect(released).toHaveBeenCalledTimes(2);
  });

  it('is absent without a cloud map', () => {
    const tree = new PlanetQuadtree('earth', 0.01, new PerspectiveCamera(), 'earth');
    trees.push(tree);
    tree.setSurfaceMaps({ albedo: new Texture() });
    expect(tree.clouds).toBeUndefined();
  });
});
