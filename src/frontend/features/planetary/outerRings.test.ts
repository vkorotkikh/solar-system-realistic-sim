import {
  DoubleSide, Group, MeshStandardMaterial, PerspectiveCamera, Raycaster, Scene, ShaderLib, Vector3,
  type DataTexture,
  type WebGLProgramParametersWithUniforms, type WebGLRenderer,
} from 'three';
import { describe, expect, it, vi } from 'vitest';
import { createOuterRings } from './outerRings';

function fixture(id: 'saturn' | 'uranus') {
  const radiusKm = id === 'saturn' ? 58_232 : 25_362;
  const axes = id === 'saturn' ? new Vector3(60_268, 54_364, 60_268) : new Vector3(25_559, 24_973, 25_559);
  const sun = new Group(), body = new Group();
  const surface = new MeshStandardMaterial();
  const priorKey = surface.customProgramCacheKey();
  const rings = createOuterRings(id, radiusKm, () => sun, surface, axes.divideScalar(radiusKm));
  body.add(rings.mesh);
  const profile: DataTexture = rings.mesh.material.uniforms.uRingProfile.value;
  const { innerRadius, outerRadius } = rings.mesh.geometry.parameters;
  function opacity(km: number) {
    const u = (km / radiusKm - innerRadius) / (outerRadius - innerRadius);
    const texel = Math.floor(u * profile.image.width);
    return profile.image.data![texel * 4 + 3] / 255;
  }
  return { ...rings, body, radiusKm, surface, priorKey, profile, opacity, sun };
}

describe('outer planet rings', () => {
  it('keeps Saturn’s sparse C and F rings, dense B ring, Cassini Division and A ring gaps at measured radii', () => {
    const { opacity, dispose } = fixture('saturn');
    expect(opacity(71_000)).toBe(0);
    expect(opacity(80_000)).toBeGreaterThan(0);
    expect(opacity(80_000)).toBeLessThan(0.3);
    expect(opacity(106_000)).toBeGreaterThan(0.9);
    expect(opacity(119_900)).toBe(0);
    expect(opacity(119_200)).toBeLessThan(0.12);
    expect(opacity(127_000)).toBeGreaterThan(0.3);
    expect(opacity(133_584)).toBe(0);
    expect(opacity(136_504)).toBe(0);
    expect(opacity(138_000)).toBe(0);
    expect(opacity(140_224)).toBeGreaterThan(0.14);
    dispose();
  });

  it('resolves separated Uranian rings with epsilon strongest and leaves the surface shader alone', () => {
    const { opacity, priorKey, surface, dispose } = fixture('uranus');
    expect(surface.customProgramCacheKey()).toBe(priorKey);
    for (const centre of [41_837, 42_234, 42_571, 44_718, 45_661, 47_176, 47_627, 48_300, 50_024]) {
      expect(opacity(centre)).toBeGreaterThan(0);
      expect(opacity(centre)).toBeLessThan(opacity(51_149));
      expect(opacity(centre + 100)).toBe(0);
    }
    dispose();
  });

  it.each(['saturn', 'uranus'] as const)('keeps %s rings equatorial at both scales without writing depth or capturing picks', id => {
    const { mesh, radiusKm, body, dispose } = fixture(id);
    expect(mesh.material.side).toBe(DoubleSide);
    expect(mesh.material.depthWrite).toBe(false);
    expect(mesh.material.depthTest).toBe(true);
    expect(new Raycaster(new Vector3(1.8, 3, 0), new Vector3(0, -1, 0)).intersectObject(mesh)).toEqual([]);
    body.rotation.set(0.72, -0.4, 1.35);
    for (const scale of [0.1, radiusKm / 149_597_870.7]) {
      body.scale.setScalar(scale);
      body.updateMatrixWorld();
      const north = new Vector3(0, 1, 0).applyQuaternion(body.quaternion);
      const position = mesh.geometry.getAttribute('position');
      const outer = new Vector3().fromBufferAttribute(position, position.count - 1).applyMatrix4(mesh.matrixWorld);
      expect(north.dot(outer)).toBeCloseTo(0, 12);
      expect(outer.length() * radiusKm / scale).toBeCloseTo(id === 'saturn' ? 140_612 : 51_500, 1);
    }
    dispose();
  });

  it('shares the moving solar direction and profile with Saturn’s shader and releases both hooks and GPU resources', () => {
    const { mesh, profile, sun, body, surface, priorKey, dispose } = fixture('saturn');
    const shader = { ...ShaderLib.standard, uniforms: {} } as WebGLProgramParametersWithUniforms;
    const renderer = {} as WebGLRenderer, scene = new Scene(), camera = new PerspectiveCamera();
    surface.onBeforeCompile(shader, renderer);
    expect(surface.customProgramCacheKey()).not.toBe(priorKey);
    expect(shader.uniforms.uRingProfile.value).toBe(profile);
    expect(shader.uniforms.uRingSun).toBe(mesh.material.uniforms.uRingSun);
    body.position.set(10, 1, 2);
    body.rotation.z = Math.PI / 2;
    sun.position.set(9, 1, 2);
    surface.onBeforeRender(renderer, scene, camera, mesh.geometry, body, body);
    expect(shader.uniforms.uRingSun.value.distanceTo(new Vector3(0, 1, 0))).toBeLessThan(1e-12);
    sun.position.set(10, 1, -8);
    mesh.onBeforeRender(renderer, scene, camera, mesh.geometry, mesh.material, body);
    expect(shader.uniforms.uRingSun.value.distanceTo(new Vector3(0, 0, -1))).toBeLessThan(1e-12);
    const released = vi.fn();
    for (const resource of [mesh.geometry, mesh.material, profile]) resource.addEventListener('dispose', released);
    dispose();
    expect(released).toHaveBeenCalledTimes(3);
    expect(surface.customProgramCacheKey()).toBe(priorKey);
    expect(mesh.parent).toBeNull();
  });
});
