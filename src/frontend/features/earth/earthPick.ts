import {
  Color, Matrix4, Mesh, PerspectiveCamera, Scene, ShaderMaterial, Vector2, Vector3,
  WebGLRenderTarget, type Object3D, type WebGLRenderer,
} from 'three';
import { EARTH_DEPTH_GLSL } from './earthDepth';
import { PATCH_GROUND_INDICES, type PlanetQuadtree } from './quadtreeLOD';

// Store positive view depth, not normalized depth. RGBA8 can carry the four
// bytes of one float without requiring float render targets or readback.
const pickFragment = /* glsl */`
void main() {
#ifdef EARTH_PICK_LOG_DEPTH
  ${EARTH_DEPTH_GLSL}
#endif
  uint bits = floatBitsToUint(1.0 / gl_FragCoord.w);
  gl_FragColor = vec4((uvec4(bits) >> uvec4(0, 8, 16, 24)) & 255u) / 255.0;
}
`;

/** Synchronous, on-demand hit in world AU against the last packed surface.
 * The host compares this hit with any nearer non-Earth foreground. */
export function createEarthPicker(renderer: WebGLRenderer, camera: PerspectiveCamera, tree: PlanetQuadtree,
  depth?: { readonly active: boolean }) {
  const target = new WebGLRenderTarget(1, 1, { depthBuffer: true });
  const bytes = new Uint8Array(4);
  const result = new DataView(bytes.buffer);
  const view = new PerspectiveCamera();
  const size = new Vector2(), crop = new Matrix4(), clear = new Color();
  const material = new ShaderMaterial({ fragmentShader: pickFragment, toneMapped: false });
  let version = -1, disposed = false;

  function pick(ndcX: number, ndcY: number): Vector3 | null {
    if (disposed || !(Math.abs(ndcX) <= 1 && Math.abs(ndcY) <= 1) || !tree.material.visible) return null;
    for (let node: Object3D | null = tree.group; node; node = node.parent) if (!node.visible) return null;
    if (camera !== tree.camera || !tree.matchesView() || renderer.getContext().isContextLost()) return null;
    const { width, height } = renderer.getDrawingBufferSize(size);
    if (!(width > 0 && height > 0)) return null;

    // Work in view space until the last addition. Differencing a world-space
    // near point and eye loses precision when the eye is ~1 AU from zero.
    const ray = new Vector3(ndcX, ndcY, 0).applyMatrix4(camera.projectionMatrixInverse).normalize();
    if (!(-ray.z > 1e-8)) return null;
    view.copy(camera, false);
    view.matrixWorldAutoUpdate = false;
    crop.set(width, 0, 0, -ndcX * width, 0, height, 0, -ndcY * height, 0, 0, 1, 0, 0, 0, 0, 1);
    view.projectionMatrix.premultiply(crop);
    view.projectionMatrixInverse.copy(view.projectionMatrix).invert();

    const source = tree.material;
    const log = depth?.active ?? false;
    if (version !== source.version || !!material.defines.EARTH_PICK_LOG_DEPTH !== log) {
      version = source.version;
      material.vertexShader = source.vertexShader;
      material.uniforms = source.uniforms;
      material.defines = { ...source.defines, EARTH_PICK_LOG_DEPTH: log };
      material.needsUpdate = true;
    }

    const previous = renderer.getRenderTarget();
    const face = renderer.getActiveCubeFace(), mip = renderer.getActiveMipmapLevel();
    const { autoClear, autoClearColor, autoClearDepth } = renderer;
    const { autoReset } = renderer.info;
    const alpha = renderer.getClearAlpha();
    renderer.getClearColor(clear);
    // Three keys its cached render lists by scene. Keep this scene short-lived
    // so its texture-binding callbacks cannot retain a replaced terrain pack.
    const scene = new Scene();
    const restoreRanges: (() => void)[] = [];
    try {
      // Borrow the real instance buffers and texture binding hooks. The private
      // scene contains no cloud shell or annotations. Skip the skirt index tail.
      for (const child of tree.group.children) {
        if (!(child instanceof Mesh) || child.material !== source || !child.visible || !child.layers.test(camera.layers)) continue;
        const { geometry } = child;
        const { start, count } = geometry.drawRange;
        restoreRanges.push(() => geometry.setDrawRange(start, count));
        geometry.setDrawRange(0, PATCH_GROUND_INDICES);
        const mesh = new Mesh(geometry, material);
        mesh.matrixAutoUpdate = mesh.frustumCulled = false;
        mesh.matrix.copy(tree.group.matrixWorld);
        mesh.layers.mask = child.layers.mask;
        mesh.onBeforeRender = (...args) => {
          child.onBeforeRender(...args);
          material.uniformsNeedUpdate = true;
        };
        scene.add(mesh);
      }
      if (!scene.children.length) return null;
      renderer.setRenderTarget(target);
      renderer.info.autoReset = false;
      renderer.autoClear = renderer.autoClearColor = renderer.autoClearDepth = true;
      renderer.setClearColor(0, 0);
      renderer.render(scene, view);
      bytes.fill(0); // a failed readback must never reuse an earlier hit
      renderer.readRenderTargetPixels(target, 0, 0, 1, 1, bytes);
    } catch (cause) {
      console.warn('[earth] Terrain pick unavailable', cause);
      return null;
    } finally {
      for (const restore of restoreRanges.reverse()) restore();
      renderer.info.autoReset = autoReset;
      renderer.autoClear = autoClear;
      renderer.autoClearColor = autoClearColor;
      renderer.autoClearDepth = autoClearDepth;
      renderer.setClearColor(clear, alpha);
      renderer.setRenderTarget(previous, face, mip);
    }
    const z = result.getFloat32(0, true);
    if (!(z > 0 && z >= camera.near && z <= camera.far)) return null;
    return ray.multiplyScalar(z / -ray.z).applyMatrix4(camera.matrixWorld);
  }

  return {
    pick,
    dispose() {
      if (disposed) return;
      disposed = true;
      target.dispose();
      material.dispose();
    },
  };
}
