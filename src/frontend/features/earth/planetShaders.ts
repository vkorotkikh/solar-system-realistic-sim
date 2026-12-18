import { Color, ShaderMaterial, Vector2, Vector3, Vector4 } from 'three';
import { cubeFacesGLSL } from './sim/generated/cubeFaces';
import { drawnHeightGLSL } from './sim/glsl/drawnHeight';
import { isLandGLSL } from './sim/glsl/isLand';
import { coastGLSL } from './tiles/coast';
import { shapeGLSL } from './terrain/shape';
import { surfaceSamplingGLSL } from './terrain/surfaceSampling';

/** Keep the orbital rim from washing out low views. */
export function rimGlowShare(cameraHeightKm: number): number {
    const t = Math.min(1, Math.max(0, (cameraHeightKm - 50) / 250));
    return t * t * (3 - 2 * t);
}

// Body-fixed equirectangular: +Y north, longitude 0 on +Z, east toward +X. Its CPU twin is surfaceUv.ts.
// Latitude from atan, not asin: Mesa's asin is off by up to 3.9e-4 rad (2.5 km) near 70 degrees, and
// asin of a single-precision value near 1 loses 1.7e-5 rad near the poles.
const surfaceUvGLSL = /* glsl */`
vec2 surfaceUv(vec3 p) {
    return vec2(atan(p.x, p.z) / 6.283185307 + 0.5, atan(p.y, length(p.xz)) / 3.141592654 + 0.5);
}
`;

/** Map coordinate for a body-fixed unit vector, seam-safe at 180 deg; shared by every map. */
export const mapUvGLSL = /* glsl */`
${surfaceUvGLSL}
vec2 mapUv(vec3 p) {
    vec2 uv = surfaceUv(p);
    // The longitude coordinate jumps at the map edge; use the branch that is smooth at this pixel.
    // Away from either jump the two widths differ only by rounding, so a plain < would flip per
    // pixel; a pixel quad that mixed the branches would see a jump of 1 and sample the coarsest
    // mip. The factor of 2 keeps the choice consistent and still picks the seam-free branch.
    float wrapped = fract(uv.x + 0.5) - 0.5;
    if (2.0 * fwidth(wrapped) < fwidth(uv.x)) uv.x = wrapped;
    return uv;
}
`;

// Ground and clouds must use the same depth convention as their rendering pass.
export const logDepthVertexGLSL = { declare: /* glsl */`
#ifdef USE_LOGARITHMIC_DEPTH_BUFFER
varying float vFragDepth;
#endif
`, write: /* glsl */`
#ifdef USE_LOGARITHMIC_DEPTH_BUFFER
    vFragDepth = 1.0 + gl_Position.w;
#endif
` };
export const logDepthFragmentGLSL = { declare: /* glsl */`
#ifdef USE_LOGARITHMIC_DEPTH_BUFFER
uniform float logDepthBufFC;
varying float vFragDepth;
#endif
`, write: /* glsl */`
#ifdef USE_LOGARITHMIC_DEPTH_BUFFER
    gl_FragDepth = log2(vFragDepth) * logDepthBufFC * 0.5;
#endif
` };

export const globeLandGLSL = /* glsl */`
uniform sampler2D uEarthHeights; // heights.f16: bed, top, spillTop, spillBed, metres
uniform sampler2D uInlandWater;  // earth_inland_water_8192.png
${isLandGLSL}
`;

