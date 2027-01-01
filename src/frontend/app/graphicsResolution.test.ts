import { afterEach, describe, expect, it, vi } from 'vitest';
import { createRuntimeUiConfig, renderPixelRatio } from './runtimeConfig';
import {
  bindGraphicsResolution, fitPixelRatio, fitStarshipPixelRatio, hasResolutionOverride,
  isGraphicsConstrained, savedRenderScale,
} from './graphicsResolution';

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

describe('Starship and Pilot rendering', () => {
  it('raises detail at standard and fractional DPR and caps the boost on high-DPR screens', () => {
    const ratio = (dpr: number, constrained = false) =>
      fitStarshipPixelRatio(dpr, 800, 600, 8192, 8192, constrained);
    expect(ratio(1)).toBe(1.5);
    expect(ratio(1.25)).toBe(1.875);
    expect(ratio(2)).toBe(2.5);
    expect(ratio(1, true)).toBe(1.25);
    expect(ratio(2, true)).toBe(2);
  });

  it('uses the smaller budget for touch, coarse pointers and limited resources', () => {
    expect(isGraphicsConstrained({}, false)).toBe(false);
    expect(isGraphicsConstrained({ deviceMemory: 8, hardwareConcurrency: 8, maxTouchPoints: 0 }, false)).toBe(false);
    expect(isGraphicsConstrained({ maxTouchPoints: 1 }, false)).toBe(true);
    expect(isGraphicsConstrained({}, true)).toBe(true);
    expect(isGraphicsConstrained({ deviceMemory: 4 }, false)).toBe(true);
    expect(isGraphicsConstrained({ hardwareConcurrency: 4 }, false)).toBe(true);
  });

  it('limits additional pixels at 1440p or 1080p and restores detail after resizing', () => {
    const resize = (w: number, h: number, constrained = false) =>
      fitStarshipPixelRatio(1, w, h, 8192, 8192, constrained);
    expect(resize(1920, 1080)).toBeCloseTo(4 / 3);
    expect(resize(900, 1600, true)).toBeCloseTo(1.2);
    expect(resize(3840, 2160)).toBe(1);
    expect(resize(1280, 720)).toBe(1.5);
    expect(resize(720, 1280, true)).toBe(1.25);
  });

  it('preserves native detail beyond the budget unless a hardware limit is tighter', () => {
    expect(fitStarshipPixelRatio(2, 2560, 1440, 8192, 8192, false)).toBe(2);
    expect(fitStarshipPixelRatio(2, 1440, 2560, 8192, 8192, true)).toBe(2);
    expect(fitStarshipPixelRatio(2, 2560, 1440, 4096, 8192, false)).toBe(1.6);
    expect(fitStarshipPixelRatio(2, 1440, 2560, 8192, 4096, true)).toBe(1.6);
  });

  it('recognizes explicit launch settings even when they match the defaults', () => {
    expect(hasResolutionOverride('?renderScale=1', {})).toBe(true);
    expect(hasResolutionOverride('?maxPixelRatio=2', {})).toBe(true);
    expect(hasResolutionOverride('', { VITE_RENDER_SCALE: '1' })).toBe(true);
    expect(hasResolutionOverride('', { VITE_MAX_PIXEL_RATIO: '2' })).toBe(true);
    expect(hasResolutionOverride('?flight=arsia&view=pilot&uiWidth=500', {})).toBe(false);
    expect(hasResolutionOverride('?renderScale=%20', { VITE_RENDER_SCALE: '2' })).toBe(false);
    expect(hasResolutionOverride('?renderScale=', { VITE_MAX_PIXEL_RATIO: '1' })).toBe(true);
  });
});

