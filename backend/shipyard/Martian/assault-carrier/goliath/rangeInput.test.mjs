import assert from 'node:assert/strict';
import test from 'node:test';
import { rangeInput } from './rangeInput.mjs';
import { createMouseSettings, defaultSensitivity, maxSensitivity } from './mouse.mjs';

const touch = {button:0,pointerType:'touch',pointerId:1,clientX:300,clientY:50};

function setup(t,{mission=false,requestPointerLock,mouse,isOver}={}) {
  const canvas = {setPointerCapture() {},requestPointerLock,focus() {}};
  const button = key => ({dataset:{key},setPointerCapture() {}});
  const keys = ['KeyQ','KeyE','MouseAim','ShiftLeft','Space','KeyC'].map(button);
  const rifle = {dataset:{weapon:'rifle'}};
  const selected = [], requests = [], actions = [];
  const stick = {firstElementChild:{style:{}},setPointerCapture() {},
    getBoundingClientRect:()=>({x:0,y:0,width:80,height:80})};
  const elements = {range:canvas,stick,look:{setAttribute(){}},...Object.fromEntries(keys.map(b=>[b.dataset.key,b])),
    guide:{showModal(){ this.open = true; },close(){ this.open = false; }},
    fire:button()};
  globalThis.window = new EventTarget();
  globalThis.document = Object.assign(new EventTarget(),{
    getElementById:id=>elements[id] ??= {dataset:{},setAttribute(name,value){ this[name] = value; }},
    querySelectorAll:selector=>selector==='button[data-weapon]' ? [rifle] : selector==='[data-key]' ? keys : [],
    exitPointerLock() { this.pointerLockElement = null; this.dispatchEvent(new Event('pointerlockchange')); },
  });
  t.after(() => { delete globalThis.document; delete globalThis.window; });
  const controls = rangeInput({mission,mouse,isOver,interact:()=>actions.push('use'),reset:()=>actions.push('reset'),
    toggleCrouch:()=>actions.push('crouch'),toggleDiagnostics:()=>actions.push('diagnostics'),
    select:name=>selected.push(name),reload:()=>requests.push(1),unlock() {}});
  function release(event) {
    canvas.onpointerup(event);
    canvas.onlostpointercapture(event);
  }
  return {canvas,rifle,selected,release,reload:elements.reload,requests,actions,elements,controls,read:(dt=1/60)=>controls.read(dt)};
}

test('a held touch keeps the sight centered throughout acquisition and fires once on release', t => {
  const {canvas,release,read} = setup(t);
  canvas.onpointerdown(touch);
  for (let i=0;i<30;i++) {
    // Finger jitter below the pan threshold must not build up into a drag.
    canvas.onpointermove({...touch,clientX:i%2 ? 300 : 302});
    const {aimX,aimY,turn,trigger} = read();
    assert.deepEqual([aimX,aimY,turn,trigger],[0,0,0,false]);
  }
  release(touch);
  const {aimX,aimY,trigger,single} = read();
  assert.deepEqual([aimX,aimY,trigger,single],[0,0,true,true]);
  assert.equal(read().trigger,false);
});

test('dragging a touch pans with the reticle centred and releases without firing', t => {
  const {canvas,release,read} = setup(t);
  canvas.onpointerdown(touch);
  const moved = {...touch,clientX:320};
  canvas.onpointermove(moved);
  const {aimX,aimY,turn,trigger} = read();
  assert.deepEqual([aimX,aimY,trigger],[0,0,false]);
  assert.ok(turn<0);
  release(moved);
  assert.equal(read().trigger,false);
});

test('a weapon switch before the next frame cancels the previous weapon’s queued tap', t => {
  const {canvas,release,read,rifle,selected} = setup(t);
  for (const select of [
    () => document.dispatchEvent(Object.assign(new Event('keydown'),{code:'Digit3'})),
    () => rifle.onclick(),
  ]) {
    canvas.onpointerdown(touch);
    release(touch);
    select();
    assert.equal(read().trigger,false);
  }
  assert.deepEqual(selected,['missile','rifle']);
});

