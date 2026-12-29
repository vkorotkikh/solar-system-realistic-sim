import {
    AdditiveBlending, BufferGeometry, DoubleSide, Float32BufferAttribute,
    Mesh, ShaderMaterial, Vector3, Vector4, type IUniform
} from 'three';
import { coronalToDisplay } from './solarDisplayScale';

// An illustrative arcade of post-flare loops. The two magnetic polarities are input
// data where available. The strands, cooling and drainage are visual approximations.
// Morphology reference: https://solarscience.msfc.nasa.gov/loops.shtml
const STRANDS = 23;
const SEGMENTS = 64;

function arcadeGeometry(source: Vector3, sink: Vector3) {
    const across = new Vector3().crossVectors(source, sink).normalize();
    const span = source.angleTo(sink);
    const positions = [], tangents = [], surfaceTangents = [], uv = [], phases = [], indices = [];
    const path = Array.from({ length: SEGMENTS + 1 }, () => new Vector3());
    const surface = path.map(() => new Vector3());
    const tangent = new Vector3(), surfaceTangent = new Vector3();

    for (let i = 0; i < STRANDS; i++) {
        const lane = 2 * i / (STRANDS - 1) - 1;
        const phase = (i * 0.618034) % 1;
        const height = span * (0.48 + 0.26 * phase + 0.12 * lane + 0.08 * Math.cos(17 * phase));
        for (let j = 0; j <= SEGMENTS; j++) {
            const t = j / SEGMENTS;
            const arch = Math.sin(Math.PI * t);
            // The middle strand joins the two supplied directions. Its neighbors
            // fan out along short, uneven ribbons with different apex heights.
            const offset = lane * (0.037 * Math.sin(13 * phase + 2 * t) + 0.05 * lane);
            const shear = arch * (0.04 * Math.sin(6 * t + 11 * phase) + 0.08 * lane);
            const skew = arch * arch * (0.13 * Math.sin(5 * phase) + 0.03 * Math.sin(10 * phase + 5 * t));
            const lift = arch * height * (1 + 0.12 * Math.sin(7 * t + 2 * phase) + 0.034 * Math.sin(15 * t + 8 * phase));
            surface[j].lerpVectors(source, sink, 0.5 - 0.5 * Math.cos(Math.PI * t) + offset + skew)
                .addScaledVector(across, span * (0.19 * lane + shear))
                .normalize();
            path[j].copy(surface[j]).multiplyScalar(1 + lift);
        }
        for (let j = 0; j <= SEGMENTS; j++) {
            const vertex = phases.length;
            const previous = Math.max(0, j - 1), next = Math.min(SEGMENTS, j + 1);
            // Blend the two finite differences in the shader, just like their positions.
            tangent.subVectors(path[next], path[previous]);
            surfaceTangent.subVectors(surface[next], surface[previous]);
            for (const side of [-1, 1]) {
                positions.push(path[j].x, path[j].y, path[j].z);
                tangents.push(tangent.x, tangent.y, tangent.z);
                surfaceTangents.push(surfaceTangent.x, surfaceTangent.y, surfaceTangent.z);
                uv.push(j / SEGMENTS, side);
                phases.push(phase);
            }
            if (j < SEGMENTS) indices.push(vertex, vertex + 1, vertex + 2, vertex + 2, vertex + 1, vertex + 3);
        }
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
    geometry.setAttribute('aTangent', new Float32BufferAttribute(tangents, 3));
    geometry.setAttribute('aSurfaceTangent', new Float32BufferAttribute(surfaceTangents, 3));
    geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2));
    geometry.setAttribute('aPhase', new Float32BufferAttribute(phases, 1));
    geometry.setIndex(indices);
    return geometry;
}

