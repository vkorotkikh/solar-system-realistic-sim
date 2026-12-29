import { PerspectiveCamera, Vector3 } from 'three';
import { expect, it } from 'vitest';
import { lensPath } from './courseLens';

const bounds = { width: 800, height: 600, left: 20, right: 780, top: 20, bottom: 580 };
const camera = new PerspectiveCamera(90, 4 / 3);
const origin = new Vector3();

it('shows the projected path in a moving frame, dropping elapsed points and preserving the samples', () => {
  const eye = new Vector3(0, 50, 0);
  const path = [0, 1, 2, 3].map(time => ({ time, position: new Vector3(time - 2, time * 50, -5) }));
  const velocity = new Vector3(0, 50, 0);
  const { line, gates } = lensPath(path, eye, velocity, 1, camera, bounds);
  expect(line).toBe('M400 300L460 300');
  expect(gates).toMatch(/^M/);
  expect(path.at(-1)?.position.toArray()).toEqual([1, 150, -5]);
  expect(eye.y).toBe(50);
});

it('never draws through the bow when crossing behind the pilot or leaving the display', () => {
  const path = [[1, 0, -5], [0, 0, 1], [-1, 0, -5], [100, 0, -1], [0, 0, -5]]
    .map(([x, y, z], i) => ({ time: i + 1, position: new Vector3(x, y, z) }));
  expect(lensPath(path, origin, origin, 0, camera, bounds)).toEqual({
    line: 'M460 300M340 300M400 300', gates: '',
  });
  expect(lensPath(path, origin, origin, 5, camera, bounds)).toEqual({ line: '', gates: '' });
});
