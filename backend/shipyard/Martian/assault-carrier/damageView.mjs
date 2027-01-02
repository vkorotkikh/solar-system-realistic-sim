import {
  AdditiveBlending, BufferGeometry, Color, DoubleSide, Float32BufferAttribute,
  Group, Mesh, MeshBasicMaterial, Quaternion, ShaderMaterial, Vector2, Vector3,
} from 'three';
import { createBreakup, impactRandom } from './breakup.mjs';

// Neither debris nor inspection overlays should intercept a second shot.
function effect(name, geometry, material) {
  const mesh = new Mesh(geometry, material);
  mesh.name = name;
  mesh.raycast = () => {};
  return mesh;
}

function breaches(hit) {
  const points = [{ point:hit.entry, normal:hit.entryNormal, radius:hit.breachRadius }];
  if (hit.exit) points.push({ point:hit.exit, normal:hit.exitNormal, radius:hit.breachRadius * 1.36 });
  return points;
}

function tears(holes, random) {
  const positions = [], colors = [], triangles = [];
  const color = new Color();
  for (const [side, {point, normal, radius}] of holes.entries()) {
    const orientation = new Quaternion().setFromUnitVectors(new Vector3(0,0,1), new Vector3(...normal));
    const start = positions.length / 3;
    const facets = 48, rings = 7;
    for (let i = 0; i < facets; ++i) {
      const theta = i * Math.PI * 2 / facets;
      const lip = .83 + .26 * random() + .11 * Math.cos(3 * theta);
      const curl = random() ** 2 * (side ? .74 : .25);
      const heat = random();
      function vertex(r, h, tint, alpha = 1) {
        // Lift the centre over protruding armour seams.
        const p = new Vector3(Math.cos(theta)*r, Math.sin(theta)*r, h)
          .multiplyScalar(radius);
        p.z += .12 + Math.max(0, 1 - r/2) * radius * .24;
        p.applyQuaternion(orientation);
        positions.push(point[0] + p.x, point[1] + p.y, point[2] + p.z);
        color.setHex(tint);
        colors.push(color.r, color.g, color.b, alpha);
      }
      vertex(0, 0, 0x030408);
      vertex(lip * .72, .02, 0x0d090c);
      vertex(lip * .86, curl * .65, heat > .3 ? 0xc73612 : 0x472120);
      vertex(lip * .96, curl, heat > .52 ? 0xffdc86 : 0xf55b17);
      vertex(lip * 1.15, curl * .62, heat > .84 ? 0xa4380d : 0x423537);
      vertex(lip * 1.55, .02, 0x21191b);
      vertex(1.9 + random() ** 3 * 1.6, 0, 0x211f24, 0);
      for (let j = 0; j < rings-1; ++j) {
        const a = start + i*rings + j, b = start + (i+1)%facets*rings + j;
        triangles.push(a, a+1, b+1, b+1, b, a);
      }
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions,3));
  geometry.setAttribute('color', new Float32BufferAttribute(colors,4));
  geometry.setIndex(triangles);
  return effect('Torn plating', geometry, new MeshBasicMaterial({
    vertexColors:true, transparent:true, depthWrite:false, side:DoubleSide, forceSinglePass:true, toneMapped:false,
    polygonOffset:true, polygonOffsetFactor:-1, polygonOffsetUnits:-2,
  }));
}

// Camera-facing quads share a buffer. Construct them in eye space in the
// shader so local metre offsets survive the AU-scale flight transform.
function quads() {
  const positions = [], axes = [], uv = [], sizes = [], indices = [];
  return {
    add(point, axis, width, span) {
      const i = positions.length / 3;
      for (let j=0; j<4; ++j) {
        positions.push(...point);
        axes.push(...axis);
        sizes.push(width, span);
      }
      uv.push(-1,-1, 1,-1, 1,1, -1,1);
      indices.push(i,i+1,i+2, i,i+2,i+3);
    },
    geometry() {
      const geometry = new BufferGeometry();
      geometry.setAttribute('position', new Float32BufferAttribute(positions,3));
      geometry.setAttribute('axis', new Float32BufferAttribute(axes,3));
      geometry.setAttribute('size', new Float32BufferAttribute(sizes,2));
      geometry.setAttribute('uv', new Float32BufferAttribute(uv,2));
      geometry.setIndex(indices);
      return geometry;
    },
  };
}

const lifetime = 2.1;

