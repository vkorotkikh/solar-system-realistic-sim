import {
  createOperator, movementKeys, operatorBindings,
} from '../../../../../backend/shipyard/Martian/assault-carrier/goliath/operator.mjs';
import { createMouseSettings } from '../../../../../backend/shipyard/Martian/assault-carrier/goliath/mouse.mjs';

export function carrierControls(
  canvas:HTMLCanvasElement, signal:AbortSignal, walking:()=>boolean, seated:()=>boolean, action:(code:string)=>void,
) {
  let operator = createOperator();
  let suitSettings: ReturnType<typeof createMouseSettings> | undefined;
  const { interact,crouch,boots,view } = operatorBindings;
  const actions:readonly string[] = [interact,crouch,boots,view];
  let drag: {id:number; x:number; y:number; distance:number} | undefined;
  let mouseLook = true;
  let locked = false;
  function clear() {
    operator.clear();
    if (drag && canvas.hasPointerCapture(drag.id)) canvas.releasePointerCapture(drag.id);
    drag = undefined;
  }
  function release() {
    clear();
    if (document.pointerLockElement === canvas) document.exitPointerLock();
  }

  canvas.addEventListener('keydown', e => {
    if (!walking() || e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.code === 'Escape' && document.pointerLockElement === canvas) {
      e.preventDefault();
      release();
    } else if (actions.includes(e.code)) {
      e.preventDefault();
      if (!e.repeat) action(e.code);
    } else if (movementKeys.includes(e.code)) {
      e.preventDefault();
      if (!e.repeat) operator.press(e.code,true);
    }
  },{signal});
  window.addEventListener('keyup', e => operator.press(e.code,false),{signal});
  window.addEventListener('blur',release,{signal});
  document.addEventListener('visibilitychange',release,{signal});
  canvas.addEventListener('blur',release,{signal});
  document.addEventListener('pointerlockchange', () => {
    const held = document.pointerLockElement === canvas;
    if (locked && !held) {
      // Let the mouse reach the sidebar without turning the wearer on Esc.
      mouseLook = false;
      clear();
    }
    locked = held;
  },{signal});
  document.addEventListener('mousemove', e => {
    if (walking() && document.pointerLockElement === canvas) operator.turn(e.movementX,e.movementY);
  },{signal});

  canvas.addEventListener('pointerdown', e => {
    canvas.focus({preventScroll:true});
    if (!walking() || drag || e.button !== 0 || document.pointerLockElement === canvas) return;
    canvas.setPointerCapture(e.pointerId);
    drag = {id:e.pointerId,x:e.clientX,y:e.clientY,distance:0};
  },{signal});
  canvas.addEventListener('pointermove', e => {
    if (!walking() || document.pointerLockElement === canvas) return;
    if (drag && drag.id === e.pointerId) {
      const dx = e.clientX-drag.x, dy = e.clientY-drag.y;
      operator.turn(dx,dy,e.pointerType === 'touch');
      drag.distance += Math.hypot(dx,dy);
      drag.x = e.clientX;
      drag.y = e.clientY;
    } else if (mouseLook && !seated() && e.pointerType === 'mouse' && document.activeElement === canvas) {
      operator.turn(e.movementX,e.movementY);
    }
  },{signal});
  canvas.addEventListener('pointerup', e => {
    if (!drag || drag.id !== e.pointerId) return;
    const click = e.pointerType === 'mouse' && drag.distance <= 4;
    drag = undefined;
    if (!click || !walking() || seated()) return;
    mouseLook = true;
    // The floating cursor and drag controls still work without pointer lock.
    try { canvas.requestPointerLock?.()?.catch(() => {}); } catch { /* Unsupported in some frames. */ }
  },{signal});
  const endDrag = (e:PointerEvent) => { if (drag && drag.id === e.pointerId) drag = undefined; };
  canvas.addEventListener('pointercancel',endDrag,{signal});
  canvas.addEventListener('lostpointercapture',endDrag,{signal});
  signal.addEventListener('abort',release,{once:true});

  return {
    wear(equipped:boolean) {
      // Start with fresh inputs so a held handrail control can't fire the pack.
      suitSettings = equipped ? createMouseSettings() : undefined;
      operator = createOperator(suitSettings);
    },
    get reducedMotion() { return suitSettings?.reducedMotion; },
    read(dt:number) { return operator.read(dt,!!suitSettings); },
    press(code:string, active:boolean, pointerId?:number) {
      // Touch Run also moves forward, leaving a thumb free for the slide.
      if (code === 'ShiftLeft' && pointerId !== undefined) operator.press('KeyW',active,pointerId);
      operator.press(code,active,pointerId);
    },
    get locked() { return locked; },
    clear,
    reset() {
      release();
      mouseLook = true;
    },
  };
}
