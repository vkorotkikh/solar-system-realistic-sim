import { PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { watchPlatform } from '../../../../../backend/shipyard/Martian/assault-carrier/watchFloor.mjs';
import { Crew } from './crew';
import { SuitCamera } from './suitCamera';
import { SuitPhysics } from './suitPhysics';
import { CarrierStance } from './carrierStance';

const coast = () => new Vector3();
const dt = 1/60;

describe('Scirocco walk stance', () => {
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
