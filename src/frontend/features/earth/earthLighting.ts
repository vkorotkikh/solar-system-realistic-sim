import { NoColorSpace, RepeatWrapping, Texture, type ShaderMaterial, type WebGLRenderer } from 'three';
import { AtmosphereResources } from './lighting/atmosphere';
import { AtmosphereShell } from './lighting/atmosphereShell';
import { lightEarthSurface } from './lighting/surfaceLighting';
import type { PlanetQuadtree } from './quadtreeLOD';

const base = import.meta.env.BASE_URL.replace(/\/?$/, '/');
const nightUrl = `${base}textures/surfaces/earth_night_blackmarble_8192.jpg`;

function upload(renderer: WebGLRenderer, texture: Texture) {
  const gl = renderer.getContext();
  if (gl.isContextLost()) throw new Error('WebGL context lost');
  renderer.initTexture(texture);
  const error = gl.getError();
  if (error !== gl.NO_ERROR) throw new Error(`Earth lighting texture upload failed (${error})`);
}

async function loadNight(renderer: WebGLRenderer, signal: AbortSignal) {
  if (renderer.capabilities.maxTextureSize < 8192) throw new Error('Night texture exceeds device limit');
  const response = await fetch(nightUrl, { signal });
  if (!response.ok) throw new Error(`Night map unavailable (HTTP ${response.status})`);
  // Three cannot flip an ImageBitmap at upload. Match the raw, north-up
  // equirectangular imagery and repeat longitude at the antimeridian.
  const bitmap = await createImageBitmap(await response.blob(), {
    imageOrientation: 'flipY', colorSpaceConversion: 'none',
  });
  const texture = new Texture(bitmap);
  texture.addEventListener('dispose', () => bitmap.close());
  try {
    signal.throwIfAborted();
    if (bitmap.width !== 8192 || bitmap.height !== 4096) throw new Error('Unexpected night texture size');
    texture.flipY = false;
    texture.wrapS = RepeatWrapping;
    texture.colorSpace = NoColorSpace;
    texture.anisotropy = renderer.capabilities.getMaxAnisotropy();
    texture.needsUpdate = true;
    upload(renderer, texture);
    return texture;
  } catch (error) {
    texture.dispose();
    throw error;
  }
}

/** Three r182's compile() returns materials even on a link failure. Inspect
 * their actual WebGL programs before publishing either half of the effect. */
function checkLinked(renderer: WebGLRenderer, material: ShaderMaterial) {
  const gl = renderer.getContext();
  const properties = renderer.properties.get(material) as { currentProgram?: { program?: WebGLProgram } };
  const program = properties.currentProgram?.program;
  if (!program || !gl.getProgramParameter(program, gl.LINK_STATUS)) {
    throw new Error((program && gl.getProgramInfoLog(program)) || 'Earth lighting program did not link');
  }
}

/** One set of optical resources for the Earth quadtree in both views. Call
 * update after the tree's camera and light have been placed in its local frame.
 * The parent group alone converts km to AU, including for the sky shell. */
export function createEarthLighting(renderer: WebGLRenderer, tree: PlanetQuadtree, signal: AbortSignal) {
  const { material } = tree;
  const source = material.fragmentShader;
  const canvas = renderer.domElement;
  const lifetime = new AbortController();
  const atmosphere = new AtmosphereResources();
  const uniforms = {
    ...atmosphere.uniforms,
    uNightMap: { value: null as Texture | null },
    uNightReady: { value: 0 },
  };
  Object.assign(material.uniforms, uniforms);
  let shell: AtmosphereShell | undefined;
  let version = material.version;
  canvas.dataset.atmosphere = canvas.dataset.nightLights = 'loading';

  function noAir(reason: unknown) {
    shell?.dispose();
    shell = undefined;
    atmosphere.dispose();
    canvas.dataset.atmosphere = 'error';
    console.warn('[earth] Using simple limb glow', reason);
  }

  function noNight(reason: unknown) {
    uniforms.uNightMap.value?.dispose();
    uniforms.uNightMap.value = null;
    uniforms.uNightReady.value = 0;
    canvas.dataset.nightLights = 'error';
    console.warn('[earth] Drawing without night lights', reason);
  }

  function setShader(air: boolean, night: boolean) {
    const shader = lightEarthSurface(source, air, night);
    if (material.fragmentShader === shader) return;
    material.fragmentShader = shader;
    material.needsUpdate = true;
  }

  function link(air: boolean, night: boolean) {
    setShader(air, night);
    renderer.compile(tree.group, tree.camera);
    checkLinked(renderer, material);
    if (air) for (const pass of shell!.materials) checkLinked(renderer, pass);
  }

  // A new height source or a projection change also changes the program.
  // Keep night emission if scattering fails to link, then try scattering alone.
  function publish() {
    let failure: unknown;
    for (const [air, night] of [[true, true], [false, true], [true, false]]) {
      if ((air && !shell) || (night && !uniforms.uNightMap.value)) continue;
      try {
        link(air, night);
      } catch (error) {
        failure ??= error;
        continue;
      }
      if (shell && !air) noAir(failure);
      if (uniforms.uNightMap.value && !night) noNight(failure);
      uniforms.uAtmosphereReady.value = Number(air);
      uniforms.uNightReady.value = Number(night);
      if (air) canvas.dataset.atmosphere = 'ready';
      if (night) canvas.dataset.nightLights = 'ready';
      return;
    }
    if (shell) noAir(failure);
    if (uniforms.uNightMap.value) noNight(failure);
    setShader(false, false);
  }

  function update() {
    if (lifetime.signal.aborted) return;
    if (version !== material.version) {
      publish();
      version = material.version;
    }
    shell?.update(tree.cameraLocalPosition, material.uniforms.uLightDirection.value);
  }

  function dispose() {
    if (lifetime.signal.aborted) return;
    signal.removeEventListener('abort', dispose);
    lifetime.abort();
    shell?.dispose();
    shell = undefined;
    atmosphere.dispose();
    uniforms.uNightMap.value?.dispose();
    uniforms.uNightMap.value = null;
    uniforms.uNightReady.value = 0;
    for (const key of Object.keys(uniforms)) delete material.uniforms[key];
    setShader(false, false);
    delete canvas.dataset.atmosphere;
    delete canvas.dataset.nightLights;
  }

  signal.addEventListener('abort', dispose, { once: true });
  if (signal.aborted) dispose();
  const loaded = lifetime.signal.aborted ? Promise.resolve() : Promise.all([
    atmosphere.load(`${base}data`, lifetime.signal).then(() => {
      if (lifetime.signal.aborted) return;
      if (atmosphere.state !== 'ready') return noAir(atmosphere.reason);
      upload(renderer, uniforms.uAtmosphereLut.value!);
      shell = new AtmosphereShell(atmosphere);
      tree.group.add(shell.group);
      version = -1;
    }).catch(error => { if (!lifetime.signal.aborted) noAir(error); }),
    loadNight(renderer, lifetime.signal).then(texture => {
      if (lifetime.signal.aborted) return texture.dispose();
      uniforms.uNightMap.value = texture;
      version = -1;
    }).catch(error => { if (!lifetime.signal.aborted) noNight(error); }),
  ]).then(() => {});
  return { update, dispose, loaded };
}
