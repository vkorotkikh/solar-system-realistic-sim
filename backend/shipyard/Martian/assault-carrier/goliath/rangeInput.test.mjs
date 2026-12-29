import assert from 'node:assert/strict';
import test from 'node:test';
import { rangeInput } from './rangeInput.mjs';

const touch = {button:0,pointerType:'touch',pointerId:1,clientX:300,clientY:50};

function setup(t) {
  const canvas = {
    setPointerCapture() {},
    getBoundingClientRect:()=>({left:0,top:0,width:400,height:200,right:400,bottom:200}),
  };
  const rifle = {dataset:{weapon:'rifle'}};
  const selected = [], reload = {}, requests = [];
  globalThis.window = new EventTarget();
  globalThis.document = Object.assign(new EventTarget(),{
    getElementById:id=>id==='range' ? canvas : id==='reload' ? reload : {dataset:{}},
    querySelectorAll:selector=>selector==='button[data-weapon]' ? [rifle] : [],
  });
  t.after(() => { delete globalThis.document; delete globalThis.window; });
  const controls = rangeInput({select:name=>selected.push(name),reload:()=>requests.push(1),unlock() {}});
  function release(event) {
    canvas.onpointerup(event);
    canvas.onlostpointercapture(event);
  }
  return {canvas,rifle,selected,release,reload,requests,read:()=>controls.read(1/60)};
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
