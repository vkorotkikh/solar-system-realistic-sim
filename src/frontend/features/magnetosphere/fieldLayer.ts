import {
  AdditiveBlending, BufferAttribute, BufferGeometry, DoubleSide, DynamicDrawUsage,
  Float32BufferAttribute, Group, MathUtils, Mesh, Quaternion, ShaderMaterial, Sphere, Vector3, Vector4
} from 'three';

import { radiusAtCos, type Boundary } from './boundary';

export interface FieldLayer {
  readonly group: Group;
  update(north: Vector3, boundary: Boundary): void;
  dispose(): void;
}

export function createFieldLayer(): FieldLayer {
  const group = new Group();
  const lines = dipoleLines();
  const surface = magnetopauseSurface();
  group.name = 'Earth magnetic field';
  group.add(lines.mesh, surface.mesh);
  const lastNorth = new Vector3();
  let lastNose = 0, lastAlpha = 0;
  return {
    group,
    update(north, boundary) {
      const changed = lastNose !== boundary.noseRe || lastAlpha !== boundary.alpha;
      if (changed) {
        surface.update(boundary);
        lastNose = boundary.noseRe;
        lastAlpha = boundary.alpha;
      }
      if (changed || !lastNorth.equals(north)) {
        lines.update(north, boundary);
        lastNorth.copy(north);
      }
    },
    dispose() {
      group.removeFromParent();
      group.clear();
      for (const { mesh } of [lines, surface]) {
        mesh.geometry.dispose();
        mesh.material.dispose();
      }
    }
  };
}

function luminousMesh(
  geometry: BufferGeometry, material: ShaderMaterial, name: string, fadeStartRe: number, fadeEndRe: number,
) {
  material.transparent = true;
  material.depthWrite = false;
  material.blending = AdditiveBlending;
  material.side = DoubleSide;
  material.forceSinglePass = true;
  material.uniforms.uViewportHeight = { value: 1 };
  material.uniforms.uHeightRe = { value: 0 };
  material.uniforms.uVisibility = { value: 1 };
  const mesh = new Mesh(geometry, material);
  mesh.name = name;
  const viewport = new Vector4();
  const center = new Vector3();
  mesh.onBeforeRender = (renderer, _scene, camera) => {
    // Window height sets stroke widths. Fade by the shorter dimension
    // so a portrait view framing the Moon keeps the same field contrast.
    const unit = center.setFromMatrixColumn(mesh.matrixWorld, 0).length();
    center.setFromMatrixPosition(mesh.matrixWorld).applyMatrix4(camera.matrixWorldInverse);
    const projection = camera.projectionMatrix.elements;
    const depth = projection[15] === 0 ? Math.abs(center.z) : 1; // perspective or orthographic
    const heightRe = 2 * depth / (unit * projection[5]);
    material.uniforms.uHeightRe.value = heightRe;
    const spanRe = heightRe * Math.min(1, projection[5] / projection[0]);
    material.uniforms.uVisibility.value = 1 - MathUtils.smoothstep(spanRe, fadeStartRe, fadeEndRe);
    material.uniforms.uViewportHeight.value = Math.max(1, renderer.getCurrentViewport(viewport).w / renderer.getPixelRatio());
  };
  return mesh;
}

const SEGMENTS = 224;
const SHELLS = [1.55, 2.4, 3.5, 4.9, 6.6, 8.65, 11.2, 14.5, 18.6, 24, 31];

