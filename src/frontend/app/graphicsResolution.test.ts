import { describe, expect, it } from 'vitest';
import { createRuntimeUiConfig, renderPixelRatio } from './runtimeConfig';
import { fitPixelRatio, savedRenderScale } from './graphicsResolution';

describe('graphics resolution', () => {
  it('accepts only named preferences and tolerates blocked storage', () => {
    expect(savedRenderScale(() => 'enhanced')).toBe(2);
    for (const value of ['standard', '', '3', null]) expect(savedRenderScale(() => value)).toBe(1);
    expect(savedRenderScale(() => { throw new Error('Storage blocked'); })).toBe(1);
  });
  it('applies the preset once after capping DPR and keeps explicit launch settings authoritative', () => {
    const config = { defaultRenderScale: 2 as const, env: {}, search: '' };
    expect(renderPixelRatio(createRuntimeUiConfig(config), 1.25)).toBe(2.5);
    expect(renderPixelRatio(createRuntimeUiConfig(config), 4)).toBe(4);
    expect(createRuntimeUiConfig({ ...config, search: '?renderScale=0.5' }).renderScale).toBe(.5);
    expect(createRuntimeUiConfig({ ...config, env: { VITE_RENDER_SCALE: '1.5' } }).renderScale).toBe(1.5);
  });
  it('limits the boost proportionally and permits a full boost again after resizing', () => {
    expect(fitPixelRatio(2, 3840, 2160, 8192, 8192)).toBe(2);
    expect(fitPixelRatio(2, 5000, 2000, 8000, 4000)).toBe(1.6);
    expect(fitPixelRatio(2, 1400, 3000, 8000, 4500)).toBe(1.5);
    expect(fitPixelRatio(4, 3840, 2160, 16384, 16384)).toBe(2);
    expect(fitPixelRatio(4, 5120, 2880, 16384, 16384)).toBe(2);
    expect(fitPixelRatio(4, 1920, 1080, 16384, 16384)).toBe(4);
  });
});
