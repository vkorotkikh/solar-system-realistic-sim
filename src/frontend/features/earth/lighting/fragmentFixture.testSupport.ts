/// <reference types="node" />
import { execFileSync } from 'node:child_process';

/** Run the same isolated Mesa EGL fragment probe as the rest of the simulator. */
export function renderFragments(request: object): { renderer: string; colours: number[][] } {
  return JSON.parse(execFileSync('uv', [
    'run', '--python', '3.12', '--with-requirements', 'ci/shader-gpu-requirements.txt',
    'python', 'scripts/planet-shader-fragment.py',
  ], {
    input: JSON.stringify(request), encoding: 'utf8', timeout: 90_000,
    env: { ...process.env, LIBGL_ALWAYS_SOFTWARE: '1' },
  }));
}