// One instanced draw of the shared 64 x 64 patch per height texture; each instance is a patch, its
// record packed by terrain/patches.ts (the diagram of the record is there).
export const planetVertexShader = /* glsl */`
${cubeFacesGLSL}
${shapeGLSL}

#ifdef PLANET_EARTH_HEIGHTS
${surfaceUvGLSL}
${globeLandGLSL}
${drawnHeightGLSL}
#endif

attribute float aSkirt;
attribute vec4 aPatch;    // s, t of the patch centre on its face | size | face
attribute vec4 aCentre;   // patch centre on the ground in view space, AU | morph
attribute vec4 aTileRect; // the patch's own xy to the height texture's uv: xy * scale + offset
attribute vec4 aAncestor; // square uv scale, uv offset and layer of a streamed patch's fallback
attribute vec4 aTile;     // texture layer | texture level for vertex heights | skirt depth, km | fine arrival weight

varying vec3 vSpherePosition; // the local vertical: every map lookup and the light use it
varying vec3 vPosition;       // body frame, km, single precision: only for the direction to the camera
${logDepthVertexGLSL.declare}
#ifdef TERRAIN_HEIGHTS
uniform highp sampler2DArray uHeights;
uniform vec2 uHeightDecode;   // km = sample * x + y
uniform vec2 uSeaLevels;      // this draw's texture: finest loaded level, coarsest level
varying vec3 vHeightUv;       // uv, layer
varying vec2 vSurfaceState; // vertex-selected LOD and fine weight, interpolated over triangles
varying vec3 vCoarseUv;
flat varying vec2 vAncestor; // ancestor lod, ancestor uv units per fine uv unit
uniform highp sampler2DArray uTileFlags;
uniform highp sampler2DArray uCoarseFlags;
uniform float uHasTileFlags;
uniform float uHasCoarseFlags;
flat varying vec2 vFaceTexel; // face id, face units per texel
#ifdef TERRAIN_COARSE
uniform highp sampler2DArray uCoarseHeights; // the whole face under a 460 m layer (T17)
uniform vec4 uCoarseMap;      // a face's (s, t) + 0.5 to the coarse texture's uv: * xy + zw
uniform float uUseCoarse;     // 1 for draws whose patches morph and fade toward the coarse texture
uniform vec2 uCoarseLevels;
#endif

${surfaceSamplingGLSL}
${coastGLSL}
#endif

void main() {
    float morph = aCentre.w;
    // Morphing: odd vertices slide onto their even neighbours, so at 1 this is the parent's mesh.
    vec2 local = position.xy - fract((position.xy + 0.5) * 32.0) * (2.0 / 64.0) * morph;
    int face = int(aPatch.w + 0.5);
    vec3 c0 = FACE_ORIGIN[face] + aPatch.x * FACE_U[face] + aPatch.y * FACE_V[face];
    vec3 d = (local.x * FACE_U[face] + local.y * FACE_V[face]) * aPatch.z;
    // normalize(c0 + d) - normalize(c0), without subtracting two large numbers.
    float l2 = dot(c0, c0);
    float e = (2.0 * dot(c0, d) + dot(d, d)) / l2;
    float s = sqrt(1.0 + e);
    vec3 n0 = c0 * inversesqrt(l2);
    vec3 delta = inversesqrt(l2) * (d / s - c0 * (e / (s * (1.0 + s))));
    vec3 n = n0 + delta;
    float h = 0.0;
#ifdef TERRAIN_HEIGHTS
    vHeightUv = vec3(local * aTileRect.xy + aTileRect.zw, aTile.x);
    // Heights at the level whose samples are as far apart as the vertices, and one level coarser at full morph.
    float lod = aTile.y + morph;
    vSurfaceState = vec2(lod, 1.0);
    vCoarseUv = vec3(0.0);
    vAncestor = vec2(0.0);
#ifdef TERRAIN_COARSE
    if (uUseCoarse > 0.5) {
        // Only morph across textures at a change of source resolution. Deeper
        // children of one tile morph in-place through its own mip chain.
        float crossFade = morph;
        if (uHasTileFlags > 0.5) {
            vCoarseUv = vec3(local * aAncestor.x + aAncestor.yz, aAncestor.w);
            vAncestor = vec2(uHasCoarseFlags > 0.5 ? max(0.0, lod - 1.0) : 0.0, aAncestor.x / aTileRect.x);
            crossFade *= step(2.0, aTile.y);
        } else {
            vec2 st = aPatch.xy + local * aPatch.z + 0.5;
            vCoarseUv = vec3(st * uCoarseMap.xy + uCoarseMap.zw, 0.0);
            vAncestor.y = uCoarseMap.x * aPatch.z / aTileRect.x;
            crossFade *= step(1.0 / 512.0, aPatch.z);
        }
        vSurfaceState.y = (1.0 - crossFade) * aTile.w;
    }
#endif
    h = drawCoast(n, vHeightUv, vCoarseUv, vSurfaceState, vAncestor.x).x;
    vFaceTexel = vec2(aPatch.w, aPatch.z / (aTileRect.x * float(textureSize(uHeights, 0).x)));
#endif
    // Relative to the patch centre on the ground; skirts hang straight down along the local vertical.
    vec3 relative = surfaceStep(n0, delta) + n * (h - aSkirt * aTile.z);
    // aCentre was transformed to view AU in doubles. Apply the group's km-to-AU
    // scale and rotation to the small surface offset only.
    gl_Position = projectionMatrix * vec4(aCentre.xyz + mat3(modelViewMatrix) * relative, 1.0);
    vSpherePosition = n;
    vPosition = surfacePoint(n0, 0.0) + relative;
${logDepthVertexGLSL.write}
}
`;