test('R and Reload follow a queued shot exactly once and clear on a weapon switch', t => {
  const {canvas,release,read,reload,requests,rifle} = setup(t);
  const press = code => document.dispatchEvent(Object.assign(new Event('keydown'),{code}));
  for (const request of [()=>press('KeyR'),()=>reload.onclick()]) {
    canvas.onpointerdown(touch);
    release(touch);
    request();
    request();
    assert.equal(requests.length,0);
    const frame = read();
    assert.ok(frame.single && frame.reloadAfterShot);
    assert.equal(read().reloadAfterShot,false);
    press('Enter');
    up('Enter');
    request();
    rifle.onclick();
    assert.equal(read().reloadAfterShot,false);
    request();
    assert.equal(requests.pop(),1);
  }
});

const mouse = {...touch,pointerType:'mouse',buttons:1};
function sendKey(type,code,repeat=false) {
  const event = Object.assign(new Event(type,{cancelable:true}),{code,repeat});
  return document.dispatchEvent(event);
}
const key = (code,repeat) => sendKey('keydown',code,repeat);
const up = code => sendKey('keyup',code);

test('training also turns before capture and fires down the center when requesting lock', t => {
  let locks = 0;
  const {canvas,read} = setup(t,{requestPointerLock(){ locks++; }});
  canvas.onpointermove({...mouse,buttons:0,movementX:-12,movementY:4});
  const look = read();
  assert.ok(look.turn>0 && look.tilt<0 && !look.trigger);
  canvas.onpointerdown(mouse);
  canvas.onpointermove({...mouse,clientX:100,clientY:150});
  const first = read(), next = read();
  assert.deepEqual([first.aimX,first.aimY,first.single,locks],[0,0,true,1]);
  assert.deepEqual([next.aimX,next.aimY,next.turn,next.trigger],[0,0,0,true]);
});

test('mission click keeps the shot and movement across lock acquisition, Escape returns the cursor', t => {
  let locks = 0;
  const {canvas,read} = setup(t,{mission:true,requestPointerLock(){ locks++; }});
  key('KeyW');
  canvas.onpointerdown(mouse);
  assert.equal(locks,1);
  document.pointerLockElement = canvas;
  document.dispatchEvent(new Event('pointerlockchange'));
  const movement = {movementX:20,movementY:-10};
  canvas.onpointermove({...mouse,...movement});
  document.dispatchEvent(Object.assign(new Event('mousemove'),movement));
  const {single,forward,turn,tilt,aimX,aimY} = read();
  assert.deepEqual([single,forward,turn,tilt,aimX,aimY],[true,1,-.06,.03,0,0]);
  canvas.onpointermove({...mouse,...movement});
  document.dispatchEvent(Object.assign(new Event('mousemove'),{movementX:NaN,movementY:100}));
  const held = read();
  assert.ok(held.trigger && !held.single && !held.turn && !held.tilt);
  key('Escape');
  assert.equal(document.pointerLockElement,null);
  canvas.onpointermove({...mouse,...movement,buttons:0});
  const frame = read();
  assert.deepEqual([frame.trigger,frame.turn,frame.forward],[false,0,0]);
});

test('mission mouse turns without pointer lock and ignores invalid motion', async t => {
  const {canvas,read} = setup(t,{mission:true,requestPointerLock:()=>Promise.reject(new Error('denied'))});
  canvas.onpointerdown(mouse);
  canvas.onpointerup(mouse);
  await Promise.resolve();
  canvas.onpointermove({...mouse,buttons:0,movementX:NaN,movementY:-Infinity});
  canvas.onpointermove({...mouse,buttons:0,movementX:-10,movementY:20});
  const {single,turn,tilt,aimX,aimY} = read();
  assert.deepEqual([single,turn,tilt,aimX,aimY],[true,.03,-.06,0,0]);
  assert.equal(read().trigger,false);
});

test('aiming and firing can overlap in either order, even between frames', t => {
  const {canvas,read} = setup(t,{mission:true});
  const right = {...mouse,button:2,buttons:2};
  canvas.onpointerdown(right);
  // Browsers report a second button as pointermove while the first is held.
  canvas.onpointermove({...mouse,buttons:3});
  canvas.onpointermove({...mouse,buttons:2});
  const aimed = read();
  assert.ok(aimed.aiming && aimed.single);
  canvas.onpointerup(right);
  canvas.onlostpointercapture(right);
  assert.equal(read().aiming,false);
  canvas.onpointerdown(mouse);
  canvas.onpointermove({...right,buttons:3});
  assert.equal(read().aiming,true);
  canvas.onpointermove({...right,buttons:1});
  const hip = read();
  assert.ok(hip.trigger && !hip.aiming);
});

