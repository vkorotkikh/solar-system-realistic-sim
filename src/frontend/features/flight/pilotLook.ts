/** View offsets in hull coordinates, in radians to the right and up. */
export function createPilotLook(canvas: HTMLCanvasElement, signal: AbortSignal) {
  const doc = canvas.ownerDocument;
  const win = doc.defaultView;
  const capture = { signal, capture: true };
  let active = false;
  let yaw = 0, pitch = 0;
  let drag: { id: number; x: number; y: number; width: number; height: number } | undefined;

  function turn(right: number, up: number) {
    const angle = yaw + right;
    yaw = Math.atan2(Math.sin(angle), Math.cos(angle));
    pitch = Math.max(-Math.PI / 2, Math.min(Math.PI / 2, pitch + up));
  }

  function release() {
    if (!drag) return;
    const { id } = drag;
    drag = undefined;
    if (canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id);
  }

  function center() {
    release();
    yaw = pitch = 0;
  }

  function accepts(e: MouseEvent | KeyboardEvent) {
    return active && !e.defaultPrevented && !e.ctrlKey && !e.altKey && !e.metaKey && !e.shiftKey
      && !doc.hidden && !canvas.closest('[inert]');
  }

  function consume(e: Event) {
    e.preventDefault();
    e.stopImmediatePropagation();
  }

  canvas.addEventListener('pointerdown', e => {
    if (drag || !e.isPrimary || e.button !== 0 || !accepts(e)) return;
    consume(e);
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
    if (!(e.buttons & 1) || !accepts(e)) return release();
    consume(e);
    turn((e.clientX - drag.x) * Math.PI / drag.width, (drag.y - e.clientY) * Math.PI / drag.height);
    drag.x = e.clientX;
    drag.y = e.clientY;
  }, capture);

  for (const name of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
    canvas.addEventListener(name, e => {
      if (!drag || e.pointerId !== drag.id) return;
      consume(e);
      release();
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
      default: return;
    }
    consume(e);
  }, capture);

  return {
    get yaw() { return yaw; },
    get pitch() { return pitch; },
    center,
    setActive(enabled: boolean) {
      active = enabled;
      if (!active) center();
    },
  };
}
