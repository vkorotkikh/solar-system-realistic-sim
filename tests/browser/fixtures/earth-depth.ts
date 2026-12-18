import {
  DataArrayTexture, FloatType, Mesh, MeshBasicMaterial, PerspectiveCamera, PlaneGeometry,
  RedFormat, Scene, Sprite, SpriteMaterial, Vector3, WebGLRenderer,
} from 'three';
import { AU_KM } from '../../../src/constants';
import { createBackgroundStars } from '../../../src/frontend/app/sceneAnnotations';
import { createEarthDepth } from '../../../src/frontend/features/earth/earthDepth';
import { EARTH_RADIUS_KM, earthScaleAtKm } from '../../../src/frontend/features/earth/earthScale';
import { PlanetQuadtree } from '../../../src/frontend/features/earth/quadtreeLOD';
import { directionToFace } from '../../../src/frontend/features/earth/sim/cubeFaces';
import { NO_HEIGHTS } from '../../../src/frontend/features/earth/terrain/heightSource';
import { surfacePoint } from '../../../src/frontend/features/earth/terrain/shape';
import { sampleSurface } from '../../../src/frontend/features/earth/terrain/surfaceSampling';

export function probeDepth(maxLevel: number) {
  const width = 1920, height = 1080;
  const renderer = new WebGLRenderer({ antialias: true });
  renderer.setSize(width, height);
  const scene = new Scene();
  const camera = new PerspectiveCamera(58, width / height);
  const stars = createBackgroundStars(0);
  const depth = createEarthDepth(renderer, scene, camera, stars);
  const tree = new PlanetQuadtree('earth', EARTH_RADIUS_KM / AU_KM, camera);
  tree.group.position.set(-0.7, 0.67, -0.02);
  scene.add(tree.group);

  // Exercise the actual packed-height shader on deterministic, gently rolling
  // relief. This probe also runs on machines without the optional data pack.
  const size = 512;
  const words = Uint16Array.from({ length: size * size }, (_, i) => {
    const km = 0.4 * Math.cos((i % size) * 0.8) * Math.sin(Math.floor(i / size) * 0.8);
    return Math.round((km + 11) * 32767 / 20) << 1;
  });
  const texture = new DataArrayTexture(Float32Array.from(words, w => w / 65535), size, size, 1);
  texture.type = FloatType;
  texture.format = RedFormat;
  texture.needsUpdate = true;
  tree.setHeightSource({
    ...NO_HEIGHTS, maxLevel, textures: [texture],
    bounds(_face, _level, _x, _y, range) { range[0] = -0.41; range[1] = 0.41; },
    patch(face, level, x, y, out) {
      NO_HEIGHTS.patch(face, level, x, y, out);
      out.scaleU = out.scaleV = 2 ** -level;
      out.offsetU = (x + 0.5) * out.scaleU;
      out.offsetV = (y + 0.5) * out.scaleV;
    },
  });

  // Donor rim2far camera, two km above ground looking 3° below horizontal.
  const lat = 36.05 * Math.PI / 180, lon = -112.12 * Math.PI / 180;
  const up = new Vector3(Math.cos(lat) * Math.sin(lon), Math.sin(lat), Math.cos(lat) * Math.cos(lon));
  const east = new Vector3(Math.cos(lon), 0, -Math.sin(lon));
  const north = new Vector3().crossVectors(up, east);
  const { s, t } = directionToFace(up.toArray());
  const ground = sampleSurface([{ width: size, height: size, words }], s + 0.5, t + 0.5, 0)[0];
  const eye = new Vector3(...surfacePoint(up.toArray(), ground + 2));
  const heading = 320 * Math.PI / 180;
  const forward = north.clone().multiplyScalar(Math.cos(heading))
    .addScaledVector(east, Math.sin(heading))
    .addScaledVector(up, -Math.tan(3 * Math.PI / 180));
  camera.position.copy(eye).divideScalar(AU_KM).add(tree.group.position);
  camera.up.copy(up);
  camera.lookAt(forward.add(camera.position));
  depth.update(earthScaleAtKm(eye.length(), EARTH_RADIUS_KM / AU_KM), 2);

  // Draw a lifted copy first. A red pixel means a ground fragment passed
  // against the green copy, including when the buffer rounded both to a tie.
  const material = tree.material;
  material.vertexShader = 'uniform float liftKm;\n' + material.vertexShader
    .replace('h - aSkirt', 'h + liftKm - aSkirt');
  material.uniforms.liftKm = { value: 0.001 };
  material.uniforms.uRimGlow.value = 0;
  tree.setLightDirection(up);
  tree.update();
  material.uniforms.uColorBase.value.setRGB(0, 1, 0);
  depth.render();
  renderer.autoClear = false;
  material.uniforms.liftKm.value = 0;
  material.uniforms.uColorBase.value.setRGB(1, 0, 0);
  depth.render();
  renderer.autoClear = true;
  const gl = renderer.getContext();
  const pixels = new Uint8Array(width * height * 4);
  gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
  let green = 0, red = 0;
  for (let i = 0; i < pixels.length; i += 4) {
    if (pixels[i] > 200 && pixels[i + 1] < 50) red++;
    if (pixels[i + 1] > 200 && pixels[i] < 50) green++;
  }

  // A late satellite sprite just in front of and just behind an opaque
  // surface at the 2 km horizon. Test across a 1 m depth gap in both orders.
  scene.remove(tree.group);
  camera.position.set(0, 0, 0);
  camera.quaternion.identity();
  const surface = new Mesh(new PlaneGeometry(1, 1), new MeshBasicMaterial({ color: 0xff0000 }));
  surface.position.z = -160 / AU_KM;
  surface.scale.setScalar(10 / AU_KM);
  const marker = new Sprite(new SpriteMaterial({ color: 0x00ff00, depthWrite: false }));
  marker.scale.setScalar(5 / AU_KM);
  scene.add(surface, marker);
  const markerVisible = (km: number) => {
    marker.position.z = -km / AU_KM;
    depth.render();
    gl.readPixels(width / 2, height / 2, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
    return pixels[1] > 200;
  };
  const front = markerVisible(159.999);
  const back = markerVisible(160.001);
  const result = { red, green, front, back, active: depth.active, level: tree.selection.deepest,
    depthBits: gl.getParameter(gl.DEPTH_BITS), samples: gl.getParameter(gl.SAMPLES), error: gl.getError() };

  depth.dispose();
  tree.dispose();
  texture.dispose();
  marker.material.dispose();
  surface.geometry.dispose();
  surface.material.dispose();
  stars.geometry.dispose();
  stars.material.dispose();
  renderer.dispose();
  renderer.forceContextLoss();
  return result;
}

/** Inject a link failure into the initial depth variant only. The same mesh
 * must render on the fallback frame and after the user-initiated retry. */
export function probeDepthRecovery() {
  const renderer = new WebGLRenderer();
  renderer.setSize(4, 4);
  document.body.append(renderer.domElement);
  const scene = new Scene();
  const camera = new PerspectiveCamera(58, 1);
  const stars = createBackgroundStars(0);
  const depth = createEarthDepth(renderer, scene, camera, stars);
  const material = new MeshBasicMaterial({ color: 0x00ff00 });
  const mesh = new Mesh(new PlaneGeometry(1, 1), material);
  mesh.position.z = -1;
  scene.add(mesh);
  let inject = true;
  material.onBeforeCompile = shader => {
    if (inject && material.customProgramCacheKey().endsWith(':earth-log:0')) {
      shader.fragmentShader += '\n#error injected depth failure\n';
    }
  };
  const gl = renderer.getContext();
  const pixel = new Uint8Array(4);
  const frame = () => {
    depth.update(earthScaleAtKm(EARTH_RADIUS_KM * 1.5, EARTH_RADIUS_KM / AU_KM));
    depth.render();
    gl.readPixels(2, 2, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
    return { state: renderer.domElement.dataset.earthDepth, green: pixel[1], error: gl.getError() };
  };
  const fallback = frame();
  inject = false;
  document.querySelector('button')?.click();
  const retry = frame();
  const buttonRemoved = !document.querySelector('button');
  depth.dispose();
  mesh.geometry.dispose();
  material.dispose();
  stars.geometry.dispose();
  stars.material.dispose();
  renderer.dispose();
  renderer.forceContextLoss();
  renderer.domElement.remove();
  return { fallback, retry, buttonRemoved };
}