test('acquiring lock during a right drag keeps both mouse buttons held', t => {
  let locks = 0;
  const {canvas,read} = setup(t,{mission:true,requestPointerLock(){ locks++; }});
  canvas.onpointerdown({...mouse,button:2,buttons:2});
  canvas.onpointermove({...mouse,buttons:3});
  assert.equal(locks,1);
  document.pointerLockElement = canvas;
  document.dispatchEvent(new Event('pointerlockchange'));
  canvas.onlostpointercapture({...mouse,buttons:3});
  assert.equal(read().single,true);
  const held = read();
  assert.ok(held.aiming && held.trigger);
  canvas.onpointercancel({...mouse,type:'pointercancel',buttons:3});
  const cancelled = read();
  assert.ok(!cancelled.aiming && !cancelled.trigger);
});

test('mission swipes turn without firing and taps always fire down the sight', t => {
  let locks = 0;
  const {canvas,release,read} = setup(t,{mission:true,requestPointerLock(){ locks++; }});
  canvas.onpointerdown(touch);
  canvas.onpointermove({...touch,clientX:NaN});
  canvas.onpointermove({...touch,clientX:260,clientY:70});
  release(touch);
  const swipe = read();
  assert.ok(swipe.turn>0 && swipe.tilt<0 && !swipe.trigger);
  canvas.onpointerdown(touch);
  release(touch);
  const {aimX,aimY,single} = read();
  assert.deepEqual([aimX,aimY,single,locks],[0,0,true,0]);
});

test('a thumb can steer a burst by dragging the mission Fire button', t => {
  const {elements:{fire},read} = setup(t,{mission:true});
  fire.onpointerdown(touch);
  assert.ok(read().single);
  fire.onpointermove({...touch,clientX:250,clientY:40});
  const burst = read();
  assert.ok(burst.turn>0 && burst.tilt>0 && burst.trigger && !burst.single);
  fire.onlostpointercapture(touch);
  fire.onpointermove(touch);
  const released = read();
  assert.ok(!released.turn && !released.trigger);
});

test('mission interact, strafe and arrow fallback work independently and reset clears held controls', t => {
  const {actions,elements,read} = setup(t,{mission:true});
  key('KeyE');
  key('KeyE',true);
  assert.deepEqual(actions,[]);
  up('KeyE');
  elements.interact.onclick();
  key('KeyA');
  key('ArrowRight');
  assert.ok(read(NaN).turn===0);
  key('KeyF');
  key('KeyF',true);
  const walk = read();
  assert.ok(walk.right===-1 && walk.turn<0 && !walk.trigger);
  elements.reset.onclick();
  const idle = read();
  assert.deepEqual([idle.right,idle.turn,idle.trigger],[0,0,false]);
  assert.deepEqual(actions,['use','use','reset']);
});

test('mission lean works with pointer lock, aim and movement and cancels opposing holds', t => {
  const {canvas,actions,read} = setup(t,{mission:true});
  key('KeyQ');
  key('KeyD');
  document.pointerLockElement = canvas;
  document.dispatchEvent(new Event('pointerlockchange'));
  canvas.onpointerdown({...mouse,button:2,buttons:2});
  document.dispatchEvent(Object.assign(new Event('mousemove'),{movementX:30,movementY:-20}));
  const {lean,right,turn,tilt,aiming} = read();
  assert.deepEqual([lean,right,turn,tilt,aiming],[-1,1,-.06,.04,true]);
  key('KeyE');
  assert.equal(read().lean,0);
  up('KeyQ');
  assert.equal(read().lean,1);
  up('KeyE');
  assert.equal(read().lean,0);
  assert.deepEqual(actions,[]);
});

