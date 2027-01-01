import { expect, it, vi } from 'vitest';
import { createPilotLook } from './pilotLook';

function rig() {
  const controller = new AbortController();
  const doc = Object.assign(new EventTarget(), {
    defaultView: new EventTarget(), body: new EventTarget(), hidden: false, activeElement: null as EventTarget | null,
  });
  const captured = new Set<number>();
  const canvas = Object.assign(new EventTarget(), {
    ownerDocument: doc, inert: false,
    closest() { return this.inert ? this : null; },
    focus() { doc.activeElement = canvas; },
    getBoundingClientRect: () => ({ width: 800, height: 400 }),
    setPointerCapture(id: number) { captured.add(id); },
    hasPointerCapture: (id: number) => captured.has(id),
    releasePointerCapture: (id: number) => captured.delete(id),
  });
  const look = createPilotLook(canvas as unknown as HTMLCanvasElement, controller.signal);
  function send(type: string, data: object = {}, target: EventTarget = canvas) {
    return !target.dispatchEvent(Object.assign(new Event(type, { cancelable: true }), data));
  }
  const down = (data: PointerEventInit = {}) => send('pointerdown', {
    pointerId: 1, isPrimary: true, button: 0, buttons: 1, clientX: 0, clientY: 200, ...data,
  });
  const move = (clientX: number, clientY: number, pointerId = 1) =>
    send('pointermove', { pointerId, clientX, clientY, buttons: 1 });
  const key = (key: string, data: KeyboardEventInit = {}) => send('keydown', { key, ...data }, doc.defaultView);
  return { look, canvas, doc, captured, controller, send, down, move, key };
}

it('leaves other views, Shift drags and secondary pointers alone', () => {
  const { look, canvas, doc, down, move } = rig();
  expect(down()).toBe(false);
  look.setActive(true);
  for (const guard of [{ shiftKey: true }, { ctrlKey: true }, { button: 2 }, { isPrimary: false }]) {
    expect(down(guard)).toBe(false);
  }
  canvas.inert = true;
  expect(down()).toBe(false);
  canvas.inert = false;
  doc.hidden = true;
  expect(down()).toBe(false);
  doc.hidden = false;
  move(200, 100);
  expect(doc.activeElement).toBeNull();
  expect([look.yaw, look.pitch]).toEqual([0, 0]);
});

it('looks right and up on a primary touch drag, retaining the view on release', () => {
  const { look, canvas, doc, captured, send, down, move } = rig();
  const orbit = vi.fn();
  canvas.addEventListener('pointerdown', orbit);
  look.setActive(true);
  expect(down({ pointerType: 'touch' })).toBe(true);
  expect(orbit).not.toHaveBeenCalled();
  expect(doc.activeElement).toBe(canvas);
  expect(captured.has(1)).toBe(true);
  move(100, 100);
  look.setActive(true);
  move(600, 300, 2);
  expect(look.yaw).toBeCloseTo(Math.PI / 8);
  move(400, 100);
  send('pointerup', { pointerId: 1 });
  move(700, 350);
  expect(captured.size).toBe(0);
  expect(look.yaw).toBeCloseTo(Math.PI / 2);
  expect(look.pitch).toBeCloseTo(Math.PI / 4);
  down();
  move(400, -400);
  expect(Math.abs(look.yaw)).toBeCloseTo(Math.PI);
  expect(look.pitch).toBeCloseTo(Math.PI / 2);
  move(600, 800);
  expect(look.yaw).toBeCloseTo(-3 * Math.PI / 4);
  expect(look.pitch).toBeCloseTo(-Math.PI / 2);
});

it.each(['zero width', 'capture error', 'capture refused'])('recovers after %s on pointer down', failure => {
  const { look, canvas, down, move } = rig();
  look.setActive(true);
  if (failure === 'zero width') vi.spyOn(canvas, 'getBoundingClientRect').mockReturnValueOnce({ width: 0, height: 400 });
  else vi.spyOn(canvas, 'setPointerCapture').mockImplementationOnce(() => {
    if (failure === 'capture error') throw new Error('Pointer gone');
  });
  down();
  move(400, 100);
  expect([look.yaw, look.pitch]).toEqual([0, 0]);
  down();
  move(400, 100);
  expect(look.yaw).toBeCloseTo(Math.PI / 2);
});

it.each(['pointercancel', 'lostpointercapture', 'blur', 'visibilitychange', 'button release'])(
  'ends a drag on %s without discarding the viewing angle', type => {
    const { look, doc, captured, send, down, move } = rig();
    look.setActive(true);
    down();
    move(200, 300);
    if (type === 'blur') doc.defaultView.dispatchEvent(new Event(type));
    else if (type === 'button release') send('pointermove', { pointerId: 1, buttons: 0 });
    else if (type === 'visibilitychange') {
      doc.hidden = true;
      doc.dispatchEvent(new Event(type));
      doc.hidden = false;
    } else send(type, { pointerId: 1 });
    move(600, 100);
    expect(captured.size).toBe(0);
    expect(look.yaw).toBeCloseTo(Math.PI / 4);
    expect(look.pitch).toBeCloseTo(-Math.PI / 4);
  },
);

it('looks with plain arrows on the page and leaves focused controls alone', () => {
  const { look, doc, key } = rig();
  doc.activeElement = doc.body;
  expect(key('ArrowLeft')).toBe(false);
  look.setActive(true);
  expect(key('ArrowLeft', { shiftKey: true })).toBe(false);
  expect(key('ArrowLeft')).toBe(true);
  key('ArrowLeft', { repeat: true });
  key('ArrowDown');
  expect(look.yaw).toBeCloseTo(-Math.PI / 18);
  expect(look.pitch).toBeCloseTo(-Math.PI / 36);
  doc.activeElement = new EventTarget();
  expect(key('ArrowUp')).toBe(false);
  expect(key('f')).toBe(false);
  doc.activeElement = doc.body;
  key('ArrowUp');
  key('ArrowRight');
  expect(look.pitch).toBeCloseTo(0);
  expect(look.yaw).toBeCloseTo(-Math.PI / 36);
});

it('centers with F on the canvas and leaves steering keys and shortcuts alone', () => {
  const { look, key, down, move } = rig();
  look.setActive(true);
  down();
  move(100, 300);
  expect(key('w')).toBe(false);
  for (const guard of [{ ctrlKey: true }, { metaKey: true }, { altKey: true }, { isComposing: true }]) {
    expect(key('f', guard)).toBe(false);
  }
  expect(look.yaw).toBeGreaterThan(0);
  expect(key('f')).toBe(true);
  move(200, 100);
  expect([look.yaw, look.pitch]).toEqual([0, 0]);
});

it('centers and releases a drag on double-click, manual reset, Pilot exit or disposal', () => {
  const { look, captured, controller, send, down, move } = rig();
  look.setActive(true);
  const resets = [
    () => send('dblclick', { button: 0 }), look.center, () => look.setActive(false), () => controller.abort(),
  ];
  for (const reset of resets) {
    down();
    move(400, 100);
    expect(look.yaw).toBeGreaterThan(0);
    reset();
    expect(captured.size).toBe(0);
    look.setActive(true);
    move(600, 300);
    expect([look.yaw, look.pitch]).toEqual([0, 0]);
  }
  expect(down()).toBe(false);
});
