import { createOperator, movementKeys, operatorBindings } from './operator.mjs';

export function rangeInput({select:changeWeapon,reload,toggleView,toggleBoots,toggleLock,toggleCrouch,reset,unlock,
  mission=false,interact,toggleDiagnostics}) {
  const $ = id => document.getElementById(id);
  const canvas = $('range'), guide = $('guide'), stick = $('stick'), look = $('look');
  const operator = createOperator();
  const {aim:aimKey,fire:fireKey} = operatorBindings;
  const buttons = new Map();
  let drag,stickId,shot,jump=false,mouseLook=true;

  // A tap and a reload can both land between render frames. Consume the
  // round before starting its reload, even if the trigger was released.
  function fire() { shot ??= {}; }
  function requestReload() {
    if (shot) shot.reload = true;
    else reload();
  }
  function select(weapon) {
    // A queued tap belongs to the previous weapon. A held trigger follows
    // the active weapon on the next frame.
    shot = undefined;
    changeWeapon(weapon);
  }
  const shortcuts = {
    Digit1:()=>select('wrist'), Digit2:()=>select('rifle'), Digit3:()=>select('missile'),
    [operatorBindings.crouch]:toggleCrouch, [operatorBindings.view]:toggleView,
    [operatorBindings.boots]:toggleBoots, [operatorBindings.jump]:()=>{ jump = true; },
    KeyL:toggleLock, KeyR:requestReload, Enter:fire, NumpadEnter:fire,
  };
  if (mission) {
    shortcuts[operatorBindings.interact] = $('interact').onclick = () => interact();
    shortcuts.F2 = $('diagnostics').onclick = toggleDiagnostics;
  }
  function center() {
    stickId = undefined;
    operator.stick(0,0);
    stick.firstElementChild.style.transform = '';
  }
  function clear() {
    jump = false;
    shot = drag = undefined;
    buttons.clear();
    operator.clear();
    center();
  }
  function releaseMouse() {
    mouseLook = false;
    clear();
    if (document.pointerLockElement === canvas) document.exitPointerLock();
  }
  window.addEventListener('blur',clear);
  document.addEventListener('visibilitychange',clear);
  document.addEventListener('pointerlockchange',() => {
    // Escape can win the race against an asynchronous lock request.
    if (!mouseLook && document.pointerLockElement === canvas) return document.exitPointerLock();
    mouseLook = document.pointerLockElement === canvas;
    // Acquiring the lock must preserve the initial click and held WASD.
    if (!mouseLook) clear();
    look.setAttribute('aria-pressed',String(mouseLook));
    look.textContent = mouseLook ? 'Esc to release' : 'Mouse look';
  });
  document.addEventListener('mousemove',e => {
    if (document.pointerLockElement === canvas && !guide.open) operator.turn(e.movementX,e.movementY);
  });
  document.addEventListener('keydown',event => {
    if (event.metaKey || event.ctrlKey || event.altKey || guide.open || document.hidden) return;
    const {code,target} = event;
    if (target.closest?.('select,input,textarea,[contenteditable]')) return;
    if (code === 'Escape') return releaseMouse();
    if (['Space','Enter','NumpadEnter'].includes(code) && target.closest?.('button,a')) return;
    if (!Object.hasOwn(shortcuts,code) && !movementKeys.includes(code)) return;
    event.preventDefault();
    if (event.repeat) return;
    unlock();
    shortcuts[code]?.();
    operator.press(code,true);
  });
  document.addEventListener('keyup',e => operator.press(e.code,false));
  document.addEventListener('pointerdown',unlock);
  document.addEventListener('pointerup',unlock);
  // Return pointer users to flight controls. Keyboard users can still tab
  // through the toolbar and activate its focused control with Space or Enter.
  document.addEventListener('click',e => {
    if (e.detail && !guide.open && e.target.closest('button')) canvas.focus();
  });
  for (const button of document.querySelectorAll('button[data-weapon]')) {
    button.onclick = () => select(button.dataset.weapon);
  }
  $('view').onclick = toggleView;
  $('crouch').onclick = toggleCrouch;
  function failed() { look.textContent = 'Drag to look'; }
  function captureMouse() {
    mouseLook = true;
    if (document.pointerLockElement === canvas || !canvas.requestPointerLock) return;
    try { canvas.requestPointerLock()?.catch(failed); }
    catch { failed(); }
  }
  if (!canvas.requestPointerLock) look.hidden = true;
  else {
    look.onclick = captureMouse;
    document.addEventListener('pointerlockerror',failed);
  }
  $('lock').onclick = toggleLock;
  $('reload').onclick = requestReload;
  $('boots').onclick = toggleBoots;
  $('reset').onclick = () => {clear(); reset();};
  $('help').onclick = () => {clear(); guide.showModal();};
  $('resume').onclick = () => guide.close();
  guide.onclose = () => canvas.focus();

  function release(e) {
    const id = e.pointerId;
    if (stickId === id) center();
    if (drag?.id === id) drag = undefined;
    buttons.delete(id);
    operator.release(id);
  }
  // Release also outside the canvas, e.g. when pointer lock was denied.
  document.addEventListener('pointerup',release);
  document.addEventListener('pointercancel',release);
  // Releasing the primary button while another is down emits a move.
  document.addEventListener('pointermove',e => {
    if (e.pointerType !== 'mouse' || (e.buttons & 1)) return;
    operator.press(fireKey,false,e.pointerId);
    if (buttons.has(e.pointerId) || stickId === e.pointerId) release(e);
  });
  for (const button of [$('fire'),...document.querySelectorAll('[data-key]')]) {
    const key = button.dataset.key || fireKey;
    const activate = key === fireKey ? fire : shortcuts[key];
    const steer = key === fireKey || key === aimKey;
    // Keep one thumb on the stick while the other steers a burst or aims.
    if (steer) button.onpointermove = e => pan(e,buttons.get(e.pointerId));
    button.onpointerdown = e => {
      if (e.button !== 0 || guide.open) return;
      button.setPointerCapture(e.pointerId);
      buttons.set(e.pointerId,steer && e.pointerType === 'touch' ? startDrag(e) : undefined);
      activate?.();
      operator.press(key,true,e.pointerId);
    };
    button.onpointerup = button.onpointercancel = button.onlostpointercapture = release;
    button.onclick = e => {
      if (e.detail === 0) activate?.();
    };
  }
  function move(e) {
    if (stickId !== e.pointerId) return;
    const box = stick.getBoundingClientRect();
    const x = e.clientX - box.x - box.width/2;
    const y = e.clientY - box.y - box.height/2;
    const scale = Math.max(30,Math.hypot(x,y));
    if (!Number.isFinite(scale)) return;
    operator.stick(x/scale,-y/scale);
    stick.firstElementChild.style.transform = 'translate('+(x/scale*30)+'px,'+(y/scale*30)+'px)';
  }
  stick.onpointerdown = e => {
    if (stickId !== undefined || e.button !== 0 || guide.open) return;
    stickId = e.pointerId;
    stick.setPointerCapture(stickId);
    move(e);
  };
  stick.onpointermove = move;
  stick.onpointerup = stick.onpointercancel = stick.onlostpointercapture = release;

  function pressTrigger(e) {
    fire();
    operator.press(fireKey,true,e.pointerId);
    if (e.pointerType === 'mouse') captureMouse();
  }
  function startDrag(e) {
    if (!Number.isFinite(e.clientX) || !Number.isFinite(e.clientY)) return;
    return {id:e.pointerId,x:e.clientX,y:e.clientY,moved:false};
  }
  function pan(e,track) {
    if (!track || track.id !== e.pointerId || !Number.isFinite(e.clientX) || !Number.isFinite(e.clientY)) return;
    const x = e.clientX-track.x, y = e.clientY-track.y;
    const touch = e.pointerType === 'touch';
    if (touch && !track.moved && Math.hypot(x,y) < 5) return;
    operator.turn(x,y,touch);
    track.moved = true;
    track.x = e.clientX;
    track.y = e.clientY;
  }
  canvas.oncontextmenu = e => e.preventDefault();
  canvas.onpointerdown = e => {
    if (drag || guide.open) return;
    if (e.button === 0 && e.pointerType !== 'touch') return pressTrigger(e);
    if (e.button === 2 && e.pointerType === 'mouse') operator.press(aimKey,true,e.pointerId);
    if (document.pointerLockElement === canvas || (e.button !== 0 && e.button !== 2)) return;
    drag = startDrag(e);
    if (drag) canvas.setPointerCapture(e.pointerId);
  };
  canvas.onpointermove = e => {
    if (guide.open) return;
    if (e.pointerType === 'mouse') {
      // A second button changes during pointermove, even under pointer lock.
      if (e.button === 2) operator.press(aimKey,!!(e.buttons & 2),e.pointerId);
      if (e.button === 0 && (e.buttons & 1) && !operator.down(fireKey,e.pointerId)) pressTrigger(e);
    }
    if (document.pointerLockElement === canvas) return;
    if (!drag && e.pointerType === 'mouse') {
      if (mouseLook) operator.turn(e.movementX,e.movementY);
      return;
    }
    pan(e,drag);
  };
  canvas.onpointerup = e => {
    if (drag?.id === e.pointerId && e.pointerType === 'touch' && !drag.moved) fire();
    release(e);
  };
  canvas.onpointerleave = e => {
    if (e.pointerType === 'touch' || document.pointerLockElement === canvas || canvas.hasPointerCapture?.(e.pointerId)) return;
    release(e);
  };
  canvas.onpointercancel = release;
  canvas.onlostpointercapture = e => {
    // Firing while already aiming transfers the right drag to pointer lock.
    if (document.pointerLockElement === canvas && e.pointerType === 'mouse' && e.buttons) {
      drag = undefined;
      return;
    }
    release(e);
  };
  return {
    get paused() { return guide.open || document.hidden; },
    read(dt) {
      const input = operator.read(dt);
      input.aimX = input.aimY = 0;
      input.jump = jump;
      input.trigger = !!shot || operator.down(fireKey) || operator.down('Enter') || operator.down('NumpadEnter');
      input.single = !!shot;
      input.reloadAfterShot = !!shot?.reload;
      shot = undefined;
      jump = false;
      return input;
    },
  };
}