test('E leans immediately, F interacts once on press without interrupting a burst', t => {
  const {read,actions,canvas} = setup(t,{mission:true});
  key('KeyE');
  assert.equal(read().lean,1);
  up('KeyE');
  assert.equal(read().lean,0);
  assert.deepEqual(actions,[]);
  canvas.onpointerdown(mouse);
  assert.ok(read().single);
  key('KeyF');
  key('KeyF',true);
  assert.deepEqual(actions,['use']);
  up('KeyF');
  const burst = read();
  assert.ok(burst.trigger && !burst.single);
  canvas.onpointerup(mouse);
  assert.equal(read().trigger,false);
});

test('leaving play clears queued actions, held keys and pointers', t => {
  const {actions,elements,read} = setup(t,{mission:true});
  for (const leave of [
    () => window.dispatchEvent(new Event('blur')),
    () => document.dispatchEvent(new Event('visibilitychange')),
    () => document.exitPointerLock(),
    () => key('Escape'),
    () => { elements.help.onclick(); elements.resume.onclick(); },
    () => elements.reset.onclick(),
  ]) {
    key('KeyQ');
    key('KeyJ');
    key('KeyW');
    elements.MouseAim.onpointerdown(touch);
    elements.fire.onpointerdown({...touch,pointerId:2});
    key('KeyR');
    leave();
    assert.deepEqual(read(),{
      turn:0,tilt:0,forward:0,right:0,lift:0,lean:0,jog:false,aiming:false,
      aimX:0,aimY:0,jump:false,single:false,trigger:false,reloadAfterShot:false,
    });
  }
  assert.deepEqual(actions,['reset']);
});

test('training shares lean, crouch, ADS and diagnostics without binding F to fire', t => {
  const {read,canvas,actions} = setup(t);
  assert.equal(key('KeyQ'),false);
  assert.equal(read().lean,-1);
  up('KeyQ');
  key('KeyE');
  key('KeyX');
  key('KeyX',true);
  key('KeyF');
  key('F2');
  canvas.onpointerdown({...mouse,button:2,buttons:2});
  const frame = read();
  assert.ok(frame.aiming && frame.lean===1 && !frame.trigger);
  assert.deepEqual(actions,['crouch','diagnostics']);
});

test('the diagnostics shortcut and button toggle once per activation', t => {
  const {actions,elements,read} = setup(t,{mission:true});
  key('F2');
  key('F2',true);
  up('F2');
  elements.diagnostics.onclick();
  assert.deepEqual(actions,['diagnostics','diagnostics']);
  assert.equal(read().trigger,false);
});

test('pause clears movement, boost, aim and pending rounds before showing options or controls', t => {
  const {elements,read,controls,actions,canvas} = setup(t,{mission:true});
  key('KeyW');
  key('ShiftLeft');
  key('Space');
  elements.fire.onpointerdown(touch);
  elements.MouseAim.onpointerdown({...touch,pointerId:2});
  key('KeyR');
  key('KeyP');
  key('KeyP',true);
  assert.ok(controls.paused && elements.instructions.hidden && !elements.settings.hidden);
  key('KeyF');
  key('KeyX');
  canvas.onpointerdown(mouse);
  elements.bindings.onclick();
  assert.ok(controls.paused && elements.settings.hidden && !elements.instructions.hidden);
  elements.resume.onclick();
  assert.ok(!controls.paused);
  const idle = read(.3);
  assert.ok(!idle.jump && !idle.lift && !idle.jog && !idle.forward && !idle.trigger && !idle.aiming && !idle.reloadAfterShot);
  assert.deepEqual(actions,[]);
  canvas.onpointermove({...mouse,buttons:0,movementX:10,movementY:10});
  assert.ok(read().turn<0);
  elements.pause.onclick();
  assert.ok(controls.paused);
  key('KeyP');
  assert.ok(!controls.paused);
  elements.help.onclick();
  assert.ok(controls.paused && !elements.instructions.hidden);
  key('Escape');
  assert.ok(!controls.paused);
});