function dipoleLines() {
  const positions = [], tangents = [], uv = [], indices = [];
  // McIlwain L in the centered dipole. https://www.spenvis.eu/help/background/magfield/rlambda.html (5)
  // Emphasize the noon-midnight meridian. Sample fewer shells at oblique longitudes.
  for (const longitude of [0, 180, 55, -55, 125, -125]) {
    const primary = longitude === 0 || longitude === 180;
    const x = Math.cos(longitude * Math.PI / 180), y = Math.sin(longitude * Math.PI / 180);
    for (let i = 0; i < SHELLS.length; ++i) {
      if (!primary && i % 2 === 0) continue;
      const L = SHELLS[i];
      const foot = Math.acos(1 / Math.sqrt(L));
      for (let j = 0; j <= SEGMENTS; ++j) {
        const latitude = foot * (2 * j / SEGMENTS - 1);
        const c = Math.cos(latitude), s = Math.sin(latitude);
        const r = L * c * c;
        // Fade the outer arcs because the centered dipole omits external
        // currents and cannot trace the actual magnetotail lobes.
        const light = (primary ? 1 : 0.28) * (1 - MathUtils.smoothstep(r, 10, 32));
        const vertex = positions.length / 3;
        for (const side of [-1, 1]) {
          positions.push(x * r * c, y * r * c, r * s);
          // Derivative with respect to latitude, divided by L cos(latitude).
          tangents.push(-3 * x * c * s, -3 * y * c * s, 1 - 3 * s * s);
          uv.push(side, light);
        }
        if (j) indices.push(vertex - 2, vertex - 1, vertex, vertex, vertex - 1, vertex + 1);
      }
    }
  }
  const geometry = new BufferGeometry();
  const points = new Float32BufferAttribute(positions, 3);
  const inside = new BufferAttribute(new Float32Array(points.count), 1).setUsage(DynamicDrawUsage);
  geometry.setAttribute('position', points);
  geometry.setAttribute('aTangent', new Float32BufferAttribute(tangents, 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  geometry.setAttribute('aInside', inside);
  geometry.setIndex(indices);
  const material = new ShaderMaterial({
    vertexShader: `
      uniform float uViewportHeight, uHeightRe, uVisibility;
      attribute vec3 aTangent;
      attribute float aInside;
      varying float vInside, vLight, vSide;
      void main() {
        vec4 eye = modelViewMatrix * vec4(position, 1.0);
        vec3 view = isOrthographic ? vec3(0.0, 0.0, 1.0) : normalize(-eye.xyz);
        vec3 tangent = normalize(mat3(modelViewMatrix) * aTangent);
        // Screen-facing ribbons retain a fine, soft core at either camera scale.
        vec2 edge = cross(view, tangent).xy;
        edge /= max(length(edge), 1e-5);
        float pixel = 2.0 * (isOrthographic ? 1.0 : abs(eye.z)) / (uViewportHeight * projectionMatrix[1][1]);
        float distant = smoothstep(45.0, 180.0, uHeightRe);
        eye.xy += uv.x * edge * pixel * mix(3.6, 2.8, distant);
        vSide = uv.x;
        vInside = aInside;
        // Limit additive overlap of converging lines near the poles at lunar scale.
        float foot = smoothstep(1.0, mix(2.4, 5.0, distant), length(position));
        // All shells in a meridian can project onto one stripe when
        // viewed edge-on. Reduce their additive overlap continuously.
        vec3 normal = normalize(mat3(modelViewMatrix) * vec3(position.y, -position.x, 0.0));
        float face = smoothstep(0.0, 0.32, abs(dot(view, normal)));
        float overlap = mix(mix(0.2, 0.055, distant), 1.0, face);
        vLight = uv.y * mix(mix(0.26, 0.04, distant), 1.0, foot) * overlap * uVisibility;
        gl_Position = projectionMatrix * eye;
      }
    `,
    fragmentShader: `
      varying float vInside, vLight, vSide;
      void main() {
        if (vInside <= 0.0) discard;
        float d2 = vSide * vSide;
        float profile = 0.81 * exp(-24.0 * d2) + 0.19 * exp(-4.6 * d2);
        float fade = smoothstep(0.0, 0.25, vInside);
        gl_FragColor = vec4(0.044, 0.91, 0.81, 0.76 * profile * fade * vLight);
        #include <colorspace_fragment>
      }
    `
  });
  const mesh = luminousMesh(geometry, material, 'Dipole field lines', 180, 450);

  const axis = new Vector3(0, 0, 1), sun = new Vector3(), point = new Vector3();
  const inverse = new Quaternion();
  function update(north: Vector3, boundary: Boundary) {
    mesh.quaternion.setFromUnitVectors(axis, north);
    // Signed fractional radial clearance keeps a proportional fade as the
    // surface compresses. Saturate just past full brightness inside the nose.
    sun.set(1, 0, 0).applyQuaternion(inverse.copy(mesh.quaternion).invert());
    for (let i = 0; i < points.count; i += 2) {
      point.fromBufferAttribute(points, i);
      const r = point.length();
      const margin = r < 0.7 * boundary.noseRe
        ? 0.3
        : Math.min(0.3, 1 - r / radiusAtCos(boundary, point.dot(sun) / r));
      inside.setX(i, margin);
      inside.setX(i + 1, margin);
    }
    inside.needsUpdate = true;
  }
  return { mesh, update };
}

const DAY_RINGS = 64;
const NIGHT_RINGS = 96;
const RINGS = DAY_RINGS + NIGHT_RINGS;
const SIDES = 128;
// Match the wind taper. The distant Shue tail is an extrapolation even
// near the Moon. See https://doi.org/10.1016/j.jastp.2018.11.002
const TAIL_RE = 120;
const circle = Array.from({ length: SIDES }, (_, j) => {
  const phi = j * 2 * Math.PI / SIDES;
  return { y: Math.cos(phi), z: Math.sin(phi) };
});

function magnetopauseSurface() {
  const geometry = new BufferGeometry();
  const count = (RINGS + 1) * SIDES;
  const points = new BufferAttribute(new Float32Array(3 * count), 3).setUsage(DynamicDrawUsage);
  const normals = new BufferAttribute(new Float32Array(3 * count), 3).setUsage(DynamicDrawUsage);
  const indices = [];
  for (let i = 0; i < RINGS; ++i) {
    for (let j = 0; j < SIDES; ++j) {
      const a = i * SIDES + j, b = i * SIDES + (j + 1) % SIDES;
      // The first ring collapses to the subsolar point.
      if (i) indices.push(a, a + SIDES, b);
      indices.push(b, a + SIDES, b + SIDES);
    }
  }
  geometry.setIndex(indices);
  geometry.setAttribute('position', points);
  geometry.setAttribute('normal', normals);
  const bounds = new Sphere();
  geometry.boundingSphere = bounds;
  const material = new ShaderMaterial({
    uniforms: { uTail: { value: TAIL_RE } },
    vertexShader: `
      varying vec3 vView, vNormal;
      varying float vX;
      void main() {
        vec4 eye = modelViewMatrix * vec4(position, 1.0);
        vNormal = normalize(normalMatrix * normal);
        vView = isOrthographic ? vec3(0.0, 0.0, 1.0) : -eye.xyz;
        vX = position.x;
        gl_Position = projectionMatrix * eye;
      }
    `,
    fragmentShader: `
      uniform float uTail, uViewportHeight, uHeightRe, uVisibility;
      varying vec3 vView, vNormal;
      varying float vX;
      void main() {
        float facing = dot(normalize(vNormal), normalize(vView));
        // Broaden the limb at lunar scale so its core survives pixel sampling.
        float sharpness = clamp(10.0 * uViewportHeight / max(1.0, uHeightRe), 35.0, 245.0);
        float rim = 0.39 * exp(-sharpness * facing * facing) + 0.105 * exp(-21.0 * facing * facing);
        float tail = smoothstep(-uTail, -32.0, vX) * uVisibility;
        // Keep the cavity transparent. A constant fill quantizes into visible
        // bands across the whole tail as it fades on an 8-bit framebuffer.
        gl_FragColor = vec4(0.13, 0.46, 1.0, tail * rim);
        #include <colorspace_fragment>
      }
    `
  });
  const mesh = luminousMesh(geometry, material, 'Magnetopause', 250, 490);

  function update(boundary: Boundary) {
    // The Shue radius diverges at theta = pi. Stop at the downstream extent
    // of the wind tracers, leaving the tail open and fading its last rings.
    let low = Math.PI / 2, high = Math.PI;
    for (let i = 0; i < 36; ++i) {
      const mid = (low + high) / 2;
      const cos = Math.cos(mid);
      if (radiusAtCos(boundary, cos) * cos > -TAIL_RE) low = mid;
      else high = mid;
    }
    // Uniform polar angles would span tens of R_E per ring far downstream.
    // Beyond the terminator sample log tan(theta / 2) as in the wind layer.
    const dh = Math.log(Math.tan(low / 2)) / NIGHT_RINGS;
    for (let i = 0; i <= RINGS; ++i) {
      const theta = i <= DAY_RINGS
        ? Math.PI / 2 * i / DAY_RINGS
        : 2 * Math.atan(Math.exp((i - DAY_RINGS) * dh));
      const c = Math.cos(theta), s = Math.sin(theta);
      const r = radiusAtCos(boundary, c);
      // An outward normal to r(theta) is e_r - (d log r/d theta) e_theta.
      const slope = boundary.alpha * s / (1 + c);
      for (let j = 0; j < SIDES; ++j) {
        const { y, z } = circle[j];
        const index = i * SIDES + j;
        points.setXYZ(index, r * c, r * s * y, r * s * z);
        normals.setXYZ(index, c + slope * s, (s - slope * c) * y, (s - slope * c) * z);
      }
      bounds.radius = r;
    }
    points.needsUpdate = normals.needsUpdate = true;
  }
  return { mesh, update };
}
