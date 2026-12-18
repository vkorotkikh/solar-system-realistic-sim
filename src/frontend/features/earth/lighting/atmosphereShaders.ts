import { WGS84 } from '../terrain/shape';
import { ATMOSPHERE } from './atmosphere';

/** Standalone GLSL: positions/distances in body-frame kilometres, colors/radiance linear.
 * 32 density samples, concentrated toward the low point of a finite view segment.
 * The LUT supplies solar columns; it is not a camera-to-infinity sky-color table.
 */
export const atmosphereGLSL = /* glsl */`
uniform sampler2D uAtmosphereLut;
uniform vec2 uAtmosphereLutSize;
uniform float uAtmosphereReady;
uniform float uAtmosphereExposure;
const vec3 ATM_AXES = vec3(${WGS84.equatorialKm.toFixed(9)}, ${WGS84.polarKm.toFixed(9)}, ${WGS84.equatorialKm.toFixed(9)});
const float ATM_TOP = ${ATMOSPHERE.topKm.toFixed(1)};
const vec3 ATM_RAYLEIGH = vec3(${ATMOSPHERE.rayleighScatteringPerKm.map(x => x.toFixed(9)).join(', ')});
const float ATM_MIE_EXTINCTION = ${ATMOSPHERE.mieExtinctionPerKm.toFixed(9)};
const float ATM_MIE_SCATTERING = ${ATMOSPHERE.mieScatteringPerKm.toFixed(9)};

struct AtmosphereTransport { vec3 transmittance; vec3 radiance; };

vec3 atmosphereSrgbToLinear(vec3 color) {
    color = max(color, vec3(0.0));
    return mix(color / 12.92, pow((color + 0.055) / 1.055, vec3(2.4)), step(vec3(0.04045), color));
}
vec3 atmosphereLinearToSrgb(vec3 color) {
    color = max(color, vec3(0.0));
    return mix(color * 12.92, 1.055 * pow(color, vec3(1.0 / 2.4)) - 0.055, step(vec3(0.0031308), color));
}

// Closest-approach form avoids subtracting two enormous squared distances from orbit.
vec2 atmosphereEllipsoidInterval(vec3 origin, vec3 direction, vec3 axes) {
    vec3 o = origin / axes, d = direction / axes;
    float a = dot(d, d);
    float centre = -dot(o, d) / a;
    vec3 nearest = o + centre * d;
    float margin = 1.0 - dot(nearest, nearest);
    if (margin < 0.0) return vec2(1.0, -1.0);
    float halfLength = sqrt(max(0.0, margin) / a);
    return vec2(centre - halfLength, centre + halfLength);
}

// The gradient at p supplies an approximate vertical. Its ellipsoid support point
// is NOT the geodetic foot: only the projected height is used for density. The
// direction/height approximation, and float32 rounding, are documented limitations.
vec4 atmosphereNormalHeight(vec3 p) {
    vec3 a2 = ATM_AXES * ATM_AXES;
    vec3 n = normalize(p / a2);
    vec3 foot = a2 * n / sqrt(dot(a2 * n, n));
    return vec4(n, max(0.0, dot(p - foot, n)));
}

vec2 atmosphereSolarLengths(float heightKm, float mu) {
    float h = clamp(heightKm, 0.0, ATM_TOP);
    float r = ${ATMOSPHERE.referenceRadiusKm.toFixed(9)} + h;
    float ratio = ${ATMOSPHERE.referenceRadiusKm.toFixed(9)} / r;
    float horizon = -sqrt(max(0.0, 1.0 - ratio * ratio));
    vec2 coordinate = vec2(sqrt(clamp((mu - horizon) / (1.0 - horizon), 0.0, 1.0)), sqrt(h / ATM_TOP));
    // Endpoints are sampled at texel centres; clamp prevents the horizon wrapping.
    vec2 uv = (0.5 + coordinate * (uAtmosphereLutSize - 1.0)) / uAtmosphereLutSize;
    return texture2D(uAtmosphereLut, uv).rg;
}

float atmosphereRayleighPhase(float mu) { return 0.05968310366 * (1.0 + mu * mu); }
float atmosphereMiePhase(float mu) {
    const float g = 0.8;
    return (3.0 / (8.0 * 3.141592653589793)) * (1.0 - g * g) / (2.0 + g * g) *
        (1.0 + mu * mu) / pow(1.0 + g * g - 2.0 * g * mu, 1.5);
}

// Exact constant-coefficient segment transfer. Series avoids cancellation on short paths.
void atmosphereStep(vec3 extinction, vec3 source, float distanceKm, inout AtmosphereTransport result) {
    vec3 optical = extinction * distanceKm;
    vec3 segmentT = exp(-optical);
    vec3 integral = mix((1.0 - segmentT) / max(extinction, vec3(1e-20)),
        distanceKm * (1.0 - 0.5 * optical + optical * optical / 6.0),
        vec3(1.0) - step(vec3(0.001), optical));
    result.radiance += result.transmittance * source * integral;
    result.transmittance *= segmentT;
}

AtmosphereTransport atmosphereRay(vec3 originKm, vec3 direction, float maxDistanceKm, vec3 sunDirection) {
    AtmosphereTransport result;
    result.transmittance = vec3(1.0); result.radiance = vec3(0.0);
    if (uAtmosphereReady < 0.5 || maxDistanceKm <= 0.0) return result;
    vec2 span = atmosphereEllipsoidInterval(originKm, direction, ATM_AXES + ATM_TOP);
    float start = max(0.0, span.x), end = min(maxDistanceKm, span.y);
    if (end <= start) return result;
    float low = clamp(-dot(originKm, direction), start, end);
    float mu = clamp(dot(direction, sunDirection), -1.0, 1.0);
    float phaseR = atmosphereRayleighPhase(mu), phaseM = atmosphereMiePhase(mu);
    for (int side = 0; side < 2; side++) {
        float a = side == 0 ? start : low;
        float b = side == 0 ? low : end;
        if (b - a <= 1e-6) continue;
        for (int i = 0; i < 16; i++) {
            float u0 = float(i) / 16.0, u1 = float(i + 1) / 16.0;
            float t0 = side == 0 ? b - (b - a) * (1.0 - u0) * (1.0 - u0) : a + (b - a) * u0 * u0;
            float t1 = side == 0 ? b - (b - a) * (1.0 - u1) * (1.0 - u1) : a + (b - a) * u1 * u1;
            vec3 p = originKm + direction * (0.5 * (t0 + t1));
            vec4 nh = atmosphereNormalHeight(p);
            vec2 density = exp(-nh.w / vec2(8.0, 1.2));
            vec3 extinction = ATM_RAYLEIGH * density.x + ATM_MIE_EXTINCTION * density.y;
            vec2 shadow = atmosphereEllipsoidInterval(p, sunDirection, ATM_AXES);
            vec3 source = vec3(0.0);
            if (shadow.y <= 1e-5 || shadow.x > shadow.y) {
                vec2 lengths = atmosphereSolarLengths(nh.w, dot(nh.xyz, sunDirection));
                vec3 sunlight = exp(-ATM_RAYLEIGH * lengths.x - ATM_MIE_EXTINCTION * lengths.y);
                source = sunlight * (ATM_RAYLEIGH * density.x * phaseR + ATM_MIE_SCATTERING * density.y * phaseM);
            }
            atmosphereStep(extinction, source, t1 - t0, result);
        }
    }
    result.radiance *= uAtmosphereExposure;
    return result;
}

AtmosphereTransport atmosphereSegment(vec3 cameraBodyKm, vec3 surfaceBodyKm, vec3 sunBodyUnit) {
    vec3 delta = surfaceBodyKm - cameraBodyKm;
    float distanceKm = length(delta);
    return atmosphereRay(cameraBodyKm, delta / max(distanceKm, 1e-20), distanceKm, sunBodyUnit);
}
`;