test('browser Escape pauses on lost mouse capture but the end screen stays interactive', t => {
  let over = false;
  const {controls,canvas,actions,elements} = setup(t,{isOver:()=>over});
  for (over of [false,true]) {
    document.pointerLockElement = canvas;
    document.dispatchEvent(new Event('pointerlockchange'));
    document.exitPointerLock();
    assert.equal(!!controls.paused,!over);
    if (!over) elements.resume.onclick();
  }
  key('F2');
  assert.deepEqual(actions,['diagnostics']);
  key('Escape');
  assert.ok(controls.paused);
  key('Escape');
  assert.ok(!controls.paused);
});

test('the mouse controls sync numeric input, defaults, slider and live inversion', t => {
  const settings = createMouseSettings();
  const {elements,read,canvas} = setup(t,{mouse:settings});
  const {sensitivity:number,'sensitivity-slider':slider,'invert-y':invert,'reduced-motion':motion} = elements;
  elements.pause.onclick();
  assert.equal(number.value,defaultSensitivity);
  number.valueAsNumber = 1.234;
  number.onchange();
  assert.equal(slider.value,1.234);
  number.valueAsNumber = NaN;
  number.onblur();
  assert.equal(number.value,1.234);
  number.valueAsNumber = 100;
  number.onchange();
  assert.equal(number.value,maxSensitivity);
  elements['sensitivity-default'].onclick();
  assert.equal(slider.value,defaultSensitivity);
  slider.valueAsNumber = 1.5;
  slider.oninput();
  assert.equal(number.value,1.5);
  invert.checked = motion.checked = true;
  invert.onchange();
  motion.onchange();
  assert.ok(settings.invertY && settings.reducedMotion);
  elements.resume.onclick();
  canvas.onpointermove({...mouse,buttons:0,movementX:5,movementY:5});
  const look = read();
  assert.equal(look.turn,-5*settings.gain);
  assert.equal(look.tilt,5*settings.gain);
});

test('Space and Jump use the same tap and hold, with C or Descend for downward thrust', t => {
  const {elements,read} = setup(t);
  key('Space');
  up('Space');
  assert.equal(read().jump,true);
  key('KeyJ');
  assert.equal(read().jump,true);
  assert.equal(read(.3).lift,0);
  elements.Space.onpointerdown(touch);
  assert.ok(read(.1).jump);
  assert.equal(read(.1).lift,0);
  assert.equal(read(.03).lift,1);
  elements.Space.onlostpointercapture(touch);
  assert.equal(read().lift,0);
  elements.KeyC.onpointerdown(touch);
  assert.equal(read().lift,-1);
  elements.KeyC.onpointercancel(touch);
  key('KeyC');
  assert.equal(read().lift,-1);
  up('KeyC');
  assert.equal(read().lift,0);
});

test('pushing beyond the stick rim sprints and leaves the other thumb free for a slide', t => {
  const {read,actions,elements:{stick,crouch,ShiftLeft}} = setup(t);
  const walk = {...touch,clientX:40,clientY:10};
  stick.onpointerdown(walk);
  assert.equal(read().jog,false);
  stick.onpointermove({...walk,clientY:-20});
  const run = read();
  assert.ok(run.forward && run.jog);
  crouch.onclick();
  assert.deepEqual(actions,['crouch']);
  stick.onpointermove(walk);
  assert.equal(read().jog,false);
  ShiftLeft.onpointerdown({...touch,pointerId:2});
  assert.equal(read().jog,true);
  ShiftLeft.onpointerup({...touch,pointerId:2});
  stick.onpointercancel(touch);
  assert.ok(!read().jog);
});

test('Enter and numpad Enter let keyboard users tap and hold to fire', t => {
  const {read,elements} = setup(t);
  for (const code of ['Enter','NumpadEnter']) {
    key(code);
    assert.ok(read().single);
    key(code,true);
    const burst = read();
    assert.ok(!burst.single && burst.trigger);
    up(code);
    assert.ok(!read().trigger);
    key(code);
    up(code);
    assert.ok(read().single);
    assert.ok(!read().trigger);
  }
  elements.fire.onclick({detail:0});
  assert.ok(read().single);
  assert.ok(!read().trigger);
});

