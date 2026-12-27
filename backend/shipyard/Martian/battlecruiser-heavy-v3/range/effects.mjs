import * as T from 'three';
import { detachedPlates } from './plates.mjs';

// A pair of shots can be in flight while the preceding two impacts cool.
const bursts = 4, sparks = 112, chips = 22;
const plume = 26, flares = 18;
const forward = new T.Vector3(0, 0, 1);
const white = new T.Color(0xfff9f0);
const ice = new T.Color(0xcdeaff), copper = new T.Color(0xff892f);

// Camera-facing quads retain their world-space size when the range camera zooms.
export function particles(capacity, aspect = 1) {
  const geo = new T.InstancedBufferGeometry().copy(new T.PlaneGeometry(2, 2));
  const attr = () => new T.InstancedBufferAttribute(new Float32Array(capacity * 4), 4)
    .setUsage(T.DynamicDrawUsage);
  const centre = attr(), tint = attr();
  geo.setAttribute('centre', centre);
  geo.setAttribute('tint', tint);
  geo.instanceCount = 0;
  const material = new T.ShaderMaterial({
    transparent: true, depthWrite: false, toneMapped: false,
    blending: T.AdditiveBlending,
    uniforms: { aspect: { value: aspect } },
    vertexShader: `
      uniform float aspect;
      attribute vec4 centre, tint;
      varying vec2 p;
      varying vec4 colour;
      void main() {
        p = position.xy;
        colour = tint;
        vec4 view = modelViewMatrix * vec4(centre.xyz, 1.);
        view.xy += p * centre.w * vec2(1., aspect);
        // Bring the glow forward through its own radius so a sloping plate
        // cannot slice the billboard in half at the impact point.
        float offset = min(.55, .75*centre.w*aspect/max(.001, -view.z));
        view.z *= 1. - offset;
        if (projectionMatrix[2][3] != 0.) view.xy *= 1. - offset;
        gl_Position = projectionMatrix * view;
      }`,
    fragmentShader: `
      varying vec2 p;
      varying vec4 colour;
      void main() {
        float r = dot(p,p);
        if (r > 1.) discard;
        float a = exp(-55.*r) + .36*exp(-9.*r) + .08*(1.-r);
        gl_FragColor = vec4(colour.rgb, colour.a*a);
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new T.Mesh(geo, material);
  mesh.renderOrder = 2;
  return {
    mesh,
    add(p, radius, color, opacity) {
      const i = geo.instanceCount++;
      centre.setXYZW(i, p.x, p.y, p.z, radius);
      tint.setXYZW(i, color.r, color.g, color.b, opacity);
    },
    clear() { geo.instanceCount = 0; },
    flush() {
      mesh.visible = geo.instanceCount > 0;
      if (mesh.visible) centre.needsUpdate = tint.needsUpdate = true;
    },
  };
}

export function rangeEffects(scene, textures) {
  const plates = detachedPlates(textures);
  const glow = particles(bursts * (sparks + Math.max(plume, flares) + 2));
  const metal = new T.InstancedMesh(new T.DodecahedronGeometry(1),
    new T.MeshStandardMaterial({ metalness: .58, roughness: .67, flatShading: true }), bursts * chips);
  metal.name = 'Spall';
  const trails = new T.BufferGeometry();
  const vertices = bursts * sparks * 2;
  const positions = new T.BufferAttribute(new Float32Array(vertices * 3), 3).setUsage(T.DynamicDrawUsage);
  const colors = new T.BufferAttribute(new Float32Array(vertices * 4), 4).setUsage(T.DynamicDrawUsage);
  trails.setAttribute('position', positions);
  trails.setAttribute('color', colors);
  const streaks = new T.LineSegments(trails, new T.LineBasicMaterial({
    vertexColors: true, transparent: true, depthWrite: false, toneMapped: false,
    blending: T.AdditiveBlending,
  }));
  streaks.renderOrder = 3;
  for (const obj of [glow.mesh, metal, streaks, ...plates.meshes]) {
    obj.frustumCulled = false;
    obj.raycast = () => {};
    scene.add(obj);
  }
  // Keep the light installed at zero intensity between shots to avoid shader recompiles.
  const lamp = new T.PointLight(0xffffff, 0, 32);
  scene.add(lamp);

  const active = [];
  function emit(point, direction, kind, hit, drift) {
    if (hit?.stage === 'open') return;
    const muzzle = kind === 'flash', blast = kind === 'blast';
    const axis = direction.clone().normalize();
    if (hit?.stage === 'breached' && hit.diameter > 0) plates.release(point, axis, blast, hit, drift);
    const rotation = new T.Quaternion().setFromUnitVectors(forward, axis);
    const size = blast ? 1.45 : 1;
    const count = muzzle ? 32 : blast ? sparks : 72;
    const motes = Array.from({length: count}, () => {
      const angle = Math.random() * Math.PI * 2;
      const spread = muzzle ? .18 : blast ? 1.53 : .97;
      const theta = spread * Math.sqrt(Math.random());
      const radial = Math.sin(theta);
      const velocity = new T.Vector3(radial * Math.cos(angle), radial * Math.sin(angle), Math.cos(theta))
        .applyQuaternion(rotation).multiplyScalar((muzzle ? 54 : 34) * (.3 + Math.random()) * size);
      const seed = Math.random();
      return { velocity, seed, life: (muzzle ? .36 : 1.1) * (.42 + seed * .58) };
    });
    if (active.length === bursts) active.shift();
    active.push({ point: point.clone(), axis, size, muzzle, blast, motes, age: 0, duration: muzzle ? .36 : 2 });
    step(0);
  }

  const p = new T.Vector3(), color = new T.Color(), chip = new T.Object3D();
  function step(dt) {
    glow.clear();
    plates.step(dt);
    lamp.intensity = metal.count = 0;
    let n = 0;
    for (let i = active.length - 1; i >= 0; i--) {
      const event = active[i];
      event.age += dt;
      const t = event.age;
      if (t >= event.duration) { active.splice(i, 1); continue; }
      const { point, axis, size, muzzle, blast, motes } = event;
      const tint = muzzle ? ice : copper;
      const heat = Math.max(0, 1 - t / (muzzle ? .23 : blast ? .58 : .36)) ** 2;
      const light = heat * (muzzle ? 145 : 420 * size);
      if (light > lamp.intensity) {
        lamp.color.copy(tint);
        if (blast) lamp.color.lerp(white, heat);
        lamp.intensity = light;
        lamp.position.copy(point).addScaledVector(axis, muzzle ? 1.8 : 3);
      }
      if (heat > 0) {
        p.copy(point).addScaledVector(axis, .6);
        glow.add(p, muzzle ? 7 : (11 + 35*t) * size, tint, heat * 2);
        glow.add(p, muzzle ? 2 : (4 + 12*t) * size, color.set(0xfff6e8), heat * 2);
        if (muzzle) {
          for (let j = 0; j < plume; j++) {
            const f = j / plume;
            p.copy(point).addScaledVector(axis, .2 + f * (8 + 30*t));
            glow.add(p, 3.1 - 1.9*f, ice, heat * (1 - f) ** 2 * .9);
          }
        }
      }
      motes.forEach(({velocity, seed, life}, j) => {
        // A short, expanding spray of incandescent flecks in vacuum.
        if (blast && j < flares && heat > 0) {
          p.copy(point).addScaledVector(velocity, t * .66);
          glow.add(p, 1.2 + 2.8 * seed, color.copy(copper).lerp(white, heat), heat * 1.4);
        }
        if (!muzzle && j < chips) {
          chip.position.copy(point).addScaledVector(velocity, .52*t);
          chip.rotation.set(j + t*9, seed*24*t, j*2 - t*7);
          chip.scale.set(1, .27, .48 + seed).multiplyScalar((.08 + seed*.26) * size * (1 - t/2));
          chip.updateMatrix();
          metal.setMatrixAt(metal.count, chip.matrix);
          metal.setColorAt(metal.count++, color.set(0x807676).lerp(copper, heat));
        }
        if (t >= life) return;
        const fade = 1 - t/life;
        color.copy(tint).lerp(white, fade * seed * .6);
        // Constant velocity through vacuum. End the trail at the spark.
        p.copy(point).addScaledVector(velocity, t - Math.min(t, .13 * fade));
        positions.setXYZ(n, p.x, p.y, p.z);
        colors.setXYZW(n++, color.r, color.g, color.b, 0);
        p.copy(point).addScaledVector(velocity, t);
        positions.setXYZ(n, p.x, p.y, p.z);
        colors.setXYZW(n++, color.r, color.g, color.b, fade);
        glow.add(p, (.25 + seed*.55) * size, color, fade * Math.min(1, t * 16));
      });
    }
    trails.setDrawRange(0, n);
    streaks.visible = n > 0;
    if (n) positions.needsUpdate = colors.needsUpdate = true;
    metal.visible = metal.count > 0;
    if (metal.visible) metal.instanceMatrix.needsUpdate = metal.instanceColor.needsUpdate = true;
    glow.flush();
  }
  function reset() {
    active.length = 0;
    plates.reset();
    step(0);
  }
  reset();
  return { flash: (point, direction) => emit(point, direction, 'flash'), hit: emit, step, reset };
}
