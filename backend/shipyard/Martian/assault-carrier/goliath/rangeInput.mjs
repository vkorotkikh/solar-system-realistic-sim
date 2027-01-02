import { createOperator, movementKeys, operatorBindings } from './operator.mjs';
import { defaultSensitivity, maxSensitivity, minSensitivity } from './mouse.mjs';

const $ = id => document.getElementById(id);

function bindSettings(mouse) {
  const number = $('sensitivity'), slider = $('sensitivity-slider');
  const invert = $('invert-y'), reduced = $('reduced-motion');
  for (const control of [number,slider]) {
    control.min = minSensitivity;
    control.max = maxSensitivity;
    control.value = mouse.sensitivity;
  }
  function apply(value) {
    if (Number.isFinite(value) && value!==mouse.sensitivity) mouse.setSensitivity(value);
    number.value = slider.value = mouse.sensitivity;
  }
  // Leave incomplete edits such as "1." alone until the field commits.
  number.oninput = () => {
    if (number.validity.valid && Number.isFinite(number.valueAsNumber)) slider.value = number.value;
  };
  number.onchange = number.onblur = () => apply(number.valueAsNumber);
  slider.oninput = () => apply(slider.valueAsNumber);
  $('sensitivity-default').onclick = () => apply(defaultSensitivity);
  invert.checked = mouse.invertY;
  invert.onchange = () => mouse.setInvertY(invert.checked);
  reduced.checked = mouse.reducedMotion;
  reduced.onchange = () => mouse.setReducedMotion(reduced.checked);
}

export function rangeInput({select:changeWeapon,reload,toggleView,toggleBoots,toggleLock,toggleCrouch,reset,unlock,
  mission=false,interact,toggleDiagnostics,mouse,isOver=()=>false}) {
  const canvas = $('range'), guide = $('guide'), stick = $('stick'), look = $('look');
  if (mouse) bindSettings(mouse);
  const operator = createOperator(mouse);
  const {aim:aimKey,fire:fireKey} = operatorBindings;
  const buttons = new Map();
  let drag,stickId,shot,mouseLook=true,locked=false;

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
    [operatorBindings.boots]:toggleBoots,
    KeyL:toggleLock, KeyR:requestReload, Enter:fire, NumpadEnter:fire,
  };
  if (mission) shortcuts[operatorBindings.interact] = $('interact').onclick = () => interact();
  shortcuts.F2 = $('diagnostics').onclick = toggleDiagnostics;
  function center() {
    stickId = undefined;
    operator.stick(0,0);
    stick.firstElementChild.style.transform = '';
  }
  function clear() {
    shot = drag = undefined;
    buttons.clear();
    operator.clear();
    center();
  }
  function panel(controls) {
    $('settings').hidden = controls;
    $('instructions').hidden = !controls;
    $('options').setAttribute('aria-pressed',String(!controls));
    $('bindings').setAttribute('aria-pressed',String(controls));
    $(controls ? 'instructions' : 'settings').scrollTop = 0;
  }
  function pause(controls=false) {
    clear();
    locked = mouseLook = false;
    if (document.pointerLockElement === canvas) document.exitPointerLock();
    panel(controls);
    if (!guide.open) guide.showModal();
  }
  function resume() {
    clear();
    mouseLook = true;
    guide.close();
    canvas.focus();
  }
  window.addEventListener('blur',clear);
  document.addEventListener('visibilitychange',clear);
  document.addEventListener('pointerlockchange',() => {
    const active = document.pointerLockElement === canvas;
    // Escape can win the race against an asynchronous lock request.
    if (active && (!mouseLook || guide.open)) return document.exitPointerLock();
    const lost = locked && !active;
    locked = mouseLook = active;
    // Acquiring the lock must preserve the initial click and held WASD.
    if (!active) clear();
    look.setAttribute('aria-pressed',String(active));
    // Browsers can consume Esc themselves while the pointer is locked.
    // The end screen releases the pointer explicitly and stays visible.
    if (lost && !isOver()) pause();
  });
  document.addEventListener('mousemove',e => {
    if (document.pointerLockElement === canvas && !guide.open) operator.turn(e.movementX,e.movementY);
  });
  document.addEventListener('keydown',event => {
    if (event.metaKey || event.ctrlKey || event.altKey || document.hidden) return;
    const {code,target} = event;
    if (!guide.open && code!=='Escape' && code!=='F2' &&
        target.closest?.('select,input,textarea,[contenteditable]')) return;
    if (code==='Escape' || code==='KeyP') {
      event.preventDefault();
      if (!event.repeat) guide.open ? resume() : pause();
      return;
    }
    if (guide.open) return;
    if (['Space','Enter','NumpadEnter'].includes(code) && target.closest?.('button,a')) return;
    if (!Object.hasOwn(shortcuts,code) && !movementKeys.includes(code)) return;
    event.preventDefault();
    if (event.repeat) return;
    unlock();
    shortcuts[code]?.();
    operator.press(code,true);
  });
  document.addEventListener('keyup',e => operator.press(e.code,false));
  document.addEventListener('pointerdown',unlock,true);
  document.addEventListener('pointerup',unlock);
  // Return pointer users to flight controls. Keyboard users can still tab
  // through the toolbar and activate its focused control with Space or Enter.
  document.addEventListener('click',e => {
    if (e.isTrusted && !e.detail) unlock();
    if (e.detail && !guide.open && e.target.closest('button')) canvas.focus();
  });
  for (const button of document.querySelectorAll('button[data-weapon]')) {
    button.onclick = () => select(button.dataset.weapon);
  }
  $('view').onclick = toggleView;
  $('crouch').onclick = toggleCrouch;
  function failed() { look.title = 'Mouse capture unavailable. Drag to look.'; }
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
  $('pause').onclick = () => pause();
  $('help').onclick = () => pause(true);
  $('options').onclick = () => panel(false);
  $('bindings').onclick = () => panel(true);
  $('resume').onclick = resume;
  guide.oncancel = e => { e.preventDefault(); resume(); };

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
      if (e.detail === 0 && !guide.open) {
        if (key==='Space') {
          operator.press(key,true);
          operator.press(key,false);
        } else activate?.();
      }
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
    // Push past the rim to keep the other thumb free for a slide.
    operator.press('ShiftLeft',y < -52,stickId);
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
  // Movement from a toolbar control back onto the scene is cursor travel.
  // Discard just that boundary delta so choosing a weapon cannot swing the view.
  let returning = false;
  canvas.onpointerenter = e => {
    returning = e.pointerType==='mouse' && !!e.relatedTarget && !document.pointerLockElement;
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
      if (mouseLook && !returning) operator.turn(e.movementX,e.movementY);
      returning = false;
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
    get paused() { return !!(guide.open || document.hidden); },
    read(dt) {
      const input = operator.read(dt,true);
      input.aimX = input.aimY = 0;
      input.trigger = !!shot || operator.down(fireKey) || operator.down('Enter') || operator.down('NumpadEnter');
      input.single = !!shot;
      input.reloadAfterShot = !!shot?.reload;
      shot = undefined;
      return input;
    },
  };
}
