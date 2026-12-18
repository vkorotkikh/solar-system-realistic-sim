import { describe, expect, it, vi } from 'vitest';
import {
  Color, Group, Mesh, PerspectiveCamera, Texture, Vector2, Vector3, WebGLRenderTarget,
  type Scene, type WebGLRenderer,
} from 'three';
import { AU_KM } from '../../../constants';
import { createEarthPicker } from './earthPick';
import { PATCH_GROUND_INDICES, PlanetQuadtree } from './quadtreeLOD';
import { NO_HEIGHTS } from './terrain/heightSource';

function fixture() {
  const camera = new PerspectiveCamera(56, 1.6, 0.01 / AU_KM, 20000);
  const rig = new Group();
  rig.position.set(0.7, 0.3, -0.2);
  rig.rotation.set(-0.2, 0.4, 1.3);
  camera.position.z = 6500 / AU_KM;
  camera.zoom = 1.7;
  camera.setViewOffset(1600, 1000, 63, 42, 1480, 830);
  const tree = new PlanetQuadtree('earth', 6371 / AU_KM, camera);
  tree.setSurfaceMaps({ clouds: new Texture() });
  rig.add(camera, tree.group);
  tree.update();
  const depth = { active: false };
  const previous = new WebGLRenderTarget(120, 80);
  const renderer = {
    autoClear: false, autoClearColor: false, autoClearDepth: false, info: { autoReset: true },
    getContext: () => ({ isContextLost: () => false }),
    getDrawingBufferSize: (out: Vector2) => out.set(2960, 1660),
    getRenderTarget: () => previous, getActiveCubeFace: () => 3, getActiveMipmapLevel: () => 1,
    setRenderTarget: vi.fn(), getClearAlpha: () => 0.3, getClearColor: (out: Color) => out.set(0x123456),
    setClearColor: vi.fn(),
    render: vi.fn((_scene: Scene, _view: PerspectiveCamera) => {}),
    readRenderTargetPixels: vi.fn((_target, _x, _y, _w, _h, bytes: Uint8Array) => {
      new DataView(bytes.buffer).setFloat32(0, 122 / AU_KM, true);
    }),
  };
  const picker = createEarthPicker(renderer as unknown as WebGLRenderer, camera, tree, depth);
  return { camera, tree, depth, previous, renderer, picker, rig };
}

describe('terrain hit readback', () => {
  it('centres the pick pixel on the pointer and recovers world AU from positive view depth', () => {
    const { camera, tree, renderer, picker } = fixture();
    const x = 0.26, y = -0.53;
    const projection = camera.projectionMatrix.clone();
    const hit = picker.pick(x, y)!;
    const [[, view]] = renderer.render.mock.calls;
    expect(view).not.toBe(camera);
    expect(camera.projectionMatrix.equals(projection)).toBe(true);
    expect(tree.matchesView()).toBe(true);
    const pixel = hit.clone().project(view);
    expect(Math.hypot(pixel.x, pixel.y)).toBeLessThan(0.001);
    const ndc = hit.clone().project(camera);
    expect(Math.hypot((ndc.x - x) * 1480, (ndc.y - y) * 830)).toBeLessThan(0.001);
    expect(hit.applyMatrix4(camera.matrixWorldInverse).z * AU_KM).toBeCloseTo(-122, 4);
  });

  it('borrows just the surface, follows texture swaps and depth changes, then restores the index range', () => {
    const { camera, tree, depth, renderer, picker } = fixture();
    const texture = new Texture();
    const observations: boolean[] = [];
    renderer.render.mockImplementation((scene, view) => {
      expect(scene.children).toHaveLength(1);
      const mesh = scene.children[0] as Mesh;
      const ground = tree.group.children.find(child => child instanceof Mesh && child.material === tree.material) as Mesh;
      expect(mesh.geometry).toBe(ground.geometry);
      expect(mesh.matrix.equals(tree.group.matrixWorld)).toBe(true);
      expect(mesh.geometry.drawRange).toEqual({ start: 0, count: PATCH_GROUND_INDICES });
      expect(mesh.geometry.index!.count).toBeGreaterThan(PATCH_GROUND_INDICES);
      const material = mesh.material as typeof tree.material;
      expect(material.vertexShader).toBe(tree.material.vertexShader);
      expect(material.uniforms).toBe(tree.material.uniforms);
      observations.push(Boolean(material.defines.EARTH_PICK_LOG_DEPTH));
      if (material.defines.TERRAIN_HEIGHTS) {
        mesh.onBeforeRender(renderer as unknown as WebGLRenderer, scene, view, mesh.geometry, material, new Group());
        expect(material.uniforms.uHeights.value).toBe(texture);
        expect(material.uniformsNeedUpdate).toBe(true);
      }
    });
    expect(picker.pick(0, 0)).toBeInstanceOf(Vector3);
    tree.setHeightSource({ ...NO_HEIGHTS, textures: [texture] });
    expect(picker.pick(0, 0)).toBeNull();
    tree.update();
    depth.active = true;
    expect(picker.pick(0, 0)).toBeInstanceOf(Vector3);
    expect(observations).toEqual([false, true]);
    expect(tree.camera).toBe(camera);
    for (const child of tree.group.children) if (child instanceof Mesh) expect(child.geometry.drawRange.count).toBe(Infinity);
  });

  it('rejects stale, hidden or invalid requests and never reuses a previous depth', () => {
    const { camera, tree, renderer, picker, rig } = fixture();
    expect(picker.pick(0, 0)).toBeInstanceOf(Vector3);
    renderer.readRenderTargetPixels.mockImplementationOnce(() => {});
    expect(picker.pick(0, 0)).toBeNull();
    rig.visible = false;
    expect(picker.pick(0, 0)).toBeNull();
    rig.visible = true;
    expect(picker.pick(NaN, 0)).toBeNull();
    expect(picker.pick(0, -1.01)).toBeNull();
    camera.position.y += 1 / AU_KM;
    expect(picker.pick(0, 0)).toBeNull();
    tree.update();
    picker.dispose();
    picker.dispose();
    expect(picker.pick(0, 0)).toBeNull();
    expect(renderer.render).toHaveBeenCalledTimes(2);
  });

  it('restores the previous target and clear settings on failure, and never disposes borrowed buffers', () => {
    const { previous, tree, renderer, picker } = fixture();
    const mesh = tree.group.children[0] as Mesh;
    const geometryDisposed = vi.spyOn(mesh.geometry, 'dispose');
    const warning = vi.spyOn(console, 'warn').mockImplementation(() => {});
    renderer.readRenderTargetPixels.mockImplementationOnce(() => { throw new Error('context lost'); });
    try {
      expect(picker.pick(0, 0)).toBeNull();
      expect(renderer.setRenderTarget).toHaveBeenLastCalledWith(previous, 3, 1);
      expect(renderer.setClearColor).toHaveBeenLastCalledWith(new Color(0x123456), 0.3);
      expect(renderer).toMatchObject({ autoClear: false, autoClearColor: false, autoClearDepth: false, info: { autoReset: true } });
      expect(mesh.geometry.drawRange.count).toBe(Infinity);
      const target = renderer.setRenderTarget.mock.calls[0][0] as WebGLRenderTarget;
      expect([target.width, target.height, target.depthBuffer]).toEqual([1, 1, true]);
      const targetDisposed = vi.spyOn(target, 'dispose');
      picker.dispose();
      picker.dispose();
      expect(targetDisposed).toHaveBeenCalledTimes(1);
      expect(geometryDisposed).not.toHaveBeenCalled();
    } finally { warning.mockRestore(); }
  });
});
