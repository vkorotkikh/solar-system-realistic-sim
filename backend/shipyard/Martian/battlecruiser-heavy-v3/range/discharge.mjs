import * as T from 'three';
import { chargeSeconds } from './cycle.mjs';
import { particles } from './effects.mjs';

const violet = new T.Color(0x8d74ef);
const white = new T.Color(0xf3f1ff);
const blue = new T.Color(0x627fff);
const { smoothstep, lerp, clamp } = T.MathUtils;

// Both banks share the same pulse travelling along local +Z. Keep the
// contact just clear of the tapered rib tips on either side of the bore.
export function railDischarge({ carriage, pivot, length }) {
  const start = length - 54.1, end = length - 4.54;
  // The contact sweeps the stationary rails. Its last curls peel away
  // during the final part of charging, before the jacket starts moving.
  const crest = .91;
  function contactZ(t) {
    // Keep some forward motion even at the ends of the eased sweep.
    const travel = lerp(Math.min(1, t / crest), smoothstep(t, 0, crest), .58);
    return lerp(start, length, travel);
  }
  const radius = z => lerp(3.92, 2.6, clamp((z - start) / (end - start), 0, 1));
  const maxSpan = 42, density = 4.6, branches = 3;
  const curls = 3, curlSteps = 24;
  const maxSteps = Math.ceil(maxSpan * density);
  const faces = [-1, 1];
  const vertices = faces.length * 2 * (branches * maxSteps + curls * curlSteps);
  const sparkCount = 360;
  const contacts = [0, 7.6, 17.2, 29.4];
  const perFace = (branches + 1) * (maxSteps + 1) + curls * (curlSteps + 1)
    + sparkCount + 18 + contacts.length * 2;
  const glow = particles(faces.length * perFace);
  const streak = particles(faces.length * contacts.length, .019);
  const wires = new T.BufferGeometry();
  const positions = new T.BufferAttribute(new Float32Array(3 * vertices), 3).setUsage(T.DynamicDrawUsage);
  const colors = new T.BufferAttribute(new Float32Array(4 * vertices), 4).setUsage(T.DynamicDrawUsage);
  wires.setAttribute('position', positions);
  wires.setAttribute('color', colors);
  const arcs = new T.LineSegments(wires, new T.LineBasicMaterial({
    vertexColors: true, depthWrite: false, transparent: true, toneMapped: false,
    blending: T.AdditiveBlending,
  }));
  for (const m of [glow.mesh, streak.mesh, arcs]) {
    m.name = 'Rail discharge';
    m.frustumCulled = false;
    m.raycast = () => {};
    m.visible = false;
  }
  carriage.add(glow.mesh, streak.mesh, arcs);

  // Stable spray for a given shot. Advancing age expands each knot into
  // free-flying sparks. Repainting a paused frame never resamples them.
  let seed = pivot.x > 0 ? 71 : 97;
  const rand = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const spray = () => Array.from({length: sparkCount}, (_, i) => {
    // A steady spray punctuated by bursts at three particular contacts.
    const born = crest * (i % 4 ? .08 + rand() * .92 : .48 + .22 * (i % 3) + (rand() - .5) * .055);
    return {
      born, z: contactZ(born), size: .12 + rand() ** 2 * .4,
      dx: 1 + rand() * 18, dy: (rand() - .5) * 26, dz: 6 + rand() * 47,
      life: .08 + rand() * .22,
    };
  });
  const banks = faces.map(side => {
    const light = new T.PointLight(0xbf99ff, 0, 27);
    carriage.add(light);
    return { side, light, motes: spray(), surface: z => side * radius(z) };
  });

  // Batch both banks in the same line and particle buffers.
  const p = new T.Vector3();
  let n = 0;
  function drawBank({ side, light, motes, surface }, mag) {
    const t = mag.progress;
    const age = Math.max(0, t - crest);
    const build = .16 * smoothstep(t, 0, .03) + .84 * Math.min(1, t / crest);
    const energy = build * (1 - smoothstep(t, crest, 1));
    const phase = t * 21 + age * 72 + (mag.fired + 1) * 13 + side * 2;
    const quench = smoothstep(age, .002, .07);
    const head = contactZ(t);
    const span = Math.min(head - start, maxSpan);
    light.position.set(surface(head) + side * 2.55, 0, head);
    light.intensity = 345 * energy;

    // A shared interior point ends one line segment and starts the next.
    const knot = (i, segments, intensity) => {
      const count = i > 0 && i < segments ? 2 : 1;
      for (let j = 0; j < count; j++) {
        positions.setXYZ(n, p.x, p.y, p.z);
        colors.setXYZW(n++, .68, .54, 1, intensity);
      }
    };
    // Let the strands break up independently between contacts. Sample
    // bends in carriage space so the whole trace won't slide with the head.
    for (let branch = 0; branch < branches && span > 0 && quench < 1; branch++) {
      const segments = Math.ceil(span * density);
      for (let i = 0; i <= segments; i++) {
        const f = i / segments, z = head - span * f;
        const bend = .55*z + phase*.44 + branch*4;
        const noise = Math.sin(7*z + branch + phase*2.6) * Math.cos(4.6*z - phase);
        const fork = (branch - 1) * (.65 + .53 * Math.cos(bend));
        const lift = (1 + Math.sin(bend + 1.5)) * (.22 + quench);
        p.set(surface(z) + side * (.18 + lift + .2*noise),
          .34 * Math.sin(.46*z + phase) + fork + .2*Math.cos(bend*3.4) + .24*noise, z);
        const charge = .5 + .32 * Math.sin(1.12*z + phase + branch) + .18*Math.cos(bend*4);
        const heat = energy * (1 - f ** 1.6) * smoothstep(charge, .13 + quench, .86 + quench);
        knot(i, segments, heat * (branch === 1 ? .74 : .41));
        if (!heat) continue;
        glow.add(p, branch === 1 ? 1.29 : .98, branch === 1 ? white : violet, heat * .13);
        if (branch === 1 && i % 3 === 1) glow.add(p, 9.6, violet, heat * .023);
      }
    }
    // The last loops of plasma lift off the lips as the long arcs die away.
    // Keep the centre free for the projectile and its separate axial flash.
    const vapour = energy * smoothstep(age, 0, .021);
    for (let j = 0; j < curls && vapour > 0; j++) {
      const spread = .25 + age * (8 - 2*j);
      for (let i = 0; i <= curlSteps; i++) {
        const f = i / curlSteps, angle = f*6.5 + j*2.4 + age*11;
        const twist = angle + .18*Math.sin(i*1.21) + .084*Math.cos(i*3);
        const x = 3.4 + (35 - 11*j)*age + spread * Math.sin(twist);
        const y = spread * (j - 1 + Math.sin(angle*1.8)*.6);
        const z = length - 2 + (84 - 38*j)*age + spread * (2*f + Math.cos(twist));
        p.set(side*x, y, z);
        const heat = vapour * Math.sin(f*Math.PI) * (.69 + .31*Math.sin(angle*3));
        knot(i, curlSteps, heat * .32);
        const hot = Math.max(0, Math.cos(angle + j - 3.6)) ** 14;
        glow.add(p, 2.5 + spread, violet, heat * (.1 + hot * .27));
      }
    }
    for (const m of motes) {
      const dt = (t - m.born) * chargeSeconds;
      if (dt < 0 || dt >= m.life) continue;
      p.set(surface(m.z) + side * (.22 + m.dx * dt), dt * m.dy, m.z + dt * m.dz);
      glow.add(p, m.size, white, .94 * energy * (1 - dt / m.life) ** 1.5);
    }
    // A white-hot contact runs along the last few ribs.
    for (let i = 1; i <= 18 && energy > 0; i++) {
      const z = head - i * .26;
      if (z < start) break;
      p.set(surface(z) + side * .45, 0, z);
      glow.add(p, 1.78, white, energy * .175 * (1 - i / 19));
    }
    // The intense contact and a few short camera streaks break up the
    // wake. The separate muzzle flash comes later, at jacket exit.
    for (const offset of contacts) {
      if (!energy || span < offset) break;
      const z = head - offset;
      p.set(surface(z) + side * .48, .34 * Math.sin(.46*z + phase), z);
      const heat = energy * (offset ? (.66 + .31 * Math.cos(phase + offset)) *
        smoothstep(span - offset, 0, 3) * (1 - quench) : 1);
      glow.add(p, offset ? 6.5 : 10, violet, heat * .33);
      glow.add(p, offset ? 1.51 : 1.95, white, heat * .86);
      streak.add(p, offset ? 24 : 33, blue, heat * .32);
    }
  }

  return function update(mag, cutaway) {
    if (cutaway || mag.phase !== 'charging') {
      for (const { light } of banks) light.intensity = 0;
      glow.mesh.visible = streak.mesh.visible = arcs.visible = false;
      return;
    }
    glow.clear();
    streak.clear();
    n = 0;
    for (const bank of banks) drawBank(bank, mag);
    arcs.visible = n > 0;
    wires.setDrawRange(0, n);
    if (n) positions.needsUpdate = colors.needsUpdate = true;
    glow.flush();
    streak.flush();
  };
}
