import {
  Group, MathUtils, Mesh, NormalBlending, PlaneGeometry, ShaderMaterial, Vector3
} from 'three';
import { J2000_JD } from '../../../constants';
import { createArcadeRibbons, setArcadeScale } from './solarFlareArcade';
import { applySolarGeometryFrame } from './solarFrame';
import type { ActiveThermalEvent } from './solarThermalSampling';
import type { ThermalEvent } from './solarThermalClient';

// False color for the synthetic thermal component. Violet during cooling, cyan-white
// when hot. Neither band power nor an illustrative strand is a separate heat source.
const thermalColor = `
uniform float uHeat, uIntensity;
void emitThermal(float core, float profile) {
    vec3 glow = mix(vec3(0.47, 0.12, 1.0), vec3(0.018, 0.70, 1.0), uHeat);
    vec3 color = mix(glow, vec3(0.85, 1.0, 1.0), core * uHeat);
    gl_FragColor = vec4(color, uIntensity * profile);
    #include <colorspace_fragment>
    // Leave part of the glow additive while retaining color over the bright disk.
    #include <premultiplied_alpha_fragment>
    gl_FragColor.a *= 0.68;
}
`;

const arcadeFragment = `
${thermalColor}
varying vec2 vUv;
varying float vPhase, vCoverage;
void main() {
    float core = exp(-32.0 * vUv.y * vUv.y);
    float halo = exp(-4.5 * vUv.y * vUv.y);
    float filament = 0.78 + 0.22 * cos(25.0 * vPhase + 5.0 * vUv.x);
    float profile = (0.72 * core + 0.28 * halo) * filament;
    // Share one region's display brightness across the whole bundle.
    emitThermal(core, profile * vCoverage * (30.0 / float(ARCADE_STRANDS)));
}
`;

const footpointFragment = `
${thermalColor}
varying vec2 vLocal;
void main() {
    float r2 = dot(vLocal, vLocal);
    float core = exp(-36.0 * r2);
    float halo = exp(-5.0 * r2);
    emitThermal(core, 0.68 * core + 0.32 * halo);
}
`;

function createEmitter(event: ThermalEvent, patch: PlaneGeometry) {
  const negative = new Vector3(...event.negative).normalize();
  const positive = new Vector3(...event.positive).normalize();
  const uniforms = { uHeat: { value: 0 }, uIntensity: { value: 0 } };
  const arcade = createArcadeRibbons(negative, positive, arcadeFragment, uniforms);
  arcade.name = event.event_id;
  arcade.material.blending = NormalBlending;
  arcade.material.premultipliedAlpha = true;

  // Two tangent patches share the strand uniforms. The photosphere occludes the
  // far side and the front faces foreshorten naturally as the pair turns away.
  const material = new ShaderMaterial({
    uniforms, vertexShader: `
      varying vec2 vLocal;
      void main() {
          vLocal = position.xy;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: footpointFragment,
    transparent: true, depthWrite: false, premultipliedAlpha: true
  });
  const extent = negative.distanceTo(positive) * 0.46;
  for (const direction of [negative, positive]) {
    const foot = new Mesh(patch, material);
    foot.position.copy(direction);
    foot.quaternion.setFromUnitVectors(new Vector3(0, 0, 1), direction);
    foot.scale.setScalar(extent);
    arcade.add(foot);
  }
  return {
    arcade, uniforms,
    dispose() {
      arcade.removeFromParent();
      arcade.geometry.dispose();
      arcade.material.dispose();
      material.dispose();
    }
  };
}

/** Attach under the translating Sun node. Each event is already in solar inertial axes. */
export function createSolarThermalLayer() {
  const group = new Group();
  group.userData.bodyId = 'sun-thermal-eruptions';
  applySolarGeometryFrame(group, { inputFrame: 'SOLAR_EQUATORIAL_J2000', jdTdb: J2000_JD });
  const patch = new PlaneGeometry(2, 2);
  const emitters = new Map<string, ReturnType<typeof createEmitter>>();
  let disposed = false;

  function update(active: ActiveThermalEvent[], jdTdb: number, radiusAu: number) {
    if (disposed) return;
    for (const { arcade } of emitters.values()) arcade.visible = false;
    for (const { event, sample } of active) {
      // Smoothly extinguish residual heat below the display threshold before
      // the curve ends. Physical samples (including the quiet continuum) stay intact.
      const fraction = MathUtils.clamp(sample.thermal_excess_j / event.energy_j, 0, 1);
      const intensity = fraction * MathUtils.smoothstep(fraction, 0.0003, 0.001);
      if (!(intensity > 0)) continue;
      const id = event.event_id;
      let emitter = emitters.get(id);
      if (!emitter) {
        emitter = createEmitter(event, patch);
        emitters.set(id, emitter);
        group.add(emitter.arcade);
      }
      const { arcade, uniforms } = emitter;
      arcade.visible = true;
      arcade.rotation.z = (jdTdb - event.start_jd_tdb) * event.rotation_rad_day;
      setArcadeScale(arcade, radiusAu);
      uniforms.uIntensity.value = intensity;
      uniforms.uHeat.value = MathUtils.clamp(Math.log2(sample.temperature_k / 1e6) / 3, 0, 1);
    }
    for (const [id, emitter] of emitters) {
      if (emitter.arcade.visible) continue;
      emitter.dispose();
      emitters.delete(id);
    }
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    for (const emitter of emitters.values()) emitter.dispose();
    emitters.clear();
    patch.dispose();
    group.removeFromParent();
  }

  return { group, update, dispose };
}
