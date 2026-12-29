import type { WebGLRenderer } from 'three';
import { renderPixelRatio, type RuntimeUiConfig } from './runtimeConfig';

const key = 'solar-system.graphics-resolution';

function readPreference(read = () => window.localStorage.getItem(key)) {
  try { return read(); }
  catch { return null; }
}

export function savedRenderScale(read?: () => string | null): 1 | 2 {
  return readPreference(read) === 'enhanced' ? 2 : 1;
}

function savePreference(store: 'localStorage' | 'sessionStorage', preference: 'standard' | 'enhanced' | null) {
  try {
    if (preference) window[store].setItem(key, preference);
    else window[store].removeItem(key);
  } catch { /* A blocked preference store still permits live resolution changes. */ }
}

// Match runtimeConfig's URL precedence, including a blank value that masks the environment.
export function hasResolutionOverride(
  search = window.location.search, env: Record<string, string | undefined> = import.meta.env,
) {
  const params = new URLSearchParams(search);
  return !!((params.get('renderScale') ?? env.VITE_RENDER_SCALE)?.trim() ||
    (params.get('maxPixelRatio') ?? env.VITE_MAX_PIXEL_RATIO)?.trim());
}

export function isGraphicsConstrained(
  device: { deviceMemory?: number; hardwareConcurrency?: number; maxTouchPoints?: number } = navigator,
  coarsePointer = !!window.matchMedia?.('(any-pointer: coarse)').matches,
) {
  const { deviceMemory = 0, hardwareConcurrency = 0, maxTouchPoints = 0 } = device;
  return coarsePointer || maxTouchPoints > 0 || (deviceMemory > 0 && deviceMemory <= 4) ||
    (hardwareConcurrency > 0 && hardwareConcurrency <= 4);
}

// Give the pilot camera extra samples for distant silhouettes and planet limbs.
// Other Starship views keep the 1440p budget. Small devices stay at 1080p.
// Never lower the native Standard buffer just to meet an Auto budget.
export function fitStarshipPixelRatio(
  requested: number, w: number, h: number, maxWidth: number, maxHeight: number, constrained: boolean,
  pilot = false,
) {
  const pixels = constrained ? 1920 * 1080 : pilot ? 2880 * 1620 : 2560 * 1440;
  const boost = constrained ? 1.25 : pilot ? 1.75 : 1.5;
  const target = Math.min(requested * boost, constrained ? 2 : 2.5);
  const ratio = Math.max(requested, Math.min(target, Math.sqrt(pixels / (w * h))));
  return Math.min(ratio, maxWidth / w, maxHeight / h);
}

// Bound supersampling to an 8K frame's worth of pixels, including display DPR.
// Use one ratio for both dimensions so the camera and picking remain aligned.
export function fitPixelRatio(requested: number, w: number, h: number, maxWidth: number, maxHeight: number) {
  // On an unusually large desktop, do not shrink a working Standard buffer.
  const areaLimit = Math.max(requested / 2, Math.sqrt((7680 * 4320) / (w * h)));
  return Math.min(requested, maxWidth / w, maxHeight / h, areaLimit);
}

function bufferLimits(gl: WebGLRenderingContext) {
  const viewport = gl.getParameter(gl.MAX_VIEWPORT_DIMS) as Int32Array;
  const limit = Math.min(gl.getParameter(gl.MAX_RENDERBUFFER_SIZE), gl.getParameter(gl.MAX_TEXTURE_SIZE));
  return { maxWidth: Math.min(limit, viewport[0]!), maxHeight: Math.min(limit, viewport[1]!) };
}

/** Bind a separate renderer on boarding. Its resize reports changes to the camera's CSS viewport. */
export type InteriorResize = (
  renderer: Pick<WebGLRenderer, 'getContext' | 'setDrawingBufferSize'>,
) => (width: number, height: number) => boolean;

export interface InspectorResolution {
  /** The inspector covers the main canvas while a ship is open. */
  show(update?: () => void): void;
  pixelRatio(width: number, height: number): number;
}

