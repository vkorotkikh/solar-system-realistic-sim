import type { Vector3 } from 'three';
import { cameraActionForKey, type CameraAction } from '../../app/viewportCameraController';
import type { EarthCameraMode, EarthNavigationOptions } from './earthNavigation';
import type { FreeCamera } from './freeCamera';
import type { GroundCamera, V3 } from './groundCamera';

// 'centre' is also used for ground slant range and flight. A miss belongs to the ordinary solar controls.
export type ZoomAnchor = Vector3 | 'centre';
interface Callbacks {
  mode(): EarthCameraMode;
  anchor(x: number, y: number): ZoomAnchor | null;
  grabPoint?(x: number, y: number): V3 | undefined;
  zoom(steps: number, anchor: ZoomAnchor): void;
  cancelZoom(): void;
  toggleFlight(): void;
  orbitAction(): void;
}
interface Pointer { x: number; y: number; owned: boolean; touch: boolean }

// Match OrbitControls' mouse, trackpad and pinch signs and sensitivity. Convert pinch
// ratios to fractional wheel steps so that a reversal is the inverse of the first gesture.
export function wheelSteps(event: WheelEvent, physicalControlKey: boolean) {
  const pixels = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? 100 : 1;
  return -event.deltaY * pixels * (event.ctrlKey && !physicalControlKey ? 10 : 1) / 100;
}
export function pinchSteps(oldSpan: number, newSpan: number) {
  return oldSpan > 0 && newSpan > 0 ? Math.log(oldSpan / newSpan) / Math.log(0.95) : 0;
}

const directions = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'PageUp', 'PageDown'];
const groundHelp = 'Drag or use arrows to move. Shift and drag or Shift and arrows turn and tilt. Plus and minus zoom. Tab leaves the visualization.';
const flightHelp = 'Drag to look. Arrows fly. Page Up and Page Down change altitude. Shift speeds up. Tab leaves the visualization.';