export const planetFragmentShader = /* glsl */`
uniform vec3 uColorBase;
uniform vec3 uLightDirection;
uniform vec3 uCameraPositionLocal;
uniform float uRimGlow; // smooth fade by camera height above the ellipsoid, supplied by the page

varying vec3 vSpherePosition;
varying vec3 vPosition;
${logDepthFragmentGLSL.declare}

uniform sampler2D uAlbedoMap;
uniform float uAlbedoReady;
uniform sampler2D uColourMap; // One BC1 cube face per terrain draw
uniform float uColourReady;
uniform vec2 uColourMapTransform; // face coordinate + 0.5, then scale and border offset
uniform float uColourSwitchKm;
uniform sampler2D uNormalMap;
uniform float uNormalReady;
uniform sampler2D uWaterMap;
uniform float uWaterReady;
const float GLINT_SHININESS = 160.0; // a glitter patch about 5 deg across, tuned against GPU captures
${mapUvGLSL}

// East/north slopes, square-root companded about byte 128 (scripts/build_earth_surface_maps.py).
vec2 decodeSlope(vec2 texel) {
    vec2 s = (texel * 255.0 - 128.0) / 127.0;
    return sign(s) * s * s;
}

// The map's east is undefined at the poles, so the surface stays radial there.
vec3 reliefNormal(vec3 up, vec2 slope) {
    float r2 = up.x * up.x + up.z * up.z;
    if (r2 < 1e-8) return up;
    vec3 east = vec3(up.z, 0.0, -up.x) / sqrt(r2);
    vec3 north = cross(up, east);
    return normalize(up - slope.x * east - slope.y * north);
}

#ifdef PLANET_EARTH_HEIGHTS
${globeLandGLSL}
${drawnHeightGLSL}
uniform float uShowCoastDisagreement;
#endif
${cubeFacesGLSL}

#ifdef TERRAIN_HEIGHTS
uniform highp sampler2DArray uHeights;
uniform vec2 uHeightDecode;
uniform vec2 uSeaLevels;
varying vec3 vHeightUv;
flat varying vec2 vFaceTexel;

varying vec2 vSurfaceState;
varying vec3 vCoarseUv;
flat varying vec2 vAncestor; // ancestor lod, ancestor uv units per fine uv unit
uniform highp sampler2DArray uTileFlags;
uniform highp sampler2DArray uCoarseFlags;
uniform float uHasTileFlags;
uniform float uHasCoarseFlags;
#ifdef TERRAIN_COARSE
uniform highp sampler2DArray uCoarseHeights;
uniform vec4 uCoarseMap;
uniform vec2 uCoarseLevels;
uniform float uUseCoarse;
#endif
${surfaceSamplingGLSL}
${coastGLSL}
float surfaceHeight(vec2 offsetUv, vec3 offsetDirection) {
    return drawCoast(vSpherePosition + offsetDirection, vHeightUv + vec3(offsetUv, 0.0),
                     vCoarseUv + vec3(offsetUv * vAncestor.y, 0.0), vSurfaceState, vAncestor.x).x;
}

// Finite differences of the selected geometry contract, using its interpolated vertex sampling state.
vec3 heightNormal(vec3 up, float lod) {
    vec2 size = vec2(textureSize(uHeights, 0).xy);
    float reach = exp2(lod);
    vec2 du = vec2(reach / size.x, 0.0), dv = vec2(0.0, reach / size.y);
    float perFace = 1.0 / (2.0 * reach * vFaceTexel.y);
    int face = int(vFaceTexel.x + 0.5);
    vec3 faceU = FACE_U[face], faceV = FACE_V[face];
    // Take the same face step for the static water grid and both height textures.
    float faceScale = 2.0 * dot(vSpherePosition, cross(faceU, faceV));
    vec3 stepU = faceU * (faceScale * reach * vFaceTexel.y);
    vec3 stepV = faceV * (faceScale * reach * vFaceTexel.y);
    float dhdu = (surfaceHeight(du, stepU) - surfaceHeight(-du, -stepU)) * perFace;
    float dhdv = (surfaceHeight(dv, stepV) - surfaceHeight(-dv, -stepV)) * perFace;
    float perCube = length(vPosition) * 2.0 * dot(up, cross(faceU, faceV));
    vec3 tu = perCube * (faceU - up * dot(up, faceU)) + up * dhdu;
    vec3 tv = perCube * (faceV - up * dot(up, faceV)) + up * dhdv;
    return normalize(cross(tu, tv));
}

#endif

void main() {
    vec3 up = normalize(vSpherePosition);
    vec2 mapCoord = mapUv(vSpherePosition);
    vec3 baseColor = uColorBase;
    if (uAlbedoReady > 0.5) baseColor = texture2D(uAlbedoMap, mapCoord).rgb;
#ifdef TERRAIN_HEIGHTS
    // Above the switch the legacy map is left untouched, including its sampling and rounding.
    // The branch depends only on draw readiness; texture derivatives remain valid over the surface.
    if (uColourReady > 0.5 && uColourSwitchKm > 0.0) {
        int colourFace = int(vFaceTexel.x + 0.5);
        vec3 faceU = FACE_U[colourFace], faceV = FACE_V[colourFace];
        vec2 st = 0.5 * vec2(dot(up, faceU), dot(up, faceV)) / dot(up, cross(faceU, faceV));
        vec2 colourUv = (st + 0.5) * uColourMapTransform.x + uColourMapTransform.y;
        vec3 measuredColour = texture2D(uColourMap, colourUv).rgb;
        float closeShare = 1.0 - smoothstep(0.5 * uColourSwitchKm, uColourSwitchKm, length(uCameraPositionLocal - vPosition));
        if (closeShare > 0.0) baseColor = mix(baseColor, measuredColour, closeShare);
    }
#endif
    vec3 lightDir = normalize(uLightDirection);
    // Sampled outside any per-pixel branch so mip selection keeps its derivatives.
    vec2 slope = decodeSlope(texture2D(uNormalMap, mapCoord).rg);
    float water = texture2D(uWaterMap, mapCoord).r * uWaterReady;
    vec3 normal = up;
#ifdef TERRAIN_HEIGHTS
    vec3 coast = drawCoast(vSpherePosition, vHeightUv, vCoarseUv, vSurfaceState, vAncestor.x);
    water = clamp(coast.y, 0.0, 1.0);
    float lod = clamp(vSurfaceState.x, uSeaLevels.x, uSeaLevels.y);
    normal = water >= 1.0 ? up : normalize(mix(heightNormal(up, lod), up, water));
#ifdef PLANET_EARTH_HEIGHTS
    // Optional T22 diagnostic: highlight ocean/land changes in either direction.
    if (uShowCoastDisagreement > 0.5 && uHasTileFlags > 0.5) {
        bool referenceSea = isSea(sampleHeights(uEarthHeights, mapCoord));
        if (referenceSea != (coast.z >= 0.5) && mod(gl_FragCoord.x + gl_FragCoord.y, 8.0) < 4.0)
            baseColor = mix(baseColor, vec3(0.1, 0.6, 1.0), 0.8);
    }
#endif
#else
    if (uNormalReady > 0.5) normal = reliefNormal(up, slope);
#ifdef PLANET_EARTH_HEIGHTS
    bool wet = isWater(sampleHeights(uEarthHeights, mapCoord), sampleLake(uInlandWater, mapCoord));
    water = wet ? 1.0 : 0.0;
    if (wet) normal = up;
#endif
#endif

    float diffuse = max(0.0, dot(normal, lightDir));
    vec3 finalColor = baseColor * (diffuse + 0.05);
    // Sun glint on water: normalized Blinn-Phong with a Schlick Fresnel term, sun up only.
    vec3 toCamera = normalize(uCameraPositionLocal - vPosition);
    vec3 halfway = normalize(lightDir + toCamera);
    float fresnel = 0.02 + 0.98 * pow(1.0 - max(dot(halfway, toCamera), 0.0), 5.0);
    float glint = fresnel * (GLINT_SHININESS + 8.0) / 8.0 * pow(max(dot(up, halfway), 0.0), GLINT_SHININESS);
    float sunUp = max(dot(up, lightDir), 0.0);
    finalColor += vec3(1.0, 0.97, 0.92) * water * glint * sunUp;
    // The atmosphere's rim glow follows the smooth globe, so relief does not speckle the limb.
    // EARTH_RIM
    float rim = smoothstep(0.6, 1.0, 1.0 - max(0.0, dot(toCamera, up)));
    finalColor += vec3(0.3, 0.6, 1.0) * rim * 0.4 * sunUp * uRimGlow;

    // EARTH_OUTPUT
    gl_FragColor = vec4(finalColor, 1.0);
${logDepthFragmentGLSL.write}
}
`;

