import { PerspectiveCamera, Vector3 } from 'three';
import { expect, it } from 'vitest';
import { AU_M } from '../../../constants';
import { lensPath } from './courseLens';
import { projectPilotCue } from './pilotProjection';

const bounds = { width: 800, height: 600, left: 20, right: 780, top: 20, bottom: 580 };
const camera = new PerspectiveCamera(90, 4 / 3);
const origin = new Vector3();

it('shows the projected path in a moving frame, dropping elapsed points and preserving the samples', () => {
  const ship = new Vector3(0, 50, 0);
  const path = [0, 1, 2, 3].map(time => ({ time, position: new Vector3(time - 2, time * 50, -5) }));
  const velocity = new Vector3(0, 50, 0);
  const { line, gates } = lensPath(path, ship, velocity, 1, camera, bounds);
  expect(line).toBe('M400 300L460 300');
  expect(gates).toMatch(/^M/);
  expect(path.at(-1)?.position.toArray()).toEqual([1, 150, -5]);
  expect(ship.y).toBe(50);
});

it('keeps a straight coast on VEL when the ship points off course and the eye is ahead of its mass centre', () => {
  const view = camera.clone();
  view.position.z = -300 / AU_M;
  const velocity = new Vector3(20, 0, -100);
  const path = [0, 1, 2, 5].map(time => ({ time, position: velocity.clone().multiplyScalar(time) }));
  const cue = projectPilotCue(velocity, view, bounds)!;
  expect(cue).toMatchObject({ kind: 'visible', x: 460, y: 300 });
  expect(lensPath(path, origin, origin, 0, view, bounds)).toEqual({
    line: 'M460 300L460 300L460 300', gates: '',
  });
});

it('uses the propagated reference at the display time, including between samples', () => {
  const path = [0, 5, 10, 15].map(time => {
    const referenceCentre = new Vector3(4 * AU_M + 50 * time + time ** 2, 0, 0);
    const position = referenceCentre.clone().add(new Vector3(0, 2e6, -20 * time));
    return { time, position, referenceCentre };
  });
  const velocity = new Vector3(50, 0, 0);
  const snapshot = structuredClone(path);
  for (const age of [5, 7.5]) {
    const ship = path[1].position.clone().lerp(path[2].position, (age - 5) / 5);
    expect(lensPath(path, ship, velocity, age, camera, bounds)).toEqual({
      line: 'M400 300L400 300', gates: '',
    });
  }
  expect(path).toEqual(snapshot);
});

it('never draws through the bow when crossing behind the pilot or leaving the display', () => {
  const path = [[1, 0, -5], [0, 0, 1], [-1, 0, -5], [100, 0, -1], [0, 0, -5]]
    .map(([x, y, z], i) => ({ time: i + 1, position: new Vector3(x, y, z) }));
  expect(lensPath(path, origin, origin, 0, camera, bounds)).toEqual({
    line: 'M460 300M340 300M400 300', gates: '',
  });
  expect(lensPath(path, origin, origin, 5, camera, bounds)).toEqual({ line: '', gates: '' });
});
