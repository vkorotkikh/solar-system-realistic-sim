import { Vector3 } from 'three';
import { afterAll, describe, expect, it } from 'vitest';
import {
  createGoliath, type GoliathPose,
} from '../../../../../backend/shipyard/Martian/assault-carrier/goliath/rig.mjs';
import { Crew, type Obstacle } from './crew';
import { GOLIATH, SuitPhysics } from './suitPhysics';
import { createSuitMotion } from './wornGoliath';

const idle = new Vector3();
const gravity = () => new Vector3(0,0,-.38*9.80665);

describe('worn Goliath motion', () => {
  const rig = createGoliath({detail:'rack'});
  afterAll(rig.dispose);
  const hips = rig.root.getObjectByName('Torso')!;
  const ankles = ['Left ankle','Right ankle'].map(name => rig.root.getObjectByName(name)!);
  let last: GoliathPose;
  const motion = createSuitMotion({...rig, pose(options={}) {
    last = options;
    rig.pose(options);
  }},true);

  function setup(obstacles:Obstacle[] = []) {
    const crew = new Crew(obstacles,0,{ceiling:9.6});
    crew.wear(new SuitPhysics(),gravity);
    motion.face(0);
    motion.update(crew,0,0,0,0,0);
    return crew;
  }

  it.each([30,60,120])('extends on approach and absorbs a 5 m drop once at %d Hz', fps => {
    const crew = setup();
    const rest = hips.position.z;
    const planted = ankles.map(a => a.getWorldPosition(new Vector3()));
    crew.position.z += 5;
    crew.grounded = false;
    let time = 0;
    function advance() {
      crew.step(1/fps,idle,gravity);
      time += 1/fps;
      motion.update(crew,0,time,1/fps,0,0);
    }
    let tuck = 0, approach = 0, brace = 0;
    while (!crew.grounded && time < 3) {
      advance();
      tuck = Math.max(tuck,last.airBlend!);
      if (!crew.grounded) {
        if (crew.footroom > 3) expect(last.brace).toBe(0);
        approach = last.airBlend!;
        brace = last.brace!;
      }
    }
    expect(crew.grounded).toBe(true);
    expect(tuck).toBe(1);
    expect(approach).toBeLessThan(.05);
    expect(brace).toBeGreaterThan(.9);
    expect(last).toMatchObject({brace,rebound:0});
    expect(motion.landing).toBe(0);
    let peak = 0, frame = 0, follow = 0, followFrame = 0;
    for (let i=1; i<=fps; i++) {
      advance();
      if (last.rebound! > follow) {
        follow = last.rebound!;
        followFrame = i;
      }
      if (motion.landing > peak) {
        peak = motion.landing;
        frame = i;
        expect(rest-hips.position.z).toBeGreaterThan(0);
      }
      if (i === fps/10) {
        expect(last.brace).toBeCloseTo(brace/Math.E,8);
        expect(last.rebound).toBeLessThan(peak);
      }
      ankles.forEach((ankle,index) => {
        expect(ankle.getWorldPosition(new Vector3()).distanceTo(planted[index])).toBeLessThan(1e-6);
      });
    }
    expect(frame/fps).toBeCloseTo(.1,8);
    expect(peak).toBeGreaterThan(.8);
    expect(followFrame/fps).toBeCloseTo(.2,8);
    expect(follow).toBeCloseTo(peak,8);
    expect(last.rebound).toBeLessThan(.01);
    expect(last.brace).toBeLessThan(.001);
    expect(motion.landing).toBeLessThan(.002);
    expect(hips.position.z).toBeCloseTo(rest,3);
  });

  it('tucks in a narrow aisle throughout a jump and pauses without advancing the landing', () => {
    const crew = setup([{x:4.8+GOLIATH.radius+.5,y:0,hx:.5,hy:1,angle:0}]);
    const dt = 1/60;
    crew.suit!.requestJump();
    let lifted = false, bracing = false;
    for (let i=1; i<=180; i++) {
      crew.step(dt,idle,gravity);
      const gap = motion.update(crew,0,i*dt,dt,0,0);
      expect(gap).toBe(crew.footroom);
      expect(last.clearance).toBeCloseTo(GOLIATH.radius,8);
      if (crew.velocity.z > 0) {
        expect(last.brace).toBe(0);
        if (last.airBlend === 1) lifted = true;
      } else if (!crew.grounded && last.brace! > .5) bracing = true;
      const paused = last;
      motion.update(crew,0,i*dt,0,0,0);
      expect(last).toEqual(paused);
      if (last.rebound! > .8) break;
    }
    expect(lifted).toBe(true);
    expect(bracing).toBe(true);
    expect(crew.grounded).toBe(true);
    expect(last.rebound).toBeGreaterThan(.8);
  });

  it('braces gently for a short drop', () => {
    const crew = setup();
    crew.position.z += .05;
    crew.grounded = false;
    let peak = 0, brace = 0;
    for (let i=1; i<=60; i++) {
      crew.step(1/60,idle,gravity);
      motion.update(crew,0,i/60,1/60,0,0);
      peak = Math.max(peak,last.rebound!);
      brace = Math.max(brace,last.brace!);
    }
    expect(peak).toBeGreaterThan(.1);
    expect(peak).toBeLessThan(.25);
    expect(brace).toBeGreaterThan(0);
    expect(brace).toBeLessThan(.2);
  });

  it('takes shorter steps to the side and back without turning away from the sights', () => {
    const step = (x:number,y:number) => {
      const crew = setup();
      const input = new Vector3(x,y,0).multiplyScalar(1.22/GOLIATH.walkSpeed);
      for (let i=1; i<=60; i++) {
        crew.step(1/60,input,gravity);
        motion.update(crew,0,i/60,1/60,0,0,'rifle',.1,.53,0,2);
      }
      expect(last.travelAngle).toBeCloseTo(Math.atan2(y,x));
      expect(rig.root.rotation.z).toBeCloseTo(Math.PI/2);
      expect(last).toMatchObject({weapon:'rifle',kick:.1,reload:.53,rifleSpares:0,rifleSlot:2});
      return last.stride!;
    };
    const forward = step(1,0), back = step(-1,0), left = step(0,1), right = step(0,-1);
    expect(left).toBeCloseTo(right,8);
    expect(left).toBeLessThan(back);
    expect(back).toBeLessThan(forward);
  });

  it('keeps the legs quiet during lateral drift and clears the last impact on a station reset', () => {
    const crew = setup();
    crew.position.z += 2;
    crew.grounded = false;
    crew.velocity.set(2,0,1);
    motion.update(crew,0,.3,.3,0,0);
    expect(last).toMatchObject({stride:0,airBlend:1,verticalSpeed:1});
    crew.position.z = crew.eyeHeight+.1;
    crew.velocity.z = -3;
    motion.update(crew,0,.9,.1,0,0);
    expect(last.brace).toBeGreaterThan(.8);
    crew.position.z = crew.eyeHeight;
    crew.grounded = true;
    crew.velocity.set(0,0,0);
    crew.suit!.touchDown(3);
    motion.update(crew,0,1,.1,0,0);
    motion.update(crew,0,1.1,.1,0,0);
    expect(motion.landing).toBeCloseTo(1);
    motion.face(1);
    motion.update(crew,40,0,0,1,0);
    motion.update(crew,40,.1,.1,1,0);
    expect(motion.landing).toBe(0);
    expect(last).toMatchObject({brace:0,rebound:0});
    expect(rig.root.position.z).toBeCloseTo(40);
  });
});
