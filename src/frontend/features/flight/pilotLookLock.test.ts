import { expect, it, vi } from 'vitest';
import { createPilotLook, type PilotLookMode } from './pilotLook';

function rig() {
  const controller = new AbortController();
  const body = new EventTarget();
  const doc = Object.assign(new EventTarget(), {
    defaultView: new EventTarget(), body, activeElement: body, hidden: false,
    pointerLockElement: null as EventTarget | null, exitPointerLock: vi.fn(),
  });
  const request = vi.fn<() => Promise<void> | void>();
  const captured = new Set<number>();
  const canvas = Object.assign(new EventTarget(), {
    ownerDocument: doc, closest: () => null, focus() { doc.activeElement = canvas; },
    requestPointerLock: request as typeof request | undefined,
    getBoundingClientRect: () => ({ width: 800, height: 400 }),
    setPointerCapture: (id: number) => captured.add(id),
    hasPointerCapture: (id: number) => captured.has(id),
    releasePointerCapture: (id: number) => captured.delete(id),
  });
  const modes: PilotLookMode[] = [];
  const look = createPilotLook(canvas as unknown as HTMLCanvasElement, controller.signal, mode => modes.push(mode));
  look.setActive(true);
  function change(owner: EventTarget | null) {
    doc.pointerLockElement = owner;
    doc.dispatchEvent(new Event('pointerlockchange'));
  }
  const key = (key: string, data: KeyboardEventInit = {}) =>
    doc.defaultView.dispatchEvent(Object.assign(new Event('keydown', { cancelable: true }), { key, ...data }));
  const move = (movementX: number, movementY: number) => doc.dispatchEvent(Object.assign(new Event('mousemove'), {
    clientX: 400, clientY: 200, buttons: 0, movementX, movementY,
  }));
  return { look, doc, canvas, request, modes, change, key, move, controller };
}

it.each(['l', 'Escape'])('uses relative motion without buttons, wraps past aft and holds on %s', releaseKey => {
  const { look, doc, canvas, request, modes, change, key, move } = rig();
  const nearAft = Math.PI - 0.01;
  look.setView(nearAft, Math.PI / 2 - 0.01);
  key('l');
  expect(request).toHaveBeenCalledOnce();
  expect(modes.at(-1)).toBe('pending');
  move(50, -50);
  expect(look.yaw).toBeCloseTo(nearAft);
  change(canvas);
  expect(modes.at(-1)).toBe('locked');
  move(50, -50);
  expect(look.yaw).toBeLessThan(0);
  expect(look.yaw).toBeGreaterThan(-Math.PI);
  expect(look.pitch).toBeCloseTo(Math.PI / 2);
  move(-50, 100);
  expect(look.yaw).toBeCloseTo(nearAft);
  expect(look.pitch).toBeLessThan(Math.PI / 2);
  const held = [look.yaw, look.pitch];
  key(releaseKey);
  expect(doc.exitPointerLock).toHaveBeenCalledOnce();
  change(null);
  expect(modes.at(-1)).toBe('idle');
  move(200, 100);
  expect([look.yaw, look.pitch]).toEqual(held);
});

it('keeps the view when the browser releases on Escape without forwarding keydown', async () => {
  const { look, canvas, request, modes, change, move } = rig();
  request.mockResolvedValue(undefined);
  look.toggleLock();
  change(canvas);
  await Promise.resolve();
  move(-100, 50);
  const held = [look.yaw, look.pitch];
  expect(look.yaw).toBeLessThan(0);
  expect(look.pitch).toBeLessThan(0);
  change(null);
  expect(modes.at(-1)).toBe('idle');
  expect([look.yaw, look.pitch]).toEqual(held);
});

it('releases capture for a replacement view or an F reset', () => {
  const { look, doc, canvas, change, key } = rig();
  look.toggleLock();
  change(canvas);
  look.setView(3 * Math.PI / 2, -Math.PI);
  expect(doc.exitPointerLock).toHaveBeenCalledOnce();
  change(null);
  expect(look.yaw).toBeCloseTo(-Math.PI / 2);
  expect(look.pitch).toBeCloseTo(-Math.PI / 2);
  look.toggleLock();
  change(canvas);
  key('f');
  expect(doc.exitPointerLock).toHaveBeenCalledTimes(2);
  change(null);
  expect([look.yaw, look.pitch]).toEqual([0, 0]);
});

