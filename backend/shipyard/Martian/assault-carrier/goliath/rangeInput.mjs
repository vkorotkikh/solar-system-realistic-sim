// Pointer capture lets the left thumb keep walking while the other aims or fires.
export function rangeInput({select:changeWeapon,reload,toggleView,toggleBoots,toggleLock,toggleCrouch,reset,unlock,
  mission=false,interact,canInteract}) {
  const $ = id => document.getElementById(id);
  const canvas = $('range'), guide = $('guide');
  const keys = new Set(), stick = $('stick');
  const held = new Map();
  let dx=0,dy=0,moveX=0,moveY=0,drag,fireDrag,stickId;
  let aim,shot,jump=false,aiming=false,mouseLook=mission;
  function turn(x,y,touch=false) {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    const gain = aiming ? .002 : mission && touch ? .005 : .003;
    dx += x*gain;
    dy += y*gain;
  }
  // Keep a tap at the press position even if the mouse moves before the
  // next frame. A held trigger follows the live cursor on subsequent frames.
  function fire() { shot ??= {aim}; }
  // A click followed by R can land between the same two render frames.
  // Apply that reload only once the shot has actually consumed its round.
  function requestReload() {
    if (shot) shot.reload = true;
    else reload();
  }
  function select(weapon) {
    // A queued tap belongs to the previous weapon, even between frames.
    // A held trigger still follows the active weapon on the next frame.
    shot = undefined;
    changeWeapon(weapon);
  }
  function leap() { jump = true; }
  const shortcuts = {
    Digit1:()=>select('wrist'), Digit2:()=>select('rifle'), Digit3:()=>select('missile'),
    KeyX:toggleCrouch, KeyL:toggleLock, KeyV:toggleView, KeyB:toggleBoots, KeyR:requestReload, KeyJ:leap, KeyF:fire,
  };
  const continuous = ['KeyW','KeyA','KeyS','KeyD','ShiftLeft','ShiftRight','Space','KeyC',
    'ArrowUp','ArrowDown','ArrowLeft','ArrowRight'];
  let pendingUse;
  if (mission) {
    continuous.push('KeyQ','KeyE');
    $('interact').onclick = () => interact();
  }
  const down = key => Number(keys.has(key) || [...held.values()].includes(key));
  const axis = (a,b) => down(a) - down(b);
  function center() {
    stickId = undefined;
    moveX = moveY = 0;
    stick.firstElementChild.style.transform = '';
  }
  function clear() {
    dx = dy = 0;
    jump = aiming = false;
    shot = aim = drag = fireDrag = pendingUse = undefined;
    held.clear();
    keys.clear();
    center();
  }
  window.addEventListener('blur',clear);
  document.addEventListener('visibilitychange',clear);
  document.addEventListener('pointerlockchange',() => {
    mouseLook = mission && document.pointerLockElement === canvas;
    // Lock can arrive before the first frame. Keep that click and held WASD.
    if (!mouseLook) clear();
  });
  document.addEventListener('mousemove',e => {
    if (document.pointerLockElement !== canvas || guide.open) return;
    turn(e.movementX,e.movementY);
  });
  document.addEventListener('keydown',event => {
    if (event.metaKey || event.ctrlKey || event.altKey || guide.open) return;
    const code = event.code;
    if (event.target.closest?.('select')) return;
    if (mission && code === 'Escape') {
      mouseLook = false;
      clear();
      if (document.pointerLockElement === canvas) document.exitPointerLock();
      return;
    }
    if (code === 'Space' && event.target.closest?.('button,a')) return;
    if (!Object.hasOwn(shortcuts,code) && !continuous.includes(code)) return;
    event.preventDefault();
    if (event.repeat) return;
    unlock();
    // Only delay the right lean when a tap could breach or take the lift.
    if (code === 'KeyE' && !keys.has(code)) {
      const action = canInteract();
      if (action) pendingUse = {action,until:event.timeStamp+180};
    }
    if (shortcuts[code]) shortcuts[code]();
    keys.add(code);
  });
  document.addEventListener('keyup',e => {
    keys.delete(e.code);
    if (e.code !== 'KeyE' || !pendingUse) return;
    const {action,until} = pendingUse;
    pendingUse = undefined;
    // A full hold can fall between frames. Check the release time too.
    if (e.timeStamp <= until && canInteract() === action) interact();
  });
  document.addEventListener('pointerdown',unlock);
  document.addEventListener('pointerup',unlock);
  // When another mouse button is still down, the primary button release
  // arrives as a move. Release any held action on the toolbar or canvas.
  document.addEventListener('pointermove',e => {
    if (e.pointerType === 'mouse' && !(e.buttons & 1)) held.delete(e.pointerId);
  });
  // Return mouse/touch users to flight controls. Keyboard users can still
  // tab through the toolbar and activate the focused button with Space.
  document.addEventListener('click',e => {
    if (e.detail && !guide.open && e.target.closest('button')) canvas.focus();
  });
  for (const button of document.querySelectorAll('button[data-weapon]')) {
    button.onclick = () => select(button.dataset.weapon);
  }
  $('view').onclick = toggleView;
  $('crouch').onclick = toggleCrouch;
  const look = $('look');
  function failed() { look.textContent = 'Drag to look'; }
  function captureMouse() {
    mouseLook = mission;
    if (document.pointerLockElement === canvas || !canvas.requestPointerLock) return;
    try { canvas.requestPointerLock()?.catch(failed); }
    catch { failed(); }
  }
  if (!canvas.requestPointerLock) look.hidden = true;
  else {
    look.onclick = captureMouse;
    document.addEventListener('pointerlockerror',failed);
    document.addEventListener('pointerlockchange',() => {
      const locked = document.pointerLockElement === canvas;
      look.setAttribute('aria-pressed',String(locked));
      look.textContent = locked ? 'Esc to release' : 'Mouse look';
    });
  }
  $('lock').onclick = toggleLock;
  $('reload').onclick = requestReload;
  $('boots').onclick = toggleBoots;
  $('reset').onclick = () => {clear(); reset();};
  $('help').onclick = () => {clear(); guide.showModal();};
  $('resume').onclick = () => guide.close();
  guide.onclose = () => canvas.focus();
  for (const button of [$('fire'),...document.querySelectorAll('[data-key]')]) {
    const key = button.dataset.key || 'KeyF';
    // Keep the left thumb on the stick while the right steers a burst.
    const steer = mission && key === 'KeyF';
    if (steer) button.onpointermove = e => pan(e,fireDrag);
    button.onpointerdown = e => {
      if (e.button !== 0) return;
      button.setPointerCapture(e.pointerId);
      if (steer && e.pointerType === 'touch') fireDrag = startDrag(e);
      shortcuts[key]?.();
      held.set(e.pointerId,key);
    };
    button.onlostpointercapture = e => {
      held.delete(e.pointerId);
      if (fireDrag?.id === e.pointerId) fireDrag = undefined;
    };
    button.onclick = e => {
      if (e.detail === 0) shortcuts[key]?.();
    };
  }
  function move(e) {
    if (stickId !== e.pointerId) return;
    const box = stick.getBoundingClientRect();
    const x = e.clientX - box.x - box.width/2;
    const y = e.clientY - box.y - box.height/2;
    const scale = Math.max(30,Math.hypot(x,y));
    if (!Number.isFinite(scale)) return;
    moveX = x/scale;
    moveY = -y/scale;
    stick.firstElementChild.style.transform = 'translate('+moveX*30+'px,'+(-moveY*30)+'px)';
  }
  stick.onpointerdown = e => {
    stickId = e.pointerId;
    stick.setPointerCapture(e.pointerId);
    move(e);
  };
  stick.onpointermove = move;
  stick.onlostpointercapture = e => { if (stickId === e.pointerId) center(); };
  function point(e) {
    aim = mission || document.pointerLockElement === canvas ? undefined : {x:e.clientX,y:e.clientY};
  }
  function pressTrigger(e) {
    point(e);
    fire();
    held.set(e.pointerId,'KeyF');
    if (mission && e.pointerType === 'mouse') captureMouse();
  }
  function startDrag(e) {
    if (!Number.isFinite(e.clientX) || !Number.isFinite(e.clientY)) return;
    return {id:e.pointerId,x:e.clientX,y:e.clientY,distance:0};
  }
  function pan(e,track) {
    if (!track || track.id !== e.pointerId || !Number.isFinite(e.clientX) || !Number.isFinite(e.clientY)) return;
    const x = e.clientX-track.x, y = e.clientY-track.y;
    const distance = Math.hypot(x,y);
    if (e.pointerType === 'touch' && !track.distance) {
      if (distance < 5) return;
      aim = undefined;
    }
    turn(x,y,e.pointerType==='touch');
    track.distance += distance;
    track.x = e.clientX;
    track.y = e.clientY;
  }
  canvas.oncontextmenu = e => e.preventDefault();
  canvas.onpointerdown = e => {
    if (drag || guide.open) return;
    if (e.button === 0 && e.pointerType !== 'touch') return pressTrigger(e);
    if (mission && e.button === 2 && e.pointerType === 'mouse') aiming = true;
    if (document.pointerLockElement === canvas || (e.button !== 0 && e.button !== 2)) return;
    drag = startDrag(e);
    if (!drag) return;
    // Feed the sight during a touch hold so lock can build before release.
    if (e.pointerType === 'touch') point(e);
    else aim = undefined;
    canvas.setPointerCapture(e.pointerId);
  };
  canvas.onpointermove = e => {
    if (guide.open) return;
    if (mission && e.pointerType === 'mouse') {
      // A second button changes during pointermove, even under pointer lock.
      if (e.button === 2) aiming = !!(e.buttons & 2);
      if (e.button === 0 && (e.buttons & 1) && !held.has(e.pointerId)) pressTrigger(e);
    }
    if (document.pointerLockElement === canvas) return;
    if (!drag && e.pointerType !== 'touch') {
      if (mission) {
        if (mouseLook) turn(e.movementX,e.movementY);
        return;
      }
      // Chromium can send a stationary (0,0) move on page load. Keep the
      // keyboard sight centred until a cursor is actually present.
      if (!aim && !e.clientX && !e.clientY && !e.movementX && !e.movementY) return;
      return point(e);
    }
    pan(e,drag);
  };
  canvas.onpointerup = e => {
    if (e.pointerType === 'mouse') aiming = false;
    held.delete(e.pointerId);
    if (drag && drag.id === e.pointerId && e.pointerType === 'touch' && drag.distance < 5) {
      point(e);
      fire();
    }
  };
  canvas.onpointerleave = e => {
    if (e.pointerType === 'touch' || document.pointerLockElement === canvas) return;
    held.delete(e.pointerId);
    aiming = false;
    aim = undefined;
  };
  canvas.onpointercancel = e => {
    if (drag?.id === e.pointerId) aim = undefined;
    canvas.onlostpointercapture(e);
  };
  canvas.onlostpointercapture = e => {
    if (drag?.id === e.pointerId) drag = undefined;
    // Firing while already aiming transfers the right drag to pointer lock.
    if (mission && e.type !== 'pointercancel' && document.pointerLockElement === canvas &&
        e.pointerType === 'mouse' && e.buttons) return;
    held.delete(e.pointerId);
    if (e.pointerType === 'mouse') aiming = false;
  };
  return {
    get paused() { return guide.open || document.hidden; },
    read(dt) {
      if (!Number.isFinite(dt) || dt<0) dt = 0;
      // CSS pixels stay valid across a resize and at any device pixel ratio.
      const cursor = shot ? shot.aim : aim;
      let aimX = 0, aimY = 0;
      if (cursor) {
        const box = canvas.getBoundingClientRect();
        if (box.width && box.height && cursor.x >= box.left && cursor.x <= box.right &&
            cursor.y >= box.top && cursor.y <= box.bottom) {
          aimX = 2*(cursor.x-box.left)/box.width - 1;
          aimY = 1 - 2*(cursor.y-box.top)/box.height;
        }
      }
      const input = {
        turn:axis('ArrowLeft','ArrowRight')*dt*1.55 - dx,
        tilt:axis('ArrowUp','ArrowDown')*dt*1.15 - dy,
        forward:axis('KeyW','KeyS') + moveY,
        right:axis('KeyD','KeyA') + moveX,
        jog:!!(down('ShiftLeft') || down('ShiftRight')),
        lift:axis('Space','KeyC'),
        aimX,aimY,jump,aiming,
        trigger:!!shot || !!down('KeyF'),single:!!shot,reloadAfterShot:!!shot?.reload,
      };
      if (mission) {
        if (pendingUse && performance.now() > pendingUse.until) pendingUse = undefined;
        input.lean = Number(keys.has('KeyE') && !pendingUse) - Number(keys.has('KeyQ'));
      }
      dx = dy = 0;
      shot = undefined;
      jump = false;
      return input;
    },
  };
}
