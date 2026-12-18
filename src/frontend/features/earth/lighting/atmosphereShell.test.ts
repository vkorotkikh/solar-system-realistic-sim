import { expect, it } from 'vitest';
import { AtmosphereShell } from './atmosphereShell';
import { OneFactor, SrcColorFactor, Vector3, ZeroFactor } from 'three';
import { AtmosphereResources } from './atmosphere';

// protects: visibility/readiness/lifetime agree between both optical passes and ground
// fails_when: disposed or unavailable resources leave an active sky, view stays stale, or blend order reverses
// no_claim: screen appearance or raster coverage; production captures must test that
it('shares validated uniforms and updates both camera and sunlight without owning the resource', async () => {
  const resource = new AtmosphereResources();
  const shell = new AtmosphereShell(resource);
  shell.update(new Vector3(1, 2, 7000), new Vector3(0, 0, 2));
  expect(shell.group.visible).toBe(false);
  resource.uniforms.uAtmosphereReady.value = 1;
  shell.update(new Vector3(1, 2, 7000), new Vector3(0, 0, 2));
  expect(shell.group.visible).toBe(true);
  const [attenuate, scatter] = shell.materials;
  for (const pass of shell.materials) {
    expect(pass.depthTest).toBe(true);
    expect(pass.depthWrite).toBe(false);
  }
  expect(attenuate.uniforms.uAtmosphereLut).toBe(resource.uniforms.uAtmosphereLut);
  expect(scatter.uniforms.uAtmosphereLut).toBe(resource.uniforms.uAtmosphereLut);
  expect(scatter.uniforms.uAtmosphereCamera.value.toArray()).toEqual([1, 2, 7000]);
  expect(scatter.uniforms.uAtmosphereSun.value.toArray()).toEqual([0, 0, 1]);
  expect(shell.group.children[0].renderOrder).toBeLessThan(shell.group.children[1].renderOrder);
  expect(attenuate.blendSrc).toBe(ZeroFactor);
  expect(attenuate.blendDst).toBe(SrcColorFactor);
  expect(scatter.blendSrc).toBe(OneFactor);
  shell.update(new Vector3(), new Vector3(1, 0, 0), false);
  expect(shell.group.visible).toBe(false);
  shell.dispose();
  expect(resource.state).not.toBe('disposed');
  resource.dispose();
});
