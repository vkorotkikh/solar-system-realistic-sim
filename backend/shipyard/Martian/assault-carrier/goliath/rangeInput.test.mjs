import assert from 'node:assert/strict';
import test from 'node:test';
import { rangeInput } from './rangeInput.mjs';

const touch = {button:0,pointerType:'touch',pointerId:1,clientX:300,clientY:50};

function setup(t,{mission=false,requestPointerLock,canInteract=()=>null}={}) {
  const canvas = {
    setPointerCapture() {},requestPointerLock,
    getBoundingClientRect:()=>({left:0,top:0,width:400,height:200,right:400,bottom:200}),
  };
  const rifle = {dataset:{weapon:'rifle'}};
  const selected = [], requests = [], actions = [];
  const elements = {range:canvas,stick:{firstElementChild:{style:{}}},look:{setAttribute(){}},
    guide:{showModal(){ this.open = true; },close(){ this.open = false; }},
    fire:{dataset:{},setPointerCapture(){}}};
  globalThis.window = new EventTarget();
  globalThis.document = Object.assign(new EventTarget(),{
    getElementById:id=>elements[id] ??= {dataset:{}},
    querySelectorAll:selector=>selector==='button[data-weapon]' ? [rifle] : [],
    exitPointerLock() { this.pointerLockElement = null; this.dispatchEvent(new Event('pointerlockchange')); },
  });
  t.after(() => { delete globalThis.document; delete globalThis.window; });
  const controls = rangeInput({mission,canInteract,interact:()=>actions.push('use'),reset:()=>actions.push('reset'),
    select:name=>selected.push(name),reload:()=>requests.push(1),unlock() {}});
  function release(event) {
    canvas.onpointerup(event);
    canvas.onlostpointercapture(event);
  }
  return {canvas,rifle,selected,release,reload:elements.reload,requests,actions,elements,read:(dt=1/60)=>controls.read(dt)};
}

test('a held touch aims off centre throughout acquisition and fires once on release', t => {
  const {canvas,release,read} = setup(t);
  canvas.onpointerdown(touch);
  for (let i=0;i<30;i++) {
    // Finger jitter below the pan threshold must not build up into a drag.
    canvas.onpointermove({...touch,clientX:i%2 ? 300 : 302});
    const {aimX,aimY,turn,trigger} = read();
    assert.deepEqual([aimX,aimY,turn,trigger],[.5,.5,0,false]);
  }
  release(touch);
  const {aimX,aimY,trigger,single} = read();
  assert.deepEqual([aimX,aimY,trigger,single],[.5,.5,true,true]);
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
    press('KeyF');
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
  Object.defineProperty(event,'timeStamp',{value:performance.now()});
  return document.dispatchEvent(event);
}
const key = (code,repeat) => sendKey('keydown',code,repeat);
const up = code => sendKey('keyup',code);

test('training mouse still fires at the press position without requesting lock', t => {
  let locks = 0;
  const {canvas,read} = setup(t,{requestPointerLock(){ locks++; }});
  canvas.onpointerdown(mouse);
  canvas.onpointermove({...mouse,clientX:100,clientY:150});
  const first = read(), next = read();
  assert.deepEqual([first.aimX,first.aimY,first.single,locks],[.5,.5,true,0]);
  assert.deepEqual([next.aimX,next.aimY,next.turn,next.trigger],[-.5,-.5,0,true]);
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
  const {actions,elements,read} = setup(t,{mission:true,canInteract:()=>'breach'});
  key('KeyE');
  key('KeyE',true);
  assert.deepEqual(actions,[]);
  up('KeyE');
  elements.interact.onclick();
  key('KeyA');
  key('ArrowRight');
  assert.ok(read(NaN).turn===0);
  key('KeyF');
  const walk = read();
  assert.ok(walk.right===-1 && walk.turn<0 && walk.trigger);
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

test('a prompted E tap interacts on release, but a hold only leans even between frames', t => {
  let now = 0;
  t.mock.method(performance,'now',()=>now);
  const {read,actions} = setup(t,{mission:true,canInteract:()=>'lift'});
  key('KeyE');
  now += 180;
  assert.equal(read().lean,0);
  up('KeyE');
  assert.deepEqual(actions,['use']);
  key('KeyE');
  now += 181;
  key('KeyE',true);
  assert.equal(read().lean,1);
  up('KeyE');
  assert.equal(read().lean,0);
  key('KeyE');
  now += 181;
  up('KeyE');
  assert.deepEqual(actions,['use']);
});

test('E only activates the same prompt at press and release', t => {
  let prompt = null;
  const {actions,read} = setup(t,{mission:true,canInteract:()=>prompt});
  key('KeyE');
  prompt = 'breach';
  assert.equal(read().lean,1);
  up('KeyE');
  key('KeyE');
  prompt = 'lift';
  up('KeyE');
  key('KeyE');
  prompt = null;
  up('KeyE');
  assert.deepEqual(actions,[]);
});

test('leaving play clears held lean keys and any pending prompt', t => {
  const {actions,elements,read} = setup(t,{mission:true,canInteract:()=>'breach'});
  for (const leave of [
    () => window.dispatchEvent(new Event('blur')),
    () => document.dispatchEvent(new Event('visibilitychange')),
    () => document.exitPointerLock(),
    () => key('Escape'),
    () => { elements.help.onclick(); elements.resume.onclick(); },
    () => elements.reset.onclick(),
  ]) {
    key('KeyQ');
    key('KeyE');
    leave();
    up('KeyE');
    assert.equal(read().lean,0);
    up('KeyQ');
  }
  assert.deepEqual(actions,['reset']);
});

test('training keeps Q and E unbound', t => {
  const {read,actions} = setup(t,{canInteract:()=>'breach'});
  assert.ok(key('KeyQ') && key('KeyE'));
  assert.equal(read().lean,undefined);
  up('KeyE');
  assert.deepEqual(actions,[]);
});
