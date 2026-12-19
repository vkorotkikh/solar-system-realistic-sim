import { Group, Vector3 } from 'three';
import { expect, it } from 'vitest';
import { northInBodyFrame } from './field';
import { createMagneticFrame } from './frame';

it('aligns the nose with the Sun and magnetic north with the tilted rotating globe exactly once', () => {
  const root = new Group(), earth = new Group(), tilt = new Group(), globe = new Group(), sun = new Group();
  root.add(earth, sun);
  root.rotation.z = 0.25;
  earth.add(tilt);
  tilt.rotation.x = 1.16;
  tilt.add(globe);
  globe.scale.setScalar(0.00004);
  const frame = createMagneticFrame(earth, globe, sun, 0.00004);
  earth.add(frame.group);
  for (const spin of [0, 0.8, 1, 3, 5]) {
    earth.position.set(Math.cos(spin), Math.sin(spin), 0);
    globe.rotation.y = spin;
    expect(frame.align()).toBe(true);
    const nose = frame.group.localToWorld(new Vector3(1, 0, 0));
    const center = earth.getWorldPosition(new Vector3());
    expect(nose.distanceTo(center)).toBeCloseTo(0.00004, 12);
    expect(nose.sub(center).normalize().dot(center.normalize())).toBeCloseTo(-1, 12);
    expect(frame.north.z).toBeGreaterThan(0);
    expect(frame.north.y).toBe(0);
    expect(frame.group.localToWorld(frame.north.clone()).distanceTo(globe.localToWorld(northInBodyFrame()))).toBeLessThan(1e-15);
  }
});

it('skips an unavailable ephemeris and resumes on the next valid position', () => {
  const earth = new Group(), sun = new Group();
  const frame = createMagneticFrame(earth, earth, sun, 0.00004);
  expect(frame.align()).toBe(false);
  earth.position.z = 1;
  expect(frame.align()).toBe(true);
});
