import {
  Color, DataArrayTexture, DataTexture, FloatType, Mesh, PerspectiveCamera, RedFormat, RGBAFormat,
  Vector4, WebGLRenderer, WebGLRenderTarget,
} from 'three';
import { AU_KM } from '../../../src/constants';
import { createEarthPicker } from '../../../src/frontend/features/earth/earthPick';
import { PlanetQuadtree } from '../../../src/frontend/features/earth/quadtreeLOD';
import { NO_HEIGHTS } from '../../../src/frontend/features/earth/terrain/heightSource';
import { geodetic, WGS84 } from '../../../src/frontend/features/earth/terrain/shape';

// Supply exact packed words even on test runners without normalized 16-bit textures.
function surface(metres: number, masked = false) {
  const word = (Math.round((metres + 11000) / 20000 * 32767) << 1) | Number(masked);
  const texture = new DataArrayTexture(new Float32Array(16).fill(word / 65535), 4, 4, 1);
  texture.type = FloatType;
  texture.format = RedFormat;
  texture.needsUpdate = true;
  return texture;
}

function grid(blue: number) {
  const field = new DataTexture(new Float32Array([0, 0, blue, 1]), 1, 1, RGBAFormat, FloatType);
  field.needsUpdate = true;
  return field;
}

export function probeEarthPick() {
  const renderer = new WebGLRenderer();
  renderer.setSize(640, 400);
  renderer.setPixelRatio(2);
  renderer.autoClear = false;
  renderer.setClearColor(0x884422, 0.75);
  const previous = new WebGLRenderTarget(20, 22);
  previous.viewport.set(1, 2, 16, 17);
  previous.scissor.set(3, 4, 11, 12);
  previous.scissorTest = true;
  renderer.setRenderTarget(previous);
  const gl = renderer.getContext();
  const debug = gl.getExtension('WEBGL_debug_renderer_info');
  const camera = new PerspectiveCamera(58, 1.6, 0.01 / AU_KM, 20000);
  const tree = new PlanetQuadtree('earth', 6371 / AU_KM, camera);
  tree.group.position.set(0.924, 0.465, -0.05);
  const depth = { active: false };
  const picker = createEarthPicker(renderer, camera, tree, depth);
  const solid = surface(2000), water = surface(2000, true), coarse = surface(500);
  const sea = grid(-1), land = grid(1);
  const samples: { name: string; heightErrorKm: number; reprojectionPx: number }[] = [];

  function pose(altitudeKm: number, kmPerAu = AU_KM) {
    tree.setRadius(6371 / kmPerAu);
    camera.position.copy(tree.group.position);
    camera.position.z += (WGS84.equatorialKm + altitudeKm) / kmPerAu;
    camera.near = Math.max(0.01, altitudeKm * 0.01) / kmPerAu;
    camera.updateProjectionMatrix();
    tree.update();
  }
  function probe(name: string, heightKm: number, x = 0, y = 0) {
    const hit = picker.pick(x, y);
    if (!hit) throw new Error(`Missing Earth pick at ${name}`);
    const ndc = hit.clone().project(camera);
    samples.push({
      name,
      heightErrorKm: Math.abs(geodetic(tree.group.worldToLocal(hit).toArray()).heightKm - heightKm),
      reprojectionPx: Math.hypot((ndc.x - x) * 640, (ndc.y - y) * 400),
    });
  }
  function bind(texture: DataArrayTexture, useCoarse = false) {
    tree.setHeightSource({
      ...NO_HEIGHTS, textures: [texture], coarse: useCoarse ? [coarse] : undefined,
      bounds(_face, _level, _x, _y, out) { out[0] = 0; out[1] = 2.1; },
      patch(face, level, x, y, out) {
        NO_HEIGHTS.patch(face, level, x, y, out);
        out.scaleU = out.scaleV = 1;
        out.offsetU = out.offsetV = 0.5;
        out.fade = 0.25;
      },
    });
    tree.update();
  }

  try {
    pose(12000, 190044.15);
    probe('enlarged globe', 0);
    const sky = picker.pick(0.98, 0.98);
    depth.active = true;
    pose(122);
    probe('off-axis', 0, 0.26, -0.53);
    pose(0.1);
    probe('100 m', 0, 0.11, -0.29);
    pose(100);
    bind(solid);
    // Submit the lower surface second. It must lose the per-pixel depth test.
    const ground = tree.group.children[0] as Mesh;
    const behind = new Mesh(ground.geometry, tree.material);
    behind.onBeforeRender = () => { tree.material.uniforms.uHeights.value = coarse; };
    tree.group.add(behind);
    probe('raised terrain', 2);
    behind.removeFromParent();
    bind(solid, true);
    probe('25% fine terrain', 0.875);
    bind(water);
    probe('water proxy', 0);
    tree.bindHeightMaps({ heights: land, inland: land });
    tree.update();
    probe('land override', 2);
    tree.bindHeightMaps({ heights: sea, inland: land });
    tree.update();
    probe('sea override', 0);
    const textures = renderer.info.memory.textures;
    picker.dispose();
    return {
      renderer: gl.getParameter(debug?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER) as string,
      samples, missedSky: sky === null, releasedTextures: textures - renderer.info.memory.textures,
      restored: renderer.getRenderTarget() === previous && !renderer.autoClear &&
        renderer.getClearColor(new Color()).getHex() === 0x884422 && renderer.getClearAlpha() === 0.75 &&
        renderer.getCurrentViewport(new Vector4()).equals(previous.viewport) && gl.isEnabled(gl.SCISSOR_TEST) &&
        gl.getParameter(gl.SCISSOR_BOX).join(',') === '3,4,11,12',
      error: gl.getError(),
    };
  } finally {
    renderer.setRenderTarget(null);
    for (const resource of [picker, tree, sea, land, coarse, solid, water, previous]) resource.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
  }
}
