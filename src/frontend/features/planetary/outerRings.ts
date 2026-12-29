import {
  Color, DataTexture, DoubleSide, LinearFilter, LinearMipmapLinearFilter, Mesh, RingGeometry,
  ShaderMaterial, Vector2, Vector3, type MeshStandardMaterial, type Object3D,
} from 'three';

// Radial boundaries and optical depth ranges (km from the planetary centre)
// https://pds-rings.seti.org/saturn/saturn_tables.html
// https://pds-rings.seti.org/uranus/uranus_tables.html
// The fine structure and colours are illustrative, as are the circular orbits.
type RingPlanet = 'saturn' | 'uranus';
const profileBoundsKm = { saturn: [66_900, 140_612], uranus: [41_500, 51_500] } as const;
const uranusRings = [
  // Centre km, representative width km, optical depth
  [41_837, 1.5, 0.3], [42_234, 2, 0.5], [42_571, 2, 0.3],
  [44_718, 7, 0.4], [45_661, 8, 0.3], [47_176, 1.6, 0.4],
  [47_627, 3, 0.3], [48_300, 5, 0.5], [50_024, 2, 0.1], [51_149, 60, 1.3],
];

function uranusDepth(r: number, color: Color) {
  color.setHex(0x9e9d9a);
  for (const [centre, width, depth] of uranusRings) {
    // Give the narrowest ringlets a small visibility floor at planetary zoom.
    if (Math.abs(r - centre) < Math.max(32, width) / 2) return depth;
  }
  return 0;
}

function saturnDepth(r: number, color: Color) {
  const wave = Math.sin(r / 380 + Math.sin(r / 170)) * 0.12
    + Math.sin(r / 73) * 0.09 + Math.sin(r / 29 + Math.sin(r / 62)) * 0.15;
  if (r < 74_491) return 0; // D is too tenuous to resolve.
  if (r < 91_975) {
    if ((r > 77_748 && r < 77_926) || (r > 87_343 && r < 87_610)) return 0;
    color.setHex(0xb9ab99);
    return (0.10 + (r - 74_491) / 180_000) * (1 + wave * 2);
  }
  if (r < 117_570) {
    // Dense B ring. Its middle is almost opaque even face-on.
    const depth = r < 99_000 ? 1.3 : r < 104_000 ? 2.5 : r < 110_000 ? 3.6 : 2.3;
    color.setHex(0xe5d6bb).multiplyScalar(1 + wave * 0.5 + 0.065 * Math.sin(r / 1480));
    return depth * (1 + wave);
  }
  if (r < 122_050) {
    // Cassini Division contains sparse material and several true gaps.
    if (r < 117_930 || (r > 119_845 && r < 120_086)) return 0;
    color.setHex(0xa8957f);
    return 0.06 * (1 + wave * 2);
  }
  if (r < 136_770) {
    if ((r > 133_423 && r < 133_745) || (r > 136_487 && r < 136_522)) return 0;
    color.setHex(0xd4c8b5).multiplyScalar(0.97 + wave * 0.35);
    return (0.68 + 0.13 * Math.sin(r / 1460)) * (1 + wave);
  }
  color.setHex(0xe5dcd1);
  return r < 139_826 ? 0 : 0.02 + 0.18 * Math.exp(-(((r - 140_224) / 95) ** 2));
}