export function bindGraphicsResolution(
  select: HTMLSelectElement, dimensions: HTMLElement, config: RuntimeUiConfig,
  gl: WebGLRenderingContext, resize: () => void, signal: AbortSignal,
) {
  const limits = bufferLimits(gl);
  const constrained = isGraphicsConstrained();
  const allowAuto = !hasResolutionOverride();
  let automatic = allowAuto && config.renderScale === 1 && readPreference() !== 'standard' &&
    readPreference(() => window.sessionStorage.getItem(key)) !== 'standard';
  let autoOption: HTMLOptionElement | undefined;

  function showAuto(starship: boolean) {
    if (!allowAuto || starship === !!autoOption) return;
    if (starship) {
      autoOption = new Option('Auto', 'auto');
      select.add(autoOption);
    } else {
      autoOption?.remove();
      autoOption = undefined;
    }
    select.value = automatic && starship ? 'auto' : String(config.renderScale);
  }

  // Preserve diagnostic launch scales without making them new user preferences.
  if (config.renderScale !== 1 && config.renderScale !== 2) {
    const custom = new Option(`Custom (${config.renderScale}×)`, String(config.renderScale));
    custom.disabled = true;
    select.add(custom);
  }
  select.value = String(config.renderScale);
  select.addEventListener('change', () => {
    const value = select.value;
    if (value !== '1' && value !== '2' && !(autoOption && value === 'auto')) return;
    select.querySelector('option:disabled')?.remove();
    automatic = value === 'auto';
    config.renderScale = value === '2' ? 2 : 1;
    resize();
    if (signal.aborted) return;
    savePreference('localStorage', automatic ? null : value === '2' ? 'enhanced' : 'standard');
    if (automatic) savePreference('sessionStorage', null);
  }, { signal });
  // Retry reloads this tab. Suppress automatic detail here after context loss
  // without changing the default in other tabs.
  gl.canvas.addEventListener('webglcontextlost', () => {
    if (config.renderScale === 2) savePreference('localStorage', null);
    if (config.renderScale === 2 || (automatic && autoOption)) savePreference('sessionStorage', 'standard');
  }, { signal, capture: true });
  select.disabled = false;

  function fit(requested: number, w: number, h: number, starship: boolean, { maxWidth, maxHeight }: typeof limits, pilot = false) {
    if (config.renderScale === 2) return fitPixelRatio(requested, w, h, maxWidth, maxHeight);
    if (starship && automatic) return fitStarshipPixelRatio(requested, w, h, maxWidth, maxHeight, constrained, pilot);
    return starship ? Math.min(requested, maxWidth / w, maxHeight / h) : requested;
  }

  const resizeInterior: InteriorResize = renderer => {
    const interior = bufferLimits(renderer.getContext());
    let width = 0, height = 0, density = 0;
    return (w, h) => {
      if (!w || !h) return false;
      const changed = w !== width || h !== height;
      const ratio = fit(renderPixelRatio(config, window.devicePixelRatio), w, h, true, interior);
      if (!changed && ratio === density) return false;
      renderer.setDrawingBufferSize(w, h, ratio);
      width = w;
      height = h;
      density = ratio;
      return changed;
    };
  };

  function report(width: number, height: number, limited: boolean) {
    const text = `${width} × ${height}${limited ? ' · Limited' : ''}`;
    if (dimensions.textContent !== text) dimensions.textContent = text;
  }

  let updateInspector: (() => void) | undefined;
  const inspector: InspectorResolution = {
    show(update) {
      updateInspector = update;
      resize();
    },
    pixelRatio(w, h) {
      const requested = renderPixelRatio(config, window.devicePixelRatio);
      const ratio = fit(requested, w, h, true, limits);
      report(Math.floor(w * ratio), Math.floor(h * ratio), ratio < requested);
      return ratio;
    },
  };

  return {
    resizeInterior, inspector,
    ratio(requested: number, w: number, h: number, starship = false, pilot = false) {
      showAuto(starship || !!updateInspector);
      if (updateInspector) return Math.min(1, requested);
      return fit(requested, w, h, starship, limits, pilot);
    },
    report(limited: boolean) {
      if (updateInspector) updateInspector();
      else report(gl.drawingBufferWidth, gl.drawingBufferHeight, limited);
    },
  };
}
