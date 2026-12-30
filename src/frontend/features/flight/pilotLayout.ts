type Point = { x: number; y: number };
type Widget = HTMLElement | SVGGraphicsElement;
const key = 'starship.pilot.layout.v1';
const instruments = ['holo', 'shortcuts', 'scope', 'advisory', 'telemetry', 'longitude', 'power', 'tank', 'legend'];

// Store a fraction of the available travel, so a large screen cannot leave a
// readout out of reach when the drawer opens or a phone rotates.
function readPositions() {
  const result = new Map<string, Point>();
  try {
    const data = JSON.parse(localStorage.getItem(key) ?? '{}');
    for (const id of instruments) {
      // Migrate separately placed instruments once. Prefer the altitude
      // position because the combined readout replaces it on the right.
      const point = id === 'telemetry' ? data?.telemetry ?? data?.right ?? data?.left : data?.[id];
      if ([point?.x, point?.y].every(n => Number.isFinite(n) && n >= 0 && n <= 1)) {
        result.set(id, { x: point.x, y: point.y });
      }
    }
  } catch { /* Storage may be blocked or contain an obsolete layout. */ }
  return result;
}

export function createPilotLayout(canvas: HTMLCanvasElement, signal: AbortSignal, panel: (open: boolean) => void) {
  const shell = canvas.parentElement!;
  const hud = shell.querySelector<SVGSVGElement>('#pilot-hud')!;
  const toolbar = shell.querySelector<HTMLElement>('.viewport-toolbar')!;
  const toggle = document.getElementById('pilot-arrange')!;
  const reset = document.getElementById('pilot-reset')!;
  const done = document.getElementById('pilot-done')!;
  const positions = readPositions();
  const widgets = new Map(instruments.map(id => [id, shell.querySelector<Widget>('#pilot-' + id)!]));
  const throttleButtons = widgets.get('power')!.querySelectorAll('button');
  const direction = new Map([['ArrowLeft', [-1, 0]], ['ArrowRight', [1, 0]], ['ArrowUp', [0, -1]], ['ArrowDown', [0, 1]]]);
  let active = false, editing = false;
  let drag: { id: string; pointer: number; x: number; y: number; previous?: Point } | undefined;
  let suppressClick = false;

  function save() {
    try { localStorage.setItem(key, JSON.stringify(Object.fromEntries(positions))); } catch { /* Session only. */ }
  }

  function move(id: string, to?: Point) {
    const node = widgets.get(id)!;
    const saved = positions.get(id);
    if (!to && !saved) return;
    const box = node.getBoundingClientRect();
    if (!box.width || !box.height) return;
    const area = canvas.getBoundingClientRect();
    const left = area.left + 6, top = Math.max(area.top, toolbar.getBoundingClientRect().bottom) + 6;
    const dx = Math.max(0, area.right - left - box.width - 6);
    const dy = Math.max(0, area.bottom - top - box.height - 6);
    const fraction = (v: number, span: number) => span > 0 ? Math.min(1, Math.max(0, v / span)) : .5;
    const point = to ? { x: fraction(to.x - left, dx), y: fraction(to.y - top, dy) } : saved!;
    if (to) positions.set(id, point);
    // Independent CSS translate composes with the SVG's live instrument transform.
    const [x, y = 0] = node.style.translate.split(' ').map(parseFloat);
    const tx = (x || 0) + left + dx * point.x - box.left;
    const ty = y + top + dy * point.y - box.top;
    node.style.translate = Math.round(tx) + 'px ' + Math.round(ty) + 'px';
  }

  function restore() {
    if (active && !drag) for (const id of positions.keys()) move(id);
  }
  const resize = new ResizeObserver(restore);
  resize.observe(canvas);
  resize.observe(toolbar);
  for (const node of widgets.values()) resize.observe(node);

  function handles(shift = false) {
    shell.toggleAttribute('data-move-hud', active && (editing || shift || !!drag));
  }
  function finish(cancel = false) {
    if (!drag) return;
    const { id, pointer, previous } = drag;
    const node = widgets.get(id)!;
    drag = undefined;
    if (node.hasPointerCapture(pointer)) node.releasePointerCapture(pointer);
    node.removeAttribute('data-moving');
    if (cancel) {
      if (previous) positions.set(id, previous);
      else { positions.delete(id); node.style.translate = ''; }
    } else save();
    handles();
    restore();
  }
  function edit(next: boolean) {
    editing = next;
    hud.setAttribute('aria-hidden', String(!next));
    toggle.setAttribute('aria-pressed', String(next));
    done.hidden = !next;
    for (const button of throttleButtons) button.inert = next;
    for (const [id, node] of widgets) {
      if (id === 'scope') continue;
      if (next) node.setAttribute('tabindex', '0');
      else node.removeAttribute('tabindex');
    }
    handles();
  }
  function leave() {
    edit(false);
    canvas.focus({ preventScroll: true });
  }
  toggle.addEventListener('click', () => {
    if (!active) return;
    if (editing) return leave();
    panel(false);
    edit(true);
    widgets.get('holo')!.focus({ preventScroll: true });
  }, { signal });
  done.addEventListener('click', leave, { signal });
  reset.addEventListener('click', () => {
    if (!active) return;
    finish(true);
    positions.clear();
    save();
    for (const node of widgets.values()) node.style.translate = '';
    panel(false);
    leave();
  }, { signal });

  for (const [id, node] of widgets) {
    node.setAttribute('data-widget', id);
    node.addEventListener('keydown', event => {
      const e = event as KeyboardEvent;
      const delta = direction.get(e.key);
      if (!editing || !delta) return;
      e.preventDefault();
      e.stopPropagation();
      const box = node.getBoundingClientRect();
      const step = e.shiftKey ? 1 : 10;
      move(id, { x: box.left + step * delta[0], y: box.top + step * delta[1] });
      save();
    }, { signal });
    node.addEventListener('pointerdown', event => {
      const e = event as PointerEvent;
      suppressClick = false;
      if (!active || drag || !e.isPrimary || e.button !== 0 || !(editing || e.shiftKey)) return;
      e.preventDefault();
      e.stopPropagation();
      const box = node.getBoundingClientRect();
      drag = { id, x: e.clientX - box.left, y: e.clientY - box.top, pointer: e.pointerId, previous: positions.get(id) };
      suppressClick = true;
      node.setPointerCapture(e.pointerId);
      node.setAttribute('data-moving', '');
    }, { signal });
  }
  shell.addEventListener('click', e => {
    if ((e.target as Element).closest('[data-widget]') && (editing || e.shiftKey || (suppressClick && e.detail))) {
      e.preventDefault();
      e.stopPropagation();
    }
    suppressClick = false;
  }, { capture: true, signal });
  shell.addEventListener('pointermove', e => {
    if (drag?.pointer !== e.pointerId) return;
    move(drag.id, { x: e.clientX - drag.x, y: e.clientY - drag.y });
  }, { signal });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
    shell.addEventListener(type, e => {
      if (drag?.pointer === e.pointerId) {
        finish(type !== 'pointerup');
        handles(e.shiftKey);
      }
    }, { signal });
  }
  window.addEventListener('keydown', e => {
    if (!active) return;
    if (e.key === 'Shift') handles(true);
    if (e.key === 'Escape' && (drag || editing)) {
      e.preventDefault();
      finish(true);
      leave();
    }
  }, { signal });
  window.addEventListener('keyup', e => { if (e.key === 'Shift') handles(); }, { signal });
  window.addEventListener('blur', () => { finish(true); handles(); }, { signal });
  signal.addEventListener('abort', () => { resize.disconnect(); finish(true); edit(false); }, { once: true });
  return {
    get moving() { return editing || !!drag; },
    setActive(next: boolean) {
      if (active === next) return;
      active = next;
      if (!next) { finish(true); edit(false); }
      else requestAnimationFrame(restore);
    },
  };
}
