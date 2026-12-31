import { AdditiveBlending, DoubleSide, Group, Mesh, PlaneGeometry, ShaderMaterial } from 'three';
import type { MarsFlight } from './marsFlight';

/** The primary bank supplies the commanded acceleration plus the axial
 * acceleration cancelled by the assisting bank, in either direction. */
export function driveBankOutput(f: MarsFlight) {
  // Reading instantaneous acceleration updates the thermal limiter's indicator.
  const limited = f.thermal.limited;
  const g = f.axialG;
  const brakesReady = f.vehicle.brakes && f.brakeDoors === 1;
  const assist = brakesReady && g !== 0 ? (g > 0 ? f.assistBrakeG : f.assistMainG) : 0;
  f.thermal.limited = limited;
  return {
    mainG: Math.max(0, g) + assist,
    mainFractions: g > 0 ? f.driveFractions : assist > 0 ? f.assistMainFractions : undefined,
    brakeG: brakesReady ? Math.max(0, -g) + assist : 0,
    brakeFractions: g < 0 ? f.driveFractions : assist > 0 ? f.assistBrakeFractions : undefined,
  };
}

/** Apply the existing brightness curves to each nozzle's share of delivered thrust.
 * Equal shares reproduce the original bank-wide power on both displays. */
export function driveLighting(axialG: number, fractions?: readonly number[], brakeMaxG?: number) {
  const brightness = (g: number) => Math.sqrt(brakeMaxG ? Math.min(1, g / brakeMaxG) : g / (1 + g));
  return {
    power: brightness(axialG),
    jetPowers: axialG > 0 ? fractions?.map(share => brightness(axialG * fractions.length * share)) : undefined,
  };
}

/**
 * Unresolved plasma and camera glare at the drive exits. Local +Z points
 * to the bow, with the origin at the centre of the nozzle plane (metres).
 * The flight scene and stand-alone shipyard use different world scales.
 */
export function createDriveGlare(nozzles: readonly (readonly number[])[], scale = 1) {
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
  const lights = nozzles.map(([x, y], i) => {
    const glare = new Mesh(plane, i ? material.clone() : material);
    // Leave the glare just outside the lip so the rim cannot slice
    // through the hot centre as the camera moves off axis.
    glare.scale.setScalar(scale);
    glare.position.set(x, y, -6 * scale);
    root.add(glare);
    return glare;
  });
  return {
    root,
    setPower(power: number, jetPowers?: readonly number[]) {
      root.visible = power > 0;
      for (const [i, light] of lights.entries()) {
        const value = jetPowers?.[i] ?? power;
        light.visible = value > 0;
        light.material.uniforms.power.value = value;
      }
    },
  };
}

// Shared by the main drives, steering jets and the forward-facing shoulder brakes.
export function createPlumeMaterial() {
  return new ShaderMaterial({
    transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide,
    uniforms: { power: { value: 0 } },
    vertexShader: `
      varying float fade;
      varying float distanceFromExit;
      void main(){
        vec4 eye = modelViewMatrix * vec4(position,1.);
        vec3 ray = isOrthographic ? vec3(0.,0.,-1.) : normalize(eye.xyz);
        fade = abs(dot(normalize(normalMatrix * normal), ray));
        distanceFromExit = 1. - uv.y;
        gl_Position = projectionMatrix * eye;
      }`,
    fragmentShader: `
      varying float fade;
      varying float distanceFromExit;
      uniform float power;
      void main(){
        float d = distanceFromExit;
        float heat = exp(-5.*d);
        vec3 blue = mix(vec3(.14,.39,1.),vec3(.82,.97,1.),heat);
        gl_FragColor = vec4(blue, power * .62 * pow(fade,1.6) * pow(1.-d,2.3));
      }`,
  });
}
