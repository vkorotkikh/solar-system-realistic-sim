import { afterEach, describe, expect, it, vi } from 'vitest';
import { createMouseSettings } from '../../../../../backend/shipyard/Martian/assault-carrier/goliath/mouse.mjs';
import { carrierControls } from './carrierControls';

afterEach(() => vi.unstubAllGlobals());

function setup() {
  const controller = new AbortController();
  const canvas = Object.assign(new EventTarget() as HTMLCanvasElement, {
    focus() {}, hasPointerCapture:() => false, setPointerCapture() {},
  });
  vi.stubGlobal('window',new EventTarget());
  const doc = Object.assign(new EventTarget(),{activeElement:canvas,pointerLockElement:null as HTMLCanvasElement|null});
  vi.stubGlobal('document',doc);
  const state = { walking:true, seated:false };
  const calls:string[] = [];
  const controls = carrierControls(canvas,controller.signal,()=>state.walking,()=>state.seated,code=>calls.push(code));
  function send(target:EventTarget, type:string, properties:object = {}) {
    target.dispatchEvent(Object.assign(new Event(type,{ cancelable:true }),properties));
  }
  const key = (code:string, repeat=false) => send(canvas,'keydown',{code,repeat});
  const pointer = (movementX:number) => send(canvas,'pointermove',{pointerType:'mouse',movementX,movementY:0});
  return { controls,state,doc,canvas,calls,send,key,pointer,controller };
}

describe('Walk controls on the carrier', () => {
  it('keeps immediate handrail lift for crew and switches to jump then boost in armor', () => {
    const { controls,calls,key,send } = setup();
    key('Space');
    expect(controls.read(.01)).toMatchObject({jump:false,lift:1});
    controls.wear(true);
    expect(controls.read(.3)).toMatchObject({jump:false,lift:0});
    send(window,'keyup',{code:'Space'});
    key('Space');
    send(window,'keyup',{code:'Space'});
    expect(controls.read(.01)).toMatchObject({jump:true,lift:0});
    expect(controls.read(.3)).toMatchObject({jump:false,lift:0});
    key('KeyJ');
    key('KeyJ',true);
    expect(controls.read(.01)).toMatchObject({jump:true,lift:0});
    expect(controls.read(.3)).toMatchObject({jump:false,lift:0});
    expect(calls).toEqual([]);
    controls.press('Space',true,1);
    expect(controls.read(.1)).toMatchObject({jump:true,lift:0});
    expect(controls.read(.1)).toMatchObject({jump:false,lift:0});
    expect(controls.read(.03)).toMatchObject({jump:false,lift:1});
    controls.press('Space',false,1);
    key('KeyC');
    expect(controls.read(.01)).toMatchObject({jump:false,lift:-1});
    controls.reset();
    expect(controls.read(.1)).toMatchObject({jump:false,lift:0});
    key('Space');
    controls.wear(false);
    expect(controls.read(.3)).toMatchObject({jump:false,lift:0});
    controls.press('Space',true,1);
    expect(controls.read(.01)).toMatchObject({jump:false,lift:1});
  });

  it('runs with one finger without stealing a held keyboard direction', () => {
    const { controls,key,send,canvas } = setup();
    controls.wear(true);
    controls.press('ShiftLeft',true,7);
    expect(controls.read(.1)).toMatchObject({forward:1,jog:true});
    key('KeyW');
    controls.press('ShiftLeft',false,7);
    expect(controls.read(.1)).toMatchObject({forward:1,jog:false});
    key('ShiftRight');
    key('Space');
    send(canvas,'blur');
    expect(controls.read(.1)).toMatchObject({forward:0,jog:false,jump:false,lift:0});
  });

  it('uses saved mouse and motion preferences only in Goliath', () => {
    const { controls,canvas,send } = setup();
    const saved = new Map<string,string>();
    vi.stubGlobal('localStorage',{ getItem:(k:string)=>saved.get(k),setItem:(k:string,v:string)=>saved.set(k,v) });
    const mouse = createMouseSettings();
    mouse.setSensitivity(2);
    mouse.setInvertY(true);
    mouse.setReducedMotion(true);
    const look = () => {
      send(canvas,'pointermove',{pointerType:'mouse',movementX:100,movementY:100});
      return controls.read(.1);
    };
    expect(look()).toMatchObject({turn:-.3,tilt:-.3});
    controls.wear(true);
    expect(look()).toMatchObject({turn:-100*mouse.gain,tilt:100*mouse.gain});
    expect(controls.reducedMotion).toBe(true);
    controls.wear(false);
    expect(look()).toMatchObject({turn:-.3,tilt:-.3});
    expect(controls.reducedMotion).toBeUndefined();
  });

  it('turns on mouse motion, separates lean and use, and clears held input on blur', () => {
    const { controls,canvas,calls,send,key,pointer,controller } = setup();
    key('KeyE');
    key('KeyW');
    pointer(100);
    expect(controls.read(0)).toMatchObject({forward:1,lean:1,turn:-.3});
    expect(calls).toEqual([]);
    key('KeyF');
    key('KeyF',true);
    key('KeyX');
    expect(calls).toEqual(['KeyF','KeyX']);
    send(canvas,'blur');
    expect(controls.read(0)).toMatchObject({forward:0,lean:0,turn:0});
    controller.abort();
    key('KeyB');
    expect(calls).toEqual(['KeyF','KeyX']);
  });

  it('counts locked mouse deltas once and lets Esc free the pointer for the sidebar', () => {
    const { controls,canvas,doc,send,key,pointer } = setup();
    doc.pointerLockElement = canvas;
    send(doc,'pointerlockchange');
    pointer(100);
    send(doc,'mousemove',{movementX:100,movementY:0});
    expect(controls.read(.1).turn).toBeCloseTo(-.3);
    key('KeyW');
    doc.pointerLockElement = null;
    send(doc,'pointerlockchange');
    pointer(100);
    expect(controls.read(.1)).toMatchObject({forward:0,turn:0});
  });

  it('keeps seat navigation drag-only and leaves plan and stack controls alone', () => {
    const { controls,canvas,send,key,pointer,state,calls } = setup();
    state.seated = true;
    pointer(200);
    expect(controls.read(.1).turn).toBe(0);
    send(canvas,'pointerdown',{pointerId:2,button:0,clientX:40,clientY:50});
    send(canvas,'pointermove',{pointerId:2,pointerType:'touch',clientX:60,clientY:70});
    expect(controls.read(.1)).toMatchObject({turn:-.1,tilt:-.1});
    send(canvas,'pointercancel',{pointerId:2});
    send(canvas,'pointermove',{pointerId:2,pointerType:'touch',clientX:70,clientY:80});
    state.walking = false;
    key('KeyF');
    key('KeyW');
    expect(calls).toEqual([]);
    expect(controls.read(.1)).toMatchObject({forward:0,turn:0,tilt:0});
  });
});