function ejecta(holes, random) {
  const sprites = quads();
  for (const { point, normal, radius } of holes) {
    const n = new Vector3(...normal);
    const rotate = new Quaternion().setFromUnitVectors(new Vector3(0,0,1), n);
    const centre = n.multiplyScalar(.7 * radius).add(new Vector3(...point)).toArray();
    sprites.add(centre, [0,0,0], 8 + 3.8 * radius, 0);
    for (let i=0; i<52; ++i) {
      const theta = 2 * Math.PI * random();
      const drift = new Vector3(Math.cos(theta), Math.sin(theta), .14 + 2 * random() ** 2)
        .normalize().applyQuaternion(rotate).multiplyScalar((6 + 6*radius) * (.4 + 2.6*random()));
      sprites.add(centre, drift.toArray(), .09 + random() * .28, .36 + random() * (lifetime - .36));
    }
  }
  const spray = effect('Impact flash and ejecta', sprites.geometry(), new ShaderMaterial({
    transparent:true, depthWrite:false, blending:AdditiveBlending,
    premultipliedAlpha:true, toneMapped:false, clipping:true,
    uniforms: { age: { value:0 } },
    vertexShader:`
      uniform float age;
      attribute vec3 axis;
      attribute vec2 size;
      varying vec2 offset;
      varying float life;
      #include <clipping_planes_pars_vertex>
      void main() {
        float metre = length(modelViewMatrix[0].xyz);
        vec4 mvPosition = modelViewMatrix * vec4(position + axis * age, 1.);
        offset = uv;
        life = size.y;
        if (life > 0.) {
          vec2 v = (mat3(modelViewMatrix) * axis).xy / metre;
          vec2 d = v / max(.01, length(v));
          mvPosition.xy += metre * (uv.x * d * (.06 * length(v) + size.x)
                             + uv.y * vec2(-d.y, d.x) * size.x);
        } else {
          mvPosition.xy += metre * size.x * uv;
        }
        #include <clipping_planes_vertex>
        gl_Position = projectionMatrix * mvPosition;
      }`,
    fragmentShader:`
      uniform float age;
      varying vec2 offset;
      varying float life;
      #include <clipping_planes_pars_fragment>
      void main() {
        #include <clipping_planes_fragment>
        float r2 = dot(offset, offset);
        vec3 light;
        if (life > 0.) {
          float t = min(1., age / life);
          vec3 hot = mix(vec3(1.6,1.1,.72), vec3(1.,.19,.03), t);
          light = hot * (1. - smoothstep(.24, 1., t)) * (1. - smoothstep(.05, 1., r2));
        } else {
          float wave = (sqrt(r2) - .08 - age * 1.48) * 28.;
          float shock = exp(-wave * wave) * (1. - smoothstep(.05, .57, age));
          float core = exp(-26. * r2 - age * 6.);
          float glow = exp(-4.5 * r2 - age * 3.) * (1. - smoothstep(.68, 1., r2));
          light = vec3(2.5,2.,1.6) * core + vec3(1.,.28,.056) * (glow + shock * .62);
        }
        gl_FragColor = vec4(light, min(1., light.r));
      }`,
  }));
  spray.frustumCulled = false;
  spray.renderOrder = 2;
  return spray;
}

// X-ray layer for the inspection cut. Keep the whole path, even if a
// clipping plane removed the entry side. Widths are in CSS pixels.
function trace(hit) {
  const sprites = quads();
  if (hit.kind === 'blast') sprites.add(hit.end, hit.end, hit.radius, -2);
  sprites.add(hit.entry, hit.end, 4, -1);
  for (const part of hit.affected) {
    sprites.add(part.point, part.point, 4 + 3 * part.loss, 0);
  }
  // Use nested diameters so both ends remain visible looking along a track.
  sprites.add(hit.entry, hit.entry, 13, 1);
  sprites.add(hit.end, hit.end, 9, hit.exit ? 2 : 3);
  const viewport = new Vector2();
  const path = effect('Penetration trace', sprites.geometry(), new ShaderMaterial({
    transparent:true, depthWrite:false, depthTest:false, toneMapped:false,
    uniforms: { viewport:{ value:viewport }, opacity:{ value:1 } },
    vertexShader:`
      uniform vec2 viewport;
      attribute vec3 axis;
      attribute vec2 size;
      varying vec2 offset;
      varying float mark;
      varying float widthPx;
      void main() {
        vec4 a = projectionMatrix * (modelViewMatrix * vec4(position, 1.));
        mark = size.y;
        widthPx = size.x;
        offset = uv * size.x;
        vec2 delta = offset;
        if (mark == -2.) {
          // Project the physical blast radius into the screen plane.
          float metre = length(modelViewMatrix[0].xyz);
          float pixels = .5 * viewport.y * projectionMatrix[1][1] * metre / a.w;
          delta *= pixels;
          offset = uv;
        } else if (mark < 0.) {
          vec4 b = projectionMatrix * (modelViewMatrix * vec4(axis, 1.));
          if (a.w <= 0. || b.w <= 0.) { gl_Position = vec4(2.,2.,2.,1.); return; }
          vec2 span = (b.xy / b.w - a.xy / a.w) * viewport * .5;
          float t = .5 + .5 * uv.x;
          a = mix(a, b, t);
          delta = vec2(-span.y, span.x) * offset.y / max(.01, length(span));
          offset.x = t * length(span);
        }
        a.xy += 2. * delta * a.w / viewport;
        gl_Position = a;
      }`,
    fragmentShader:`
      uniform float opacity;
      varying vec2 offset;
      varying float mark;
      varying float widthPx;
      void main() {
        vec3 ink = vec3(.095,.04,.045);
        vec3 amber = vec3(1.,.7,.22);
        vec3 hot = vec3(1.,.31,.13);
        float alpha;
        vec3 color;
        if (mark == -2.) {
          float r = length(offset);
          float width = max(fwidth(r), .001);
          float rim = 1. - smoothstep(width * .5, width * 2., abs(.98 - r));
          color = mix(hot, amber, rim);
          alpha = (.2 * (1. - r) + .65 * rim) * (1. - smoothstep(.98,1.,r));
        } else if (mark < 0.) {
          float d = abs(offset.y);
          float notch = abs(mod(offset.x + d, 32.) - 16.);
          float core = 1. - smoothstep(1., 2., d);
          float arrow = 1. - smoothstep(1., 2., notch);
          color = mix(ink, amber, core);
          color = mix(color, vec3(1.,.96,.82), arrow);
          alpha = (1. - smoothstep(3.,4.,d)) * max(.82,arrow);
        } else if (mark == 0.) {
          float d = (abs(offset.x) + abs(offset.y)) * 5. / widthPx;
          color = mix(hot, ink, smoothstep(2., 3.5, d));
          alpha = 1. - smoothstep(3.5,5.,d);
        } else {
          float r = length(offset);
          float stroke = 1. - smoothstep(.55,1.5, abs(r - widthPx + 3.5));
          float dotMark = 1. - smoothstep(2.,3.,r);
          bool tick = min(abs(offset.x), abs(offset.y)) < .8;
          if (mark == 2. && tick) stroke = 0.;
          if (mark == 3. && tick) dotMark = 1. - smoothstep(4.,5.,r);
          color = mix(ink, mark == 1. ? amber : hot, max(stroke,dotMark));
          alpha = 1. - smoothstep(widthPx - 2., widthPx - .5,r);
        }
        gl_FragColor = vec4(color, alpha * opacity);
      }`,
  }));
  path.frustumCulled = false;
  path.onBeforeRender = renderer => renderer.getSize(viewport);
  return path;
}

