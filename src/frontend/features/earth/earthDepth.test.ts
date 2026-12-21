import { describe, expect, it, vi } from 'vitest';
import {
  AdditiveBlending, Group, Line, LineBasicMaterial, Mesh, MeshBasicMaterial, PerspectiveCamera, Points, PointsMaterial, Scene,
  ShaderMaterial, Sprite, SpriteMaterial, Vector3, type WebGLRenderer, type WebGLProgramParametersWithUniforms,
} from 'three';
import { AU_KM } from '../../../constants';
import { createEarthDepth, EARTH_DEPTH_GLSL } from './earthDepth';
import { EARTH_RADIUS_KM as R, earthScaleAtKm } from './earthScale';

function setup() {
  const camera = new PerspectiveCamera(58, 16 / 9, 0.0001, 120);
  const scene = new Scene();
  const stars = new Points(undefined, new PointsMaterial());
  const glow = new Sprite(new SpriteMaterial({ depthTest: false, depthWrite: false, blending: AdditiveBlending }));
  const sun = new Group().add(glow);
  const earth = new Mesh(undefined, new ShaderMaterial());
  const marker = new Sprite();
  const orbit = new Line(undefined, new LineBasicMaterial());
  scene.add(stars, earth, marker, orbit, sun);
  const renderer = {
    debug: { checkShaderErrors: false, onShaderError: null },
    domElement: { dataset: {} },
    render: vi.fn(), compile: vi.fn(), info: { programs: [] }, getContext: vi.fn(),
  } as unknown as WebGLRenderer;
  const depth = createEarthDepth(renderer, scene, camera, stars, sun);
  return { camera, renderer, scene, earth, stars, glow, marker, orbit, depth };
}