describe('resolution control across workspaces', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  function storage() {
    const values = new Map<string, string>();
    return {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => values.set(key, value),
      removeItem: (key: string) => values.delete(key),
    };
  }

  function fixture(search = '', maxTouchPoints = 0) {
    vi.stubEnv('VITE_RENDER_SCALE', undefined);
    vi.stubEnv('VITE_MAX_PIXEL_RATIO', undefined);
    vi.stubGlobal('navigator', { maxTouchPoints, hardwareConcurrency: 8 });
    vi.stubGlobal('window', {
      location: { search, origin: 'http://localhost' }, navigator,
      localStorage: storage(), sessionStorage: storage(), matchMedia: () => ({ matches: false }),
    });
    class MockOption {
      disabled = false;
      remove = () => {};
      constructor(readonly text: string, readonly value: string) {}
    }
    vi.stubGlobal('Option', MockOption);

    function bind() {
      const config = createRuntimeUiConfig({ defaultRenderScale: savedRenderScale() });
      const options = new Set<MockOption>();
      const select = Object.assign(new EventTarget(), {
        add(option: MockOption) {
          options.add(option);
          option.remove = () => options.delete(option);
        },
        querySelector: () => [...options].find(option => option.disabled),
      }) as unknown as HTMLSelectElement;
      const canvas = new EventTarget();
      const gl = {
        canvas, MAX_VIEWPORT_DIMS: 1, MAX_RENDERBUFFER_SIZE: 2, MAX_TEXTURE_SIZE: 3,
        getParameter: (parameter: number) => parameter === 1 ? [8192, 8192] : 8192,
      } as unknown as WebGLRenderingContext;
      let appliedRatio: number | undefined;
      const resize = () => { appliedRatio = ratio(true); };
      const dimensions = { textContent: '' } as HTMLElement;
      const control = bindGraphicsResolution(select, dimensions, config, gl, resize, new AbortController().signal);
      const ratio = (starship = false) => control.ratio(renderPixelRatio(config, 1), 1280, 720, starship);
      function choose(value: string) {
        appliedRatio = undefined;
        select.value = value;
        select.dispatchEvent(new Event('change'));
        return appliedRatio;
      }
      function interior() {
        const setDrawingBufferSize = vi.fn();
        const resize = control.resizeInterior({ getContext: () => gl, setDrawingBufferSize });
        return { resize, setDrawingBufferSize };
      }
      return { canvas, select, ratio, choose, options, interior, control, dimensions };
    }
    return { ...bind(), reload: bind };
  }

  it('raises only desktop Pilot Auto detail and honors device, buffer and explicit limits', () => {
    const { control, choose } = fixture('?flight=arsia&view=pilot');
    const flight = (w: number, h: number, pilot = true) => control.ratio(1, w, h, true, pilot);
    expect(flight(1280, 720)).toBe(1.75);
    expect(flight(1920, 1080)).toBe(1.5);
    expect(flight(2560, 1440)).toBe(1.125);
    expect(flight(3840, 2160)).toBe(1);
    expect(flight(1280, 720, false)).toBe(1.5);
    expect(fitStarshipPixelRatio(1, 1280, 720, 8192, 8192, true, true)).toBe(1.25);
    expect(fitStarshipPixelRatio(1, 1280, 720, 1536, 8192, false, true)).toBe(1.2);
    choose('1');
    expect(flight(1280, 720)).toBe(1);
    choose('2');
    expect(control.ratio(2, 1280, 720, true, true)).toBe(2);
    expect(fixture('?renderScale=0.5').control.ratio(.5, 1280, 720, true, true)).toBe(.5);
  });

  it('offers Auto only in Starship and restores Standard when returning to Earth or Solar', () => {
    const { select, ratio, options } = fixture('?flight=arsia&view=pilot');
    expect(ratio()).toBe(1);
    expect(ratio(true)).toBe(1.5);
    expect(select.value).toBe('auto');
    expect(ratio(true)).toBe(1.5);
    expect(options.size).toBe(1);
    expect(ratio()).toBe(1);
    expect(select.value).toBe('1');
    expect(options.size).toBe(0);
  });

  it('resizes interiors for DPR changes without resetting their camera or the main resolution menu', () => {
    const { interior, ratio, select } = fixture();
    const { resize, setDrawingBufferSize } = interior();
    expect(ratio()).toBe(1);
    expect(resize(0, 600)).toBe(false);
    expect(resize(800, 600)).toBe(true);
    expect(resize(800, 600)).toBe(false);
    expect(setDrawingBufferSize.mock.calls).toEqual([[800, 600, 1.5]]);
    Object.assign(window, { devicePixelRatio: 2 });
    expect(resize(800, 600)).toBe(false);
    expect(setDrawingBufferSize).toHaveBeenLastCalledWith(800, 600, 2.5);
    expect(resize(600, 800)).toBe(true);
    expect(setDrawingBufferSize).toHaveBeenCalledTimes(3);
    expect(select.value).toBe('1');
  });

  it('changes interior density without reframing when Auto and Standard request the same base DPR', () => {
    const { choose, interior, ratio } = fixture();
    ratio(true);
    const { resize, setDrawingBufferSize } = interior();
    expect(resize(800, 600)).toBe(true);
    choose('1');
    expect(resize(800, 600)).toBe(false);
    expect(setDrawingBufferSize.mock.calls).toEqual([[800, 600, 1.5], [800, 600, 1]]);
  });

  it('uses the chosen flight quality when boarding with a custom or manual scale', () => {
    const custom = fixture('?renderScale=0.5&maxPixelRatio=1').interior();
    custom.resize(1200, 800);
    expect(custom.setDrawingBufferSize).toHaveBeenCalledWith(1200, 800, 0.5);
    const { choose, interior, ratio } = fixture();
    ratio(true);
    choose('1');
    const standard = interior();
    standard.resize(1200, 800);
    expect(standard.setDrawingBufferSize).toHaveBeenCalledWith(1200, 800, 1);
    choose('2');
    const enhanced = interior();
    enhanced.resize(1200, 800);
    expect(enhanced.setDrawingBufferSize).toHaveBeenCalledWith(1200, 800, 2);
  });

  it('shows the inspected ship dimensions and releases the hidden main buffer during inspection', () => {
    const { control, dimensions, choose, ratio, select } = fixture();
    const refresh = () => control.inspector.pixelRatio(800, 600);
    control.inspector.show(refresh);
    expect(ratio()).toBe(1);
    expect(select.value).toBe('auto');
    control.report(false);
    expect(dimensions.textContent).toBe('1200 × 900');
    choose('2');
    expect(ratio()).toBe(1);
    control.report(false);
    expect(dimensions.textContent).toBe('1600 × 1200');
    control.inspector.show();
    expect(ratio()).toBe(2);
    expect(select.value).toBe('2');
  });

  it('detects a touchscreen even when the primary pointer is precise', () => {
    expect(fixture('', 5).ratio(true)).toBe(1.25);
  });

  it.each([
    ['?renderScale=1', 1],
    ['?maxPixelRatio=1', 1],
    ['?renderScale=0.5&maxPixelRatio=1', .5],
  ] as const)('preserves a launch override of %s in flight', (search, expected) => {
    const { ratio, select, options } = fixture(search);
    expect(ratio(true)).toBe(expected);
    expect(select.value).toBe(String(expected));
    expect([...options].some(option => option.value === 'auto')).toBe(false);
  });

  it('applies Enhanced once and remembers explicit Standard until Auto is selected again', () => {
    const { choose, ratio, reload } = fixture();
    expect(ratio(true)).toBe(1.5);
    expect(choose('2')).toBe(2);
    expect(choose('1')).toBe(1);
    const next = reload();
    expect(next.ratio(true)).toBe(1);
    expect([...next.options].map(option => option.value)).toContain('auto');
    expect(next.choose('auto')).toBe(1.5);
    expect(reload().ratio(true)).toBe(1.5);
  });

  it.each(['Auto', 'Enhanced'])('retries at Standard after losing the graphics context in %s', mode => {
    const { canvas, ratio, reload, choose } = fixture();
    expect(ratio(true)).toBe(1.5);
    if (mode === 'Enhanced') expect(choose('2')).toBe(2);
    canvas.dispatchEvent(new Event('webglcontextlost'));
    expect(reload().ratio(true)).toBe(1);
  });
});
