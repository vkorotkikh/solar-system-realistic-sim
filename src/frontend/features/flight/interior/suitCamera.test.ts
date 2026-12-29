import { PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { Crew } from './crew';
import { SuitCamera } from './suitCamera';
import { SuitPhysics } from './suitPhysics';

function setup(angle = 0) {
  const crew = new Crew([{x:0,y:0,hx:.05,hy:3,angle}]);
  crew.wear(new SuitPhysics(),() => new Vector3());
  const camera = new PerspectiveCamera();
  camera.up.set(0,0,1);
  return { crew, camera, mode:new SuitCamera() };
}

describe('Goliath chase camera', () => {
  it.each([0,Math.PI/4])('pulls in before crossing a wall at %d radians', angle => {
    const { crew, camera, mode } = setup(angle);
    const normal = new Vector3(Math.cos(angle),Math.sin(angle),0);
    crew.position.copy(normal).multiplyScalar(1.7).setZ(crew.eyeHeight);
    expect(mode.follow(camera,crew,angle,0)).toBe(true);
    expect(camera.position.dot(normal)).toBeCloseTo(.19);
    crew.position.copy(normal).multiplyScalar(.7).setZ(crew.eyeHeight);
    expect(mode.follow(camera,crew,angle,0)).toBe(false);
    expect(mode.blocked).toBe(true);
    expect(mode.follow(camera,crew,angle+Math.PI,0)).toBe(true);
    expect(mode.blocked).toBe(false);
    mode.visor = true;
    expect(mode.follow(camera,crew,angle+Math.PI,0)).toBe(false);
  });

  it('keeps the camera in the room when looking up or boosting against the ceiling', () => {
    const { crew, camera, mode } = setup();
    expect(mode.follow(camera,crew,0,1.4)).toBe(true);
    expect(camera.position.z).toBeGreaterThan(.1);
    crew.position.z = crew.ceiling - .16;
    expect(mode.follow(camera,crew,0,-1.4)).toBe(true);
    expect(camera.position.z).toBeLessThan(crew.ceiling-.1);
  });
});