export function createDamageView(damage) {
  const group = new Group();
  group.name = 'Scirocco damage';
  const effects = new Map();
  const breakup = damage && createBreakup(group, damage);
  let active = true;
  const reducedMotion = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');

  function add(hit) {
    const random = impactRandom(hit.id);
    const holes = breaches(hit);
    const scar = tears(holes, random), spray = ejecta(holes, random), path = trace(hit);
    group.add(scar, spray, path);
    effects.set(hit, { scar, spray, path });
  }

  function setActive(visible) {
    active = group.visible = visible;
    breakup?.setActive(visible);
  }

  function update(history, dtSeconds, cutaway = false, paused = false) {
    if (!active && history.length) return false;
    for (const [hit, meshes] of effects) {
      if (history.includes(hit)) continue;
      for (const mesh of Object.values(meshes)) {
        group.remove(mesh);
        mesh.geometry.dispose();
        mesh.material.dispose();
      }
      effects.delete(hit);
    }
    const dt = Number.isFinite(dtSeconds) ? Math.max(0,dtSeconds) : 0;
    const reduced = reducedMotion?.matches;
    let animating = breakup?.update(history,dt,reduced,paused) ?? false;
    const elapsed = reduced ? lifetime : dt;
    for (const hit of history) {
      if (!effects.has(hit)) add(hit);
      const { scar, spray, path } = effects.get(hit);
      // A rail may shear off just one side. Keep the surviving breach and
      // the historical inspection trace without leaving a decal in space.
      if (breakup && (hit.entryPartId || hit.exitPartId)) {
        const entry = !breakup.cutSurface(hit.entryPartId);
        const exit = hit.exit && !breakup.cutSurface(hit.exitPartId);
        const count = scar.geometry.index.count / (hit.exit ? 2 : 1);
        scar.visible = Boolean(entry || exit);
        scar.geometry.setDrawRange(entry ? 0 : count, entry && exit ? count*2 : count);
      }
      const age = spray.material.uniforms.age;
      age.value = Math.min(lifetime, age.value + elapsed);
      spray.visible = age.value < lifetime;
      animating ||= spray.visible;
      const latest = hit === history.at(-1);
      path.visible = cutaway;
      path.renderOrder = latest ? 5 : 4;
      path.material.uniforms.opacity.value = latest ? 1 : .47;
    }
    return animating;
  }

  // Restore the raycast surface synchronously, even if another shot lands
  // between the repair command and the next animation frame.
  const unsubscribe = damage?.onReset?.(reason => {
    if (reason === 'unbind') breakup.detach();
    else update([],0);
  });
  function dispose() {
    unsubscribe?.();
    update([], 0);
    group.removeFromParent();
  }
  return { group, update, setActive, dispose };
}
