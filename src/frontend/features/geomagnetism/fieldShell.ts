import { BufferAttribute, Mesh, ShaderMaterial, SphereGeometry } from 'three';
import { CLOUD_RENDER_ORDER } from '../earth/cloudShell';
import { surfacePoint } from '../earth/terrain/shape';
import type { MainField } from './igrf';

/** About the height of the International Space Station. */
export const SHELL_HEIGHT_KM = 415;
/** Ends of the color ramp and the spacing of its contours, in nT. */
export const FIELD_RAMP = { weak: 18_000, strong: 54_000, contour: 4_000 } as const;
/**
 * Ramp colors as displayed, 0 to 255. Opacity rises with the fifth power of weakness, so
 * the South Atlantic glows and the rest of Earth stays clear under its contours.
 */
export const FIELD_COLORS = { weak: [255, 84, 96], strong: [110, 150, 190], weakOpacity: 0.78, strongOpacity: 0.04 } as const;
export const fieldOpacity = (nT: number) => {
  const weak = Math.min(1, Math.max(0, (FIELD_RAMP.strong - nT) / (FIELD_RAMP.strong - FIELD_RAMP.weak)));
  return FIELD_COLORS.strongOpacity + (FIELD_COLORS.weakOpacity - FIELD_COLORS.strongOpacity) * weak ** 5;
};

export interface FieldExtreme { readonly nT: number; readonly latitudeDeg: number; readonly longitudeDeg: number }
export interface FieldRange { readonly weakest: FieldExtreme; readonly strongest: FieldExtreme }

const glslColor = (rgb: readonly number[]) => `vec3(${rgb.map(value => (value / 255).toFixed(4)).join(', ')})`;

/**
 * Field strength on a see-through shell above WGS84, in km. Add the mesh to Earth's
 * quadtree group, whose axes are +Z at Greenwich, +X at 90° E and +Y north.
 * Only its outside is drawn, so nothing covers a camera below the shell.
 */
export class FieldShell {
  readonly mesh: Mesh<SphereGeometry, ShaderMaterial>;
  private readonly strength: BufferAttribute;

  constructor() {
    // The field has no detail finer than about 28 degrees. A 2.5 degree mesh keeps the
    // linear interpolation between its vertices within 0.2% of the field.
    const geometry = new SphereGeometry(1, 144, 72);
    const position = geometry.getAttribute('position'), normal = geometry.getAttribute('normal');
    for (let i = 0; i < position.count; i++) {
      const [x, y, z] = surfacePoint([normal.getX(i), normal.getY(i), normal.getZ(i)], SHELL_HEIGHT_KM);
      position.setXYZ(i, x, y, z);
    }
    geometry.computeBoundingSphere();
    this.strength = new BufferAttribute(new Float32Array(position.count), 1);
    geometry.setAttribute('aFieldNt', this.strength);
    this.mesh = new Mesh(geometry, new ShaderMaterial({
      vertexShader: /* glsl */`
        attribute float aFieldNt;
        varying float vFieldNt;
        void main() {
          vFieldNt = aFieldNt;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */`
        varying float vFieldNt;
        void main() {
          float weak = clamp((${FIELD_RAMP.strong.toFixed(1)} - vFieldNt) / ${(FIELD_RAMP.strong - FIELD_RAMP.weak).toFixed(1)}, 0.0, 1.0);
          vec3 color = mix(${glslColor(FIELD_COLORS.strong)}, ${glslColor(FIELD_COLORS.weak)}, weak);
          float opacity = mix(${FIELD_COLORS.strongOpacity.toFixed(3)}, ${FIELD_COLORS.weakOpacity.toFixed(3)}, pow(weak, 5.0));
          float level = vFieldNt / ${FIELD_RAMP.contour.toFixed(1)};
          float line = 1.0 - smoothstep(0.5, 1.5, abs(fract(level - 0.5) - 0.5) / max(fwidth(level), 1e-6));
          gl_FragColor = vec4(mix(color, vec3(1.0), 0.45 * line), max(opacity, 0.55 * line));
        }
      `,
      transparent: true,
      depthWrite: false,
    }));
    this.mesh.name = 'Earth magnetic field strength';
    // After the clouds, which it sits above, and before satellites and labels.
    this.mesh.renderOrder = CLOUD_RENDER_ORDER / 2;
    this.mesh.raycast = () => {}; // Only the ellipsoid answers Earth picks.
  }

  /** Evaluates the field at every vertex, about 10 ms in all, and returns its extremes. */
  setField(field: MainField): FieldRange {
    const { position, normal } = this.mesh.geometry.attributes;
    const b = [0, 0, 0];
    let low = 0, high = 0;
    for (let i = 0; i < position.count; i++) {
      field.field([position.getZ(i), position.getX(i), position.getY(i)], b);
      this.strength.setX(i, Math.hypot(b[0], b[1], b[2]));
      if (this.strength.getX(i) < this.strength.getX(low)) low = i;
      if (this.strength.getX(i) > this.strength.getX(high)) high = i;
    }
    this.strength.needsUpdate = true;
    const extreme = (i: number): FieldExtreme => ({
      nT: this.strength.getX(i),
      latitudeDeg: Math.asin(normal.getY(i)) * 180 / Math.PI,
      longitudeDeg: Math.atan2(normal.getX(i), normal.getZ(i)) * 180 / Math.PI,
    });
    return { weakest: extreme(low), strongest: extreme(high) };
  }

  dispose() {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
