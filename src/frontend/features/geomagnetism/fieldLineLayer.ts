import { AdditiveBlending, BufferAttribute, BufferGeometry, DoubleSide, Matrix4, Mesh, ShaderMaterial, Vector4 } from 'three';
import { CLOUD_RENDER_ORDER } from '../earth/cloudShell';
import { LINE_POINTS, type FieldLines } from './fieldLines';
import { IGRF_RADIUS_KM } from './igrf';
import type { SolarFrame } from './solarFrame';

/** As displayed, 0 to 255. */
export const LINE_COLORS = { closed: [112, 208, 224], open: [255, 166, 84] } as const;
const glslColor = (rgb: readonly number[]) => `vec3(${rgb.map(value => (value / 255).toFixed(4)).join(', ')})`;

/**
 * Field lines as ribbons two pixels wide, in solar magnetospheric axes and Earth radii.
 * Add the mesh to Earth's quadtree group and call `orient` every frame: the lines follow
 * the Sun and the dipole, not the turning ground.
 */
export class FieldLineLayer {
  readonly mesh: Mesh<BufferGeometry, ShaderMaterial>;

  constructor() {
    this.mesh = new Mesh(new BufferGeometry(), new ShaderMaterial({
      uniforms: { uPixel: { value: 1 } },
      vertexShader: /* glsl */`
        uniform float uPixel;
        attribute vec3 aAhead;
        attribute vec2 aSide; // Side of the ribbon, and 1 for an open line
        varying float vSide, vOpen, vDistance;
        void main() {
          vec4 eye = modelViewMatrix * vec4(position, 1.0);
          vec4 ahead = modelViewMatrix * vec4(position + aAhead, 1.0);
          vec3 view = isOrthographic ? vec3(0.0, 0.0, 1.0) : normalize(-eye.xyz);
          vec2 across = cross(view, normalize(ahead.xyz - eye.xyz)).xy;
          eye.xy += aSide.x * 1.6 * uPixel * (isOrthographic ? 1.0 : -eye.z) * across / max(length(across), 1e-5);
          vSide = aSide.x;
          vOpen = aSide.y;
          vDistance = length(position);
          gl_Position = projectionMatrix * eye;
        }
      `,
      fragmentShader: /* glsl */`
        varying float vSide, vOpen, vDistance;
        void main() {
          // Thin out where lines crowd together at the poles, and past 15 radii, where the storm model ends.
          float near = smoothstep(1.0, 2.5, vDistance), far = 1.0 - smoothstep(14.0, 25.0, vDistance);
          float light = (1.0 - vSide * vSide) * mix(0.35, 1.0, near) * far;
          gl_FragColor = vec4(mix(${glslColor(LINE_COLORS.closed)}, ${glslColor(LINE_COLORS.open)}, vOpen), 0.8 * light);
        }
      `,
      transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide,
    }));
    this.mesh.name = 'Earth magnetic field lines';
    this.mesh.renderOrder = CLOUD_RENDER_ORDER / 2;
    this.mesh.raycast = () => {}; // Only the ellipsoid answers Earth picks.
    this.mesh.matrixAutoUpdate = false;
    this.mesh.visible = false;
    const viewport = new Vector4();
    this.mesh.onBeforeRender = (renderer, _scene, camera) => {
      const height = renderer.getCurrentViewport(viewport).w / renderer.getPixelRatio();
      this.mesh.material.uniforms.uPixel.value = 2 / (Math.max(1, height) * camera.projectionMatrix.elements[5]);
      this.mesh.material.uniformsNeedUpdate = true;
    };
  }

  /** Earth's mesh axes are ECEF (y, z, x). */
  orient({ axes: [x, y, z] }: SolarFrame) {
    this.mesh.matrix.multiplyMatrices(
      new Matrix4().makeScale(IGRF_RADIUS_KM, IGRF_RADIUS_KM, IGRF_RADIUS_KM),
      new Matrix4().set(x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, x[0], y[0], z[0], 0, 0, 0, 0, 1),
    );
    this.mesh.matrixWorldNeedsUpdate = true;
  }

  setLines({ positions, open }: FieldLines) {
    const count = positions.length / 3, place = new Float32Array(count * 6), ahead = new Float32Array(count * 6);
    const side = new Float32Array(count * 4), index = new Uint32Array(open.length * (LINE_POINTS - 1) * 6);
    for (let i = 0, k = 0; i < count; i++) {
      const line = Math.floor(i / LINE_POINTS), last = i % LINE_POINTS === LINE_POINTS - 1;
      const from = 3 * (last ? i - 1 : i);
      for (let copy = 0; copy < 2; copy++) {
        const v = 2 * i + copy;
        for (let axis = 0; axis < 3; axis++) {
          place[3 * v + axis] = positions[3 * i + axis];
          ahead[3 * v + axis] = positions[from + 3 + axis] - positions[from + axis];
        }
        side[2 * v] = copy ? 1 : -1;
        side[2 * v + 1] = open[line];
      }
      if (last) continue;
      index.set([2 * i, 2 * i + 1, 2 * i + 2, 2 * i + 2, 2 * i + 1, 2 * i + 3], k);
      k += 6;
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(place, 3));
    geometry.setAttribute('aAhead', new BufferAttribute(ahead, 3));
    geometry.setAttribute('aSide', new BufferAttribute(side, 2));
    geometry.setIndex(new BufferAttribute(index, 1));
    geometry.computeBoundingSphere();
    this.mesh.geometry.dispose();
    this.mesh.geometry = geometry;
  }

  dispose() {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