export function mountGroundControls(
  { canvas, camera, controls }: EarthNavigationOptions,
  ground: GroundCamera,
  free: FreeCamera,
  actions: Callbacks,
) {
  const doc = canvas.ownerDocument;
  const root = doc.getElementById('camera-tools')!;
  const help = doc.getElementById('camera-keyboard-help')!;
  const previousHelp = help.textContent;
  const orbitLegend = root.querySelector('[data-camera-action="orbit-left"]')?.closest('fieldset')?.querySelector('legend');
  const panLegend = root.querySelector('[data-camera-action="pan-left"]')?.closest('fieldset')?.querySelector('legend');
  const hints = Array.from(canvas.parentElement?.querySelectorAll<HTMLElement>('.pointer-hint,.touch-hint') ?? [],
    element => ({ element, original: element.textContent }));
  const buttonLabels = new Map(Array.from(root.querySelectorAll<HTMLButtonElement>('[data-camera-action]'), b => [b, b.textContent]));
  const field = doc.createElement('fieldset');
  const legend = doc.createElement('legend');
  legend.textContent = 'Earth';
  const grid = doc.createElement('div');
  grid.className = 'camera-tool-grid';
  const status = doc.createElement('p');
  status.className = 'control-help';
  status.setAttribute('role', 'status');
  field.append(legend, grid, status);
  function button(text: string, action: () => void) {
    const button = doc.createElement('button');
    button.className = 'button button--secondary';
    button.type = 'button';
    button.textContent = text;
    button.addEventListener('click', action);
    grid.append(button);
    return button;
  }
  const toggle = button('Free flight', actions.toggleFlight);
  toggle.id = 'earth-free-flight';
  let accelerated = false;
  const faster = button('Fly faster', () => {
    accelerated = !accelerated;
    faster.setAttribute('aria-pressed', String(accelerated));
  });
  faster.style.gridColumn = '1 / -1';
  const ascend = button('Fly up', () => free.move(0, 0, 1, 0.2, accelerated));
  const descend = button('Fly down', () => free.move(0, 0, -1, 0.2, accelerated));

  const life = new AbortController();
  const capture = { capture: true, signal: life.signal };
  const pointers = new Map<number, Pointer>();
  let drag: 'ground' | 'turn' | 'look' | 'zoom' | undefined;
  let anchor: ZoomAnchor | null = null;
  let previousMode: EarthCameraMode = 'orbit';
  const keys = new Set<string>();
  let fast = false, ctrl = false;

  function cancel() {
    keys.clear();
    ctrl = fast = false;
    for (const [id, pointer] of pointers) {
      if (pointer.owned && canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id);
    }
    pointers.clear();
    ground.held = drag = undefined;
    anchor = null;
    actions.cancelZoom();
  }
  const consume = (e: Event) => { e.preventDefault(); e.stopImmediatePropagation(); };
  const blocked = () => doc.hidden || !!canvas.closest('[inert]');
  function ndc(x: number, y: number): [number, number] {
    const r = canvas.getBoundingClientRect();
    return [(x - r.left) / r.width * 2 - 1, 1 - (y - r.top) / r.height * 2];
  }
  function lens(): [number, number] {
    return [Math.tan(camera.fov * Math.PI / 360) / camera.zoom, camera.aspect];
  }
  function zoomAt(steps: number, x = 0, y = 0) {
    if (blocked() || !controls.enableZoom) return false;
    const at = actions.anchor(x, y);
    if (!at) return false;
    actions.zoom(steps, at);
    return true;
  }

  canvas.addEventListener('wheel', event => {
    if (zoomAt(wheelSteps(event, ctrl), ...ndc(event.clientX, event.clientY))) consume(event);
  }, { ...capture, passive: false });
  canvas.addEventListener('contextmenu', event => {
    if (actions.mode() !== 'orbit') event.preventDefault();
  }, capture);
  canvas.addEventListener('pointerdown', event => {
    if (blocked()) return;
    const mode = actions.mode();
    const touch = event.pointerType === 'touch';
    const x = event.clientX, y = event.clientY;
    if (mode === 'orbit' && !touch && event.button !== 1) {
      actions.orbitAction();
      return;
    }
    const first = pointers.values().next().value;
    if (first && (!touch || !first.touch || pointers.size !== 1)) return;
    if (first) {
      anchor = actions.anchor(...ndc((x + first.x) / 2, (y + first.y) / 2));
      if (!anchor) return;
      drag = 'zoom';
    } else if (event.button === 1) {
      anchor = actions.anchor(...ndc(x, y));
      if (!anchor) return;
      drag = 'zoom';
    } else if (mode === 'orbit') {
      // Leave single-finger orbital motion with Three. A second touch over Earth
      // takes the pinch, while Three still receives its first finger's pointerup.
      actions.orbitAction();
      pointers.set(event.pointerId, { x, y, owned: false, touch });
      return;
    } else if (mode === 'free') drag = 'look';
    else if (event.button === 2 || event.shiftKey) drag = 'turn';
    else if (actions.grabPoint) {
      const point = actions.grabPoint(...ndc(x, y));
      if (point) ground.grabPoint(point);
      drag = point ? 'ground' : undefined;
    } else drag = ground.grab(...ndc(x, y), ...lens()) ? 'ground' : undefined;
    consume(event);
    canvas.focus({ preventScroll: true });
    pointers.set(event.pointerId, { x, y, owned: true, touch });
    canvas.setPointerCapture(event.pointerId);
  }, capture);

  canvas.addEventListener('pointermove', event => {
    const p = pointers.get(event.pointerId);
    if (!p) return;
    const x = event.clientX, y = event.clientY, dx = x - p.x, dy = y - p.y;
    if (drag === 'zoom' && anchor) {
      if (p.touch) {
        const other = [...pointers.values()].find(point => point !== p);
        if (other) actions.zoom(pinchSteps(Math.hypot(p.x - other.x, p.y - other.y), Math.hypot(x - other.x, y - other.y)), anchor);
      } else actions.zoom(-dy / 100, anchor);
      consume(event);
    } else if (p.owned) {
      if (drag === 'look') free.look(dx, dy);
      if (drag === 'turn') ground.turn(dx, dy);
      if (drag === 'ground') ground.dragTo(...ndc(x, y), ...lens());
      consume(event);
    }
    p.x = x;
    p.y = y;
  }, capture);
  function endPointer(event: PointerEvent) {
    const p = pointers.get(event.pointerId);
    if (!p) return;
    pointers.delete(event.pointerId);
    if (p.owned && canvas.hasPointerCapture(event.pointerId)) canvas.releasePointerCapture(event.pointerId);
    if (event.type === 'pointercancel') cancel();
    if (pointers.size === 0) {
      ground.held = drag = undefined;
      anchor = null;
    }
  }
  for (const name of ['pointercancel', 'pointerup', 'lostpointercapture'] as const) {
    canvas.addEventListener(name, endPointer, capture);
  }

  function action(name: CameraAction) {
    if (name === 'zoom-in' || name === 'zoom-out') return zoomAt(name === 'zoom-in' ? 1 : -1);
    const mode = actions.mode();
    if (mode === 'orbit') { actions.orbitAction(); return false; }
    const x = name.endsWith('left') ? -1 : name.endsWith('right') ? 1 : 0;
    const y = name.endsWith('up') ? -1 : name.endsWith('down') ? 1 : 0;
    const pan = name.startsWith('pan-');
    if (mode === 'free') {
      if (pan) free.move(-y, x, 0, 0.2, accelerated);
      else free.look(x * 40, y * 40);
    } else if (pan) ground.turn(x * 40, y * 40);
    else if (ground.grab(0, 0, ...lens())) ground.dragTo(-0.1 * x, 0.1 * y, ...lens());
    return true;
  }
  root.addEventListener('click', event => {
    const button = (event.target as Element).closest<HTMLButtonElement>('button[data-camera-action]');
    if (button && !button.disabled && !blocked() && action(button.dataset.cameraAction as CameraAction)) consume(event);
  }, capture);
  doc.addEventListener('keydown', event => { if (event.key === 'Control') ctrl = true; }, capture);
  doc.addEventListener('keyup', event => {
    if (event.key === 'Control') ctrl = false;
    fast = event.shiftKey;
    keys.delete(event.key);
  }, capture);
  canvas.addEventListener('keydown', event => {
    if (blocked() || doc.activeElement !== canvas || event.target !== canvas || event.defaultPrevented ||
        event.isComposing || event.ctrlKey || event.metaKey || event.altKey) return;
    if (actions.mode() === 'free') {
      fast = event.shiftKey;
      if (directions.includes(event.key)) {
        consume(event);
        keys.add(event.key);
        return;
      }
    }
    const name = cameraActionForKey(event);
    if (name && action(name)) consume(event);
  }, capture);
  canvas.addEventListener('blur', cancel, capture);
  doc.addEventListener('visibilitychange', cancel, capture);
  doc.defaultView?.addEventListener('blur', cancel, { signal: life.signal });

  return {
    cancel,
    move(seconds: number) {
      if (blocked()) { cancel(); return; }
      if (actions.mode() !== 'free' || !keys.size || doc.activeElement !== canvas) return;
      const axis = (a: string, b: string) => Number(keys.has(a)) - Number(keys.has(b));
      free.move(axis('ArrowUp', 'ArrowDown'), axis('ArrowRight', 'ArrowLeft'), axis('PageUp', 'PageDown'),
        Math.min(0.1, Math.max(0, seconds)), fast || accelerated);
    },
    display(showFlight: boolean, message: string) {
      if (showFlight && !field.parentNode) root.insertBefore(field, root.querySelector('fieldset'));
      if (!showFlight && field.parentNode) field.remove();
      const mode = actions.mode();
      const flying = mode === 'free';
      const pressed = String(flying);
      if (toggle.getAttribute('aria-pressed') !== pressed) {
        toggle.setAttribute('aria-pressed', pressed);
        toggle.style.gridColumn = '1 / -1';
        ascend.hidden = descend.hidden = faster.hidden = !flying;
        accelerated = false;
        faster.setAttribute('aria-pressed', 'false');
      }
      if (message !== status.textContent) status.textContent = message;
      for (const { element, original } of hints) {
        const line = message || (mode === 'orbit' ? original : flying ? 'Drag to look · Arrows to fly · Page Up or Page Down for altitude'
          : 'Drag to move · Shift and drag to turn and tilt · Zoom out to orbit');
        if (element.textContent !== line) element.textContent = line;
      }
      if (mode === previousMode) return;
      previousMode = mode;
      if (orbitLegend) orbitLegend.textContent = mode === 'orbit' ? 'Orbit' : flying ? 'Look' : 'Move';
      if (panLegend) panLegend.textContent = mode === 'orbit' ? 'Pan' : flying ? 'Fly' : 'Turn and tilt';
      help.textContent = mode === 'orbit' ? previousHelp : flying ? flightHelp : groundHelp;
      for (const [button, label] of buttonLabels) {
        const [verb, direction] = button.dataset.cameraAction!.split('-');
        if (mode === 'orbit' || verb === 'zoom') button.textContent = label;
        else if (verb === 'orbit') button.textContent = (flying ? 'Look ' : 'Move ') + direction;
        else if (flying) button.textContent = 'Fly ' + (direction === 'up' ? 'forward' : direction === 'down' ? 'back' : direction);
        else button.textContent = (direction === 'left' || direction === 'right' ? 'Turn ' : 'Tilt ') + direction;
      }
    },
    dispose() {
      cancel();
      life.abort();
      if (previousMode !== 'orbit') help.textContent = previousHelp;
      for (const { element, original } of hints) if (element.textContent !== original) element.textContent = original;
      for (const [button, label] of buttonLabels) if (button.textContent !== label) button.textContent = label;
      field.remove();
    },
  };
}
