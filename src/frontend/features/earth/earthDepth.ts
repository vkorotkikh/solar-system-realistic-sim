import {
  AdditiveBlending, Material, Sprite,
  type Object3D, type PerspectiveCamera, type Scene, type WebGLRenderer,
} from 'three';
import { AU_KM } from '../../../constants';
import { CLOUD_LIFT_KM } from './cloudShell';
import { EARTH_RADIUS_KM, type EarthScale } from './earthScale';
import { WGS84 } from './terrain/shape';

const SYSTEM_FAR_AU = 20_000;
const ORBITAL_LIMIT_KM = 24 * EARTH_RADIUS_KM;

// In the host perspective projection, clip w is positive view depth in AU.
// gl_FragCoord.w is its reciprocal. Convert to km *before* adding one so a
// metre of relief survives float32 rounding. This works for crossing lines,
// points and billboards too. A single depth buffer preserves transits without
// duplicating geometry, clipping routes or clearing between far and near draws.
export const EARTH_DEPTH_GLSL = /* glsl */`
  gl_FragDepth = log2(1.0 + ${AU_KM} / gl_FragCoord.w) * ${1 / Math.log2(1 + SYSTEM_FAR_AU * AU_KM)};
`;

function depthKey(generation: number) { return `:earth-log:${generation}`; }

function useDepthVariant(material: Material, generation: number, forget: () => void) {
  const compile = material.onBeforeCompile;
  const key = material.customProgramCacheKey;
  // The default cache key is the original compile hook's source. Preserve it:
  // e.g. the asteroid belt adds instanced offsets to MeshStandardMaterial.
  const baseKey = key === Material.prototype.customProgramCacheKey ? compile.toString() : undefined;
  material.customProgramCacheKey = () => (baseKey ?? key.call(material)) + depthKey(generation);
  material.onBeforeCompile = function (shader, renderer) {
    compile.call(this, shader, renderer);
    // A wrapper also writes depth when the colour shader returns early.
    shader.fragmentShader = `#define main shadeEarthScene
${shader.fragmentShader}
#undef main
void main() {
  shadeEarthScene();
  ${EARTH_DEPTH_GLSL}
}`;
  };
  material.needsUpdate = true;

  function restore() {
    material.removeEventListener('dispose', restore);
    material.onBeforeCompile = compile;
    material.customProgramCacheKey = key;
    material.needsUpdate = true;
    forget();
  }
  material.addEventListener('dispose', restore);
  return restore;
}

/** Apply after the ordinary host clip calculation, before quadtree selection.
 * All renderables keep the same transforms, projection and camera owner. */