describe('shared Earth depth', () => {
  it.each([R / AU_KM, 0.0335])('switches reversibly at 2R and 2.5R for radius %d AU', radius => {
    const { camera, depth, glow, renderer, earth } = setup();
    const initialProjection = camera.projectionMatrix.clone();
    const original = earth.material.onBeforeCompile;
    const landmark = new Vector3(0.2, -0.1, -1);
    const projected = landmark.clone().project(camera);
    for (let i = 0; i < 3; i++) {
      for (const [distance, expected] of [[2.3, false], [2, true], [2.3, true], [2.5, false]] as const) {
        depth.update(earthScaleAtKm(distance * R, radius));
        depth.render();
        expect(depth.active).toBe(expected);
        expect(renderer.domElement.dataset.earthDepth).toBe(expected ? 'log' : 'orbital');
        expect(earth.material.onBeforeCompile === original).toBe(!expected);
        const point = landmark.clone().project(camera);
        expect(Math.hypot(point.x - projected.x, point.y - projected.y) * 2048).toBeLessThan(0.5);
        expect(glow.material.depthTest).toBe(true);
      }
    }
    expect(renderer.compile).toHaveBeenCalledTimes(1);
    depth.update(earthScaleAtKm(40 * R, radius));
    expect(glow.material.depthTest).toBe(false);
    expect(camera.projectionMatrix).toEqual(initialProjection);
  });

  it('keeps depth precision across the hull, clouds and surface at GEO', () => {
    const { camera, depth } = setup();
    const geo = earthScaleAtKm(42164, R / AU_KM);
    const shipNear = .068 / AU_KM;
    depth.update(geo, undefined, Infinity, shipNear);
    expect(camera.near).toBe(shipNear);
    expect(depth.active).toBe(true);
    depth.update(geo);
    expect(depth.active).toBe(false);
    expect(camera.near).toBeGreaterThan(shipNear);
  });

  it('sets the near plane from clearance in displayed km, preserving closer satellites and the Sun', () => {
    const { camera, depth } = setup();
    const orbital = earthScaleAtKm(20 * R, 0.0335);
    depth.update(orbital, 19 * R);
    expect(camera.near).toBeCloseTo(0.19 * orbital.radiusAu, 12);
    const close = earthScaleAtKm(R + 2, R / AU_KM);
    depth.update(close, 2);
    expect(camera.near * AU_KM).toBeCloseTo(0.02);
    expect(camera.far).toBe(20_000);
    depth.update(close, 0.1);
    expect(camera.near * AU_KM).toBeCloseTo(0.01);
    depth.update(close, 2, 0.005 / AU_KM);
    expect(camera.near * AU_KM).toBeCloseTo(0.0025);
    // The host may already have switched to e.g. a lunar quick view.
    camera.near = 5e-9;
    camera.far = 0.45;
    camera.updateProjectionMatrix();
    depth.update();
    expect(camera.near).toBe(5e-9);
    expect(camera.far).toBe(0.45);
  });

  it('shares depth across existing and late foreground, preserving callbacks, stars and overlays', () => {
    const { depth, scene, stars, earth, marker, orbit, renderer, glow } = setup();
    const custom = vi.fn((shader: WebGLProgramParametersWithUniforms) => {
      shader.fragmentShader += '\n// pre-existing material extension';
    });
    earth.material.onBeforeCompile = custom;
    const originalKey = earth.material.customProgramCacheKey();
    const overlay = new Sprite(new SpriteMaterial({ depthTest: false }));
    scene.add(overlay);
    depth.update(earthScaleAtKm(1.5 * R, R / AU_KM));
    depth.render();
    const version = earth.material.version;
    const moon = new Mesh(undefined, [new MeshBasicMaterial(), new ShaderMaterial()]);
    scene.add(moon);
    depth.render();
    expect(earth.material.version).toBe(version);
    for (const material of [earth.material, orbit.material, marker.material, glow.material, ...moon.material]) {
      const shader = { fragmentShader: 'void main() { return; }' } as WebGLProgramParametersWithUniforms;
      material.onBeforeCompile(shader, renderer);
      expect(shader.fragmentShader).toContain(EARTH_DEPTH_GLSL);
      expect(material.customProgramCacheKey()).toContain('earth-log:');
    }
    expect(custom).toHaveBeenCalledTimes(1);
    expect(stars.material.version).toBe(0);
    expect(overlay.material.version).toBe(0);
    expect(glow.material.depthWrite).toBe(false);
    moon.material[0].dispose();
    expect(moon.material[0].customProgramCacheKey()).not.toContain('earth-log:');
    depth.dispose();
    expect(earth.material.onBeforeCompile).toBe(custom);
    expect(earth.material.customProgramCacheKey()).toBe(originalKey);
    expect(glow.material.depthTest).toBe(false);
    expect(renderer.domElement.dataset.earthDepth).toBeUndefined();
  });

  it.each(['throw', 'link'])('recovers the original renderer after a %s failure and retries with a fresh program', kind => {
    const { depth, renderer, earth } = setup();
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const original = earth.material.customProgramCacheKey();
    const scale = earthScaleAtKm(1.5 * R, R / AU_KM);
    const attempts: string[] = [];
    vi.mocked(renderer.render).mockImplementation(() => {
      attempts.push(earth.material.customProgramCacheKey());
      if (attempts.length > 1) return;
      if (kind === 'throw') throw new Error('simulated render failure');
      const callback = renderer.debug.onShaderError!;
      const inputs = [{ getProgramInfoLog: () => 'link failed' }, {}, {}, {}];
      callback(...inputs as unknown as Parameters<typeof callback>);
    });
    try {
      depth.update(scale);
      depth.render();
      expect(attempts).toHaveLength(2);
      expect(attempts[1]).toBe(original);
      expect(renderer.debug).toEqual({ checkShaderErrors: false, onShaderError: null });
      expect([depth.active, depth.safe]).toEqual([false, false]);
      depth.update(scale);
      depth.render();
      expect(attempts[2]).toBe(original);
      depth.retry();
      depth.update(scale);
      depth.render();
      expect(attempts[3]).not.toBe(attempts[0]);
      expect([depth.active, depth.safe]).toEqual([true, true]);
    } finally {
      warn.mockRestore();
      depth.dispose();
    }
  });
});
