import { AddEquation, BackSide, CustomBlending, Group, Mesh, OneFactor, ShaderMaterial,
  SphereGeometry, SrcColorFactor, Vector3, ZeroFactor } from 'three';
import { logDepthVertexGLSL, logDepthFragmentGLSL } from '../planetShaders';
import { surfacePoint } from '../terrain/shape';
import { ATMOSPHERE, AtmosphereResources } from './atmosphere';
import { atmosphereGLSL } from './atmosphereShaders';

export const atmosphereShellVertexShader = /* glsl */`
varying vec3 vAtmospherePosition;
${logDepthVertexGLSL.declare}
void main() {
    vAtmospherePosition = position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
${logDepthVertexGLSL.write}
}
`;

export const atmosphereShellFragmentShader = /* glsl */`
varying vec3 vAtmospherePosition;
uniform vec3 uAtmosphereCamera;
uniform vec3 uAtmosphereSun;
uniform float uAtmospherePass;
uniform float uAtmosphereLinearFramebuffer;
${logDepthFragmentGLSL.declare}
${atmosphereGLSL}
void main() {
    if (uAtmosphereReady < 0.5) discard;
    vec3 direction = normalize(vAtmospherePosition - uAtmosphereCamera);
    vec2 ground = atmosphereEllipsoidInterval(uAtmosphereCamera, direction, ATM_AXES);
    // Surface pixels receive finite aerial perspective in the terrain shader instead.
    if (ground.y > 1e-5 && ground.x <= ground.y) discard;
    AtmosphereTransport transport = atmosphereRay(uAtmosphereCamera, direction, 1e12, uAtmosphereSun);
    vec3 color = uAtmospherePass < 0.5 ? transport.transmittance : transport.radiance;
    if (uAtmosphereLinearFramebuffer < 0.5) {
        // Display-space blending is an explicit approximation over existing stars.
        // Radiance over black is exact sRGB; exact arbitrary-background composition
        // requires a linear scene-color target, selected by linearFramebuffer=true.
        color = uAtmospherePass < 0.5 ? pow(color, vec3(1.0 / 2.2)) : atmosphereLinearToSrgb(color);
    }
    gl_FragColor = vec4(color, uAtmospherePass < 0.5 ? 1.0 : 0.0);
${logDepthFragmentGLSL.write}
}
`;

/** Attach group below Earth's rotating group, then update with body-frame camera/sun.
 * Sky-only two-pass composition: transmittance multiplication, then radiance addition.
 * Terrain must call atmosphereSegment itself; this shell does not haze the terrain twice.
 * Exact RGB composition requires a linear framebuffer. Existing raw-display renderer uses
 * the documented approximate star/background blend; no radiometric validation is claimed.
 */
export class AtmosphereShell {
  readonly group = new Group();
  private readonly geometry: SphereGeometry;
  readonly materials: readonly ShaderMaterial[];
  private readonly camera = { value: new Vector3() };
  private readonly sun = { value: new Vector3(0, 0, 1) };
  private disposed = false;

  constructor(private readonly resources: AtmosphereResources, linearFramebuffer = false) {
    this.group.name = 'illustrative-atmosphere';
    this.group.visible = false;
    const geometry = this.geometry = new SphereGeometry(1, 192, 96);
    const position = geometry.getAttribute('position'), normal = geometry.getAttribute('normal');
    for (let i = 0; i < position.count; i++) {
      const p = surfacePoint([normal.getX(i), normal.getY(i), normal.getZ(i)], ATMOSPHERE.topKm);
      position.setXYZ(i, p[0], p[1], p[2]);
    }
    geometry.computeBoundingSphere();
    this.materials = [0, 1].map(pass => {
      const material = new ShaderMaterial({
        vertexShader: atmosphereShellVertexShader, fragmentShader: atmosphereShellFragmentShader,
        uniforms: { ...resources.uniforms, uAtmosphereCamera: this.camera, uAtmosphereSun: this.sun,
          uAtmospherePass: { value: pass }, uAtmosphereLinearFramebuffer: { value: Number(linearFramebuffer) } },
        side: BackSide, transparent: true, depthTest: true, depthWrite: false,
        blending: CustomBlending, blendEquation: AddEquation,
        blendSrc: pass === 0 ? ZeroFactor : OneFactor,
        blendDst: pass === 0 ? SrcColorFactor : OneFactor,
        blendSrcAlpha: ZeroFactor, blendDstAlpha: OneFactor,
        toneMapped: false,
      });
      const mesh = new Mesh(geometry, material);
      mesh.name = pass === 0 ? 'atmosphere-transmittance' : 'atmosphere-radiance';
      mesh.renderOrder = pass === 0 ? -0.9 : -0.8;
      mesh.raycast = () => {};
      this.group.add(mesh);
      return material;
    });
  }

  update(cameraBodyKm: Vector3, sunBodyUnit: Vector3, enabled = true) {
    this.camera.value.copy(cameraBodyKm);
    this.sun.value.copy(sunBodyUnit).normalize();
    this.group.visible = !this.disposed && enabled && this.resources.uniforms.uAtmosphereReady.value > .5;
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true; this.group.visible = false; this.group.removeFromParent();
    this.geometry.dispose(); this.materials.forEach(material => material.dispose());
  }
}
