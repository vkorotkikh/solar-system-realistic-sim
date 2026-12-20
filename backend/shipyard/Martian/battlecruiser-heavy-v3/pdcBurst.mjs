import * as T from 'three';
import { particles } from './range/effects.mjs';

const { smoothstep } = T.MathUtils;
const hot = new T.Color(0xfffbea), gold = new T.Color(0xff9728);
const copper = new T.Color(0xff6924), white = new T.Color(0xeaf5ff);
const beat = .075;
const flashes = [3, 14].flatMap(start => Array.from({ length: 8 }, (_, i) => start + i));

// The preview clock advances by one barrel spacing per beat at full speed.
// Integrate the two ramps so every pulse lines up with the uppermost bore.
function spin(t) {
  if (t < 2) return t * t / 4;
  if (t < 22) return t - 1;
  return 24 - Math.max(0, 28 - t) ** 2 / 12;
}

// The cluster rotates under the active port. Light and ejecta stay with
// the receiver and don't get swept sideways by the next barrel.
export function pdcBurst(head, rotor, { barrels, pitchRadiusM, muzzleM, ventZM }) {
  const muzzle = new T.PointLight(0xffe8c2, 0, 4);
  const exhaust = new T.PointLight(0xffdaa4, 0, 2.4);
  const ventM = ventZM;
  muzzle.position.set(pitchRadiusM, 0, muzzleM + .16);
  exhaust.position.z = ventM - .11;
  // One active flash pair, three overlapping showers of flecks and a tracer.
  const glow = particles(640);
  glow.mesh.name = 'Point defence flash';
  glow.mesh.frustumCulled = false;
  glow.mesh.raycast = () => {};
  head.add(muzzle, exhaust, glow.mesh);
  const p = new T.Vector3();

  // Reseed at each port so scrubbing a recording reproduces the same
  // irregular lobes, including sparks from earlier pulses.
  function jet(shot, dt, power, direction, x, z, size) {
    let seed = (shot * 47 + direction) * 1237;
    const rand = () => (seed = seed * 16807 % 2147483647) / 2147483647;
    if (power > 0) {
      const length = (.5 + .21 * rand() + dt * 2) * size;
      p.set(x, 0, z + direction * length * .31);
      glow.add(p, 1.6 * size, gold, .22 * power);
      // Hot spine surrounded by shorter, diverging fingers of flame.
      for (let arm = 0; arm < 15; arm++) {
        const theta = arm * 2.4 + rand();
        const radius = arm ? size * (.1 + .23 * rand()) : 0;
        const extent = direction * length * (arm ? .33 + .63 * rand() : 1);
        for (let i = 0; i < 9; i++) {
          const f = i / 9;
          const r = radius * (.15 + f * (.64 + .51 * rand()));
          p.set(x + r * Math.cos(theta), r * Math.sin(theta), z + f * extent);
          glow.add(p, size * (.19 - .11 * f) * (.72 + .55 * rand()),
            arm === 0 || f < .37 ? hot : gold, power * (arm ? .84 : 1.72) * (1 - .39 * f));
        }
      }
    }
    // A separate stream keeps the flecks on straight paths as the jet dies.
    seed = shot * 1987 + direction;
    for (let i = 0; i < 10; i++) {
      const a = rand() * Math.PI * 2, speed = size * (1.1 + 3.2 * rand());
      const vz = direction * size * (1.2 + 6 * rand());
      const fade = 1 - dt / (.055 + .15 * rand());
      if (fade <= 0) continue;
      for (let j = 0; j < 4; j++) {
        const age = Math.max(0, dt - j * .0024);
        p.set(x + age * speed * Math.cos(a), age * speed * Math.sin(a), z + age * vz);
        glow.add(p, size * (.044 - j * .005), j ? copper : gold, fade * (1 - .25 * j));
      }
    }
  }

  function pose(seconds) {
    const t = Math.max(0, seconds) / beat;
    rotor.rotation.z = spin(t) * 2 * Math.PI / barrels;
    glow.clear();
    muzzle.intensity = exhaust.intensity = 0;
    for (const shot of flashes) {
      const dt = seconds - shot * beat;
      if (dt < 0 || dt >= .205) continue;
      const heat = smoothstep(dt, 0, .006) * (1 - smoothstep(dt, .02, .074));
      if (heat > 0) {
        muzzle.intensity = 3 * heat;
        exhaust.intensity = 1.3 * heat;
      }
      const scale = .71;
      jet(shot, dt, heat, 1, pitchRadiusM, muzzleM, scale);
      jet(shot, dt, heat, -1, 0, ventM, scale * .55);
      // A short, tapered exposure, with real parallax in the bow view.
      if (shot % 2 && dt < .075) {
        for (let i = 0; i < 60; i++) {
          const distance = 58 * dt - .009 * i;
          if (distance < 0) break;
          p.set(pitchRadiusM, 0, muzzleM + distance);
          glow.add(p, .029 - .00013 * i, white, (1 - smoothstep(i, 18, 60)) * (1 - smoothstep(dt, .05, .075)));
        }
      }
    }
    glow.flush();
    return t < 28;
  }
  pose(0);
  return pose;
}
