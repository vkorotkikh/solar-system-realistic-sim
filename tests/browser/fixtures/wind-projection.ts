import { PerspectiveCamera, PointsMaterial, Scene, WebGLRenderer } from 'three';
import { createSolarWindLayer } from '../../../src/frontend/features/solar/sunVisuals';

// Isolate one soft sprite against black and measure its brightest red pixel.
export function measureWindProjection() {
  const renderer = new WebGLRenderer({ logarithmicDepthBuffer: true });
  renderer.setSize(128, 128);
  const gl = renderer.getContext();
  const scene = new Scene();
  const camera = new PerspectiveCamera(58, 1, 1e-5, 120);
  camera.position.z = 0.14;
  const layer = createSolarWindLayer(1);
  scene.add(layer);
  layer.visible = true;
  const { position, color, windSize } = layer.geometry.attributes;
  color.setXYZ(0, 1, 1, 1);
  const pixels = new Uint8Array(128 * 128 * 4);

  function peak(x: number, z: number, size = 6) {
    position.setXYZ(0, x, 0, z);
    position.needsUpdate = true;
    windSize.setX(0, size);
    windSize.needsUpdate = true;
    renderer.render(scene, camera);
    gl.readPixels(0, 0, 128, 128, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
    let result = 0;
    for (let i = 0; i < pixels.length; i += 4) result = Math.max(result, pixels[i]);
    return result;
  }

  try {
    return {
      toward: peak(0, 0.06), away: peak(0.1, -1), oblique: peak(0.017, -0.3),
      near: peak(0.003, -0.04), across: peak(0.06, 0), illustrative: peak(0.1, -1, 0), error: gl.getError()
    };
  } finally {
    const material = layer.material as PointsMaterial;
    material.alphaMap?.dispose();
    material.dispose();
    layer.geometry.dispose();
    renderer.dispose();
  }
}
