import { AdditiveBlending, Group, Mesh, PlaneGeometry, ShaderMaterial } from 'three';

/**
 * Unresolved plasma and camera glare at the four drive exits. Local +Z points
 * to the bow, with the origin at the centre of the nozzle plane (metres).
 * The flight scene and stand-alone shipyard use different world scales.
 */
export function createDriveGlare(nozzles: readonly (readonly number[])[]) {
  const root = new Group();
  root.name = 'Main drive glare';
  root.visible = false;
  const plane = new PlaneGeometry(174, 174);
  const material = new ShaderMaterial({
    transparent: true, depthWrite: false, blending: AdditiveBlending,
    premultipliedAlpha: true, toneMapped: false,
    uniforms: { power: { value: 0 } },
    vertexShader: `
      varying vec2 offsetM;
      varying float facing;
      void main() {
        // Work in view space. Subtracting two heliocentric positions in
        // float32 would lose the nozzle and even the entire ship.
        vec4 mouth = modelViewMatrix[3];
        vec3 forward = normalize(modelViewMatrix[2].xyz);
        vec3 ray = isOrthographic ? vec3(0., 0., -1.) : normalize(mouth.xyz);
        facing = max(dot(forward, ray), 0.);
        offsetM = position.xy;
        mouth.xy += offsetM * length(modelViewMatrix[0].xyz);
        gl_Position = projectionMatrix * mouth;
      }`,
    fragmentShader: `
      uniform float power;
      varying vec2 offsetM;
      varying float facing;
      void main() {
        // A soft, hot aperture within the 18 m bore. Direct sight down
        // the magnetic nozzle adds a much broader blue scattering lobe.
        float axial = pow(facing, 18.);
        float strength = power * smoothstep(.15, .96, facing);
        float r2 = dot(offsetM, offsetM);
        float width = 9. + 7. * power;
        float core = exp(-r2 / (width * width));
        float haze = exp(-r2 / 1120.) + .24 * exp(-r2 / 3200.);
        float streak = exp(-abs(offsetM.y) * .34 - abs(offsetM.x) * .035);
        vec3 light = vec3(1., 1.27, 1.56) * core * (1.6 + 2.6 * axial)
                   + vec3(.22, .54, 1.) * haze * (.48 + 1.08 * axial)
                   + vec3(.64, .86, 1.) * streak * axial;
        // The yard composites onto a CSS background. Fade alpha as well
        // as radiance to avoid opaque black corners on its clear canvas.
        light *= strength * (1. - smoothstep(4200., 7500., r2));
        gl_FragColor = vec4(light, min(light.b, 1.));
      }`,
  });
  for (const [x, y] of nozzles) {
    const glare = new Mesh(plane, material);
    // Leave the glare just outside the lip so the rim cannot slice
    // through the hot centre as the camera moves off axis.
    glare.position.set(x, y, -6);
    root.add(glare);
  }
  return {
    root,
    setPower(power: number) {
      root.visible = power > 0;
      material.uniforms.power.value = power;
    },
  };
}
