export type PilotLookMode = 'idle' | 'pending' | 'locked' | 'unavailable';

/** View offsets in hull coordinates, in radians to the right and up. */
export function createPilotLook(canvas: HTMLCanvasElement, signal: AbortSignal, onMode?: (mode: PilotLookMode) => void) {
  const doc = canvas.ownerDocument;
  const win = doc.defaultView;
  const capture = { signal, capture: true };
  let active = false;
  let mode: PilotLookMode = 'idle';
  let request: AbortController | undefined;
  let yaw = 0, pitch = 0;
  let drag: { id: number; x: number; y: number; width: number; height: number } | undefined;

  function turn(right: number, up: number) {
    const angle = yaw + right;
    yaw = Math.atan2(Math.sin(angle), Math.cos(angle));
    pitch = Math.max(-Math.PI / 2, Math.min(Math.PI / 2, pitch + up));
  }

  function releaseDrag() {
    if (!drag) return;
    const { id } = drag;
    drag = undefined;
    if (canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id);
  }

  function setMode(next: PilotLookMode) {
    if (mode === next) return;
    mode = next;
    onMode?.(mode);
  }

  function release() {
    releaseDrag();
    const ownsLock = (mode === 'pending' || mode === 'locked') && doc.pointerLockElement === canvas;
    setMode('idle');
    if (ownsLock) {
      request?.abort();
      request = undefined;
      doc.exitPointerLock();
    }
  }

  function setView(right: number, up: number) {
    if (!Number.isFinite(right) || !Number.isFinite(up)) return;
    release();
    yaw = pitch = 0;
    turn(right, up);
  }

  function center() {
    setView(0, 0);
  }

  function enabled() {
    return active && !signal.aborted && !doc.hidden && !canvas.closest('[inert]');
  }

  function toggleLock() {
    if (mode === 'pending' || mode === 'locked') return release();
    if (!enabled() || canvas.closest('[data-move-hud]')) return;
    if (doc.pointerLockElement) return setMode('unavailable');
    releaseDrag();
    canvas.focus({ preventScroll: true });
    if (request || !canvas.requestPointerLock || !doc.exitPointerLock) {
      return setMode('unavailable');
    }

    // A pending request cannot be revoked. Keep watching until it settles, even
    // after disposal, so a delayed grant can be returned to the browser.
    const attempt = new AbortController();
    request = attempt;
    function settle(granted: boolean) {
      if (attempt.signal.aborted) return;
      attempt.abort();
      request = undefined;
      if (granted && mode === 'pending' && enabled()) return setMode('locked');
      if (doc.pointerLockElement === canvas) doc.exitPointerLock();
      if (mode === 'pending') setMode('unavailable');
    }
    const failed = () => settle(false);
    setMode('pending');
    try {
      const result = canvas.requestPointerLock();
      // Prefer the specific request's promise. A queued document event can
      // belong to a previous attempt, especially after a quick retry.
      if (result) result.then(() => settle(doc.pointerLockElement === canvas), failed);
      else {
        doc.addEventListener('pointerlockchange', () => {
          if (doc.pointerLockElement === canvas) settle(true);
        }, { signal: attempt.signal });
        doc.addEventListener('pointerlockerror', failed, { signal: attempt.signal });
      }
    } catch { failed(); }
  }

  function accepts(e: MouseEvent | KeyboardEvent) {
    return enabled() && !e.defaultPrevented && !e.ctrlKey && !e.altKey && !e.metaKey && !e.shiftKey;
  }

  function consume(e: Event) {
    e.preventDefault();
    e.stopImmediatePropagation();
  }

  doc.addEventListener('pointerlockchange', () => {
    if (mode === 'locked' && doc.pointerLockElement !== canvas) setMode('idle');
  }, { signal });
  doc.addEventListener('mousemove', e => {
    if (mode !== 'locked' || doc.pointerLockElement !== canvas || !accepts(e)) return;
    if (!Number.isFinite(e.movementX) || !Number.isFinite(e.movementY)) return;
    consume(e);
    const sensitivity = .0025;
    turn(e.movementX * sensitivity, -e.movementY * sensitivity);
  }, capture);

  canvas.addEventListener('pointerdown', e => {
    if (mode === 'locked') return consume(e);
    if (drag || !e.isPrimary || e.button !== 0 || !accepts(e)) return;
    consume(e);
    if (mode !== 'idle') release();
    const { width, height } = canvas.getBoundingClientRect();
    if (!width || !height) return;
    // A pointer can disappear before the browser grants capture.
    try { canvas.setPointerCapture(e.pointerId); } catch { return; }
    if (!canvas.hasPointerCapture(e.pointerId)) return;
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, width, height };
    canvas.focus({ preventScroll: true });
  }, capture);

  canvas.addEventListener('pointermove', e => {
    if (!drag || e.pointerId !== drag.id) return;
    if (!(e.buttons & 1) || !accepts(e)) return releaseDrag();
    consume(e);
    turn((e.clientX - drag.x) * Math.PI / drag.width, (drag.y - e.clientY) * Math.PI / drag.height);
    drag.x = e.clientX;
    drag.y = e.clientY;
  }, capture);

  for (const name of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
    canvas.addEventListener(name, e => {
      if (!drag || e.pointerId !== drag.id) return;
      consume(e);
      releaseDrag();
    }, capture);
  }
  canvas.addEventListener('blur', release, { signal });
  win?.addEventListener('blur', release, { signal });
  doc.addEventListener('visibilitychange', release, { signal });
  signal.addEventListener('abort', center, { once: true });

  canvas.addEventListener('dblclick', e => {
    if (e.button !== 0 || !accepts(e)) return;
    consume(e);
    center();
  }, capture);

  win?.addEventListener('keydown', e => {
    if (!accepts(e) || e.isComposing || (doc.activeElement !== canvas && doc.activeElement !== doc.body)
      || (e.target !== canvas && e.target !== doc.body && e.target !== win)) return;
    const step = Math.PI / 36;
    switch (e.key) {
      case 'ArrowLeft': turn(-step, 0); break;
      case 'ArrowRight': turn(step, 0); break;
      case 'ArrowUp': turn(0, step); break;
      case 'ArrowDown': turn(0, -step); break;
      case 'f': case 'F': center(); break;
      case 'l': case 'L': if (!e.repeat) toggleLock(); break;
      case 'Escape':
        if (mode !== 'pending' && mode !== 'locked') return;
        release();
        break;
      default: return;
    }
    consume(e);
  }, capture);

  return {
    get yaw() { return yaw; },
    get pitch() { return pitch; },
    center,
    toggleLock,
    setView,
    setActive(enabled: boolean, preserveView = false) {
      active = enabled;
      if (!active) {
        if (preserveView) release();
        else center();
      }
    },
  };
}
