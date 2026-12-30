import { PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { createOperator } from '../../../../../backend/shipyard/Martian/assault-carrier/goliath/operator.mjs';
import { watchPlatform } from '../../../../../backend/shipyard/Martian/assault-carrier/watchFloor.mjs';
import { Crew } from './crew';
import { SuitCamera } from './suitCamera';
import { SuitPhysics } from './suitPhysics';
import { CarrierStance } from './carrierStance';

const coast = () => new Vector3();
const dt = 1/60;

describe('Scirocco walk stance', () => {
  it.each([false,true])('sustains lift only on a held Space and descends with C under thrust (held %s)', held => {
    const burn = () => new Vector3(0,0,-.38*9.80665);
    const crew = new Crew([],0,{ceiling:6.76});
    const suit = new SuitPhysics();
    crew.wear(suit,burn);
    const stance = new CarrierStance(crew);
    const input = createOperator();
    const step = () => crew.step(dt,stance.movement(0,input.read(dt,true)),burn);
    input.press('Space',true);
    if (!held) input.press('Space',false);
    step();
    expect(suit.jumpRemaining).toBeGreaterThan(0);
    for (let i=0; i<30; i++) step();
    expect(crew.footroom).toBeGreaterThan(.9);
    expect(suit.jumpRemaining).toBe(0);
    expect(suit.boosting).toBe(held);
    input.press('Space',false);
    input.press('KeyC',true);
    for (let i=0; i<90; i++) step();
    expect(crew.grounded).toBe(true);
    expect(suit.impactId).toBe(1);
  });

  it('runs in armor, slides along the approach, stays crouched and jumps out of crouch', () => {
    const crew = new Crew([],0,{boots:true});
    crew.position.x = -12;
    const suit = new SuitPhysics();
    crew.wear(suit,coast);
    const stance = new CarrierStance(crew);
    const run = {forward:1,right:0,lift:0,jog:true};
    function advance(yaw:number, frames:number) {
      for (let i=0; i<frames; i++) {
        crew.step(dt,stance.movement(yaw,run),coast);
        stance.update(yaw,0,dt);
      }
    }
    advance(0,240);
    expect(crew.velocity.x).toBeCloseTo(12*.44704);
    expect(suit.sprint).toBeCloseTo(1);
    stance.crouched = true;
    advance(Math.PI/2,10);
    expect(crew.velocity.x).toBeGreaterThan(4);
    expect(crew.velocity.y).toBeCloseTo(0);
    expect(suit.slide).toBeCloseTo(1);
    expect(stance.crouch).toBeCloseTo(1);
    advance(Math.PI/2,100);
    expect(suit.slide).toBe(0);
    expect(stance.crouch).toBe(1);
    expect(crew.velocity.y).toBeCloseTo(.91);
    crew.step(dt,stance.movement(0,{...run,jump:true}),coast);
    expect(stance.crouched).toBe(false);
    expect(crew.grounded).toBe(false);
    expect(suit.sprint).toBe(0);
    expect(suit.jumpRemaining).toBeGreaterThan(0);
    advance(0,20);
    expect(suit.jumpRemaining).toBe(0);
    expect(suit.sprint).toBe(0);
    crew.step(.4,stance.movement(0,{forward:0,right:0,lift:-1}),coast);
    expect(crew.velocity.z).toBeLessThan(0);
  });

  it('never gives unarmored crew a sprint or jet impulse', () => {
    const crew = new Crew([],0,{boots:true});
    const stance = new CarrierStance(crew);
    crew.step(1,stance.movement(0,{forward:1,right:0,lift:0,jog:true,jump:true}),coast);
    expect(crew.velocity.x).toBeCloseTo(2.5);
    expect(crew.grounded).toBe(true);
  });

  it.each([false,true])('keeps the soles on the Watch stairs when crouched and leaning (armor %s)', armored => {
    const crew = new Crew([],0,{ boots:true,ceiling:6.76,terrace:watchPlatform });
    crew.position.set(0,watchPlatform.top+.25,crew.eyeHeight + watchPlatform.height);
    if (armored) crew.wear(new SuitPhysics(),coast);
    const stance = new CarrierStance(crew);
    const yaw = -Math.PI/2;
    stance.crouched = true;
    for (const forward of [1,-1]) {
      // Allow extra time to brake before the uphill return.
      const frames = forward > 0 ? 250 : 275;
      for (let i=0; i<frames; i++) {
        const motion = stance.movement(yaw,{ forward,right:0,lift:0 });
        crew.step(dt,motion,coast);
        stance.update(yaw,forward,dt);
        expect(crew.grounded).toBe(true);
        expect(crew.position.x).toBeCloseTo(0);
        expect(crew.footroom).toBeCloseTo(0);
      }
      expect(crew.position.z).toBeCloseTo(crew.eyeHeight + (forward > 0 ? 0 : watchPlatform.height));
      expect(stance.eye.x*forward).toBeLessThan(-.3);
      expect(stance.eye.z).toBeLessThan(crew.position.z-.5);
    }
    expect(stance.movement(yaw,{forward:1,right:1,lift:1}).z).toBe(1);
    stance.reset();
    expect(stance.eye).toEqual(crew.position);
    expect(stance.crouch).toBe(0);
    expect(stance.lean.amount).toBe(0);
  });

  it('tracks the view heading while guarding a crouched stance against invalid movement and time', () => {
    const crew = new Crew([],0,{boots:true});
    const stance = new CarrierStance(crew);
    const forward = { forward:1,right:0,lift:0 };
    expect(stance.movement(0,forward).x).toBe(1);
    expect(stance.movement(-Math.PI/2,forward).y).toBe(-1);
    stance.crouched = true;
    stance.update(0,-1,dt);
    const before = stance.eye.clone();
    stance.update(0,-1,NaN);
    expect(stance.eye).toEqual(before);
    expect(stance.movement(NaN,{forward:Infinity,right:NaN,lift:NaN})).toEqual(new Vector3());
  });

  it('checks the chase camera boom against the wall behind the displaced shoulder', () => {
    const crew = new Crew([{x:-1.5,y:.22,hx:.1,hy:.04,angle:0}],0,{boots:true});
    crew.position.set(0,0,crew.eyeHeight);
    crew.wear(new SuitPhysics(),coast);
    const camera = new PerspectiveCamera();
    camera.up.set(0,0,1);
    const boom = new SuitCamera();
    expect(boom.follow(camera,crew,0,0)).toBe(true);
    expect(camera.position.x).toBeLessThan(-2);
    const stance = new CarrierStance(crew);
    for (let i=0; i<60; i++) stance.update(0,-1,dt);
    expect(boom.follow(camera,crew,0,0,stance.eye)).toBe(true);
    expect(camera.position.x).toBeCloseTo(-1.26);
    expect(camera.position.y).toBeGreaterThan(.2);
    crew.setBoots(false,coast);
    for (let i=0; i<60; i++) stance.update(0,-1,dt);
    expect(stance.eye).toEqual(crew.position);
  });
});