export function createEarthDepth(
  renderer: WebGLRenderer, scene: Scene, camera: PerspectiveCamera,
  backgroundStars: Object3D, sun?: Object3D,
) {
  const variants = new Map<Material, () => void>();
  const glow = sun?.children.find((child): child is Sprite =>
    child instanceof Sprite && child.material.blending === AdditiveBlending && !child.material.depthTest);
  const canvas = renderer.domElement;
  let active = false;
  let failed = false;
  let generation = 0;
  let warmed = false;
  let retryButton: HTMLButtonElement | undefined;
  let orbitalClip: { near: number; far: number } | undefined;
  let earthNear = 0;

  function restoreMaterials() {
    for (const restore of variants.values()) restore();
  }

  function prepare(material: Material) {
    if (material.visible && material.depthTest && !variants.has(material)) {
      variants.set(material, useDepthVariant(material, generation, () => variants.delete(material)));
    }
  }

  function prepareObject(object: Object3D) {
    // Direction-only stars force gl_Position.z = gl_Position.w. Their depth
    // must remain exactly 1 regardless of the unit direction's fake distance.
    if (object === backgroundStars) return;
    const { material } = object as Object3D & { material?: Material | Material[] };
    if (Array.isArray(material)) material.forEach(prepare);
    else if (material) prepare(material);
  }

  function setClip(near: number, far: number) {
    if (camera.near === near && camera.far === far) return;
    camera.near = near;
    camera.far = far;
    camera.updateProjectionMatrix();
  }

  function update(scale?: EarthScale, clearanceKm?: number, nearestForegroundAu = Infinity, nearLimitAu = Infinity) {
    const approaching = scale && scale.distanceKm <= ORBITAL_LIMIT_KM;
    if (glow) glow.material.depthTest = Boolean(approaching);
    if (approaching) {
      if (!orbitalClip || camera.near !== earthNear || camera.far !== SYSTEM_FAR_AU) {
        orbitalClip = { near: camera.near, far: camera.far };
      }
      // In the absence of a local sample, allow for the highest relief and
      // the 10 km shell. A closer marker or body takes precedence.
      const clearance = clearanceKm ?? scale.distanceKm - WGS84.equatorialKm - CLOUD_LIFT_KM;
      earthNear = Math.max(0.01, clearance * 0.01) / scale.kmPerAu;
      if (nearestForegroundAu > 0) earthNear = Math.min(earthNear, nearestForegroundAu * 0.5);
      earthNear = Math.min(earthNear, nearLimitAu);
      setClip(earthNear, SYSTEM_FAR_AU);
    } else if (orbitalClip) {
      if (camera.near === earthNear && camera.far === SYSTEM_FAR_AU) {
        setClip(orbitalClip.near, orbitalClip.far);
      }
      orbitalClip = undefined;
    }

    // Ship-scale clipping at GEO needs logarithmic depth to keep the terrain and clouds distinct.
    active = !failed && scale?.kmPerAu === AU_KM &&
      ((approaching && Number.isFinite(nearLimitAu)) || scale.distanceKm <= 2 * EARTH_RADIUS_KM ||
        (active && scale.distanceKm < 2.5 * EARTH_RADIUS_KM));
    if (!active && variants.size) restoreMaterials();
    const state = failed ? 'fallback' : active ? 'log' : 'orbital';
    if (canvas.dataset.earthDepth !== state) canvas.dataset.earthDepth = state;
  }

  function retry() {
    // Three caches even a failed program, so request a fresh variant.
    if (!failed) return;
    generation++;
    warmed = false;
    failed = false;
    retryButton?.remove();
    retryButton = undefined;
  }

  function render() {
    if (!active) return renderer.render(scene, camera);
    const { debug } = renderer;
    const { onShaderError, checkShaderErrors } = debug;
    let error: Error | undefined;
    try {
      // Covers late-loaded clouds, replacement terrain draws and new routes.
      scene.traverseVisible(prepareObject);
      // Link variants in parallel before any of them issue a draw. A failed
      // link must not leave INVALID_OPERATION pending for a terrain upload.
      if (!warmed) {
        renderer.compile(scene, camera);
        const gl = renderer.getContext();
        for (const candidate of renderer.info.programs ?? []) {
          if (candidate.cacheKey.endsWith(depthKey(generation)) &&
              !gl.getProgramParameter(candidate.program, gl.LINK_STATUS)) {
            throw new Error(gl.getProgramInfoLog(candidate.program) || 'Earth depth shader did not link');
          }
        }
        warmed = true;
      }
      debug.checkShaderErrors = true;
      // Later materials still go through Three's lazy link diagnostics.
      debug.onShaderError = (gl, program) => {
        error = new Error(gl.getProgramInfoLog(program) || 'Earth depth shader did not link');
      };
      renderer.render(scene, camera);
      if (!error) return;
    } catch (cause) {
      error = cause instanceof Error ? cause : new Error(String(cause));
    } finally {
      debug.onShaderError = onShaderError;
      debug.checkShaderErrors = checkShaderErrors;
    }

    // Preserve the pose and the just-packed instances. Three clears the
    // incomplete image on the next draw using the original scene background.
    console.warn('[earth] Reverting to orbital depth', error);
    failed = true;
    active = false;
    restoreMaterials();
    canvas.dataset.earthDepth = 'fallback';
    renderer.render(scene, camera);
    if (canvas.parentElement) {
      retryButton = canvas.ownerDocument.createElement('button');
      retryButton.type = 'button';
      retryButton.textContent = 'Earth depth unavailable · Retry';
      retryButton.style.cssText = 'position:absolute;left:50%;top:12%;transform:translateX(-50%);z-index:2';
      retryButton.addEventListener('click', retry, { once: true });
      canvas.parentElement.append(retryButton);
    }
  }

  return {
    update, render, retry,
    get active() { return active; },
    get safe() { return !failed; },
    dispose() {
      update();
      retryButton?.remove();
      delete canvas.dataset.earthDepth;
    },
  };
}
