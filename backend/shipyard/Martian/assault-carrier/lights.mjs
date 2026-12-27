import {
  AdditiveBlending, BufferGeometry, Float32BufferAttribute, Mesh, ShaderMaterial, Vector2,
} from 'three';
import layout from './layout.json' with { type: 'json' };
import { angle, bowBeacon, flankPoint, podGuide } from './section.mjs';

// The lenses themselves are opaque emissive fittings in the GLB. Keep their
// optical scatter in one depth-tested draw, independent of the moving landers.
export function addNavigationLights(ship) {
  const centres = [], normals = [], corners = [], lamps = [], indices = [];
  function lamp(x, y, z, normal, width, strength) {
    const i = centres.length / 3;
    for (let j = 0; j < 4; j++) {
      centres.push(x, y, z);
      normals.push(...normal);
      lamps.push(width, strength);
    }
    corners.push(-1,-1, 1,-1, 1,1, -1,1);
    indices.push(i, i+1, i+2, i, i+2, i+3);
  }

  // Centres on the outer glass of the three bow beacons and bay fittings.
  const down = [0, -1, 0];
  lamp(0, -11.985, 182.144, [0, -.32, 1], 1.3, 1.25);
  for (const side of [-1, 1]) {
    lamp(side*bowBeacon.x, bowBeacon.y, bowBeacon.z, [0, 0, 1], 1.05, 1);
    const [x, y] = flankPoint(side, podGuide.t, podGuide.depth);
    const normal = [side*Math.cos(angle), Math.sin(angle), 0];
    for (const z of layout.podStations) lamp(x, y, z, normal, .46, .68);
    const outboard = [side, 0, 0];
    for (const z of layout.dropshipStations) {
      lamp(side*11.9, -30, z-3.5, outboard, .38, .5);
      lamp(side*10.46, -25.145, z+3.5, down, .51, .48);
    }
    lamp(side*3.15, -36.9, 142.55, down, .76, .62);
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(centres, 3));
  geometry.setAttribute('normal', new Float32BufferAttribute(normals, 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(corners, 2));
  geometry.setAttribute('lamp', new Float32BufferAttribute(lamps, 2));
  geometry.setIndex(indices);
  const viewport = new Vector2();
  const material = new ShaderMaterial({
    transparent: true, depthWrite: false, blending: AdditiveBlending,
    premultipliedAlpha: true, toneMapped: false, clipping: true,
    uniforms: { viewport: { value: viewport } },
    vertexShader: `
      uniform vec2 viewport;
      attribute vec2 lamp;
      varying vec2 offset;
      varying float gain;
      #include <clipping_planes_pars_vertex>
      void main() {
        // Use the CPU-composed model-view matrix to preserve metre offsets
        // even with both the camera and ship several AU from the origin.
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.);
        float width = lamp.x * length(modelViewMatrix[0].xyz);
        vec3 eye = isOrthographic ? vec3(0.,0.,1.) : normalize(-mvPosition.xyz);
        float facing = dot(normalize(normalMatrix * normal), eye);
        float pixel = 2. * (isOrthographic ? 1. : max(width, -mvPosition.z))
                    / (viewport.y * projectionMatrix[1][1]);
        // Fade unresolved rows at a distance and expose the lens at high zoom.
        float pixels = width / pixel;
        gain = lamp.y * smoothstep(0., .65, facing) * smoothstep(.04, .85, pixels)
             * min(1., 24. / pixels);
        offset = uv * vec2(10., 4.);
        mvPosition.xyz += eye * (.48 * width);
        if (gain > 0.) mvPosition.xy += offset * max(width, 1.25 * pixel);
        #include <clipping_planes_vertex>
        gl_Position = projectionMatrix * mvPosition;
      }`,
    fragmentShader: `
      varying vec2 offset;
      varying float gain;
      #include <clipping_planes_pars_fragment>
      void main() {
        #include <clipping_planes_fragment>
        float r2 = dot(offset, offset);
        float halo = .45 * exp(-1.1 * r2) + .16 * exp(-.25 * r2);
        float streak = exp(-.33 * abs(offset.x) - 5. * abs(offset.y));
        vec3 light = vec3(.85,.94,1.) * exp(-4. * r2)
                   + vec3(.44,.7,1.) * halo * (1. - smoothstep(9., 16., r2))
                   + vec3(.14,.36,.69) * streak * (1. - smoothstep(6., 10., abs(offset.x)));
        gl_FragColor = vec4(light * gain, min(1., light.b * gain));
      }`,
  });
  const glow = new Mesh(geometry, material);
  glow.name = 'Navigation lights';
  glow.raycast = () => {};
  glow.onBeforeRender = renderer => renderer.getSize(viewport);
  ship.add(glow);
  return glow;
}
