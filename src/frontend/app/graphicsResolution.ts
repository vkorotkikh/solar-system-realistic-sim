import type { RuntimeUiConfig } from './runtimeConfig';

const key = 'solar-system.graphics-resolution';

export function savedRenderScale(read = () => window.localStorage.getItem(key)): 1 | 2 {
  try { return read() === 'enhanced' ? 2 : 1; }
  catch { return 1; }
}

function saveRenderScale(scale: number) {
  try {
    if (scale === 2) window.localStorage.setItem(key, 'enhanced');
    else window.localStorage.removeItem(key);
  } catch { /* A blocked preference store still permits live resolution changes. */ }
}

// Bound supersampling to an 8K frame's worth of pixels, including display DPR.
// Use one ratio for both dimensions so the camera and picking remain aligned.
export function fitPixelRatio(requested: number, w: number, h: number, maxWidth: number, maxHeight: number) {
  // On an unusually large desktop, do not shrink a working Standard buffer.
  const areaLimit = Math.max(requested / 2, Math.sqrt((7680 * 4320) / (w * h)));
  return Math.min(requested, maxWidth / w, maxHeight / h, areaLimit);
}

export function bindGraphicsResolution(
  select: HTMLSelectElement, dimensions: HTMLElement, config: RuntimeUiConfig,
  gl: WebGLRenderingContext, resize: () => void, signal: AbortSignal,
) {
  const viewport = gl.getParameter(gl.MAX_VIEWPORT_DIMS) as Int32Array;
  const limit = Math.min(gl.getParameter(gl.MAX_RENDERBUFFER_SIZE), gl.getParameter(gl.MAX_TEXTURE_SIZE));
  const maxWidth = Math.min(limit, viewport[0]!);
  const maxHeight = Math.min(limit, viewport[1]!);

  // Preserve diagnostic launch scales without making them new user preferences.
  if (config.renderScale !== 1 && config.renderScale !== 2) {
    const custom = new Option(`Custom (${config.renderScale}×)`, String(config.renderScale));
    custom.disabled = true;
    select.add(custom);
  }
  select.value = String(config.renderScale);
  select.addEventListener('change', () => {
    if (select.value !== '1' && select.value !== '2') return;
    select.querySelector('option:disabled')?.remove();
    config.renderScale = Number(select.value);
    resize();
    if (!signal.aborted) saveRenderScale(config.renderScale);
  }, { signal });
  // Recovery disposes the app on context loss. Clear the saved boost before
  // that handler runs so Retry can start at Standard after a failed allocation.
  gl.canvas.addEventListener('webglcontextlost', () => {
    if (config.renderScale === 2) saveRenderScale(1);
  }, { signal, capture: true });
  select.disabled = false;

  return {
    ratio(requested: number, w: number, h: number) {
      if (config.renderScale !== 2) return requested;
      return fitPixelRatio(requested, w, h, maxWidth, maxHeight);
    },
    report(limited: boolean) {
      const text = `${gl.drawingBufferWidth} × ${gl.drawingBufferHeight}${limited ? ' · Limited' : ''}`;
      if (dimensions.textContent !== text) dimensions.textContent = text;
    },
  };
}
