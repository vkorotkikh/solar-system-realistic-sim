import { Mesh, ShaderMaterial, SphereGeometry, Vector3, type Texture } from 'three';
import { surfacePoint } from './terrain/shape';
import { logDepthFragmentGLSL, logDepthVertexGLSL, mapUvGLSL } from './planetShaders';

/** Height of the cloud shell above Earth's surface, about where deep cloud tops sit. */
export const CLOUD_LIFT_KM = 10;
/** Opacity of a fully cloudy pixel: from orbit thick cloud still lets a little ground through. */
export const CLOUD_OPACITY = 0.9;
/** Draw order among see-through objects. Anything that sits above the clouds, such as
 * satellite markers, must be see-through with a higher order so the clouds never cover it. */
export const CLOUD_RENDER_ORDER = -1;
/** Fade the 20 km per pixel cloud map between 100 and 50 km above the ellipsoid. */
export const cloudOpacity = (cameraHeightKm: number) => Math.min(1, Math.max(0, (cameraHeightKm - 50) / 50));

// The normal attribute holds each vertex's unit direction: the local vertical, which the map is read by.
const vertexShader = /* glsl */`
varying vec3 vSpherePosition;
${logDepthVertexGLSL.declare}
void main() {
    vSpherePosition = normal;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
${logDepthVertexGLSL.write}
}
`;

// Lit exactly like the ground in planetShaders.ts: Lambert from the same body-frame light
// direction plus 0.05 ambient, written raw, so clouds and ice match and share one day/night edge.
const fragmentShader = /* glsl */`
uniform sampler2D uCloudMap;
uniform vec3 uLightDirection;
uniform float uOpacity;
varying vec3 vSpherePosition;
${logDepthFragmentGLSL.declare}
${mapUvGLSL}
void main() {
    vec3 up = normalize(vSpherePosition);
    float cover = texture2D(uCloudMap, mapUv(up)).r;
    float diffuse = max(0.0, dot(up, normalize(uLightDirection)));
    gl_FragColor = vec4(vec3(diffuse + 0.05), cover * ${CLOUD_OPACITY.toFixed(3)} * uOpacity);
${logDepthFragmentGLSL.write}
}
`;

/**
 * NASA's Blue Marble cloud map on a see-through shell 10 km above the ellipsoid. A child of the Earth
 * quadtree's group, so it turns with the surface; the tree forwards the light to it.
 */
export class CloudShell {
    readonly mesh: Mesh<SphereGeometry, ShaderMaterial>;
    /** Updating opacity respects an explicit visibility override. */
    shown = true;

    constructor(map: Texture) {
        // 192 segments sag under 1 km between vertices, well below the 10 km lift.
        const geometry = new SphereGeometry(1, 192, 96);
        const position = geometry.getAttribute('position'), normal = geometry.getAttribute('normal');
        for (let i = 0; i < position.count; i++) {
            const [x, y, z] = surfacePoint([normal.getX(i), normal.getY(i), normal.getZ(i)], CLOUD_LIFT_KM);
            position.setXYZ(i, x, y, z);
        }
        geometry.computeBoundingSphere();
        this.mesh = new Mesh(geometry, new ShaderMaterial({
            vertexShader,
            fragmentShader,
            uniforms: { uCloudMap: { value: map }, uLightDirection: { value: new Vector3(1, 0, 0) }, uOpacity: { value: 1 } },
            transparent: true,
            // Markers above the shell can draw after clouds without losing their depth test.
            depthWrite: false,
        }));
        // Opaque ground always draws first. Among see-through objects the clouds go before the
        // default ones: orbit lines write depth, and drawn first they would cut slits through the
        // clouds. The background layers (belts at -4 and -5, the sky further back) stay behind.
        this.mesh.renderOrder = CLOUD_RENDER_ORDER;
        this.mesh.raycast = () => {}; // Only the WGS84 proxy answers Earth picks.
    }

    setLightDirection(direction: Vector3) {
        this.mesh.material.uniforms.uLightDirection.value.copy(direction).normalize();
    }

    /** 0 to 1 of the shell's own opacity; at 0, or while `shown` is false, it is not drawn at all. */
    setOpacity(opacity: number) {
        this.mesh.material.uniforms.uOpacity.value = opacity;
        this.mesh.visible = this.shown && opacity > 0;
    }

    dispose() {
        this.mesh.removeFromParent();
        this.mesh.geometry.dispose();
        this.mesh.material.dispose();
    }
}