const vertexShader = `
attribute vec3 aTangent, aSurfaceTangent;
attribute float aPhase;
uniform float uHeightScale, uViewportHeight, uAge;
varying vec2 vUv;
varying float vPhase, vCoverage;
void main() {
    // Raise the strands in succession, keeping both endpoints on the photosphere.
    float lift = uHeightScale * (0.58 + 0.42 * smoothstep(0.0, 0.42, uAge - 0.12 * aPhase));
    vec3 radial = normalize(position);
    vec3 center = mix(radial, position, lift);
    vec3 tangent = mix(aSurfaceTangent, aTangent, lift);
    vec4 eye = modelViewMatrix * vec4(center, 1.0);
    vec3 ray = eye.xyz / max(length(eye.xyz), 1e-9);
    // The XY part of cross(ray, tangent) is normal to the projected strand. Keeping
    // both edges at the same depth prevents off-axis widening and drift.
    vec2 side = cross(ray, normalize(mat3(modelViewMatrix) * tangent)).xy;
    side /= max(0.0001, length(side));

    // Expand in the view plane. Subpixel strands keep a soft footprint with
    // decreasing brightness, so the whole arcade disappears smoothly at distance.
    float radius = length(modelViewMatrix[0].xyz);
    float width = (0.004 + 0.004 * aPhase) * radius * mix(0.6, 1.0, uHeightScale);
    float pixel = 2.0 * abs(eye.z) / (uViewportHeight * projectionMatrix[1][1]);
    float halfWidth = max(width, 2.75 * pixel);
    float impact = length(cross(modelViewMatrix[3].xyz, ray)) / radius;
    float visibility = mix(0.32, 1.0, smoothstep(0.93, 1.03, impact));
    vCoverage = visibility * (width / halfWidth) * mix(0.46, 1.0, uHeightScale);
    eye.xy += side * uv.y * halfWidth;
    vUv = uv;
    vPhase = aPhase;
    gl_Position = projectionMatrix * eye;
}
`;

const fragmentShader = `
uniform float uAge, uIntensity;
varying vec2 vUv;
varying float vPhase, vCoverage;
void main() {
    float age = uAge - 0.11 * vPhase;
    float light = smoothstep(0.0, 0.13, age) * (1.0 - smoothstep(0.32, 1.0, uAge));
    float leg = abs(2.0 * vUv.x - 1.0);
    float feet = smoothstep(0.75, 1.0, leg);
    // Knots of cooling material travel from the apex down both legs.
    float flow = 18.0 * leg - 33.0 * age + 19.0 * vPhase;
    float knot = 0.5 + 0.5 * cos(flow + 0.64 * sin(2.3 * flow));
    float strength = 0.62 + 0.38 * sin(vPhase * 27.0);
    float emission = (0.24 + 0.63 * knot * knot + 0.42 * feet) * strength;
    emission *= 1.0 - smoothstep(0.972, 1.0, leg);
    float filament = vUv.y + 0.06 * sin(flow * 1.56);
    float core = exp(-filament * filament * (42.0 - 21.0 * knot));
    float profile = 0.69 * core + 0.31 * exp(-3.8 * vUv.y * vUv.y);
    vec3 color = mix(vec3(1.0, 0.04, 0.004), vec3(1.0, 0.52, 0.14), core * (0.4 + 0.6 * feet));
    gl_FragColor = vec4(color, light * uIntensity * profile * emission * vCoverage);
    #include <colorspace_fragment>
}
`;

/** Shared projection and geometry. A fully raised arcade is static unless the caller supplies an age. */
export function createArcadeRibbons(
    source: Vector3, sink: Vector3, fragmentShader: string, uniforms: Record<string, IUniform>
) {
    const material = new ShaderMaterial({
        vertexShader, fragmentShader,
        defines: { ARCADE_STRANDS: STRANDS },
        uniforms: {
            uAge: { value: 1 }, uHeightScale: { value: 1 }, uViewportHeight: { value: 1 },
            ...uniforms
        },
        transparent: true, side: DoubleSide, depthWrite: false, blending: AdditiveBlending
    });
    material.forceSinglePass = true;
    const mesh = new Mesh(arcadeGeometry(source, sink), material);
    // The pixel-width floor can extend beyond the static centerline bounds.
    mesh.frustumCulled = false;
    const viewport = new Vector4();
    mesh.onBeforeRender = renderer => {
        material.uniforms.uViewportHeight.value = Math.max(1, renderer.getCurrentViewport(viewport).w);
    };
    return mesh;
}

export function createFlareArcade(source: Vector3, sink: Vector3, intensity: number) {
    return createArcadeRibbons(source, sink, fragmentShader, {
        uAge: { value: 0 }, uIntensity: { value: intensity }
    });
}

export function setArcadeScale(mesh: ReturnType<typeof createArcadeRibbons>, radiusAu: number) {
    mesh.scale.setScalar(radiusAu);
    mesh.material.uniforms.uHeightScale.value = coronalToDisplay(2, radiusAu) / radiusAu - 1;
}