it('suspends without losing the view or recapturing on resume, then centers on exit', () => {
  const { look, doc, canvas, request, change, key, move } = rig();
  look.toggleLock();
  change(canvas);
  move(100, 50);
  const held = [look.yaw, look.pitch];
  expect(held).not.toEqual([0, 0]);
  look.setActive(false, true);
  expect(doc.exitPointerLock).toHaveBeenCalledOnce();
  change(null);
  key('l');
  look.setActive(true);
  move(100, 100);
  expect(request).toHaveBeenCalledOnce();
  expect([look.yaw, look.pitch]).toEqual(held);
  look.setActive(false);
  expect([look.yaw, look.pitch]).toEqual([0, 0]);
});

it.each(['unsupported', 'throw', 'rejection', 'pointerlockerror'])('keeps drag available after %s', async failure => {
  const { look, doc, canvas, request, modes } = rig();
  if (failure === 'unsupported') canvas.requestPointerLock = undefined;
  if (failure === 'throw') request.mockImplementationOnce(() => { throw new Error('Denied'); });
  if (failure === 'rejection') request.mockRejectedValueOnce(new Error('Denied'));
  look.toggleLock();
  if (failure === 'pointerlockerror') doc.dispatchEvent(new Event('pointerlockerror'));
  await Promise.resolve();
  expect(modes.at(-1)).toBe('unavailable');
  const pointer = { pointerId: 1, button: 0, buttons: 1, isPrimary: true, clientX: 0, clientY: 200 };
  canvas.dispatchEvent(Object.assign(new Event('pointerdown'), pointer));
  canvas.dispatchEvent(Object.assign(new Event('pointermove'), pointer, { clientX: 400 }));
  canvas.dispatchEvent(Object.assign(new Event('pointerup'), { pointerId: 1 }));
  expect(look.yaw).toBeCloseTo(Math.PI / 2);
  expect(modes.at(-1)).toBe('idle');
});

it.each(['blur', 'hide', 'deactivate', 'abort'])('releases active and delayed grants on %s', reason => {
  for (const delayed of [false, true]) {
    const { look, doc, canvas, controller, modes, change, move } = rig();
    look.toggleLock();
    if (!delayed) change(canvas);
    if (reason === 'blur') doc.defaultView.dispatchEvent(new Event('blur'));
    if (reason === 'hide') {
      doc.hidden = true;
      doc.dispatchEvent(new Event('visibilitychange'));
      doc.hidden = false;
    }
    if (reason === 'deactivate') look.setActive(false);
    if (reason === 'abort') controller.abort();
    if (delayed) change(canvas);
    expect(doc.exitPointerLock).toHaveBeenCalledOnce();
    change(null);
    expect(modes.at(-1)).toBe('idle');
    move(50, 100);
    expect([look.yaw, look.pitch]).toEqual([0, 0]);
  }
});

it('does not take a lock from another element or use its motion', () => {
  const { look, request, doc, change, key, move } = rig();
  change(new EventTarget());
  key('l');
  move(10, 50);
  expect([look.yaw, look.pitch]).toEqual([0, 0]);
  look.center();
  expect(request).not.toHaveBeenCalled();
  expect(doc.exitPointerLock).not.toHaveBeenCalled();
});

it('ignores shortcuts, focused controls and auto-repeat, and cancels a pending request on L', () => {
  const { request, doc, canvas, key, change, modes } = rig();
  key('l', { ctrlKey: true });
  doc.activeElement = new EventTarget();
  key('l');
  expect(request).not.toHaveBeenCalled();
  doc.activeElement = doc.body;
  key('l');
  key('l', { repeat: true });
  expect(modes.at(-1)).toBe('pending');
  key('l');
  expect(modes.at(-1)).toBe('idle');
  expect(request).toHaveBeenCalledOnce();
  change(canvas);
  expect(doc.exitPointerLock).toHaveBeenCalledOnce();
});

it('ignores a delayed release event from an earlier capture during a retry', () => {
  const { look, doc, canvas, change, modes, controller } = rig();
  look.toggleLock();
  change(canvas);
  look.toggleLock();
  doc.pointerLockElement = null;
  look.toggleLock();
  change(null);
  expect(modes.at(-1)).toBe('pending');
  change(canvas);
  expect(modes.at(-1)).toBe('locked');
  controller.abort();
  expect(doc.exitPointerLock).toHaveBeenCalledTimes(2);
});
