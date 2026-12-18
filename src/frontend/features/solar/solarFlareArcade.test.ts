import { MathUtils, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { SOLAR_RADIUS_AU } from './solarDisplayScale';
import { createFlareArcade, setArcadeScale } from './solarFlareArcade';

describe('post-flare arcade ribbons', () => {
  it.each([
    ['polar', new Vector3(0, 1, 0), new Vector3(0.15, 1, 0)],
    ['oblique', new Vector3(0.855, -0.065, 0.518), new Vector3(0.855, 0.09, 0.518)],
  ] as const)('tracks the %s strand tangents while rising at both scales', (_, source, sink) => {
    const mesh = createFlareArcade(source.normalize(), sink.normalize(), 1);
    const { position, uv, aPhase, aTangent, aSurfaceTangent } = mesh.geometry.attributes;
    expect(aSurfaceTangent).toBeDefined();
    // Each step along a strand has two coincident vertices for the two edges.
    const center = (i: number, lift: number) => {
      const p = new Vector3().fromBufferAttribute(position, i);
      return p.clone().normalize().lerp(p, lift);
    };
    for (const radius of [SOLAR_RADIUS_AU, 0.246]) {
      setArcadeScale(mesh, radius);
      const scale = mesh.material.uniforms.uHeightScale.value;
      let error = 0;
      let shortest = Infinity;
      for (const age of [0.2, 0.6]) {
        for (let i = 0; i < position.count; i++) {
          const lift = scale * (0.58 + 0.42 * MathUtils.smoothstep(age - 0.12 * aPhase.getX(i), 0, 0.42));
          const previous = uv.getX(i) === 0 ? i : i - 2;
          const next = uv.getX(i) === 1 ? i : i + 2;
          const expected = center(next, lift).sub(center(previous, lift));
          const tangent = new Vector3().fromBufferAttribute(aSurfaceTangent, i)
            .lerp(new Vector3().fromBufferAttribute(aTangent, i), lift);
          shortest = Math.min(shortest, tangent.length());
          error = Math.max(error, tangent.distanceTo(expected));
        }
      }
      expect(shortest).toBeGreaterThan(0);
      expect(error).toBeLessThan(2e-7);
    }
    mesh.geometry.dispose();
    mesh.material.dispose();
  });

  it('retains the pixel-width edges outside the static centerline bounds', () => {
    const mesh = createFlareArcade(new Vector3(0, 1, 0), new Vector3(0.005, 1, 0).normalize(), 1);
    expect(mesh.frustumCulled).toBe(false);
    mesh.geometry.dispose();
    mesh.material.dispose();
  });
});
