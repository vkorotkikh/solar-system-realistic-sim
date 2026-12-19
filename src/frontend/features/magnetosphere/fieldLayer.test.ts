import {
  Group, Mesh, OrthographicCamera, PerspectiveCamera, Scene, Vector3, Vector4,
  type BufferAttribute, type BufferGeometry, type ShaderMaterial, type WebGLRenderer,
} from 'three';
import { describe, expect, it, vi } from 'vitest';
import { insideMagnetopause, magnetopause, radiusAtCos } from './boundary';
import { dipoleFieldNt } from './field';
import { createFieldLayer } from './fieldLayer';

const quiet = magnetopause({ speedKmS: 280, densityCm3: 1, bzNt: 15 });
const storm = magnetopause({ speedKmS: 900, densityCm3: 30, bzNt: -20 });

function fixture() {
  const layer = createFieldLayer();
  const lines = layer.group.getObjectByName('Dipole field lines') as Mesh<BufferGeometry, ShaderMaterial>;
  const surface = layer.group.getObjectByName('Magnetopause') as Mesh<BufferGeometry, ShaderMaterial>;
  return { layer, lines, surface };
}

describe('Earth magnetic field geometry', () => {
  it('draws 3D Earth-to-Earth curves tangent to the modeled field after a tilt', () => {
    const { layer, lines } = fixture();
    const north = new Vector3(-0.4, 0, 1).normalize();
    layer.update(north, quiet);
    const points = lines.geometry.getAttribute('position');
    const tangents = lines.geometry.getAttribute('aTangent');
    const index = lines.geometry.index!;
    const p = new Vector3(), t = new Vector3(), field = new Vector3();
    let minRadius = Infinity, minDot = 1, maxY = 0, feet = 0;
    const shells: number[] = [];
    for (let i = 0; i < points.count; ++i) {
      p.fromBufferAttribute(points, i).applyQuaternion(lines.quaternion);
      t.fromBufferAttribute(tangents, i).applyQuaternion(lines.quaternion).normalize();
      const r = p.length();
      minRadius = Math.min(minRadius, r);
      if (Math.abs(r - 1) < 1e-6) feet++;
      maxY = Math.max(maxY, Math.abs(p.y));
      minDot = Math.min(minDot, dipoleFieldNt(p, north, field).normalize().dot(t));
      shells.push(r / (1 - (p.dot(north) / r) ** 2));
    }
    expect(minRadius).toBeCloseTo(1, 6);
    expect(feet).toBeGreaterThan(4);
    expect(maxY).toBeGreaterThan(5);
    expect(minDot).toBeCloseTo(1, 10);
    // Every triangle must join samples on the same L shell.
    let maxJump = 0;
    for (let i = 0; i < index.count; i += 3) {
      const [a, b, c] = [shells[index.getX(i)], shells[index.getX(i + 1)], shells[index.getX(i + 2)]];
      maxJump = Math.max(maxJump, Math.abs(b - a), Math.abs(c - a));
    }
    expect(maxJump).toBeLessThan(1e-5);
    layer.dispose();
  });

  it.each([quiet, storm])('revolves the Shue profile to both flanks with an open tail at $pressureNPa nPa', boundary => {
    const { layer, surface } = fixture();
    layer.update(new Vector3(0, 0, 1), boundary);
    const points = surface.geometry.getAttribute('position');
    const normals = surface.geometry.getAttribute('normal');
    const p = new Vector3(), n = new Vector3();
    let minX = Infinity, maxX = -Infinity, maxError = 0, minDot = Infinity, maxGap = 0;
    for (let i = 0; i < points.count; ++i) {
      p.fromBufferAttribute(points, i);
      n.fromBufferAttribute(normals, i).normalize();
      if (i) maxGap = Math.max(maxGap, Math.abs(points.getX(i - 1) - p.x));
      minX = Math.min(minX, p.x);
      maxX = Math.max(maxX, p.x);
      maxError = Math.max(maxError, Math.abs(p.length() - radiusAtCos(boundary, p.x / p.length())));
      minDot = Math.min(minDot, p.dot(n));
    }
    expect(maxX).toBeCloseTo(boundary.noseRe, 5);
    expect(minX).toBeCloseTo(-120, 4);
    expect(maxGap).toBeLessThan(5);
    expect(maxError).toBeLessThan(1e-5);
    expect(minDot).toBeGreaterThan(0);
    const index = surface.geometry.index!;
    let capTriangles = 0;
    for (let i = 0; i < index.count; i += 3) {
      if ([0, 1, 2].every(j => points.getX(index.getX(i + j)) === minX)) capTriangles++;
    }
    expect(capTriangles).toBe(0);
    layer.dispose();
  });

  it('tapers the outer dipole and measures clipping as a fraction of the local boundary', () => {
    const { layer, lines } = fixture();
    layer.update(new Vector3(-0.55, 0, 1).normalize(), storm);
    const points = lines.geometry.getAttribute('position');
    const margins = lines.geometry.getAttribute('aInside');
    const style = lines.geometry.getAttribute('uv');
    const p = new Vector3();
    let faded = 0, maxError = 0;
    const peaks = [0, 0, 0];
    for (let i = 0; i < points.count; i += 2) {
      p.fromBufferAttribute(points, i).applyQuaternion(lines.quaternion);
      const r = p.length();
      const clearance = 1 - r / radiusAtCos(storm, p.x / r);
      if (clearance > 0 && clearance < 0.25) {
        maxError = Math.max(maxError, Math.abs(margins.getX(i) - clearance));
        faded++;
      }
      if (r <= 10) peaks[0] = Math.max(peaks[0], style.getY(i));
      if (r >= 21) peaks[1] = Math.max(peaks[1], style.getY(i));
      if (r >= 30) peaks[2] = Math.max(peaks[2], style.getY(i));
    }
    expect(faded).toBeGreaterThan(100);
    expect(maxError).toBeLessThan(1e-6);
    expect(peaks[0]).toBe(1);
    expect(peaks[1]).toBeCloseTo(0.5, 1);
    expect(peaks[2]).toBeGreaterThan(0);
    expect(peaks[2]).toBeLessThan(0.03);
    layer.dispose();
  });

  it('resolves the lunar view, then fades the lines before the boundary as the camera recedes', () => {
    const { layer, lines, surface } = fixture();
    const scene = new Scene().add(layer.group);
    const re = 4.26e-5;
    layer.group.scale.setScalar(re);
    layer.group.position.set(1, 0, 0.1);
    layer.update(new Vector3(0, 0, 1), quiet);
    scene.updateMatrixWorld();
    const renderer = {
      getPixelRatio: () => 2,
      getCurrentViewport: (viewport: Vector4) => viewport.set(0, 0, 2400, 1400),
    } as WebGLRenderer;
    const camera = new PerspectiveCamera(90, 1, 1e-8, 20);
    camera.zoom = 2;
    camera.updateProjectionMatrix();
    function render(height: number, view: PerspectiveCamera | OrthographicCamera = camera) {
      view.position.copy(layer.group.position);
      view.position.z += height * re;
      view.updateMatrixWorld();
      return [lines, surface].map(mesh => {
        mesh.onBeforeRender(renderer, scene, view, mesh.geometry, mesh.material, layer.group);
        expect(mesh.material.uniforms.uViewportHeight.value).toBe(700);
        return mesh.material.uniforms.uVisibility.value;
      });
    }
    expect(render(140)).toEqual([1, 1]);
    const [curve, rim] = render(315);
    expect(curve).toBeCloseTo(0.5, 10);
    expect(rim).toBeGreaterThan(curve);
    expect(rim).toBeLessThan(1);
    expect(render(500)).toEqual([0, 0]);
    expect(render(500, new OrthographicCamera(-1, 1, 70 * re, -70 * re))).toEqual([1, 1]);
    layer.dispose();
  });

  it('reclips the same buffers with changes in orientation or wind, skipping redundant uploads', () => {
    const { layer, lines, surface } = fixture();
    const north = new Vector3(0, 0, 1);
    const boundary = { ...quiet };
    const points = lines.geometry.getAttribute('position');
    const margins = lines.geometry.getAttribute('aInside') as BufferAttribute;
    const shell = surface.geometry.getAttribute('position') as BufferAttribute;
    function checkClipping() {
      layer.update(north, boundary);
      let clipped = 0, mismatches = 0;
      const p = new Vector3();
      for (let i = 0; i < points.count; ++i) {
        p.fromBufferAttribute(points, i).applyQuaternion(lines.quaternion);
        const outside = margins.getX(i) < 0;
        if (outside) clipped++;
        if (outside === insideMagnetopause(boundary, p)) mismatches++;
      }
      expect(mismatches).toBe(0);
      return clipped;
    }
    const first = checkClipping();
    expect(first).toBeGreaterThan(0);
    const lineVersion = margins.version, surfaceVersion = shell.version;
    checkClipping();
    expect(margins.version).toBe(lineVersion);
    north.set(0.5, 0, 1).normalize();
    const tilted = checkClipping();
    expect(margins.version).toBeGreaterThan(lineVersion);
    expect(shell.version).toBe(surfaceVersion);
    Object.assign(boundary, storm);
    expect(checkClipping()).toBeGreaterThan(tilted);
    expect(shell.version).toBeGreaterThan(surfaceVersion);
    expect(surface.geometry.getAttribute('position')).toBe(shell);
    expect(lines.geometry.getAttribute('aInside')).toBe(margins);
    layer.dispose();
  });

  it('keeps interpolated field-line crossings within 0.005 Re of the compressed surface', () => {
    const { layer, lines } = fixture();
    layer.update(new Vector3(0.64, 0, 1).normalize(), storm);
    const points = lines.geometry.getAttribute('position');
    const margins = lines.geometry.getAttribute('aInside');
    const index = lines.geometry.index!;
    const p = new Vector3(), q = new Vector3();
    let crossings = 0, maxError = 0;
    // The first triangle of each ribbon segment spans two distinct samples.
    for (let i = 0; i < index.count; i += 6) {
      const a = index.getX(i), b = index.getX(i + 2);
      const from = margins.getX(a), to = margins.getX(b);
      if (from * to >= 0) continue;
      p.fromBufferAttribute(points, a);
      q.fromBufferAttribute(points, b);
      p.lerp(q, from / (from - to)).applyQuaternion(lines.quaternion);
      maxError = Math.max(maxError, Math.abs(p.length() - radiusAtCos(storm, p.x / p.length())));
      crossings++;
    }
    expect(crossings).toBeGreaterThan(0);
    expect(maxError).toBeLessThan(0.005);
    layer.dispose();
  });

  it('keeps Earth depth testing, draws both meshes in one pass each and releases their resources', () => {
    const { layer, lines, surface } = fixture();
    const parent = new Group().add(layer.group);
    const disposed = vi.fn();
    expect(layer.group.children).toHaveLength(2);
    for (const mesh of [lines, surface]) {
      expect(mesh.material).toMatchObject({ depthTest: true, depthWrite: false, forceSinglePass: true });
      mesh.geometry.addEventListener('dispose', disposed);
      mesh.material.addEventListener('dispose', disposed);
    }
    layer.dispose();
    expect(disposed).toHaveBeenCalledTimes(4);
    expect(layer.group.children).toHaveLength(0);
    expect(parent.children).toHaveLength(0);
  });
});
