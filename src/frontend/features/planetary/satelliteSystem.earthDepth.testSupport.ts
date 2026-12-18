import {
  DataArrayTexture, DataTexture, FloatType, Group, Matrix4, PerspectiveCamera, RedFormat, Scene,
  Vector3, WebGLRenderer,
} from 'three';
import { createEarthDepth } from '../earth/earthDepth';
import { EARTH_RADIUS_KM, earthScaleAtKm } from '../earth/earthScale';
import { PlanetQuadtree } from '../earth/quadtreeLOD';
import { HEIGHT_DECODE, NO_HEIGHTS, type HeightSource } from '../earth/terrain/heightSource';
import { WGS84 } from '../earth/terrain/shape';
import { OrbitalSatelliteSystem } from './satelliteSystem';

const JD = 2_461_352.5;

// An 8 km high ridge at the centre of a face. Use the production height decoder
// without depending on 16-bit texture extensions or a local terrain installation.
function ridge(): HeightSource {
  const side = 1024;
  const data = new Float32Array(side * side);
  for (let y = 0; y < side; y++) for (let x = 0; x < side; x++) {
    const metres = Math.abs(x + 0.5 - side / 2) < 8 && Math.abs(y + 0.5 - side / 2) < 3 ? 8000 : 0;
    data[y * side + x] = (Math.round((metres + 11000) / 20000 * 32767) << 1) / 65535;
  }
  const texture = new DataArrayTexture(data, side, side, 1);
  texture.type = FloatType;
  texture.format = RedFormat;
  texture.needsUpdate = true;
  return {
    ...NO_HEIGHTS, textures: [texture], decode: HEIGHT_DECODE,
    bounds(_face, _level, _x, _y, out) { out[0] = 0; out[1] = 8.1; },
    patch(face, level, x, y, out) {
      NO_HEIGHTS.patch(face, level, x, y, out);
      out.scaleU = out.scaleV = 2 ** -level;
      out.offsetU = (x + 0.5) * out.scaleU;
      out.offsetV = (y + 0.5) * out.scaleV;
    },
  };
}

export async function probeSatellites() {
  const width = 768, height = 512, crop = 16;
  const scene = new Scene(), camera = new PerspectiveCamera(58, width / height, 1e-10, 4);
  // Render only the sampled centre to keep SwiftShader fast. The full viewport sets
  // the rays through those pixels and the apparent size of each marker.
  camera.setViewOffset(width, height, (width - crop) / 2, (height - crop) / 2, crop, crop);
  const renderer = new WebGLRenderer({ antialias: false });
  renderer.setSize(crop, crop);
  const gl = renderer.getContext(), debug = gl.getExtension('WEBGL_debug_renderer_info');
  const gpu = gl.getParameter(debug?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER) as string;
  const earth = new Group();
  earth.position.set(1, 0.3, -0.2);
  scene.add(earth);
  const depth = createEarthDepth(renderer, scene, camera, new Group());
  const displayRadiusAu = 0.03352378857;
  const tree = new PlanetQuadtree('earth', displayRadiusAu, camera);
  earth.add(tree.group);
  const cloud = new DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
  cloud.needsUpdate = true;
  tree.setSurfaceMaps({ clouds: cloud });
  const heights = ridge();
  tree.setHeightSource(heights);
  function sample() {
    depth.render();
    const buffer = new Uint8Array(crop * crop * 4);
    gl.readPixels(0, 0, crop, crop, gl.RGBA, gl.UNSIGNED_BYTE, buffer);
    return buffer;
  }

  const results = [];
  try {
    for (const useInstancing of [false, true]) {
      const system = new OrbitalSatelliteSystem({ tleSources: {}, useInstancing, showOrbits: false });
      await system.initialize();
      system.attachTo(earth);
      try {
        for (const [name, radii, index, rotation] of [
          ['ISS in front', 12, 0, 0], ['GOES behind', 12, 1, 0],
          ['ISS in front', 1.5, 0, 0], ['GOES behind', 1.5, 1, 0],
          ['ISS in front', 2.6, 0, 0], ['GOES behind', 2.6, 1, 0],
          ['ISS before ridge', 0, 0, -0.03], ['ISS behind ridge', 0, 0, 0], ['ISS after ridge', 0, 0, 0.03],
        ] as const) {
          const zKm = WGS84.equatorialKm + 4;
          const rangeKm = radii ? radii * EARTH_RADIUS_KM : Math.hypot(450, zKm);
          const earthScale = earthScaleAtKm(rangeKm, displayRadiusAu);
          tree.setRadius(earthScale.radiusAu);
          tree.group.rotation.x = rotation;
          system.update(JD, { earthScale });
          const marker = new Vector3().fromArray(system.currentPositionsAu, index * 3);
          if (radii) {
            // Look through Earth for GOES, and down through the ISS for the foreground control.
            camera.position.copy(earth.position).addScaledVector(marker.normalize(), (index ? -1 : 1) * earthScale.distanceAu);
            camera.lookAt(earth.position);
          } else {
            // The ray stays four km above the ellipsoid. Only displaced terrain can block it.
            const z = zKm / earthScale.kmPerAu;
            const target = new Vector3(Math.sqrt(marker.lengthSq() - z * z), 0, z);
            system.group.quaternion.setFromUnitVectors(marker.normalize(), target.clone().normalize());
            camera.position.copy(earth.position).add(new Vector3(-450 / earthScale.kmPerAu, 0, z));
            camera.lookAt(target.add(earth.position));
          }
          system.update(JD, { earthScale, camera, viewportHeight: height });
          depth.update(earthScale, undefined, system.nearestForegroundAu);
          tree.update();

          // Another GOES marker can share this 16 px crop at full enlargement.
          for (let i = 0; i < system.satellites.length; i++) {
            const instances = system.markerInstancedMesh;
            if (!instances) system.meshByIndex[i].visible = i === index;
            else if (i !== index) {
              instances.setMatrixAt(i, new Matrix4().makeScale(0, 0, 0));
              instances.instanceMatrix.needsUpdate = true;
            }
          }
          system.setVisible(false);
          const baseline = sample();
          system.setVisible(true);
          const pixels = sample();
          let changed = 0;
          for (let i = 0; i < pixels.length; i += 4) {
            if (baseline[i] !== pixels[i] || baseline[i + 1] !== pixels[i + 1] || baseline[i + 2] !== pixels[i + 2]) changed++;
          }
          results.push({ useInstancing, name, radii, changed, log: depth.active, safe: depth.safe, error: gl.getError() });
        }
      } finally {
        system.dispose();
      }
    }
    return { gpu, results };
  } finally {
    depth.dispose();
    tree.dispose();
    cloud.dispose();
    heights.textures[0].dispose();
    renderer.dispose();
  }
}