/** Distance where one equatorial texel of the existing 8192-wide map spans two pixels.
 * The 300 km cap keeps orbital views on the global map, even at large viewport resolutions. */
export function colourSwitchKm(pixelsPerRadian: number) {
  return Math.min(300, (2 * Math.PI * 6378.137 / 8192) * Math.max(0, pixelsPerRadian) / 2);
}

/** CPU twin of the distance fade, used by the measuring harness and unit tests. */
export function colourShare(distanceKm: number, switchKm: number) {
  if (!(switchKm > 0)) return 0;
  const t = Math.max(0, Math.min(1, (distanceKm - 0.5 * switchKm) / (0.5 * switchKm)));
  return 1 - t * t * (3 - 2 * t);
}

export function createPlanetShaderMaterial(): ShaderMaterial {
    return new ShaderMaterial({
        vertexShader: planetVertexShader,
        fragmentShader: planetFragmentShader,
        defines: {},
        uniforms: {
            uAlbedoMap: { value: null },
            uAlbedoReady: { value: 0 },
            uColourMap: { value: null },
            uColourReady: { value: 0 },
            uColourMapTransform: { value: new Vector2(1, 0) },
            uColourSwitchKm: { value: 300 },
            uNormalMap: { value: null },
            uNormalReady: { value: 0 },
            uWaterMap: { value: null },
            uWaterReady: { value: 0 },
            uHeights: { value: null },
            uHeightDecode: { value: new Vector2() },
            uSeaLevels: { value: new Vector2(0, 0) },
            uCoarseHeights: { value: null },
            uCoarseMap: { value: new Vector4(1, 1, 0, 0) },
            uCoarseLevels: { value: new Vector2() },
            uUseCoarse: { value: 0 },
            uShowCoastDisagreement: { value: 0 },
            uTileFlags: { value: null },
            uCoarseFlags: { value: null },
            uHasTileFlags: { value: 0 },
            uHasCoarseFlags: { value: 0 },
            uCameraPositionLocal: { value: new Vector3() },
            uRimGlow: { value: 1 },
            uColorBase: { value: new Color('#ffffff') },
            uLightDirection: { value: new Vector3(1, 0, 0) }, // overwritten each frame
            uEarthHeights: { value: null },
            uInlandWater: { value: null },
        },
    });
}
