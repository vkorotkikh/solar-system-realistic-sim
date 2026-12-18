/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  ClampToEdgeWrapping, NoColorSpace, PerspectiveCamera, RepeatWrapping, Vector3,
  type Mesh, type ShaderMaterial, type SphereGeometry, type Texture, type WebGLRenderer,
} from 'three';
import { createEarthLighting } from './earthLighting';
import { PlanetQuadtree } from './quadtreeLOD';

const table = Uint8Array.from(readFileSync('public/data/atmosphere-table.f16'));
const metadata = readFileSync('public/data/atmosphere-table.json', 'utf8');
const auKm = 149_597_870.7;

function setup(missing = '', linked = (_: ShaderMaterial) => true) {
  const controller = new AbortController();
  const camera = new PerspectiveCamera(40, 1, 0.000001, 100);
  const tree = new PlanetQuadtree('earth', 6371 / auKm, camera);
  const original = tree.material.fragmentShader;
  const uploads: Texture[] = [];
  const renderer = {
    domElement: { dataset: {} },
    capabilities: { maxTextureSize: 8192, getMaxAnisotropy: () => 8 },
    initTexture: (texture: Texture) => uploads.push(texture),
    getContext: () => ({
      isContextLost: () => false, getError: () => 0, NO_ERROR: 0,
      getProgramParameter: linked, getProgramInfoLog: () => 'test link failure',
    }),
    properties: { get: (material: ShaderMaterial) => ({ currentProgram: { program: material } }) },
    compile: vi.fn(),
  } as unknown as WebGLRenderer;
  const bitmap = { width: 8192, height: 4096, close: vi.fn() };
  const decode = vi.fn(async () => bitmap);
  vi.stubGlobal('createImageBitmap', decode);
  const requests = vi.fn(async (url: string) => {
    if (missing && url.endsWith(missing)) return new Response(null, { status: 404 });
    return new Response(url.endsWith('.json') ? metadata : url.endsWith('.f16') ? table : 'jpeg fixture');
  });
  vi.stubGlobal('fetch', requests);
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  const lighting = createEarthLighting(renderer, tree, controller.signal);
  return { tree, camera, renderer, uploads, original, bitmap, decode, requests,
    lighting, controller, state: renderer.domElement.dataset };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('one Earth lighting session', () => {
  it('publishes the linked pair together, tracks rotating and scaled Earth, then frees both textures', async () => {
    const { tree, camera, renderer, uploads, original, bitmap, decode, requests, lighting, controller, state } = setup();
    await lighting.loaded;
    expect(state).toMatchObject({ atmosphere: 'loading', nightLights: 'loading' });
    const { uniforms } = tree.material;
    expect(uniforms.uAtmosphereReady.value).toBe(0);
    const sky = tree.group.getObjectByName('illustrative-atmosphere')!;
    expect(sky.visible).toBe(false);
    const scatter = sky.children[1] as Mesh<SphereGeometry, ShaderMaterial>;
    expect(scatter.material.uniforms.uAtmosphereLut).toBe(uniforms.uAtmosphereLut);
    expect(uniforms.uAtmosphereLutSize.value.toArray()).toEqual([256, 128]);
    expect(uniforms.uNightMap.value).toMatchObject({
      wrapS: RepeatWrapping, wrapT: ClampToEdgeWrapping, anisotropy: 8, colorSpace: NoColorSpace, flipY: false,
    });
    expect(decode).toHaveBeenCalledWith(expect.any(Blob), { imageOrientation: 'flipY', colorSpaceConversion: 'none' });
    tree.group.position.set(1, 0, 0);
    for (const factor of [1, 100, 1]) {
      tree.setRadius(factor * 6371 / auKm);
      tree.group.rotation.y = Math.PI / 2;
      camera.position.set(1 + factor * 7000 / auKm, 0, 0);
      camera.lookAt(tree.group.position);
      tree.update();
      tree.setLightDirection(new Vector3(factor, 0, 1));
      lighting.update();
      expect(state).toMatchObject({ atmosphere: 'ready', nightLights: 'ready' });
      expect(uniforms.uAtmosphereReady.value).toBe(1);
      expect(sky.visible).toBe(true);
      expect(scatter.material.uniforms.uAtmosphereCamera.value.z).toBeCloseTo(7000, 5);
      expect(scatter.material.uniforms.uAtmosphereSun.value.distanceTo(uniforms.uLightDirection.value)).toBeLessThan(1e-10);
    }
    expect(renderer.compile).toHaveBeenCalledOnce();
    // The optional terrain-shadow pass is disabled. No extra height arrays or
    // screen-space shadow samplers should slip into the combined program.
    expect(tree.material.fragmentShader).not.toContain('uTerrainShadow');
    expect(tree.material.fragmentShader.match(/uniform\s+(?:highp\s+)?sampler/g)!.length).toBeLessThanOrEqual(16);
    expect(requests).toHaveBeenCalledTimes(3);
    expect(uploads).toHaveLength(2);
    const released = vi.fn();
    uploads.forEach(texture => texture.addEventListener('dispose', released));
    controller.abort();
    lighting.dispose();
    expect(released).toHaveBeenCalledTimes(2);
    expect(bitmap.close).toHaveBeenCalledOnce();
    expect(sky.parent).toBeNull();
    expect(tree.material.fragmentShader).toBe(original);
    expect(tree.material.uniforms.uNightMap).toBeUndefined();
    expect(state).toEqual({});
    tree.dispose();
  });

  it.each([
    ['.jpg', 'ready', 'error'],
    ['.json', 'error', 'ready'],
    ['.f16', 'error', 'ready'],
  ])('keeps the other optional feature when %s is missing', async (file, air, night) => {
    const { tree, lighting, state } = setup(file);
    await lighting.loaded;
    lighting.update();
    expect(state).toMatchObject({ atmosphere: air, nightLights: night });
    expect(tree.material.uniforms.uNightReady.value).toBe(Number(night === 'ready'));
    expect(tree.material.uniforms.uAtmosphereReady.value).toBe(Number(air === 'ready'));
    expect(tree.material.fragmentShader.includes('AtmosphereTransport')).toBe(air === 'ready');
    expect(tree.material.fragmentShader.includes('uNightMap')).toBe(night === 'ready');
    lighting.dispose();
    tree.dispose();
  });

  it('rechecks the terrain program when new defines arrive and restores the rim on failure', async () => {
    const { tree, lighting, state } = setup('', material =>
      !material.defines.PLANET_EARTH_HEIGHTS || !material.fragmentShader.includes('AtmosphereTransport'));
    await lighting.loaded;
    lighting.update();
    expect(state.atmosphere).toBe('ready');
    tree.material.defines.PLANET_EARTH_HEIGHTS = 1;
    tree.material.needsUpdate = true;
    lighting.update();
    expect(state).toMatchObject({ atmosphere: 'error', nightLights: 'ready' });
    expect(tree.group.getObjectByName('illustrative-atmosphere')).toBeUndefined();
    expect(tree.material.fragmentShader).toContain('sunUp * uRimGlow');
    expect(tree.material.fragmentShader).not.toContain('AtmosphereTransport');
    lighting.dispose();
    tree.dispose();
  });

  it('never lights only the ground if either sky program failed to link', async () => {
    const { tree, lighting, state, original } = setup('.jpg', m => m.uniforms.uAtmospherePass?.value !== 1);
    await lighting.loaded;
    lighting.update();
    expect(state).toMatchObject({ atmosphere: 'error', nightLights: 'error' });
    expect(tree.material.fragmentShader).toBe(original);
    expect(tree.material.uniforms.uAtmosphereLut.value).toBeNull();
    lighting.dispose();
    tree.dispose();
  });

  it('drops an unsupported city-light sampler and keeps scattering available', async () => {
    const { tree, lighting, state, bitmap } = setup('', m => !m.fragmentShader.includes('uNightMap'));
    await lighting.loaded;
    lighting.update();
    expect(state).toMatchObject({ atmosphere: 'ready', nightLights: 'error' });
    expect(tree.material.uniforms.uNightMap.value).toBeNull();
    expect(tree.material.fragmentShader).toContain('AtmosphereTransport');
    expect(bitmap.close).toHaveBeenCalledOnce();
    lighting.dispose();
    tree.dispose();
  });

  it('releases a late image and prevents publication after cancellation', async () => {
    const { tree, controller, lighting, state, uploads, bitmap } = setup();
    controller.abort();
    await lighting.loaded;
    lighting.update();
    expect(uploads).toHaveLength(0);
    expect(bitmap.close).toHaveBeenCalledOnce();
    expect(state).toEqual({});
    tree.dispose();
  });
});
