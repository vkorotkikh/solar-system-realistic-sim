import {
  AdditiveBlending, InstancedMesh, Matrix4, Mesh, PlaneGeometry, ShaderMaterial,
  Vector2, Vector3, Vector4, type Material, type Object3D,
} from 'three';

// Screen-space scattering colour and the strength of the horizontal lens streak.
const scatter = new Map([
  ['running-ice', new Vector4(.23, .42, .66, .12)],
  ['running-port', new Vector4(.11, .25, .43, 0)],
  ['running-warm', new Vector4(.43, .26, .12, 0)],
  ['running-red', new Vector4(.59, .06, .025, 0)],
]);

function haloMaterial(lens: Material, tint: Vector4) {
  return new ShaderMaterial({
    transparent: true, depthWrite: false, blending: AdditiveBlending,
    premultipliedAlpha: true, toneMapped: false,
    clipping: true, clippingPlanes: lens.clippingPlanes, clipIntersection: lens.clipIntersection,
    uniforms: { tint: { value: tint }, viewport: { value: new Vector2() } },
    vertexShader: `
      uniform vec2 viewport;
      uniform vec4 tint;
      varying vec2 offset, segment;
      varying float gain, glare;
      #include <clipping_planes_pars_vertex>
      void main() {
        // Keep heliocentric translation in the CPU-computed model-view matrix.
        // One local metre can be a yard unit or a tiny fraction of an AU.
        float metre = length(modelViewMatrix[0].xyz);
        mat4 lamp = modelViewMatrix * instanceMatrix;
        vec4 mvPosition = lamp[3];
        vec3 centre = mvPosition.xyz / metre;
        vec3 axis = lamp[0].xyz / metre;
        float width = 2. * length(instanceMatrix[1].xyz);
        float depth = max(-centre.z, .01);
        vec3 ray = isOrthographic ? vec3(0., 0., -1.) : normalize(centre);
        float facing = abs(dot(normalize(lamp[2].xyz), ray));

        // Project the long axis onto the image plane. Keep subpixel ports
        // visible at cruising distance, attenuating unresolved clusters.
        float pixel = 2. * (isOrthographic ? 1. / metre : depth) / (viewport.y * projectionMatrix[1][1]);
        float size = max(width, .95 * pixel);
        // Inset the round ends by half a lens width to leave the separators dark.
        float halfLength = length(axis);
        // Bound the projected length when a nearby lamp crosses the camera plane.
        vec2 projected = axis.xy + (isOrthographic ? vec2(0.) : centre.xy * (axis.z / max(depth, halfLength + width)));
        segment = projected * max(0., 1. - .5 * width / halfLength) / size;
        // A narrow horizontal flare only resolves in close views of the brightest banks.
        glare = tint.a * smoothstep(.35, .95, facing) * smoothstep(1., 6., width / pixel);
        offset = position.xy * (abs(segment) + vec2(5. + 320. * glare, 5.));
        gain = mix(.16, 1., smoothstep(.02, .60, facing)) * min(1., (halfLength + width) / pixel);

        // Put the billboard just in front of the glass. Other hull surfaces
        // still occlude it through the opaque pass's depth buffer.
        mvPosition.xyz -= ray * (abs(dot(axis, ray)) + .6 * width) * metre;
        mvPosition.xy += offset * size * metre;
        #include <clipping_planes_vertex>
        gl_Position = projectionMatrix * mvPosition;
      }`,
    fragmentShader: `
      uniform vec4 tint;
      varying vec2 offset, segment;
      varying float gain, glare;
      #include <clipping_planes_pars_fragment>
      void main() {
        #include <clipping_planes_fragment>
        // Distance to the projected bar, in lens widths.
        float t = clamp(dot(offset, segment) / max(dot(segment, segment), .0001), -1., 1.);
        vec2 d = offset - t * segment;
        float r2 = dot(d, d);
        float lobe = .72 * exp(-2.8 * r2) + .36 * exp(-.38 * r2) + .12 * exp(-.105 * r2);
        vec3 light = tint.rgb * gain * lobe * (1. - smoothstep(14., 25., r2));
        float streak = exp(-.082 * abs(offset.x) - 2.5 * abs(offset.y));
        light += vec3(.05, .34, .94) * glare * streak;
        gl_FragColor = vec4(light, max(light.r, max(light.g, light.b)));
      }`,
  });
}

/** Add the optical effect once to a fresh yard model or flight GLB. */
export function attachHullLights(root: Object3D): void {
  const batches = new Map<Mesh, Vector4>();
  root.traverse(part => {
    const tint = scatter.get(part.userData.key);
    if (tint && part instanceof Mesh) batches.set(part, tint);
  });
  for (const [lens, tint] of batches) {
    if (Array.isArray(lens.material)) continue;
    const vertices = lens.geometry.getAttribute('position');
    const material = haloMaterial(lens.material, tint);
    const glow = new InstancedMesh(new PlaneGeometry(2, 2), material, vertices.count / 24);
    // The exporter merges 24-vertex BoxGeometry lenses in the local metre
    // frame. Corner 0 joins 5, 2 and 1 along X, Y and Z and opposes 6.
    const transform = new Matrix4();
    for (let i = 0; i < glow.count; i++) {
      const vertex = (index: number) => new Vector3().fromBufferAttribute(vertices, 24 * i + index);
      const corner = vertex(0);
      const centre = vertex(6).lerp(corner, .5);
      const [axis, width, depth] = [5, 2, 1].map(j => vertex(j).sub(corner).multiplyScalar(.5))
        .sort((a, b) => b.lengthSq() - a.lengthSq());
      const normal = new Vector3().crossVectors(axis, width).setLength(depth.length());
      glow.setMatrixAt(i, transform.makeBasis(axis, width, normal).setPosition(centre));
    }
    glow.name = lens.name + ' glow';
    glow.raycast = () => {};
    glow.onBeforeRender = renderer => { renderer.getSize(material.uniforms.viewport.value); };
    // Flight teardown visits mesh geometries and materials. Also release
    // the per-instance matrix buffer when the private quad is disposed.
    glow.geometry.addEventListener('dispose', () => glow.dispose());
    lens.add(glow);
  }
}
