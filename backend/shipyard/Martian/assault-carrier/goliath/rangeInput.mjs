// Pointer capture lets the left thumb keep walking while the other aims or fires.
export function rangeInput({select,reload,toggleView,toggleBoots,reset,unlock}) {
  const $ = id => document.getElementById(id);
  const canvas = $('range'), guide = $('guide');
  const keys = new Set(), stick = $('stick');
  const held = new Map();
  let dx=0,dy=0,moveX=0,moveY=0,shot=false,drag,stickId;
  const shortcuts = {
    Digit1:()=>select('wrist'), Digit2:()=>select('rifle'), Digit3:()=>select('missile'),
    KeyV:toggleView, KeyB:toggleBoots, KeyR:reload,
  };
  const continuous = ['KeyW','KeyA','KeyS','KeyD','ShiftLeft','ShiftRight','KeyF','Space','KeyC',
    'ArrowUp','ArrowDown','ArrowLeft','ArrowRight'];
  const down = key => Number(keys.has(key) || [...held.values()].includes(key));
  const axis = (a,b) => down(a) - down(b);
  function center() {
    stickId = undefined;
    moveX = moveY = 0;
    stick.firstElementChild.style.transform = '';
  }
  function clear() {
    dx = dy = 0;
    shot = false;
    drag = undefined;
    held.clear();
    keys.clear();
    center();
  }
  window.addEventListener('blur',clear);
  document.addEventListener('visibilitychange',clear);
  document.addEventListener('keydown',event => {
    if (event.metaKey || event.ctrlKey || event.altKey || guide.open) return;
    const code = event.code;
    if (!Object.hasOwn(shortcuts,code) && !continuous.includes(code)) return;
    event.preventDefault();
    if (event.repeat) return;
    unlock();
    if (shortcuts[code]) shortcuts[code]();
    if (code === 'KeyF') shot = true;
    keys.add(code);
  });
  document.addEventListener('keyup',e => keys.delete(e.code));
  document.addEventListener('pointerdown',unlock);
  document.addEventListener('pointerup',unlock);
  for (const button of document.querySelectorAll('button[data-weapon]')) {
    button.onclick = () => select(button.dataset.weapon);
  }
  $('view').onclick = toggleView;
  $('reload').onclick = reload;
  $('boots').onclick = toggleBoots;
  $('reset').onclick = () => {clear(); reset();};
  $('help').onclick = () => {clear(); guide.showModal();};
  $('resume').onclick = () => guide.close();
  guide.onclose = () => canvas.focus();
  for (const button of [$('fire'),...document.querySelectorAll('[data-key]')]) {
    button.onpointerdown = e => {
      if (e.button !== 0) return;
      button.setPointerCapture(e.pointerId);
      if (button.id === 'fire') shot = true;
      held.set(e.pointerId,button.dataset.key || 'KeyF');
    };
    button.onlostpointercapture = e => held.delete(e.pointerId);
    button.onclick = e => {
      if (e.detail === 0 && button.id === 'fire') shot = true;
    };
  }
  function move(e) {
    if (stickId !== e.pointerId) return;
    const box = stick.getBoundingClientRect();
    const x = e.clientX - box.x - box.width/2;
    const y = e.clientY - box.y - box.height/2;
    const scale = Math.max(30,Math.hypot(x,y));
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
  canvas.onpointerdown = e => {
    if (drag || e.button!==0) return;
    canvas.setPointerCapture(e.pointerId);
    drag = {id:e.pointerId,x:e.clientX,y:e.clientY,distance:0};
  };
  canvas.onpointermove = e => {
    if (drag?.id !== e.pointerId) return;
    dx += e.clientX - drag.x;
    dy += e.clientY - drag.y;
    drag.distance += Math.hypot(e.clientX-drag.x,e.clientY-drag.y);
    drag.x = e.clientX;
    drag.y = e.clientY;
  };
  canvas.onpointerup = e => {
    if (drag?.id === e.pointerId && drag.distance < 5) shot=true;
  };
  canvas.onlostpointercapture = e => { if (drag?.id === e.pointerId) drag=undefined; };
  return {
    get paused() { return guide.open || document.hidden; },
    read(dt) {
      const input = {
        turn:axis('ArrowLeft','ArrowRight')*dt*1.55 - dx*.003,
        tilt:axis('ArrowUp','ArrowDown')*dt*1.15 - dy*.003,
        forward:axis('KeyW','KeyS') + moveY,
        right:axis('KeyD','KeyA') + moveX,
        jog:!!(down('ShiftLeft') || down('ShiftRight')),
        lift:axis('Space','KeyC'),
        trigger:shot || !!down('KeyF'),single:shot,
      };
      dx = dy = 0;
      shot = false;
      return input;
    },
  };
}