function radialTexture(id: RingPlanet) {
  const [inner, outer] = profileBoundsKm[id];
  const depth = id === 'saturn' ? saturnDepth : uranusDepth;
  const size = 4096;
  const data = new Uint8Array(size * 4);
  const color = new Color();
  for (let i = 0; i < size; i++) {
    const r = inner + (outer - inner) * (i + 0.5) / size;
    const alpha = 1 - Math.exp(-depth(r, color));
    // Premultiply before filtering to avoid colour bleeding across gaps.
    data[4 * i] = Math.round(255 * alpha * color.r);
    data[4 * i + 1] = Math.round(255 * alpha * color.g);
    data[4 * i + 2] = Math.round(255 * alpha * color.b);
    data[4 * i + 3] = Math.round(255 * alpha);
  }
  const texture = new DataTexture(data, size, 1);
  texture.generateMipmaps = true;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.magFilter = LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

const profileShader = /* glsl */`
  uniform sampler2D uRingProfile;
  uniform vec2 uRingLimits;
  uniform vec3 uRingSun;
  varying vec3 vRingPosition;
  vec4 ringSample(float radius) {
    float u = (radius - uRingLimits.x) / (uRingLimits.y - uRingLimits.x);
    vec4 band = texture2D(uRingProfile, vec2(u, 0.5));
    return u < 0.0 || u > 1.0 ? vec4(0.0) : band;
  }
`;

const ringFragment = /* glsl */`
  ${profileShader}
  uniform vec3 uAxes;
  varying vec3 vEye;
  varying vec3 vPole;
  void main() {
    vec4 band = ringSample(length(vRingPosition.xz));
    // Trace towards the Sun in planet radii. Soften the planet's shadow by a pixel.
    vec3 origin = vRingPosition / uAxes;
    vec3 ray = normalize(uRingSun / uAxes);
    float separation = length(origin + ray * max(0.0, -dot(origin, ray)));
    float edge = max(0.002, 0.6 * fwidth(separation));
    float light = smoothstep(1.0 - edge, 1.0 + edge, separation);
    if (band.a == 0.0) discard;
    float view = dot(normalize(vEye), vPole);
    float opacity = 1.0 - pow(1.0 - band.a, 1.0 / max(0.32, abs(view)));
    #ifdef URANIAN_RINGS
      // Boost the contrast of unresolved, subpixel ringlets at overview zoom.
      opacity = pow(opacity, 0.68);
    #endif
    float litSide = smoothstep(-0.04, 0.04, sign(view) * uRingSun.y);
    float scattering = mix(1.0 - 0.84 * band.a, 1.0, litSide);
    float irradiance = 0.012 + light * (0.15 + 0.69 * sqrt(abs(uRingSun.y))) * scattering;
    gl_FragColor = vec4((band.rgb / band.a) * irradiance, opacity);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

// Intersect each solar ray from Saturn with the same profile used above.
// Only attenuate direct sunlight. Grazing illumination fades out at equinox.
const surfaceShadow = /* glsl */`
  float elevation = abs(uRingSun.y);
  float distanceToRing = -vRingPosition.y * sign(uRingSun.y) / max(elevation, 0.0001);
  float radiusAtRing = length(vRingPosition.xz + distanceToRing * uRingSun.xz);
  float blocked = ringSample(radiusAtRing).a * smoothstep(0.0, 0.01, elevation);
  float ringTransmission = distanceToRing > 0.0 ? 1.0 - 0.90 * blocked : 1.0;
  reflectedLight.directDiffuse *= ringTransmission;
  reflectedLight.directSpecular *= ringTransmission;
`;

/** Parent the mesh to the unit globe so both zoom modes inherit its scale and pole. */
export function createOuterRings(
  id: RingPlanet, radiusKm: number | null, sun: () => Object3D | undefined, surface: MeshStandardMaterial,
  axes: Vector3,
) {
  if (radiusKm === null || !Number.isFinite(radiusKm) || radiusKm <= 0) throw new RangeError('Ring scale needs a positive planetary radius');
  const [inner, outer] = profileBoundsKm[id];
  const limits = new Vector2(inner / radiusKm, outer / radiusKm);
  const geometry = new RingGeometry(limits.x, limits.y, 512).rotateX(-Math.PI / 2);
  const texture = radialTexture(id);
  const direction = new Vector3();
  const uniforms = {
    uRingProfile: { value: texture }, uRingSun: { value: direction }, uRingLimits: { value: limits },
  };
  const material = new ShaderMaterial({
    transparent: true, depthWrite: false, side: DoubleSide, forceSinglePass: true,
    defines: id === 'uranus' ? { URANIAN_RINGS: 1 } : {},
    uniforms: { ...uniforms, uAxes: { value: axes } },
    vertexShader: /* glsl */`
      varying vec3 vRingPosition;
      varying vec3 vEye;
      varying vec3 vPole;
      void main() {
        vRingPosition = position;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vEye = -mv.xyz;
        vPole = normalize(modelViewMatrix[1].xyz);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: ringFragment,
  });
  const mesh = new Mesh(geometry, material);
  mesh.name = `${id}-rings`;
  mesh.raycast = () => {}; // Gaps must not capture clicks meant for other bodies.
  const updateSun = () => {
    direction.set(0, 0, 0);
    sun()?.getWorldPosition(direction);
    mesh.worldToLocal(direction).normalize();
  };
  mesh.onBeforeRender = updateSun;

  const previousRender = surface.onBeforeRender;
  const previousCompile = surface.onBeforeCompile;
  if (id === 'saturn') {
    surface.onBeforeRender = function (...args) {
      previousRender.apply(this, args);
      updateSun();
    };
    surface.onBeforeCompile = function (shader, renderer) {
      previousCompile.call(this, shader, renderer);
      Object.assign(shader.uniforms, uniforms);
      shader.vertexShader = 'varying vec3 vRingPosition;\n' + shader.vertexShader.replace(
        '#include <begin_vertex>', '#include <begin_vertex>\nvRingPosition = position;');
      shader.fragmentShader = profileShader + shader.fragmentShader.replace(
        '#include <lights_fragment_end>', '#include <lights_fragment_end>\n' + surfaceShadow);
    };
    surface.needsUpdate = true;
  }

  return {
    mesh,
    dispose() {
      if (id === 'saturn') {
        surface.onBeforeRender = previousRender;
        surface.onBeforeCompile = previousCompile;
        surface.needsUpdate = true;
      }
      mesh.removeFromParent();
      geometry.dispose();
      material.dispose();
      texture.dispose();
    },
  };
}
