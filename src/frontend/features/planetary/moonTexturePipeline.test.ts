import {
  type DataTexture, MeshStandardMaterial, NoColorSpace, RedFormat, RepeatWrapping, SRGBColorSpace, Texture, TextureLoader,
} from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MoonTexturePipeline } from './moonTexturePipeline';

const charon = { id: 'moon-pluto-charon', name: 'Charon', parentId: 'pluto', isMajor: true };
const deimos = { id: 'moon-mars-deimos', name: 'Deimos', parentId: 'mars', isMajor: true };

function setup() {
  const textureLoader = new TextureLoader();
  const pipeline = new MoonTexturePipeline({ textureLoader });
  const texture = new Texture<HTMLImageElement>();
  const load = vi.spyOn(textureLoader, 'load').mockImplementation(() => texture);
  const succeed = () => load.mock.calls[0][1]?.(texture);
  const fail = () => load.mock.calls[0][3]?.(new Error('offline'));
  const settle = () => Promise.all(pipeline.inFlight.values());
  return { pipeline, texture, load, succeed, fail, settle };
}

afterEach(() => vi.unstubAllGlobals());

describe('moon material delivery', () => {
  it('shares the startup load with focus and applies cached albedo without a second tint', async () => {
    const { pipeline, texture, load, succeed, settle } = setup();
    const material = new MeshStandardMaterial({ color: 0x808080 });
    const dispose = vi.spyOn(texture, 'dispose');
    pipeline.applyToMaterial(charon, material);
    pipeline.applyToMaterial(charon, material);
    expect(load.mock.calls[0][0]).toBe('/textures/surfaces/charon_albedo_vtad_1264.png');
    succeed();
    await settle();
    expect(material.map).toBe(texture);
    expect(material.color.getHex()).toBe(0xffffff);
    expect(texture.colorSpace).toBe(SRGBColorSpace);
    expect(texture.wrapS).toBe(RepeatWrapping);
    expect(material.bumpMap).toBeNull();

    const version = material.version;
    pipeline.applyToMaterial(charon, material);
    expect(material.version).toBe(version);
    const second = new MeshStandardMaterial();
    pipeline.applyToMaterial(charon, second);
    expect(second.map).toBe(texture);
    expect(load).toHaveBeenCalledTimes(1);
    pipeline.dispose();
    expect(dispose).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['neptune', 'triton', 0, 256, [112, 112, 112, 255, 72, 96, 80, 255, 0, 0, 0, 255]],
    ['jupiter', 'europa', 472, 40, [140, 140, 140, 255, 72, 96, 80, 255, 140, 140, 140, 255]],
  ] as const)('fills only known no-data regions of %s %s', async (parentId, id, start, rows, expected) => {
    const { pipeline, texture, succeed, settle } = setup();
    const data = Uint8ClampedArray.from([0, 8, 3, 255, 72, 96, 80, 255, 0, 0, 0, 255]);
    const getImageData = vi.fn(() => ({ width: 1, height: 3, data }));
    const ctx = { drawImage() {}, getImageData, putImageData() {} };
    const canvas = { getContext: () => ctx };
    vi.stubGlobal('document', { createElement: () => canvas });
    texture.image = { width: 1024, height: 512 } as HTMLImageElement;
    const material = new MeshStandardMaterial();
    pipeline.applyToMaterial({ id, parentId }, material);
    succeed();
    await settle();
    expect(material.map?.image).toBe(canvas);
    expect(getImageData).toHaveBeenCalledWith(0, start, 1024, rows);
    expect([...data]).toEqual(expected);
    pipeline.dispose();
  });

  it('only textures a blank northern cap, leaving the same grey inside imagery intact', async () => {
    const { pipeline, texture, succeed, settle } = setup();
    const data = new Uint8ClampedArray(40 * 4).fill(127);
    for (let i = 3; i < data.length; i += 4) data[i] = 255;
    data[80] = 120;
    const original = data.slice(80);
    const canvas = { getContext: () => ({
      drawImage() {}, getImageData: () => ({ width: 2, height: 20, data }), putImageData() {},
    }) };
    data[84] = original[4] = 102;
    vi.stubGlobal('document', { createElement: () => canvas });
    texture.image = { width: 2, height: 20 } as HTMLImageElement;
    pipeline.applyToMaterial({ id: 'ariel', parentId: 'uranus' }, new MeshStandardMaterial());
    succeed();
    await settle();
    expect(new Set(data.slice(0, 80)).size).toBeGreaterThan(4);
    expect(data.slice(80)).toEqual(original);
    pipeline.dispose();
  });

  it('uses generated relief after a failed download, except for a cancelled consumer', async () => {
    const { pipeline, fail, settle } = setup();
    const controller = new AbortController();
    const retired = new MeshStandardMaterial(), active = new MeshStandardMaterial();
    pipeline.applyToMaterial(charon, retired, controller.signal);
    pipeline.applyToMaterial(charon, active);
    controller.abort();
    fail();
    await settle();
    expect(retired.map).toBeNull();
    expect(active.map?.name).toBe('moon:pluto:charon:procedural');
    expect(active.bumpMap?.format).toBe(RedFormat);
    expect(pipeline.cache.size).toBe(0);
    pipeline.dispose();
  });

  it('disposes late arrivals without repopulating the cache or touching materials', async () => {
    const { pipeline, texture, succeed, settle } = setup();
    const dispose = vi.spyOn(texture, 'dispose');
    const material = new MeshStandardMaterial();
    pipeline.applyToMaterial(charon, material);
    pipeline.dispose();
    succeed();
    await settle();
    expect(dispose).toHaveBeenCalledTimes(1);
    expect(material.map).toBeNull();
    expect(pipeline.cache.size).toBe(0);
  });

  it('generates deterministic, distinct colour and relief data for unmapped moons', () => {
    const { pipeline, load } = setup();
    const first = new MeshStandardMaterial(), second = new MeshStandardMaterial();
    pipeline.applyToMaterial(deimos, first);
    pipeline.applyToMaterial(deimos, second);
    expect(load).not.toHaveBeenCalled();
    expect(first.map?.colorSpace).toBe(SRGBColorSpace);
    expect(first.bumpMap?.colorSpace).toBe(NoColorSpace);
    expect(first.bumpMap?.wrapS).toBe(RepeatWrapping);
    for (const layer of ['map', 'bumpMap'] as const) {
      const { width, height, data } = (first[layer] as DataTexture).image;
      expect(width).toBe(2 * height);
      const copy = (second[layer] as DataTexture).image.data;
      expect(data!.every((value, i) => value === copy![i])).toBe(true);
      expect(new Set(data).size).toBeGreaterThan(100);
    }
    pipeline.dispose();
  });

  it('retains major moons and recently viewed minor moons, releasing evicted colour and bump maps', () => {
    const { pipeline } = setup();
    const major = new MeshStandardMaterial();
    pipeline.applyToMaterial(deimos, major);
    const focus = (material: MeshStandardMaterial, id: string) =>
      pipeline.applyToMaterial({ parentId: 'saturn', id }, material);
    const first = new MeshStandardMaterial(), second = new MeshStandardMaterial({ color: 0x998877 });
    focus(first, 'atlas');
    focus(second, 'calypso');
    const a = (first.map as DataTexture).image.data, b = (second.map as DataTexture).image.data;
    expect(a!.some((value, i) => value !== b![i])).toBe(true);
    const releaseMap = vi.spyOn(second.map!, 'dispose');
    const releaseBump = vi.spyOn(second.bumpMap!, 'dispose');
    focus(first, 'atlas');
    for (const id of ['pan', 'janus', 'pandora']) focus(new MeshStandardMaterial(), id);
    expect(first.map).not.toBeNull();
    expect(major.map).not.toBeNull();
    expect(second.map).toBeNull();
    expect(second.bumpMap).toBeNull();
    expect(second.color.getHex()).toBe(0x998877);
    pipeline.dispose();
    expect(releaseMap).toHaveBeenCalledTimes(1);
    expect(releaseBump).toHaveBeenCalledTimes(1);
  });
});
