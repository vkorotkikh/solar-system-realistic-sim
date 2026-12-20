import {
  CanvasTexture, Group, Mesh, PerspectiveCamera, RepeatWrapping, Scene, SphereGeometry,
  SRGBColorSpace, WebGLRenderer
} from 'three';
import { SUN } from '../../../src/data/planets';
import { generatePlanetTexture } from '../../../src/textures';
import { SOLAR_RADIUS_AU } from '../../../src/frontend/features/solar/solarDisplayScale';
import { SolarFlareManager } from '../../../src/frontend/features/solar/solarFlares';
import { solarFlareParamsInSurfaceFrame } from '../../../src/frontend/features/solar/solarGeometryContract';
import {
  createSunSurfaceMaterial, createSunCoronaShell, createSunGlow, updateSunFlaresUniforms, updateSunMaterialUniforms
} from '../../../src/frontend/features/solar/sunVisuals';

// Read the actual WebGL output with the app's texture, projection and depth-tested layers.
// Fix the epoch, seeds and view so the change from a flare can be isolated pixel for pixel.
export function measureSun() {
  const size = 512;
  const renderer = new WebGLRenderer({ antialias: true });
  renderer.setSize(size, size);
  const gl = renderer.getContext();
  const scene = new Scene();
  const surface = new Group(), fixed = new Group();
  scene.add(surface, fixed);
  const camera = new PerspectiveCamera(58, 1, 1e-6, 120);
  const focal = 0.5 * size / Math.tan(camera.fov * Math.PI / 360);
  const texture = new CanvasTexture(generatePlanetTexture('sun')!);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.colorSpace = SRGBColorSpace;
  const material = createSunSurfaceMaterial(texture)!;
  const mesh = new Mesh(new SphereGeometry(1, 128, 96), material);
  const glow = createSunGlow(SOLAR_RADIUS_AU);
  surface.add(mesh, glow);
  const corona = createSunCoronaShell(mesh.geometry);
  corona.scale.setScalar(4 * SOLAR_RADIUS_AU);
  corona.visible = false;
  surface.add(corona);
  const manager = new SolarFlareManager(fixed, surface);

  function render(distance: number, time = 0, radius = SOLAR_RADIUS_AU) {
    mesh.scale.setScalar(radius);
    glow.scale.setScalar(radius * glow.userData.baseScaleMultiplier);
    camera.position.set(0, 0, distance * radius);
    updateSunMaterialUniforms({ sunSurfaceMaterial: material, timeSec: time, activity: 0 });
    updateSunFlaresUniforms(material, solarFlareParamsInSurfaceFrame(manager.getActiveFlaresParams()));
    renderer.render(scene, camera);
    const pixels = new Uint8Array(size * size * 4);
    gl.readPixels(0, 0, size, size, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
    return pixels;
  }

  // One-pixel contrast and temporal difference in the central square, away from the limb.
  function detail(pixels: Uint8Array, other?: Uint8Array) {
    let sum = 0;
    for (let y = 192; y < 320; y++) for (let x = 192; x < 320; x++) {
      const i = 4 * (y * size + x) + 1;
      sum += Math.abs(pixels[i] - (other ? other[i] : pixels[i + 4]));
    }
    return sum / (128 * 128);
  }

  // Isolate convection from the sweep of the photosphere underneath the camera.
  // The nominal 1,000 km spacing covers ~27 pixels at 1.025 solar radii.
  function granuleEvolution() {
    const rotation = material.uniforms.rotationCoefficientsDegDay.value;
    const saved = rotation.clone();
    rotation.set(0, 0, 0);
    try {
      const sample = (seconds: number) => {
        const pixels = render(1.025, seconds);
        const green = new Float64Array(256 * 256);
        let sum = 0;
        for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) {
          const g = pixels[4 * ((128 + y) * size + x + 128) + 1] / 255;
          const linear = ((g + 0.055) / 1.055) ** 2.4;
          green[y * 256 + x] = linear;
          sum += linear;
        }
        const mean = sum / green.length;
        let variance = 0;
        for (let i = 0; i < green.length; i++) {
          green[i] -= mean;
          variance += green[i] ** 2;
        }
        return { green, mean, rms: Math.sqrt(variance / green.length) };
      };
      const start = sample(0);
      function correlation(other: typeof start) {
        let product = 0;
        for (let i = 0; i < start.green.length; i++) product += start.green[i] * other.green[i];
        return product / (start.green.length * start.rms * other.rms);
      }
      const step = sample(0.1);
      const late = sample(300);
      return {
        contrast: start.rms / start.mean, lateContrast: late.rms / late.mean,
        step: correlation(step), persistence: correlation(late), brightness: late.mean / start.mean,
        unresolved: detail(render(2.5), render(2.5, 300))
      };
    } finally {
      rotation.copy(saved);
    }
  }

  // A 3D cell grid on a sphere can print visible rings of constant z.
  // Fold four complete layers onto one cell. Coherent rings survive
  // averaging over azimuth, unlike individual bright granules.
  function ringContrast(distance: number) {
    const pixels = render(distance);
    const sum = new Float64Array(12), count = new Uint32Array(12);
    let total = 0, squared = 0, n = 0;
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const r2 = ((x + 0.5 - size / 2) ** 2 + (y + 0.5 - size / 2) ** 2) / (focal * focal);
      // Front intersection of the perspective ray with the unit Sun.
      const z = (distance * r2 + Math.sqrt(1 - (distance ** 2 - 1) * r2)) / (1 + r2);
      const depth = (1 - z) * SUN.radiusKm / 1000;
      if (depth >= 4) continue;
      const bin = Math.floor((depth % 1) * count.length);
      const brightness = pixels[4 * (y * size + x) + 1];
      sum[bin] += brightness;
      count[bin]++;
      total += brightness;
      squared += brightness * brightness;
      n++;
    }
    const mean = total / n;
    const variance = squared / n - mean * mean;
    const folded = sum.reduce((acc, value, i) => acc + (value / count[i] - mean) ** 2, 0);
    return Math.sqrt(folded / count.length / variance);
  }

  try {
    const distance = 2.5;
    const disc = render(distance);
    const rings = ringContrast(1.2);
    const granules = granuleEvolution();
    const near = render(1.1);
    const next = render(1.1, 1 / 60);
    const evolved = render(1.1, 10);
    const enlarged = render(1.1, 0, 0.246);
    // For a perspective ray mu = sqrt(1 - (distance * sin(rayAngle))^2).
    // Compare ring means in linear light with the narrow-band reference at mu = 0.5.
    function ring(mu: number) {
      const sum = [0, 0, 0];
      let count = 0;
      for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
        const d2 = (x + 0.5 - size / 2) ** 2 + (y + 0.5 - size / 2) ** 2;
        const actual = Math.sqrt(Math.max(0, 1 - distance ** 2 * d2 / (focal ** 2 + d2)));
        if (Math.abs(actual - mu) > 0.012) continue;
        count++;
        for (let c = 0; c < 3; c++) {
          const channel = disc[4 * (y * size + x) + c] / 255;
          sum[c] += ((channel + 0.055) / 1.055) ** 2.4;
        }
      }
      return sum.map(value => value / count);
    }
    const center = ring(1);
    const ratio = ring(0.5).map((value, i) => value / center[i]);

    // A symmetric noise hash mirrored the entire pattern across x = y.
    // Compare both diagonal reflections at equal radii to cancel limb darkening.
    const green = (x: number, y: number) => disc[4 * (y * size + x) + 1];
    let diagonal = 0, opposite = 0;
    for (let y = 192; y < 320; y++) for (let x = 192; x < 320; x++) {
      diagonal += Math.abs(green(x, y) - green(y, x));
      opposite += Math.abs(green(x, y) - green(size - 1 - y, size - 1 - x));
    }

    material.uniforms.sunspotSeeds.value[0].set(Math.PI / 2, 0, 0.045, 1);
    const spot = render(distance);
    material.uniforms.sunspotSeeds.value[0].w = 0;
    const spotDepth = disc.reduce((max, value, i) => i % 4 === 1 ? Math.max(max, value - spot[i]) : max, 0);

    // Center the longitude seam, then the pole. Neither should stretch the
    // granulation into spokes or leave an anomalous stripe down the center.
    surface.rotation.y = Math.PI / 2;
    const seam = render(1.1);
    surface.rotation.set(Math.PI / 2, 0, 0);
    const pole = render(1.1);
    surface.rotation.set(0, 0, 0);
    let seamJump = 0;
    for (let y = 64; y < size - 64; y++) {
      const i = 4 * (y * size + size / 2) + 1;
      seamJump += Math.abs(seam[i] - seam[i - 4]) / (size - 128);
    }

    // A right-limb ray has closest-approach longitude asin(impact/distance).
    // Its exit from a 4R shell is on the opposite side of the equatorial plane.
    glow.visible = false;
    corona.visible = true;
    const u = corona.material.uniforms;
    u.sunRadius.value = SOLAR_RADIUS_AU;
    u.proceduralHoleWeight.value = 0;
    const clear = render(distance);
    u.coronalHoles.value[0].set(Math.asin(1.08 / distance), 0, 0.18, 0.14);
    u.coronalHoleCount.value = 1;
    const dimmed = render(distance);
    let right = 0, left = 0;
    for (let y = 248; y < 264; y++) for (let x = 470; x < 484; x++) {
      const i = 4 * (y * size + x) + 1;
      const j = 4 * (y * size + size - 1 - x) + 1;
      right += clear[i] - dimmed[i];
      left += Math.abs(clear[j] - dimmed[j]);
    }
    corona.visible = false;
    glow.visible = true;

    function brightened(before: Uint8Array, after: Uint8Array, threshold = 12) {
      const quadrants = [0, 0, 0, 0];
      for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
        const i = 4 * (y * size + x) + 1;
        const quadrant = (y < size / 2 ? 0 : 2) + (x < size / 2 ? 0 : 1);
        if (after[i] - before[i] > threshold) quadrants[quadrant]++;
      }
      return { total: quadrants.reduce((a, b) => a + b), minimum: Math.min(...quadrants) };
    }

    // Four launches near the limb used to light up entire sectors at the first update.
    function eruption(quiet: Uint8Array, viewDistance: number) {
      for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        manager.spawnFeatureFlare({
          id: String(manager.events.length), base_dir: [x, y, 0.55], paired_dir: [x, y, 0.7],
          brightness: 0.9, emergence: 0.9, peak_extent_solar_radii: 4
        }, SOLAR_RADIUS_AU);
      }
      manager.update(0.1, 0, SOLAR_RADIUS_AU);
      const first = render(viewDistance);
      manager.update(5, 0, SOLAR_RADIUS_AU);
      const peak = render(viewDistance);
      // Remove one contributor at a time, then isolate the shader's four
      // surface flashes so the much brighter sprites cannot mask missing slots.
      fixed.visible = false;
      const front = brightened(render(viewDistance), peak);
      fixed.visible = true;
      for (const event of manager.events) event.arcade.visible = false;
      const arcade = brightened(render(viewDistance), peak);
      fixed.visible = false;
      for (const event of manager.events) event.surfaceSprite.visible = false;
      const flashes = brightened(quiet, render(viewDistance));
      fixed.visible = true;
      manager.update(60, 0, SOLAR_RADIUS_AU); // expire all four before the next view

      // Check the whole interior, excluding the antialiased two-pixel limb.
      const radius = focal / Math.sqrt(viewDistance ** 2 - 1) - 2;
      let interior = 255;
      for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
        if ((x + 0.5 - size / 2) ** 2 + (y + 0.5 - size / 2) ** 2 > radius ** 2) continue;
        const i = 4 * (y * size + x) + 1;
        interior = Math.min(interior, quiet[i], first[i], peak[i]);
      }
      return {
        launch: brightened(quiet, first).total / (size * size),
        peak: brightened(quiet, peak).total / (size * size),
        frontPixels: front.total, arcadePixels: arcade.total,
        minFront: front.minimum, minArcade: arcade.minimum, minFlash: flashes.minimum,
        interior, darkened: brightened(first, quiet).total + brightened(peak, quiet).total
      };
    }
    const original = eruption(disc, distance);
    // Place one launch in each quadrant and keep the expanding fronts in view.
    surface.rotation.set(0.08, -0.1, Math.PI / 4);
    const tiltedDistance = 3.25;
    const tilted = render(tiltedDistance);
    // In the same view, isolate the bright patches surrounding a near-limb spot.
    material.uniforms.sunspotSeeds.value[0].set(0.88, 0, 0.085, 1);
    const faculae = brightened(tilted, render(tiltedDistance), 4).total;
    material.uniforms.sunspotSeeds.value[0].w = 0;
    return {
      ratio, rings, granules, spotDepth, faculae, mirrorRatio: diagonal / opposite,
      near: detail(near), full: detail(disc), drift: detail(near, next),
      evolution: detail(near, evolved), scaleError: detail(near, enlarged),
      seamJump, seamDetail: detail(seam), poleDetail: detail(pole), right, left,
      ...original, tilted: eruption(tilted, tiltedDistance),
      error: gl.getError()
    };
  } finally {
    manager.dispose();
    corona.material.dispose();
    mesh.geometry.dispose();
    material.dispose();
    texture.dispose();
    glow.material.map?.dispose();
    glow.material.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
  }
}