test('toolbar activation, selectors, modifier chords and the guide retain normal keyboard behavior', t => {
  const {read,elements,actions} = setup(t,{mission:true});
  const focused = (tag,code,modifiers={}) => {
    const event = Object.assign(new Event('keydown',{cancelable:true}),{code,...modifiers});
    Object.defineProperty(event,'target',{value:{closest:selector=>selector.split(',').includes(tag)}});
    assert.ok(document.dispatchEvent(event));
  };
  focused('button','Enter');
  focused('a','Space');
  focused('select','ArrowUp');
  focused('select','KeyF');
  focused('canvas','KeyF',{ctrlKey:true});
  focused('canvas','KeyW',{altKey:true});
  elements.help.onclick();
  assert.ok(key('Enter') && key('KeyF') && key('KeyE'));
  elements.resume.onclick();
  const frame = read();
  assert.ok(!frame.trigger && !frame.lean && !frame.lift && !frame.tilt && !frame.forward);
  assert.deepEqual(actions,[]);
});

test('thumbs can move, lean, aim and steer a burst independently in training', t => {
  const {read,elements:{stick,fire,KeyQ,MouseAim}} = setup(t);
  const walk = {...touch,clientX:40,clientY:10};
  const lean = {...touch,pointerId:2}, aim = {...touch,pointerId:3}, shoot = {...touch,pointerId:4};
  stick.onpointerdown(walk);
  KeyQ.onpointerdown(lean);
  MouseAim.onpointerdown(aim);
  fire.onpointerdown(shoot);
  fire.onpointermove({...shoot,clientX:310});
  const first = read();
  assert.deepEqual([first.forward,first.lean,first.aiming,first.single,first.turn],[1,-1,true,true,-.02]);
  KeyQ.onpointercancel(lean);
  MouseAim.onlostpointercapture(aim);
  const next = read();
  assert.ok(next.forward && !next.lean && !next.aiming && next.trigger && !next.single);
  fire.onpointerup(shoot);
  stick.onpointercancel(walk);
  const idle = read();
  assert.ok(!idle.forward && !idle.trigger);
  assert.equal(stick.firstElementChild.style.transform,'');
});

test('touch cancellation cannot queue a shot on the following release', t => {
  const {canvas,read} = setup(t);
  canvas.onpointerdown(touch);
  canvas.onpointercancel(touch);
  canvas.onpointerup(touch);
  assert.equal(read().trigger,false);
});

test('releasing outside the canvas or while another mouse button is held ends the burst', t => {
  const {read,canvas} = setup(t);
  for (const type of ['pointerup','pointercancel','pointermove']) {
    canvas.onpointerdown(mouse);
    assert.ok(read().single);
    document.dispatchEvent(Object.assign(new Event(type),{...mouse,buttons:2}));
    assert.ok(!read().trigger);
  }
});

test('Escape dismisses a delayed pointer lock and releases firing outside the window', t => {
  const {canvas,read} = setup(t,{requestPointerLock() {}});
  canvas.onpointerdown(mouse);
  assert.ok(read().single);
  canvas.onpointerleave(mouse);
  assert.equal(read().trigger,false);
  key('Escape');
  document.pointerLockElement = canvas;
  document.dispatchEvent(new Event('pointerlockchange'));
  assert.equal(document.pointerLockElement,null);
});

test('a mouse chord stays held independently of a touch on Fire', t => {
  const {canvas,read,elements:{fire}} = setup(t);
  const finger = {...touch,pointerId:2};
  fire.onpointerdown(finger);
  assert.ok(read().single);
  canvas.onpointerdown({...mouse,button:2,buttons:2});
  canvas.onpointermove({...mouse,buttons:3});
  fire.onpointerup(finger);
  assert.ok(read().single);
  const follow = read();
  assert.ok(follow.aiming && follow.trigger);
  canvas.onpointerup(mouse);
  assert.equal(read().trigger,false);
});

test('returning from an overlay does not apply the toolbar-to-canvas delta to the aim', t => {
  const {canvas,read} = setup(t);
  canvas.onpointerenter({...mouse,relatedTarget:{}});
  canvas.onpointermove({...mouse,buttons:0,movementX:-220,movementY:-340});
  const reentry=read();
  assert.equal(reentry.turn,0);
  assert.equal(reentry.tilt,0);
  canvas.onpointermove({...mouse,buttons:0,movementX:5,movementY:9});
  assert.ok(read().turn<0);
});
