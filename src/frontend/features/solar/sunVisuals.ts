import {
  AdditiveBlending,
  BackSide,
  BufferAttribute,
  BufferGeometry,
  Camera,
  CanvasTexture,
  Color,
  DataTexture,
  Float32BufferAttribute,
  Group,
  Line,
  LineBasicMaterial,
  LinearFilter,
  Mesh,
  Object3D,
  Points,
  PointsMaterial,
  ShaderMaterial,
  Sprite,
  SpriteMaterial,
  Texture,
  Vector3,
  Vector4
} from 'three';
import { AU_KM, DAY_SECONDS, J2000_JD } from '../../../constants';
import { SUN } from '../../../data/planets';
import { createSolarWindMaterial } from './solarWindMaterial';
import { createSolarWindSource } from './solarWindSource';
import { FLARE_SLOTS, SOLAR_RADIUS_AU, coronalToDisplay } from './solarDisplayScale';
import { SOLAR_ROTATION_COEFFICIENTS_DEG_DAY, SOLAR_ROTATION_REFERENCE } from './solarRotation';
import {
  clampUnit, finiteOrNull, lerpNumber, solarFeatureEntryBrightness,
  sampleSolarFeatureEntryPoint, solarBlendProgress, solarFeaturePhase, solarRegionInstance
} from './solarFeatureBlending';
import { CORONAL_LINE_COUNT, ERUPTION_MARKER_COUNT, forEachMarkerSlot, loopSlots, slotTransition } from './solarFeatureSlots';
import type { SolarFeatureBlendView, SolarPhysicsStateLike } from './solarFeatureBlending';

const TWO_PI = Math.PI * 2;
const SURFACE_TIME_SCALE = 0.4;
const ROTATION_DAYS_PER_SHADER_SECOND = 0.00012;

export const SUN_SURFACE_VERTEX_SHADER = `
varying vec2 vUv;
varying vec3 vSunNormal;
varying vec3 vViewNormal;
varying vec3 vViewPosition;
varying float vLatitude;

void main() {
  vUv = uv;
  vec4 viewPosition = modelViewMatrix * vec4(position, 1.0);
  vViewPosition = viewPosition.xyz;
  vViewNormal = normalize(normalMatrix * normal);
  // The mesh hangs from the Sun's spin group, whose local +Y is the true spin axis, so the
  // object-space normal gives heliographic latitude; the world normal's y does not.
  vSunNormal = normalize(normal);
  vLatitude = asin(clamp(vSunNormal.y, -1.0, 1.0));
  gl_Position = projectionMatrix * viewPosition;
}
`;

export const SUN_SURFACE_FRAGMENT_SHADER = `
uniform float time;
uniform vec3 rotationCoefficientsDegDay;
uniform float activity;
uniform sampler2D baseMap;
uniform sampler2D observationMap;
uniform float observationBlend;
uniform float observationEmission;
// Sunspot seed positions: xy = (lon, lat) in radians, z = angular radius, w = intensity
// w == 0.0 means the slot is inactive (no sunspot)
uniform vec4 sunspotSeeds[8];
uniform float sunspotPatternSeeds[8];
uniform vec4 flarePoints[${FLARE_SLOTS}];

varying vec2 vUv;
varying vec3 vSunNormal;
varying vec3 vViewNormal;
varying vec3 vViewPosition;
varying float vLatitude;

// ─── Utility ─────────────────────────────────────────────────────────────────
float hash13(vec3 p) {
  // Distinct scales break the diagonal reflection produced by swapping x and y.
  p = fract(p * vec3(0.1031, 0.1030, 0.0973));
  p += dot(p, p.yzx + 33.33);
  return fract((p.x + p.y) * p.z);
}
float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
vec3 hash33(vec3 p) {
  p = fract(p * vec3(0.1031, 0.1030, 0.0973));
  p += dot(p, p.yxz + 33.33);
  return fract((p.xxy + p.yxx) * p.zyx);
}
float noise3(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  vec3 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(hash13(i),             hash13(i + vec3(1,0,0)), u.x),
        mix(hash13(i + vec3(0,1,0)), hash13(i + vec3(1,1,0)), u.x), u.y),
    mix(mix(hash13(i + vec3(0,0,1)), hash13(i + vec3(1,0,1)), u.x),
        mix(hash13(i + vec3(0,1,1)), hash13(i + vec3(1,1,1)), u.x), u.y),
    u.z
  );
}
// Neckel & Labs (1994), Table I, p. 98. Narrow-band intensity proxies for
// RGB (640.970, 541.760 and 457.345 nm), evaluated in linear light.
// https://articles.adsabs.harvard.edu/pdf/1994SoPh..153...91N#page=8
vec3 limbIntensity(float mu) {
  vec3 p = vec3(0.59943, 0.26384, 0.42864);
  p = p * mu + vec3(-1.89979, -0.96618, -1.45969);
  p = p * mu + vec3(2.45040, 1.47085, 2.00232);
  p = p * mu + vec3(-1.79238, -1.30352, -1.52275);
  p = p * mu + vec3(1.30590, 1.27428, 1.38544);
  return p * mu + vec3(0.33644, 0.26073, 0.16604);
}

// Snodgrass & Ulrich (1990), Table 1 Doppler residuals; DOI 10.1086/168467.
// The sidereal coefficient shape matches the synthetic backend; time is decorative.
float snodgrassRotationOffset(float latRad, float timeDays) {
  float sinLat = sin(latRad);
  float sin2 = sinLat * sinLat;
  float sin4 = sin2 * sin2;
  float degPerDay = dot(rotationCoefficientsDegDay, vec3(1.0, sin2, sin4));
  return radians(degPerDay * timeDays);  // total longitude offset in radians
}

// Slicing the jittered cell lattice on a sphere produces rings wherever
// a coordinate is nearly constant. Displace the sampling point smoothly
// in three independent directions over patches about 14 granules wide.
// Anchor the warp in the rotating body frame to keep the cells coherent.
vec3 granuleDisplacement(vec3 p) {
  vec3 q = p * 0.072 + 43.7;
  vec3 i = floor(q);
  vec3 w = smoothstep(0.0, 1.0, fract(q));
  vec3 low = mix(
    mix(hash33(i),               hash33(i + vec3(1,0,0)), w.x),
    mix(hash33(i + vec3(0,1,0)), hash33(i + vec3(1,1,0)), w.x), w.y);
  vec3 high = mix(
    mix(hash33(i + vec3(0,0,1)), hash33(i + vec3(1,0,1)), w.x),
    mix(hash33(i + vec3(0,1,1)), hash33(i + vec3(1,1,1)), w.x), w.y);
  return 2.4 * (mix(low, high, w.z) - 0.5);
}

struct GranuleSite {
  vec3 jitter;
  vec3 delta;
  float size;
  float phase;
};

// Use stable site values to stagger the cycles. Broader cells evolve
// more slowly (5–13 minutes on the same visual clock as rotation).
GranuleSite granuleSite(vec3 cell, vec3 fraction, vec3 neighbor, float seconds) {
  vec3 jitter = hash33(cell + neighbor) - 0.5;
  vec3 delta = neighbor + 0.5 + 0.78 * jitter - fraction;
  float size = fract(dot(jitter, vec3(3.1, 7.3, 4.7)));
  float phase = fract(dot(jitter, vec3(2.7, -1.3, 5.9)) + seconds / (300.0 + 480.0 * size));
  return GranuleSite(jitter, delta, size, phase);
}

// Some large granules develop a dark core that grows into a downflow lane.
// Ellwarth et al. (2021), Figs. 3–5: https://doi.org/10.1051/0004-6361/202038252
float granuleCleft(GranuleSite site, vec3 normal, float bend) {
  float large = smoothstep(0.48, 0.77, site.size);
  float age = site.phase;
  float split = smoothstep(0.35, 0.51, age) * (1.0 - smoothstep(0.65, 0.80, age));
  // Orient the split in the local tangent plane without a privileged pole.
  vec3 axis = cross(normal, site.jitter);
  axis *= inversesqrt(max(dot(axis, axis), 1e-6));
  float across = dot(site.delta, axis) + 0.17 * bend;
  float along = dot(site.delta, cross(axis, normal));
  float reach = 0.24 + 0.60 * smoothstep(0.46, 0.66, age);
  float core = 1.0 - smoothstep(0.01, 0.19, abs(across));
  return large * split * core * (1.0 - smoothstep(0.0, reach, abs(along)));
}

// A weighted Voronoi slice through the rotating Sun avoids poles and seams.
// Keep the integer site hashes fixed. Vary the area each upflow occupies
// by changing its weight smoothly, with a different phase at every site.
float granuleContrast(vec3 p, float footprint) {
  // Use the same illustrative clock as differential rotation. Its bounded
  // updates keep the evolution continuous even at high simulation speeds.
  float seconds = time * ${ROTATION_DAYS_PER_SHADER_SECOND * DAY_SECONDS};
  vec3 normal = normalize(p);
  p += granuleDisplacement(p + vec3(0.0015, -0.0017, 0.0020) * seconds);
  vec3 drift = vec3(0.004, -0.0035, 0.002) * seconds;
  // Filter the ~160 and ~80 km structure separately. These octaves
  // must disappear before the main cell network at low magnification.
  float fine = 1.0 - smoothstep(0.045, 0.15, footprint);
  float micro = 1.0 - smoothstep(0.025, 0.075, footprint);
  float strand = 0.0, ripple = 0.0;
  if (fine > 0.0) strand = noise3(p * 6.1 + drift) - 0.5;
  if (micro > 0.0) ripple = noise3(p * 12.9 - drift) - 0.5;
  float distortion = 0.36 - 0.18 * smoothstep(0.09, 0.3, footprint);
  vec3 flow = vec3(noise3(p * 2.8 + drift), noise3(p * 2.4 - drift), noise3(p * 2.2 + 57.0)) - 0.5;
  p += (distortion + 0.20 * fine * strand) * flow;
  vec3 cell = floor(p);
  vec3 fraction = fract(p);
  vec3 closest = vec3(0.0);
  float first = 9.0, second = 9.0;
  for (int z = -1; z <= 1; z++) {
    for (int y = -1; y <= 1; y++) {
      for (int x = -1; x <= 1; x++) {
        vec3 neighbor = vec3(float(x), float(y), float(z));
        GranuleSite site = granuleSite(cell, fraction, neighbor, seconds);
        // The weight and its slope match across the phase wrap.
        float growth = 1.0 - smoothstep(0.0, 0.5, abs(site.phase - 0.5));
        float d = dot(site.delta, site.delta) + 0.39 - (0.17 + 0.22 * site.size) * growth;
        closest = d < first ? neighbor : closest;
        second = min(second, max(first, d));
        first = min(first, d);
      }
    }
  }
  // Recompute one site instead of carrying its attributes through all 27 iterations.
  GranuleSite nearest = granuleSite(cell, fraction, closest, seconds);
  float gap = sqrt(second) - sqrt(first);
  // Fade cell features to zero at the lane center, where the nearest site changes.
  float width = 0.194 + 0.51 * footprint + 0.13 * flow.y + 0.11 * fine * strand;
  float upflow = smoothstep(0.0, width, gap);
  float brightness = fract(dot(nearest.jitter, vec3(3.7, 1.7, 7.1))) - 0.5;
  float contrast = 0.20 * (0.68 - sqrt(first)) + 0.25 * flow.x
                 + 0.34 * (upflow - 0.60 + 0.66 * footprint)
                 + 0.17 * upflow * brightness;
  if (fine > 0.0) {
    float core = granuleCleft(nearest, normal, flow.z);
    // Illustrative bright points in downflow lanes, independent of the magnetic solver.
    float points = smoothstep(0.02, 0.27, flow.z) * smoothstep(0.09, 0.41, strand + 0.56 * ripple);
    contrast += fine * (0.16 * strand - 0.47 * upflow * core)
              + micro * (0.10 * ripple + 0.48 * (1.0 - upflow) * points);
  }
  return contrast;
}

// The Sun's radius and the typical ~1,000 km granule set a fixed spatial
// scale, independent of the switch between physical and enlarged display.
// https://solarscience.msfc.nasa.gov/feature1.shtml
float photosphereContrast(vec3 direction, float pixel, out float network) {
  const float cellsPerRadius = ${(SUN.radiusKm / 1000).toFixed(3)};
  float footprint = pixel * cellsPerRadius;
  float resolved = 1.0 - smoothstep(0.15, 0.48, footprint);
  vec3 p = direction * cellsPerRadius;
  float fine = 0.0;
  if (resolved > 0.0) fine = granuleContrast(p, footprint);
  // Lower frequencies suggest unresolved convection in a full-disc view.
  // Fade them too when the Sun spans only a few pixels.
  network = (noise3(direction * 22.0) - 0.5) * (1.0 - smoothstep(0.4, 1.0, pixel * 22.0));
  float medium = (noise3(direction * 110.0) - 0.5) * (1.0 - smoothstep(0.4, 1.0, pixel * 110.0));
  float detail = (noise3(direction * 268.0) - 0.5) * (1.0 - smoothstep(0.4, 1.0, pixel * 268.0));
  float mottling = 0.09 * network
                 + 0.22 * medium + 0.23 * detail;
  return resolved * fine + mix(1.0, 0.48, resolved) * mottling;
}

// Keep the darkest overlapping umbra. Outside spots, let bright faculae
// survive neutral samples from neighboring groups and empty slots.
float combineSpotContrast(float a, float b) {
  return min(a, b) < 1.0 ? min(a, b) : max(a, b);
}

float sunspotDarkening(vec3 nDir, vec4 seed, float timeSec, float mu, float pixel) {
  float spotIntensity = seed.w;       // [0..1], 0 = inactive slot
  if (spotIntensity < 0.001) return 1.0; // inactive — early exit, no darkening

  float spotLon = seed.x;
  float spotLat = seed.y;
  float spotSize = seed.z;            // angular radius in radians

  // Spot centre direction from spherical coords
  vec3 spotDir = vec3(cos(spotLat) * cos(spotLon), sin(spotLat), cos(spotLat) * sin(spotLon));
  // Chord length remains well-conditioned at the center of a small spot.
  vec3 delta = nDir - spotDir;
  float dist = length(delta);
  if (dist > spotSize * 2.5) return 1.0;

  float wilsonFactor = 0.65 + 0.35 * mu;
  float radius = spotSize * wilsonFactor;
  float footprint = pixel / radius;
  vec3 local = delta / radius;
  float r = dist / radius;
  float edgeNoise = noise3(local * 4.5 + spotDir * 32.0) - 0.5;
  float fineNoise = (noise3(local * 15.0 + spotDir * 91.0) - 0.5) * (1.0 - smoothstep(0.02, 0.1, footprint));
  float outline = r + 0.26 * edgeNoise + 0.12 * fineNoise;

  // Short radial fibrils fade before they alias. No normalization of a
  // zero-length tangent at the umbral center.
  vec3 radial = delta / max(dist, 1e-6);
  vec3 filament = radial * 48.0 + local * 7.0 + vec3(timeSec * 0.04 + edgeNoise * 1.8);
  float fibrils = noise3(filament) - 0.5;
  fibrils += (noise3(filament * 2.25 + fineNoise) - 0.5) * (1.0 - smoothstep(0.002, 0.012, footprint));
  fibrils *= 1.0 - smoothstep(0.005, 0.022, footprint);
  float aa = min(0.45, footprint * 0.6);
  float penumbra = smoothstep(0.34 - aa, 0.52 + aa, outline);
  float quiet = smoothstep(0.84 - aa, 1.10 + aa, outline + 0.13 * fibrils);
  float core = 0.064 + 0.10 * r + 0.052 * edgeNoise + 0.05 * fineNoise;
  float streaks = 0.32 + 0.42 * r + 0.47 * fibrils + 0.15 * edgeNoise;
  float spot = mix(core, clamp(streaks, 0.14, 1.0), penumbra);

  // Patchy faculae around active regions become prominent near the limb.
  float patches = smoothstep(0.43, 0.77, noise3(nDir * 95.0)) * (1.0 - smoothstep(0.005, 0.012, pixel));
  float facula = 0.43 * (1.0 - mu) * patches * (1.0 - smoothstep(1.0, 2.5, r));
  float contrast = mix(spot, 1.0 + facula, quiet);
  return mix(1.0, contrast, spotIntensity * (1.0 - smoothstep(0.55, 2.0, footprint)));
}

// ─── Sunspot Group Clustering ────────────────────────────────────────────────
// Each uniform slot represents a sunspot GROUP, not an individual spot.
// Generates 2-5 sub-spots per group at slightly offset positions with varying sizes.
// At solar max with 8 groups × 5 spots = up to 40 visible spots.
float sunspotGroupDarkening(vec3 nDir, vec4 seed, float patternSeed, float timeSec, float mu, float pixel) {
  if (seed.w < 0.001 || seed.z <= 0.0) return 1.0;
  // All sub-spots and their surroundings fit within 3.5 group radii.
  vec3 center = vec3(cos(seed.y) * cos(seed.x), sin(seed.y), cos(seed.y) * sin(seed.x));
  if (length(nDir - center) > 3.5 * seed.z) return 1.0;
  float dark = 1.0;
  // Sub-spots appear gradually as a group emerges or fades.
  for (int c = 0; c < 5; c++) {
    float weight = smoothstep(0.0, 1.0, 2.0 + seed.w * 3.0 - float(c));
    if (weight <= 0.0) break;
    float cSeed = float(c) * 0.618033;
    float lonOff = (hash12(vec2(patternSeed, cSeed)) - 0.5) * seed.z * 1.5;
    float latOff = (hash12(vec2(patternSeed + 0.37, cSeed + 0.3)) - 0.5) * seed.z * 1.0;
    float subSize = seed.z * (0.3 + hash12(vec2(cSeed, patternSeed + 0.73)) * 0.7);
    vec4 subSpot = vec4(seed.x + lonOff, seed.y + latOff, subSize, seed.w * weight);
    dark = combineSpotContrast(dark, sunspotDarkening(nDir, subSpot, timeSec, mu, pixel));
  }
  return dark;
}

void main() {
  vec3 sunNormal = normalize(vSunNormal); // body frame: latitude, spots and flares
  vec3 viewNormal = normalize(vViewNormal);
  vec3 viewDir = normalize(-vViewPosition);
  float mu = max(0.0, dot(viewNormal, viewDir));
  
  // The normal changes by approximately one radian per solar radius.
  // Measure before branching, in framebuffer pixels, including foreshortening.
  // The largest singular value covers the longest axis of the pixel footprint
  // even when the foreshortened limb runs diagonally across the screen.
  vec3 dx = dFdx(sunNormal), dy = dFdy(sunNormal);
  float xx = dot(dx, dx), yy = dot(dy, dy);
  float pixel = sqrt(0.5 * (xx + yy + length(vec2(xx - yy, 2.0 * dot(dx, dy)))));
  // Sample the field with the inverse of the positive body rotation about +Y.
  float lonOffset = -snodgrassRotationOffset(vLatitude, time * ${ROTATION_DAYS_PER_SHADER_SECOND});
  vec3 rotating = sunNormal;
  float c = cos(lonOffset), s = sin(lonOffset);
  rotating.xz = mat2(c, -s, s, c) * sunNormal.xz;
  float network;
  float contrast = photosphereContrast(rotating, pixel, network);

  // ─── Phase A4: Sunspot Group Darkening ─────────────────────────────────────
  // Unrolled access to the eight uniform slots
  // Each slot is a sunspot GROUP producing 2-5 clustered spots
  float spotDark = 1.0;
  spotDark = combineSpotContrast(spotDark, sunspotGroupDarkening(sunNormal, sunspotSeeds[0], sunspotPatternSeeds[0], time, mu, pixel));
  spotDark = combineSpotContrast(spotDark, sunspotGroupDarkening(sunNormal, sunspotSeeds[1], sunspotPatternSeeds[1], time, mu, pixel));
  spotDark = combineSpotContrast(spotDark, sunspotGroupDarkening(sunNormal, sunspotSeeds[2], sunspotPatternSeeds[2], time, mu, pixel));
  spotDark = combineSpotContrast(spotDark, sunspotGroupDarkening(sunNormal, sunspotSeeds[3], sunspotPatternSeeds[3], time, mu, pixel));
  spotDark = combineSpotContrast(spotDark, sunspotGroupDarkening(sunNormal, sunspotSeeds[4], sunspotPatternSeeds[4], time, mu, pixel));
  spotDark = combineSpotContrast(spotDark, sunspotGroupDarkening(sunNormal, sunspotSeeds[5], sunspotPatternSeeds[5], time, mu, pixel));
  spotDark = combineSpotContrast(spotDark, sunspotGroupDarkening(sunNormal, sunspotSeeds[6], sunspotPatternSeeds[6], time, mu, pixel));
  spotDark = combineSpotContrast(spotDark, sunspotGroupDarkening(sunNormal, sunspotSeeds[7], sunspotPatternSeeds[7], time, mu, pixel));
  
  // ─── Base texture + observation overlay ────────────────────────────────────
  // Rely on RepeatWrapping to preserve mip derivatives across longitude.
  vec2 uvRotated = vUv + vec2(lonOffset / 6.28318531, 0.0);
  vec3 baseTex = texture2D(baseMap, uvRotated).rgb;
  // Observation textures are admitted only under the static full-surface
  // sun_surface_uv_v1 contract. Do not scroll or vertically wrap spatial data.
  vec2 observationUv = vec2(fract(vUv.x), clamp(vUv.y, 0.0, 1.0));
  vec3 obsTex  = texture2D(observationMap, observationUv).rgb;
  float obsLuma = dot(obsTex, vec3(0.2126, 0.7152, 0.0722));
  vec2 observationNeighborUv = vec2(
    fract(observationUv.x + 0.0018),
    clamp(observationUv.y - 0.0018, 0.0, 1.0)
  );
  float obsNeighbor = dot(texture2D(observationMap, observationNeighborUv).rgb,
                          vec3(0.2126, 0.7152, 0.0722));
  float obsContrast = abs(obsLuma - obsNeighbor);
  
  // Warm white-light display palette. Leave headroom for active-region emission.
  // Intensity (including limb darkening) multiplies the entire linear surface.
  vec3 quiet = mix(vec3(1.0, 0.85, 0.67), baseTex, 0.38);
  vec3 tint = mix(vec3(1.0, 0.52, 0.24), quiet, smoothstep(0.05, 0.82, spotDark));
  float granulation = 1.0 + contrast * mix(0.20, 1.0, smoothstep(0.25, 0.96, spotDark));
  // The hotter tops of granules are paler than the cooler lanes.
  tint.gb *= 1.0 + vec2(0.16, 0.52) * (granulation - 1.0);
  vec3 color = 0.84 * tint * limbIntensity(mu) * granulation * spotDark;
  // Compress just the brightest red highlights before adding transient light.
  float excess = max(color.r - 0.91, 0.0);
  color.r = min(color.r, 0.91) + 0.09 * (1.0 - exp(-excess / 0.09));

  // Observation overlay
  vec3 observedAccent = vec3(1.0, 0.58, 0.2) * (obsLuma * 0.45 + obsContrast * 1.1);
  color = mix(color, color + observedAccent * (0.24 + observationEmission * 0.5), observationBlend * 0.7);
  
  // Flare brightening on surface
  for (int i = 0; i < ${FLARE_SLOTS}; i++) {
    vec4 fParams = flarePoints[i]; // x=lon, y=lat, z=intensity
    if (fParams.z > 0.001) {
      vec3 fDir = vec3(cos(fParams.y) * cos(fParams.x), sin(fParams.y), cos(fParams.y) * sin(fParams.x));
      float fDist = length(sunNormal - fDir);
      float fRadius = 0.016 + min(fParams.z, 1.0) * 0.024;
      float width = max(fRadius, pixel);
      float falloff = exp(-3.0 * fDist * fDist / (width * width));
      color += vec3(1.0, 0.83, 0.55) * falloff * fParams.z * 0.93 * (fRadius / width);
    }
  }
  color += vec3(1.0, 0.85, 0.5) * smoothstep(0.30, 0.5, network) * activity * 0.055;

  gl_FragColor = vec4(color, 1.0);
  #include <colorspace_fragment>
}
`;


export const SUN_CORONA_VERTEX_SHADER = `
varying vec3 vWorldPosition;
varying vec3 vBodyRay;
varying vec3 vSunNormal;
varying vec3 vSunCenterWorld;

void main() {
  vec4 worldPosition = modelMatrix * vec4(position, 1.0);
  vWorldPosition = worldPosition.xyz;
  // For this uniformly scaled shell the transposed linear transform takes
  // a world ray to body space up to a common factor. Normalize per fragment.
  vBodyRay = (worldPosition.xyz - cameraPosition) * mat3(modelMatrix);
  vSunNormal = normalize(normal); // body frame, as in the surface shader
  vSunCenterWorld = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
  gl_Position = projectionMatrix * viewMatrix * worldPosition;
}
`;

export const SUN_CORONA_FRAGMENT_SHADER = `
uniform float time;
uniform float activity;
uniform float coronalHoleActivity;
uniform vec3 coronaColor;
uniform float observationBlend;
uniform float observationEmission;
uniform float sunRadius;  // display radius of the sun in scene units

// ─── DEM Channel Response ────────────────────────────────────────────────────
// channelMode: 0.0 = default (no channel), 1.0 = 094, 2.0 = 171, 3.0 = 193,
//              4.0 = 211, 5.0 = 304
// Each AIA channel has a temperature response function peaked at a specific T.
uniform float channelMode;

// ─── Data-Driven Coronal Holes ───────────────────────────────────────────────
// Each vec4: (centerLon_rad, centerLat_rad, extentLon_rad, extentLat_rad)
uniform vec4 coronalHoles[8];
uniform float coronalHoleCount;
// Weight of the procedural polar + equatorial holes, eased against the data holes (H2.9).
uniform float proceduralHoleWeight;

varying vec3 vWorldPosition;
varying vec3 vBodyRay;
varying vec3 vSunNormal;
varying vec3 vSunCenterWorld;

float hash13(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.yzx + 33.33);
  return fract((p.x + p.y) * p.z);
}

float noise3(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  vec3 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(hash13(i + vec3(0.0, 0.0, 0.0)), hash13(i + vec3(1.0, 0.0, 0.0)), u.x),
        mix(hash13(i + vec3(0.0, 1.0, 0.0)), hash13(i + vec3(1.0, 1.0, 0.0)), u.x), u.y),
    mix(mix(hash13(i + vec3(0.0, 0.0, 1.0)), hash13(i + vec3(1.0, 0.0, 1.0)), u.x),
        mix(hash13(i + vec3(0.0, 1.0, 1.0)), hash13(i + vec3(1.0, 1.0, 1.0)), u.x), u.y),
    u.z
  );
}

float fbm(vec3 p) {
  float sum = 0.0;
  float amp = 0.6;
  float norm = 0.0;
  for (int i = 0; i < 4; i++) {
    sum += amp * noise3(p);
    norm += amp;
    p *= 2.1;
    amp *= 0.52;
  }
  return sum / max(1e-6, norm);
}

// ─── DEM Temperature-Channel Response Function ───────────────────────────────
// Computes the response of a specific AIA passband to plasma at temperature T(MK).
// Based on instrument response functions from Lemen et al. 2012, Solar Physics 275.
// Returns a [0..1] factor: 1.0 = peak sensitivity, 0.0 = invisible to this channel.
//
// Channel peak temperatures (log T):
//   094Å: Fe XVIII  → 6.3 MK (log T = 6.8)  — flare plasma only
//   171Å: Fe IX     → 0.63 MK (log T = 5.8) — quiet corona loops
//   193Å: Fe XII    → 1.6 MK (log T = 6.2)  — hot corona, active regions
//   211Å: Fe XIV    → 2.0 MK (log T = 6.3)  — active region loops
//   304Å: He II     → 0.05 MK (log T = 4.7) — chromosphere / transition region
float demChannelResponse(float temperatureMK, float channelId) {
  if (channelId < 0.5) return 1.0;  // No channel active → show everything

  float logT = log(max(temperatureMK, 0.01)) / log(10.0) + 6.0; // log10(T in K)

  // Channel peak log T and width (sigma of Gaussian response)
  float peakLogT;
  float sigma;

  if (channelId < 1.5) {
    // 094Å — Fe XVIII, 6.3 MK → log T = 6.8
    peakLogT = 6.8; sigma = 0.22;
  } else if (channelId < 2.5) {
    // 171Å — Fe IX, 0.63 MK → log T = 5.8
    peakLogT = 5.8; sigma = 0.28;
  } else if (channelId < 3.5) {
    // 193Å — Fe XII, 1.6 MK → log T = 6.2
    peakLogT = 6.2; sigma = 0.32;
  } else if (channelId < 4.5) {
    // 211Å — Fe XIV, 2.0 MK → log T = 6.3
    peakLogT = 6.3; sigma = 0.25;
  } else {
    // 304Å — He II, 0.05 MK → log T = 4.7
    peakLogT = 4.7; sigma = 0.35;
  }

  float delta = (logT - peakLogT) / sigma;
  return exp(-0.5 * delta * delta);
}

void main() {
  // Sample structure at the closest approach of this ray to the Sun.
  // The rendered shell is BackSide, so its own normal would sample the far side.
  vec3 bodyRay = normalize(vBodyRay);
  vec3 closest = vSunNormal - bodyRay * dot(vSunNormal, bodyRay);
  vec3 sunNormal = closest / max(length(closest), 1e-6);
  vec3 ray = vWorldPosition - cameraPosition;
  vec3 rayDirection = ray / max(length(ray), 1e-6);
  vec3 centerFromCamera = vSunCenterWorld - cameraPosition;
  float impactR = length(centerFromCamera - rayDirection * dot(centerFromCamera, rayDirection))
    / max(sunRadius, 0.0001);
  float offLimb = smoothstep(1.0, 1.02, impactR);
  float rim = pow(offLimb, 1.8);
  float fragR = max(impactR, 1.001);
  float turbulence = fbm(sunNormal * 9.0 + vec3(time * 0.38, -time * 0.26, time * 0.19));
  float burst = smoothstep(0.72, 0.95, turbulence);
  float pulse = 0.78 + 0.22 * sin(time * 1.4 + turbulence * 6.8);
  float alpha = (offLimb * 0.06 + rim * 0.09) * (0.26 + burst * (0.42 + activity * 0.32)) * pulse;
  alpha *= 1.0 + observationBlend * (0.18 + observationEmission * 0.46);

  // ─── K-Corona Radial Intensity Falloff (Baumbach/van de Hulst 1950) ────────
  // N(r) = 10^8 * (0.036*r^-1.5 + 1.55*r^-6 + 2.99*r^-16)
  // Simplified to two dominant terms for real-time rendering.
  float coronaRadial = 0.036 * pow(fragR, -1.5) + 1.55 * pow(fragR, -6.0);
  coronaRadial = coronaRadial / 1.586; // normalize to ~1.0 at r=1
  alpha *= coronaRadial;

  // ─── DEM Channel Modulation ────────────────────────────────────────────────
  // Corona temperature varies radially: ~1 MK inner → ~2 MK mid → ~1.5 MK outer.
  // This is a simplified radial temperature profile.
  float coronaTempMK = mix(1.0, 2.2, smoothstep(1.0, 2.0, fragR))
                     * mix(1.0, 0.7, smoothstep(2.0, 4.0, fragR));
  // Burst regions are hotter (flare-heated plasma)
  coronaTempMK += burst * activity * 3.5;
  float demResponse = demChannelResponse(coronaTempMK, channelMode);
  alpha *= mix(1.0, demResponse, step(0.5, channelMode));

  // ─── Helmet Streamer Structure ─────────────────────────────────────────────
  // During solar minimum: bright equatorial streamer belt
  // During solar maximum: streamers at all latitudes
  float streamerLat = abs(sunNormal.y); // 0 at equator, 1 at poles
  float streamerWidth = 0.15 + activity * 0.35; // narrow at min, broad at max
  float streamerBright = 1.0 - smoothstep(streamerWidth - 0.1, streamerWidth, streamerLat);
  // Add streamer-specific turbulence (radially elongated)
  float streamerTurb = fbm(vec3(sunNormal.x * 3.0, sunNormal.y * 0.5, sunNormal.z * 3.0)
                          + vec3(time * 0.1, 0.0, -time * 0.08));
  // Radial filaments follow the same projected latitude and hole mask.
  float angularPixel = max(length(dFdx(sunNormal)), length(dFdy(sunNormal)));
  float strands = mix(noise3(sunNormal * 110.0 + vec3(fragR * 2.0 - time * 0.05)),
                      0.5, smoothstep(0.004, 0.009, angularPixel));
  alpha *= 1.0 + streamerBright * (0.8 + streamerTurb * 0.4);
  alpha *= 1.6 + 4.0 * strands * strands;
  // A narrow, unresolved glow bridges the rim and the more extended corona.
  float innerGlow = exp(-18.0 * max(0.0, impactR - 1.0)) * step(1.0, impactR);
  alpha = min(alpha + 0.19 * innerGlow * demResponse, 0.56);

  // ─── Magnetically-Driven Coronal Holes ─────────────────────────────────────
  // Data-driven when coronalHoleCount > 0; the procedural polar darkening is weighted by
  // proceduralHoleWeight, which eases against the data holes instead of switching in one frame.
  float inHole = 0.0;
  if (coronalHoleCount > 0.5) {
    float fragLon = atan(sunNormal.z, sunNormal.x);
    float fragLat = asin(clamp(sunNormal.y, -1.0, 1.0));
    for (int i = 0; i < 8; i++) {
      if (float(i) >= coronalHoleCount) break;
      vec4 hole = coronalHoles[i];
      float dLon = abs(fragLon - hole.x);
      dLon = min(dLon, 6.28318 - dLon);  // wrap-around
      float dLat = abs(fragLat - hole.y);
      if (dLon < hole.z && dLat < hole.w) {
        // Smooth edge falloff (1.0 at center → 0.0 at edge)
        float edgeFade = 1.0 - smoothstep(0.65, 1.0, max(dLon / max(hole.z, 0.01), dLat / max(hole.w, 0.01)));
        inHole = max(inHole, edgeFade);
      }
    }
  }
  if (proceduralHoleWeight > 0.001) {
    // Fallback: generic polar + equatorial hole pattern from coronalHoleActivity
    float polarHole = abs(sunNormal.y);
    float holeThreshold = 0.55 - coronalHoleActivity * 0.35;
    float polarFade = smoothstep(holeThreshold - 0.1, holeThreshold + 0.15, polarHole);
    float holeNoise = fbm(sunNormal * 4.0 + vec3(time * 0.02));
    float equatorialHole = smoothstep(0.6, 0.8, holeNoise) * coronalHoleActivity;
    inHole = max(inHole, max(polarFade, equatorialHole) * proceduralHoleWeight);
  }
  // Emission measure drops ~5× in coronal holes (alpha → 0.2)
  alpha *= mix(1.0, 0.2, inHole);

  // ─── Temperature-Dependent Corona Color ────────────────────────────────────
  // Inner corona (~1 MK): Fe XIV green line at 530.3 nm contribution
  // Outer corona (~2 MK): traditional warm white
  vec3 hotWhite = vec3(1.0, 0.96, 0.86);
  vec3 innerCorona = vec3(0.6, 1.0, 0.5); // Fe XIV green line contribution
  float tempGradient = smoothstep(1.0, 3.5, fragR);
  vec3 baseCorona = mix(innerCorona * 0.3 + hotWhite * 0.7, coronaColor * 0.8, tempGradient);
  vec3 color = mix(baseCorona, hotWhite, 0.16 + burst * 0.36 + activity * 0.12);
  color = mix(color, vec3(1.0, 0.48, 0.14), 0.72 * innerGlow);
  color = mix(color, hotWhite, observationBlend * (0.08 + observationEmission * 0.28));

  // ─── DEM Channel Color Override ────────────────────────────────────────────
  // When a specific channel is active, tint the corona to match SDO/AIA false-color.
  if (channelMode > 0.5) {
    vec3 channelColor;
    if (channelMode < 1.5) {
      channelColor = vec3(0.1, 0.9, 0.1);  // 094Å: green (Fe XVIII)
    } else if (channelMode < 2.5) {
      channelColor = vec3(0.7, 0.7, 1.0);  // 171Å: blue-white (Fe IX)
    } else if (channelMode < 3.5) {
      channelColor = vec3(0.8, 0.5, 0.2);  // 193Å: brown-gold (Fe XII)
    } else if (channelMode < 4.5) {
      channelColor = vec3(0.6, 0.2, 0.8);  // 211Å: purple (Fe XIV)
    } else {
      channelColor = vec3(0.9, 0.15, 0.12); // 304Å: red (He II)
    }
    color = mix(color, channelColor * (0.6 + 0.4 * demResponse), 0.65);
  }

  gl_FragColor = vec4(color, alpha);
}
`;

// (no shared buffer needed — each material owns its Vector4 seed array)

export function createSunSurfaceMaterial(sunMap: Texture | null | undefined): ShaderMaterial | null {
  if (!sunMap) {
    return null;
  }

  const material = new ShaderMaterial({
    vertexShader: SUN_SURFACE_VERTEX_SHADER,
    fragmentShader: SUN_SURFACE_FRAGMENT_SHADER,
    uniforms: {
      time: { value: 0 },
      rotationCoefficientsDegDay: { value: new Vector3(...SOLAR_ROTATION_COEFFICIENTS_DEG_DAY) },
      activity: { value: 0.55 },
      baseMap: { value: sunMap },
      observationMap: { value: sunMap },
      observationBlend: { value: 0 },
      observationEmission: { value: 0.25 },
      flarePoints: {
        value: Array.from({ length: FLARE_SLOTS }, () => new Vector4(0, 0, 0, 0))
      },
      // Sunspot uniforms: each vec4 is (longitude, latitude, angularRadius, intensity)
      // Three.js requires Vector4 for vec4 uniforms (Float32Array would be treated as float[])
      sunspotSeeds: {
        value: [
          new Vector4(0, 0, 0, 0), new Vector4(0, 0, 0, 0), new Vector4(0, 0, 0, 0), new Vector4(0, 0, 0, 0),
          new Vector4(0, 0, 0, 0), new Vector4(0, 0, 0, 0), new Vector4(0, 0, 0, 0), new Vector4(0, 0, 0, 0)
        ]
      },
      sunspotPatternSeeds: { value: new Float32Array(8) }
    }
  });
  material.toneMapped = false;
  material.userData.rotationProfile = {
    reference: SOLAR_ROTATION_REFERENCE, coefficientFrame: 'sidereal', displayClock: 'decorative'
  };
  return material;
}

function clampSunspotSeedValue(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function normalizeFeatureDirection(sample: unknown): [number, number, number] | null {
  if (!Array.isArray(sample) || sample.length !== 3) return null;
  const x = Number(sample[0]);
  const y = Number(sample[1]);
  const z = Number(sample[2]);
  if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) return null;
  const len = Math.hypot(x, y, z);
  if (len < 1e-6) return null;
  return [x / len, y / len, z / len];
}

function collectPhysicsDrivenSunspotGroups(physicsState: SolarPhysicsStateLike | null | undefined, activity: number) {
  const features = Array.isArray(physicsState?.corona?.features) ? physicsState.corona.features : [];
  if (features.length === 0) return [];

  const grouped = new Map();
  for (const feature of features) {
    const kind = `${feature?.kind ?? 'loop'}`.toLowerCase();
    if (kind !== 'loop' && kind !== 'cme') continue;

    const baseDir = normalizeFeatureDirection(feature?.base_dir) ?? normalizeFeatureDirection(feature?.arc?.[0]);
    const pairedDir = normalizeFeatureDirection(feature?.paired_dir)
      ?? normalizeFeatureDirection(feature?.arc?.[feature?.arc?.length - 1]);
    if (!baseDir || !pairedDir) continue;

    const centerX = baseDir[0] + pairedDir[0];
    const centerY = baseDir[1] + pairedDir[1];
    const centerZ = baseDir[2] + pairedDir[2];
    const centerLen = Math.hypot(centerX, centerY, centerZ);
    if (centerLen < 1e-6) continue;

    const brightness = clampUnit(finiteOrNull(feature.brightness) ?? 0.2);
    const emergence = clampUnit(finiteOrNull(feature.emergence) ?? brightness);
    const dot = clampSunspotSeedValue(
      baseDir[0] * pairedDir[0] + baseDir[1] * pairedDir[1] + baseDir[2] * pairedDir[2],
      -1,
      1
    );
    const separation = Math.acos(dot);
    const centerDir = [centerX / centerLen, centerY / centerLen, centerZ / centerLen];
    const lon = Math.atan2(centerDir[2], centerDir[0]);
    const lat = Math.asin(clampSunspotSeedValue(centerDir[1], -1, 1));
    const intensity = clampUnit(0.22 + brightness * 0.5 + emergence * 0.28 + activity * 0.08);
    const angularRadius = clampSunspotSeedValue(0.018 + separation * 0.38 + intensity * 0.022, 0.018, 0.105);
    const score = brightness * 0.62 + emergence * 0.28 + (kind === 'cme' ? 0.10 : 0.04);
    const id = feature.active_region_id ?? feature.region_id ?? feature.id ?? `sunspot-${grouped.size}`;
    const regionId = solarRegionInstance(String(id), feature);
    const existing = grouped.get(regionId);
    if (!existing || score > existing.score) {
      grouped.set(regionId, {
        lon,
        lat,
        angularRadius,
        intensity,
        score,
        patternSeed: stableHash01(regionId)
      });
    }
  }

  return Array.from(grouped.values())
    .sort((a, b) => b.score - a.score)
    .slice(0, 8);
}

/**
 * Place ranked model groups first. Fill empty slots with synthetic groups
 * whose latitude band depends on activity and which drift with the surface.
 */
export function updateSunspotUniforms(sunSurfaceMaterial: ShaderMaterial | null | undefined, activity: number, timeSec: number, physicsState: SolarPhysicsStateLike | null = null): void {
  if (!sunSurfaceMaterial?.uniforms?.sunspotSeeds) return;

  const TWO_PI = Math.PI * 2;
  const seeds = sunSurfaceMaterial.uniforms.sunspotSeeds.value;
  const patternSeeds = sunSurfaceMaterial.uniforms.sunspotPatternSeeds?.value as Float32Array | number[] | undefined;
  const physicsDrivenGroups = collectPhysicsDrivenSunspotGroups(physicsState, activity);
  let seedIndex = 0;

  for (const group of physicsDrivenGroups) {
    seeds[seedIndex].set(group.lon, group.lat, group.angularRadius, group.intensity);
    if (patternSeeds) patternSeeds[seedIndex] = group.patternSeed;
    seedIndex += 1;
    if (seedIndex >= seeds.length) return;
  }

  // Fill any remaining slots with deterministic synthetic spots so the Sun still reads correctly
  // when the backend has not produced enough active-region structure yet.
  const targetCount = Math.min(8, activity * 7 + 1);
  for (let i = seedIndex; i < 8; i++) {
    if (i >= targetCount) {
      seeds[i].set(0, 0, 0, 0);
      if (patternSeeds) patternSeeds[i] = 0;
      continue;
    }

    const syntheticIndex = i - seedIndex;
    // Keep the phases fixed so activity never wraps a visible group to a new
    // latitude. Let the final slot fade in as activity increases.
    const s = (syntheticIndex * 0.618033 + 0.24) % 1;
    const s2 = ((syntheticIndex + 3) * 0.382 + 0.4) % 1;
    const maxLat = 0.05 + activity * 0.55;
    const latSign = (syntheticIndex % 2 === 0) ? 1.0 : -1.0;
    const baseLat = latSign * (maxLat * 0.3 + s2 * maxLat * 0.7);
    // atan2(z,x) in the spot shader decreases under positive body rotation.
    const [a, b, c] = SOLAR_ROTATION_COEFFICIENTS_DEG_DAY;
    const sin2 = Math.sin(baseLat) ** 2;
    const days = timeSec * SURFACE_TIME_SCALE * ROTATION_DAYS_PER_SHADER_SECOND;
    const drift = (a + (b + c * sin2) * sin2) * days * Math.PI / 180;
    const baseLon = (s * TWO_PI - drift) % TWO_PI;
    const angularRadius = 0.025 + s * 0.08 * activity;
    const intensity = (0.55 + s2 * 0.35) * clampUnit(targetCount - i);
    seeds[i].set(baseLon, baseLat, angularRadius, intensity);
    if (patternSeeds) patternSeeds[i] = stableHash01(`synthetic-sunspot-${syntheticIndex}`);
  }
}

/** The shorter way round from longitude `a` to `b`, `t` of the way. */
function lerpLongitude(a: number, b: number, t: number): number {
  const longitude = a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * t;
  // The corona shader's one-step longitude wrap expects a centre in [-pi, pi].
  return Math.atan2(Math.sin(longitude), Math.cos(longitude));
}

/** Sunspot seeds [lon, lat, angular radius, intensity] and pattern seeds as drawn now. */
export function readSunspotSeeds(material: ShaderMaterial | null | undefined) {
  const seeds = material?.uniforms?.sunspotSeeds?.value as Vector4[] | undefined;
  const patterns = material?.uniforms?.sunspotPatternSeeds?.value as ArrayLike<number> | undefined;
  return seeds && patterns ? { seeds: seeds.map(seed => seed.toArray()), patterns: Array.from(patterns) } : null;
}

/**
 * Cross-fade the seeds just written for a new snapshot with those drawn before it (H2.9).
 * A group in both, matched by its pattern seed, moves and resizes; the others fade in or out
 * by intensity. A slot needed by both an outgoing and an incoming group
 * changes identity at zero intensity. Stagger replacements across the blend.
 */
export function blendSunspotUniforms(
  material: ShaderMaterial | null | undefined,
  from: ReturnType<typeof readSunspotSeeds>,
  alpha: number
): void {
  if (!from || alpha >= 1) return;
  const to = readSunspotSeeds(material);
  if (!material || !to) return;
  const matched = new Set<number>();
  type GroupSeed = { seed: number[]; pattern: number };
  const mix: GroupSeed[] = [], entering: GroupSeed[] = [], leaving: GroupSeed[] = [];
  to.seeds.forEach((seed, i) => {
    if (seed[3] <= 0) return;
    const j = from.patterns.findIndex((pattern, k) => pattern === to.patterns[i] && from.seeds[k][3] > 0 && !matched.has(k));
    if (j < 0) {
      entering.push({ seed, pattern: to.patterns[i] });
      return;
    }
    matched.add(j);
    const old = from.seeds[j];
    mix.push({
      seed: [lerpLongitude(old[0], seed[0], alpha), ...[1, 2, 3].map(c => lerpNumber(old[c], seed[c], alpha))],
      pattern: to.patterns[i]
    });
  });
  from.seeds.forEach((seed, k) => {
    if (seed[3] > 0 && !matched.has(k)) leaving.push({ seed, pattern: from.patterns[k] });
  });
  const seeds = material.uniforms.sunspotSeeds.value as Vector4[];
  const patterns = material.uniforms.sunspotPatternSeeds.value as Float32Array | number[];
  const overflow = Math.max(0, mix.length + entering.length + leaving.length - seeds.length);
  function fade({ seed, pattern }: GroupSeed, weight: number) {
    mix.push({ seed: [seed[0], seed[1], seed[2], seed[3] * weight], pattern });
  }
  for (let i = 0; i < overflow; i++) {
    const weight = slotTransition(alpha, i);
    fade(weight < 0 ? leaving[i] : entering[i], Math.abs(weight));
  }
  for (let i = overflow; i < leaving.length; i++) fade(leaving[i], 1 - alpha);
  for (let i = overflow; i < entering.length; i++) fade(entering[i], alpha);
  mix.sort((a, b) => b.seed[3] - a.seed[3]);
  seeds.forEach((seed, i) => {
    seed.fromArray(mix[i]?.seed ?? [0, 0, 0, 0]);
    patterns[i] = mix[i]?.pattern ?? 0;
  });
}

/** Backend coronal holes [lon, lat, lon extent, lat extent] and their count as drawn now. */
export function readCoronalHoles(material: ShaderMaterial | null | undefined) {
  const holes = material?.uniforms?.coronalHoles?.value as Vector4[] | undefined;
  const count = Number(material?.uniforms?.coronalHoleCount?.value);
  return holes ? { holes: holes.map(hole => hole.toArray()), count: Number.isFinite(count) ? count : 0 } : null;
}

/**
 * Blend the holes just written for a new snapshot with those drawn before it (H2.9), in slot
 * order (holes carry no id): they move and resize, and an added or removed hole grows from or
 * shrinks to nothing at its centre.
 */
export function blendCoronalHoleUniforms(
  material: ShaderMaterial | null | undefined,
  from: ReturnType<typeof readCoronalHoles>,
  alpha: number
): void {
  if (!from || alpha >= 1) return;
  const to = readCoronalHoles(material);
  if (!material || !to) return;
  const count = Math.max(from.count, to.count);
  const holes = material.uniforms.coronalHoles.value as Vector4[];
  for (let i = 0; i < count; i += 1) {
    const a = i < from.count ? from.holes[i] : [to.holes[i][0], to.holes[i][1], 0, 0];
    const b = i < to.count ? to.holes[i] : [from.holes[i][0], from.holes[i][1], 0, 0];
    holes[i].set(lerpLongitude(a[0], b[0], alpha), lerpNumber(a[1], b[1], alpha), lerpNumber(a[2], b[2], alpha), lerpNumber(a[3], b[3], alpha));
  }
  material.uniforms.coronalHoleCount.value = count;
}

export function updateSunFlaresUniforms(
  sunSurfaceMaterial: ShaderMaterial | null | undefined,
  flareParamsArray: readonly number[]
): void {
  if (!sunSurfaceMaterial?.uniforms?.flarePoints) return;
  const fp = sunSurfaceMaterial.uniforms.flarePoints.value;
  for (let i = 0; i < fp.length; i++) {
    const base = i * 4;
    if (base + 3 < flareParamsArray.length) fp[i].fromArray(flareParamsArray, base);
    else fp[i].set(0, 0, 0, 0);
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// PHASE B: CHROMOSPHERE LAYER
// ─────────────────────────────────────────────────────────────────────────────

const CHROMOSPHERE_VERTEX_SHADER = `
attribute float aLifetime;   // [0,1] normalized phase offset per spicule
attribute float aSpeed;      // animation speed multiplier (< 3.0 = Type I, >= 3.0 = Type II)
attribute vec3  aAxis;       // outward normal direction

uniform float time;
uniform float sunRadius;
uniform float chromoActivity;
uniform float chromoOpacity;  // driven from JS, not material.opacity
uniform float viewportHeight; // active drawing-buffer viewport height in pixels

varying float vAlpha;
varying float vHeight; // 0 = base, 1 = tip

void main() {
  // Distinguish Type I (slow, parabolic) from Type II (fast, fade-without-descent)
  // Type I: 10-40 km/s, 3-7 min lifetime, symmetric rise+fall
  // Type II: 80-300 km/s, 10-150s lifetime, rapid rise then fade in place
  bool isTypeII = aSpeed >= 3.0;

  float phase = fract(time * aSpeed * 0.018 + aLifetime);
  float rise;
  if (isTypeII) {
    // Type II: rapid ballistic rise (30% of cycle), then fade without descent
    rise = phase < 0.3 ? (phase / 0.3) : max(0.0, 1.0 - (phase - 0.3) * 2.5);
  } else {
    // Type I: parabolic rise and fall (Beckers 1972)
    rise = phase < 0.5 ? phase * 2.0 : (1.0 - phase) * 2.0;
  }

  // Type II spicules reach higher and are thinner
  float maxHeight = isTypeII
    ? (0.007 + chromoActivity * 0.013)   // Type II: 4,900-13,900 km
    : (0.005 + chromoActivity * 0.009);   // Type I:  3,500-9,700 km
  float height = rise * maxHeight;
  vHeight = rise;

  // Offset vertex outward along the surface normal
  vec3 spiculePos = position + aAxis * height * sunRadius;

  // Limb fade: spicules are most visible at the limb (edge) of the disk
  vec3 viewAxis = normalize(normalMatrix * aAxis);
  vec3 viewCenter = (modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
  vec3 viewDir = normalize(-viewCenter);
  float ndotv = abs(dot(viewAxis, viewDir));
  float limbFade = clamp(1.0 - ndotv * 0.65, 0.0, 1.0);

  vAlpha = rise * limbFade * (0.45 + chromoActivity * 0.55) * chromoOpacity;
  // Type II fade faster overall
  if (isTypeII) vAlpha *= 0.7;

  vec4 viewPosition = modelViewMatrix * vec4(spiculePos, 1.0);
  gl_Position = projectionMatrix * viewPosition;

  // Project the rendered physical width to framebuffer pixels. The direction
  // transform carries the layer's display/activity scale without translation.
  float objectWidth = sunRadius * (
    isTypeII ? (200.0 / 696340.0) : (660.0 / 696340.0)
  );
  float viewWidth = length((modelViewMatrix * vec4(aAxis * objectWidth, 0.0)).xyz);
  float projectedSize = viewWidth * projectionMatrix[1][1] * viewportHeight * 0.5
    / max(-viewPosition.z, 0.000001);
  gl_PointSize = clamp(projectedSize, 0.5, 6.0);
}
`;

const CHROMOSPHERE_FRAGMENT_SHADER = `
uniform vec3 chromoColor;
varying float vAlpha;
varying float vHeight;

void main() {
  if (vAlpha < 0.008) discard;
  // Spicules brighten toward tip (hot plasma) with slight color shift
  vec3 baseColor = chromoColor * (0.65 + vHeight * 0.35);
  gl_FragColor = vec4(baseColor, vAlpha);
}
`;

/**
 * Phase B1: Create the chromosphere spicule field.
 * Returns a Points object that should be added to the sun's spinGroup.
 * @param {number} sunDisplayRadius - The Sun's rendered radius in scene units
 * @param {number} count - Number of spicule points (~8000 is realistic)
 */
export function createChromosphereLayer(sunDisplayRadius: number, count = 8000): Points {
  const positions = new Float32Array(count * 3);
  const lifetimes = new Float32Array(count);
  const speeds = new Float32Array(count);
  const axes = new Float32Array(count * 3);
  const TWO_PI = Math.PI * 2;

  for (let i = 0; i < count; i++) {
    // Random point on unit sphere surface
    const u = Math.random() * 2 - 1;
    const theta = Math.random() * TWO_PI;
    const r = Math.sqrt(Math.max(0, 1 - u * u));
    const nx = r * Math.cos(theta);
    const ny = u;
    const nz = r * Math.sin(theta);

    // Position at solar surface
    positions[i * 3] = nx * sunDisplayRadius;
    positions[i * 3 + 1] = ny * sunDisplayRadius;
    positions[i * 3 + 2] = nz * sunDisplayRadius;

    // Outward axis (same as normal)
    axes[i * 3] = nx;
    axes[i * 3 + 1] = ny;
    axes[i * 3 + 2] = nz;

    // Lifetime offset: evenly spread so not all in phase
    lifetimes[i] = Math.random();
    // Speed: Type I (70% of particles) vs Type II (30%)
    // Type I: aSpeed 0.5-2.0 (slow, parabolic rise+fall)
    // Type II: aSpeed 5.0-15.0 (fast, rapid rise then fade)
    if (i < count * 0.7) {
      speeds[i] = 0.5 + Math.random() * 1.5;   // Type I
    } else {
      speeds[i] = 5.0 + Math.random() * 10.0;  // Type II
    }
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('aAxis', new Float32BufferAttribute(axes, 3));
  geometry.setAttribute('aLifetime', new Float32BufferAttribute(lifetimes, 1));
  geometry.setAttribute('aSpeed', new Float32BufferAttribute(speeds, 1));

  const material = new ShaderMaterial({
    vertexShader: CHROMOSPHERE_VERTEX_SHADER,
    fragmentShader: CHROMOSPHERE_FRAGMENT_SHADER,
    uniforms: {
      time: { value: 0 },
      sunRadius: { value: sunDisplayRadius },
      chromoActivity: { value: 0.5 },
      chromoOpacity: { value: 0.3 },  // controlled via updateChromosphereLayer
      viewportHeight: { value: 1 },
      chromoColor: { value: new Color('#ff8842') }  // default warm orange
    },
    transparent: true,
    blending: AdditiveBlending,
    depthWrite: false
  });

  const points = new Points(geometry, material);
  points.userData.bodyId = 'sun-chromosphere';
  points.userData.baseRadiusAu = sunDisplayRadius;
  points.userData.radiusScale = 1;
  points.userData.activityScale = 1.004;
  points.renderOrder = 4;
  points.frustumCulled = false;
  const activeViewport = new Vector4();
  points.onBeforeRender = (renderer) => {
    renderer.getCurrentViewport(activeViewport);
    material.uniforms.viewportHeight.value = Math.max(1, activeViewport.w);
  };
  return points;
}

/**
 * Phase B: Update the chromosphere spicule layer each frame.
 * @param {Points} chromospherePoints - The object returned by createChromosphereLayer
 * @param {number} timeSec - Current wall-clock seconds
 * @param {number} activity - [0,1] solar activity level
 */
export function updateChromosphereLayer(chromospherePoints: Points | null | undefined, timeSec: number, activity: number, {
  activeChannel = undefined as string | null | undefined,
  observationBlend = 0,
  observationEmission = 0,
  observedConfidence = 0,
  observedFreshness = 0
} = {}) {
  if (!chromospherePoints) return;
  const chromoMaterial = chromospherePoints.material as ShaderMaterial | undefined;
  if (!chromoMaterial?.uniforms) return;
  const u = chromoMaterial.uniforms;
  u.time.value = timeSec;
  u.chromoActivity.value = activity;
  const channelKey = `${activeChannel ?? ''}`.toLowerCase();
  const observationWeight = clampUnit(observationBlend * 0.55 + observationEmission * 0.30 + observedConfidence * 0.15);
  const confidenceWeight = clampUnit(observedConfidence * 0.6 + observedFreshness * 0.4);

  if (channelKey === 'aia_304') {
    u.chromoColor.value.set('#ff3d78');
    u.chromoOpacity.value = 0.48 + activity * 0.18 + confidenceWeight * 0.24 + observationWeight * 0.14;
  } else if (channelKey === 'aia_171') {
    u.chromoColor.value.set('#ff9d4d');
    u.chromoOpacity.value = 0.16 + activity * 0.08 + observationWeight * 0.06;
  } else {
    u.chromoColor.value.set('#ff8842');
    u.chromoOpacity.value = 0.14 + activity * 0.10 + observationWeight * 0.08;
  }

  const radiusScale = Number(chromospherePoints.userData?.radiusScale) || 1;
  const activityScale = 1.004 + activity * 0.010 + observationEmission * 0.012 + (channelKey === 'aia_304' ? 0.010 : 0);
  chromospherePoints.userData.activityScale = activityScale;
  chromospherePoints.scale.setScalar(radiusScale * activityScale);
}

export function createSunGlow(sunDisplayRadius: number): Sprite {

  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const gradient = ctx?.createRadialGradient(128, 128, 0, 128, 128, 128);
  if (ctx && gradient) {
  gradient.addColorStop(0, 'rgba(255, 246, 176, 0.4)');
  gradient.addColorStop(0.12, 'rgba(255, 214, 102, 0.22)');
  gradient.addColorStop(0.34, 'rgba(255, 170, 66, 0.09)');
  gradient.addColorStop(0.68, 'rgba(255, 124, 42, 0.03)');
  gradient.addColorStop(1, 'rgba(255, 82, 20, 0.0)');

    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 256, 256);
  }

  const texture = new CanvasTexture(canvas);
  const material = new SpriteMaterial({
    map: texture,
    transparent: true,
    opacity: 0.42,
    blending: AdditiveBlending,
    depthWrite: false,
    // Occlude the center of this additive halo with the opaque photosphere.
    depthTest: true
  });

  const glow = new Sprite(material);
  glow.scale.setScalar(sunDisplayRadius * 9.1);
  glow.userData.baseScaleMultiplier = 9.1;
  glow.userData.baseOpacity = 0.42;
  return glow;
}

export function createSunCoronaShell(
  geometry: BufferGeometry
): Mesh<BufferGeometry, ShaderMaterial> {
  const material = new ShaderMaterial({
    vertexShader: SUN_CORONA_VERTEX_SHADER,
    fragmentShader: SUN_CORONA_FRAGMENT_SHADER,
    uniforms: {
      time: { value: 0 },
      activity: { value: 0.5 },
      coronalHoleActivity: { value: 0.5 },
      coronaColor: { value: new Color('#ffb877') },
      observationBlend: { value: 0 },
      observationEmission: { value: 0.25 },
      sunRadius: { value: 1.0 },  // updated by updateSunMaterialUniforms
      channelMode: { value: 0.0 },  // DEM channel: 0=off, 1=094, 2=171, 3=193, 4=211, 5=304
      coronalHoles: {
        value: [
          new Vector4(0, 0, 0, 0), new Vector4(0, 0, 0, 0),
          new Vector4(0, 0, 0, 0), new Vector4(0, 0, 0, 0),
          new Vector4(0, 0, 0, 0), new Vector4(0, 0, 0, 0),
          new Vector4(0, 0, 0, 0), new Vector4(0, 0, 0, 0)
        ]
      },
      coronalHoleCount: { value: 0.0 },
      proceduralHoleWeight: { value: 1.0 }
    },
    transparent: true,
    blending: AdditiveBlending,
    depthWrite: false,
    side: BackSide
  });
  const mesh = new Mesh(geometry, material);
  mesh.userData.bodyId = 'sun-corona';
  // Four displayed Sun radii bound an illustrative glow, including in realistic
  // scale. This radial falloff is not a measured coronal edge or emissivity.
  mesh.userData.surfaceScale = 4.0;
  mesh.userData.displayScope = {
    kind: 'illustrative_corona_glow', radiusUnits: 'display_sun_radius',
    outerRadius: 4, physicalRadiusCalibrated: false
  };
  return mesh;
}

// ─────────────────────────────────────────────────────────────────────────────
// TRANSITION REGION SHELL
// ─────────────────────────────────────────────────────────────────────────────
// The transition region (TR) is a thin (~100 km, or ~1.4×10⁻⁴ R☉) layer
// between the chromosphere (~20,000 K) and corona (~1 MK). Temperature jumps
// 50× over just a few hundred km. The TR produces characteristic EUV emission
// visible in SDO/AIA 304Å (He II at ~50,000 K).

const TR_VERTEX_SHADER = `
varying vec3 vWorldPosition;
varying vec3 vWorldNormal;
varying float vNdotV;

void main() {
  vec4 worldPosition = modelMatrix * vec4(position, 1.0);
  vWorldPosition = worldPosition.xyz;
  vWorldNormal = normalize(mat3(modelMatrix) * normal);
  vec3 viewDir = normalize(cameraPosition - worldPosition.xyz);
  vNdotV = dot(vWorldNormal, viewDir);
  gl_Position = projectionMatrix * viewMatrix * worldPosition;
}
`;

const TR_FRAGMENT_SHADER = `
uniform float time;
uniform float activity;
uniform float channelMode;  // 0=off, 1=094, 2=171, 3=193, 4=211, 5=304
uniform float trOpacity;    // base opacity multiplier

varying vec3 vWorldPosition;
varying vec3 vWorldNormal;
varying float vNdotV;

float hash13(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.yzx + 33.33);
  return fract((p.x + p.y) * p.z);
}

float noise3(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  vec3 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(hash13(i), hash13(i + vec3(1,0,0)), u.x),
        mix(hash13(i + vec3(0,1,0)), hash13(i + vec3(1,1,0)), u.x), u.y),
    mix(mix(hash13(i + vec3(0,0,1)), hash13(i + vec3(1,0,1)), u.x),
        mix(hash13(i + vec3(0,1,1)), hash13(i + vec3(1,1,1)), u.x), u.y),
    u.z
  );
}

void main() {
  // TR is a limb-brightened emission layer
  float mu = abs(vNdotV);
  float limbBright = pow(1.0 - mu, 2.8);  // strong limb brightening

  // Emission network pattern — TR has a reticulated, web-like structure
  // matching supergranulation cell boundaries (~30 Mm cells)
  vec3 nDir = normalize(vWorldNormal);
  float n1 = noise3(nDir * 18.0 + vec3(time * 0.04, -time * 0.03, time * 0.02));
  float n2 = noise3(nDir * 42.0 + vec3(-time * 0.06, time * 0.05, -time * 0.03));
  float network = smoothstep(0.35, 0.55, n1) * (0.6 + 0.4 * n2);

  // Activity-dependent brightening (more network emission at solar max)
  float emission = (0.12 + network * 0.38 + activity * 0.22) * limbBright;
  emission += 0.04;  // floor emission even at disk center

  // ─── Channel-dependent appearance ──────────────────────────────────────────
  // 304Å: TR is the PRIMARY emission source → very bright, magenta-red
  // 171Å: TR is secondarily visible → moderate
  // 193/211Å: TR barely visible
  // 094Å: TR invisible (too cool for Fe XVIII)
  vec3 baseColor;
  float channelBoost = 1.0;

  if (channelMode > 4.5) {
    // 304Å — He II at 50,000K: TR is the dominant feature
    baseColor = vec3(0.85, 0.10, 0.25);  // magenta-red (He II 304)
    channelBoost = 3.2;  // TR becomes very prominent
  } else if (channelMode > 1.5 && channelMode < 2.5) {
    // 171Å — Fe IX at 0.63 MK: TR weakly visible
    baseColor = vec3(0.5, 0.5, 0.9);
    channelBoost = 0.6;
  } else if (channelMode > 0.5 && channelMode < 1.5) {
    // 094Å — Fe XVIII at 6.3 MK: TR is invisible
    discard;
  } else if (channelMode > 2.5 && channelMode < 4.5) {
    // 193Å or 211Å: very faint TR
    baseColor = vec3(0.55, 0.30, 0.45);
    channelBoost = 0.25;
  } else {
    // Default (no channel): warm UV glow
    baseColor = vec3(0.50, 0.08, 0.18);
    channelBoost = 1.0;
  }

  float alpha = emission * trOpacity * channelBoost;
  alpha = clamp(alpha, 0.0, 0.85);

  if (alpha < 0.005) discard;
  gl_FragColor = vec4(baseColor, alpha);
}
`;

/**
 * Creates the transition region (TR) shell — a thin emissive layer at ~1.004 R☉.
 * The TR is the interface between the chromosphere (20,000K) and corona (1 MK).
 * Brightest in AIA 304Å, visible at the limb in white-light as a thin strip.
 *
 * @param geometry - A SphereGeometry to use (shared with other shells or dedicated)
 * @param sunDisplayRadius - The Sun's display radius in scene units
 */
export function createTransitionRegionShell(
  geometry: BufferGeometry,
  sunDisplayRadius: number
): Mesh<BufferGeometry, ShaderMaterial> {
  const material = new ShaderMaterial({
    vertexShader: TR_VERTEX_SHADER,
    fragmentShader: TR_FRAGMENT_SHADER,
    uniforms: {
      time: { value: 0 },
      activity: { value: 0.5 },
      channelMode: { value: 0.0 },
      trOpacity: { value: 0.18 }
    },
    transparent: true,
    blending: AdditiveBlending,
    depthWrite: false,
    side: BackSide
  });

  const mesh = new Mesh(geometry, material);
  mesh.userData.bodyId = 'sun-transition-region';
  // TR sits at ~1.004 R☉ (2,800 km above photosphere)
  // Use 1.006× scale to account for shell geometry thickness
  mesh.userData.surfaceScale = 1.006;
  mesh.scale.setScalar(sunDisplayRadius * 1.006);
  mesh.renderOrder = 3;  // between chromosphere (4) and corona (default)
  mesh.frustumCulled = false;
  return mesh;
}

/**
 * Update the transition region shell per frame.
 * @param trMesh - The mesh returned by createTransitionRegionShell
 * @param timeSec - Current wall-clock seconds
 * @param activity - Solar activity [0..1]
 * @param options.activeChannel - AIA channel key (e.g. 'aia_304')
 */
export function updateTransitionRegionShell(
  trMesh: Mesh | null | undefined,
  timeSec: number,
  activity: number,
  { activeChannel = undefined as string | null | undefined } = {}
) {
  if (!trMesh || !(trMesh as any).material?.uniforms) return;
  const u = (trMesh as any).material.uniforms;
  u.time.value = timeSec * 0.4;
  u.activity.value = activity;

  // Map channel key to channelMode float
  const channelKey = `${activeChannel ?? ''}`.toLowerCase();
  let mode = 0.0;
  if (channelKey === 'aia_094') mode = 1.0;
  else if (channelKey === 'aia_171') mode = 2.0;
  else if (channelKey === 'aia_193') mode = 3.0;
  else if (channelKey === 'aia_211') mode = 4.0;
  else if (channelKey === 'aia_304') mode = 5.0;
  u.channelMode.value = mode;

  // Base opacity: faint normally, very bright in 304Å
  u.trOpacity.value = channelKey === 'aia_304'
    ? 0.55 + activity * 0.25
    : 0.12 + activity * 0.08;
}

// Without an alpha map every point rasterizes as a hard square. PointsMaterial
// multiplies alpha by the map's green channel, so the falloff is written to RGB.
function createSoftDiscAlphaMap(size = 64): DataTexture {
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const dx = ((x + 0.5) / size) * 2 - 1;
      const dy = ((y + 0.5) / size) * 2 - 1;
      const level = Math.round(255 * Math.max(0, 1 - (dx * dx + dy * dy)) ** 2);
      data.fill(level, (y * size + x) * 4, (y * size + x) * 4 + 3);
      data[(y * size + x) * 4 + 3] = 255;
    }
  }
  const texture = new DataTexture(data, size, size);
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

export function createSunEruptionLayer(sunDisplayRadius: number): Points {
  // About ten particles per admitted feature (at most 220), so each feature
  // reads as a stream of plasma rather than one marker.
  const burstCount = ERUPTION_MARKER_COUNT;
  const positions = new Float32Array(burstCount * 3);
  const colors = new Float32Array(burstCount * 4);
  const directions = new Float32Array(burstCount * 3);
  const tangents = new Float32Array(burstCount * 3);
  const speeds = new Float32Array(burstCount);
  const phases = new Float32Array(burstCount);
  const amplitudes = new Float32Array(burstCount);

  for (let i = 0; i < burstCount; i += 1) {
    const u = Math.random() * 2 - 1;
    const theta = Math.random() * TWO_PI;
    const radial = Math.sqrt(Math.max(1e-6, 1 - u * u));
    const dx = radial * Math.cos(theta);
    const dy = radial * Math.sin(theta);
    const dz = u;

    const axisX = Math.abs(dz) > 0.78 ? 1 : 0;
    const axisY = 0;
    const axisZ = Math.abs(dz) > 0.78 ? 0 : 1;

    let tx = dy * axisZ - dz * axisY;
    let ty = dz * axisX - dx * axisZ;
    let tz = dx * axisY - dy * axisX;
    const tangentLen = Math.hypot(tx, ty, tz);
    if (tangentLen > 1e-9) {
      tx /= tangentLen;
      ty /= tangentLen;
      tz /= tangentLen;
    } else {
      tx = 1;
      ty = 0;
      tz = 0;
    }

    const base = i * 3;
    directions[base] = dx;
    directions[base + 1] = dy;
    directions[base + 2] = dz;
    tangents[base] = tx;
    tangents[base + 1] = ty;
    tangents[base + 2] = tz;
    speeds[i] = 0.32 + Math.random() * 1.7;
    phases[i] = Math.random() * TWO_PI;
    amplitudes[i] = 0.04 + Math.random() * 0.22;
    positions[base] = dx * sunDisplayRadius * 1.03;
    positions[base + 1] = dy * sunDisplayRadius * 1.03;
    positions[base + 2] = dz * sunDisplayRadius * 1.03;
  }

  const geometry = new BufferGeometry();
  // Particle updates write this array directly; Float32BufferAttribute copies
  // its input, so bind the upload to the same storage before animating it.
  geometry.setAttribute('position', new BufferAttribute(positions, 3));
  // RGB carries emission. Vertex alpha controls allocation after color conversion.
  geometry.setAttribute('color', new BufferAttribute(colors, 4));

  const material = new PointsMaterial({
    color: new Color('#ff9949'),
    alphaMap: createSoftDiscAlphaMap(),
    vertexColors: true,
    size: sunDisplayRadius * 0.012,
    transparent: true,
    opacity: 0.08,
    blending: AdditiveBlending,
    depthWrite: false,
    sizeAttenuation: true
  });

  const points = new Points(geometry, material);
  points.userData.bodyId = 'sun-eruptions';
  points.userData.displayScope = {
    kind: 'illustrative_eruption_streams', clock: 'decorative_time_lapse',
    physicalVelocityCalibrated: false
  };
  points.userData.sunBursts = {
    burstCount,
    positions,
    colors,
    directions,
    tangents,
    speeds,
    phases,
    amplitudes,
    baseRadius: sunDisplayRadius
  };
  points.renderOrder = 6;
  return points;
}

export function setSunGlowScale(sunGlowSprite: Sprite | null | undefined, baseRadiusAu: number, pulse = 1): void {
  if (!sunGlowSprite) return;
  const baseScaleMultiplier = sunGlowSprite.userData.baseScaleMultiplier ?? 9.1;
  sunGlowSprite.scale.setScalar(baseRadiusAu * baseScaleMultiplier * pulse);
}

export function setSunEruptionBaseRadius(sunEruptionLayer: Points | null | undefined, baseRadiusAu: number): void {
  if (!sunEruptionLayer) return;
  const bursts = sunEruptionLayer.userData?.sunBursts;
  if (!bursts) return;
  const geometry = sunEruptionLayer.geometry;
  if (!geometry || typeof geometry.getAttribute !== 'function') return;
  const positionAttr = geometry.getAttribute('position');
  if (!positionAttr) return;

  const radius = Math.max(1e-9, baseRadiusAu);
  bursts.baseRadius = radius;
  for (let i = 0; i < bursts.burstCount; i += 1) {
    const base = i * 3;
    bursts.positions[base] = bursts.directions[base] * radius * 1.03;
    bursts.positions[base + 1] = bursts.directions[base + 1] * radius * 1.03;
    bursts.positions[base + 2] = bursts.directions[base + 2] * radius * 1.03;
  }
  positionAttr.needsUpdate = true;
  geometry.computeBoundingSphere();
  const eruptionMaterial = sunEruptionLayer.material as PointsMaterial | undefined;
  if (eruptionMaterial?.isPointsMaterial) {
    eruptionMaterial.size = radius * 0.012;
  }
}

export function clearSunCoronalLoops(sunCoronalLoopGroup: Group | null | undefined): void {
  if (!sunCoronalLoopGroup) return;
  const loops = Array.isArray(sunCoronalLoopGroup.children)
    ? ([...sunCoronalLoopGroup.children] as Array<Mesh | Line>)
    : [];

  for (const loop of loops) {
    if (loop?.geometry && typeof loop.geometry.dispose === 'function') {
      loop.geometry.dispose();
    }
    const material = loop?.material;
    if (Array.isArray(material)) {
      for (const entry of material) {
        if (entry && typeof entry.dispose === 'function') {
          entry.dispose();
        }
      }
    } else if (material && typeof material.dispose === 'function') {
      material.dispose();
    }
  }

  sunCoronalLoopGroup.clear();
}

export function clearSunParkerSpiralLines(sunParkerSpiralGroup: Group | null | undefined): void {
  if (!sunParkerSpiralGroup) return;
  parkerBlends.delete(sunParkerSpiralGroup);
  const lines = Array.isArray(sunParkerSpiralGroup.children)
    ? ([...sunParkerSpiralGroup.children] as Array<Mesh | Line>)
    : [];

  for (const line of lines) {
    if (line?.geometry && typeof line.geometry.dispose === 'function') {
      line.geometry.dispose();
    }
    const material = line?.material;
    if (Array.isArray(material)) {
      for (const entry of material) {
        if (entry && typeof entry.dispose === 'function') {
          entry.dispose();
        }
      }
    } else if (material && typeof material.dispose === 'function') {
      material.dispose();
    }
  }

  sunParkerSpiralGroup.clear();
}

function ensureSunCoronalLoop(sunCoronalLoopGroup: Group, index: number): Line | null {
  if (!sunCoronalLoopGroup) return null;
  if (sunCoronalLoopGroup.children[index]) return sunCoronalLoopGroup.children[index] as Line;

  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(new Float32Array(6), 3));
  const material = new LineBasicMaterial({
    color: new Color('#ffe8c2'),
    transparent: true,
    opacity: 0.15,
    blending: AdditiveBlending,
    depthWrite: false
  });
  const loop = new Line(geometry, material);
  loop.renderOrder = 5;
  loop.frustumCulled = false;
  sunCoronalLoopGroup.add(loop);
  return loop;
}

function stableHash01(input: string): number {
  let hash = 2166136261 >>> 0;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return ((hash >>> 0) % 10_000) / 10_000;
}

function ensureSunParkerSpiralLine(sunParkerSpiralGroup: Group, index: number): Line | null {
  if (!sunParkerSpiralGroup) return null;
  if (sunParkerSpiralGroup.children[index]) return sunParkerSpiralGroup.children[index] as Line;

  const geometry = new BufferGeometry();
  const material = new LineBasicMaterial({
    color: new Color('#9bd8ff'),
    transparent: true,
    opacity: 0.17,
    blending: AdditiveBlending,
    depthWrite: false
  });
  const line = new Line(geometry, material);
  line.renderOrder = 4;
  line.frustumCulled = false;
  sunParkerSpiralGroup.add(line);
  return line;
}

export function updateSunCoronalLoopsFromBlendView(
  sunCoronalLoopGroup: Group | null | undefined,
  blendView: SolarFeatureBlendView | null | undefined,
  sunRadiusAu: number,
  maxLoops = CORONAL_LINE_COUNT,
  timeSec = 0,
  activeChannel: string | null = null
) {
  if (!sunCoronalLoopGroup) return;
  const rawBlendAlpha = blendView?.blendAlpha;
  const blendAlpha = clampUnit(
    typeof rawBlendAlpha === 'number' && Number.isFinite(rawBlendAlpha) ? rawBlendAlpha : 1
  );
  const loopEntries = loopSlots(blendView, maxLoops, blendAlpha);
  const startSec = (blendView?.nextBlendStartMs ?? 0) / 1000;

  for (let i = 0; i < loopEntries.length; i += 1) {
    const { entry, gain } = loopEntries[i];
    const loop = ensureSunCoronalLoop(sunCoronalLoopGroup, i);
    if (!loop) continue;

    const fromCount = entry?.fromFeature?.arc?.length ?? 0;
    const toCount = entry?.toFeature?.arc?.length ?? 0;
    const pointCount = Math.max(2, fromCount, toCount);
    const geometry = loop.geometry;
    let positionAttr = geometry.getAttribute('position');
    if (!positionAttr || positionAttr.count !== pointCount) {
      positionAttr = new Float32BufferAttribute(new Float32Array(pointCount * 3), 3);
      geometry.setAttribute('position', positionAttr);
    }

    const array = positionAttr.array;
    const featureSeed = stableHash01(`${entry?.id ?? `loop-${i}`}`);
    const brightness = solarFeatureEntryBrightness(entry, blendAlpha);
    // Blend phases, since multiplying a blended speed by the entire elapsed
    // time would add many spurious revolutions during a late snapshot change.
    const flowPhase = solarFeaturePhase(entry, 'flow', timeSec, blendAlpha, startSec)
      + timeSec * (0.42 + featureSeed * 0.55) + featureSeed * TWO_PI;
    const wobblePhase = solarFeaturePhase(entry, 'wobble', timeSec, blendAlpha, startSec)
      + timeSec * (0.29 + featureSeed * 0.35) + featureSeed * TWO_PI * 0.7;
    for (let p = 0; p < pointCount; p += 1) {
      const phase = pointCount <= 1 ? 0 : p / (pointCount - 1);
      const sampled = sampleSolarFeatureEntryPoint(entry, phase, blendAlpha);
      const base = p * 3;
      if (!sampled) {
        array[base] = 0;
        array[base + 1] = 0;
        array[base + 2] = 0;
        continue;
      }

      const sampleX = sampled[0];
      const sampleY = sampled[1];
      const sampleZ = sampled[2];
      const sampleLen = Math.hypot(sampleX, sampleY, sampleZ) || 1;
      const nx = sampleX / sampleLen;
      const ny = sampleY / sampleLen;
      const nz = sampleZ / sampleLen;
      let tx = -ny;
      let ty = nx;
      let tz = 0;
      let tangentLen = Math.hypot(tx, ty, tz);
      if (tangentLen < 1e-6) {
        tx = 0;
        ty = -nz;
        tz = ny;
        tangentLen = Math.hypot(tx, ty, tz);
      }
      if (tangentLen > 1e-8) {
        tx /= tangentLen;
        ty /= tangentLen;
        tz /= tangentLen;
      }

      const envelope = Math.sin(Math.PI * phase);
      const flow = Math.sin(flowPhase + phase * 11.8);
      const wobble = Math.cos(wobblePhase - phase * 8.4);
      const radialScale = 1 + flow * (0.004 + brightness * 0.012) * envelope;
      const tangentOffset = wobble * (0.0009 + brightness * 0.003) * envelope;

      const displayRadius = coronalToDisplay(sampleLen, sunRadiusAu) * radialScale;
      array[base] = nx * displayRadius + tx * sunRadiusAu * tangentOffset;
      array[base + 1] = ny * displayRadius + ty * sunRadiusAu * tangentOffset;
      array[base + 2] = nz * displayRadius + tz * sunRadiusAu * tangentOffset;
    }
    positionAttr.needsUpdate = true;
    geometry.setDrawRange(0, pointCount);

    const kind = `${entry?.kind ?? 'loop'}`.toLowerCase();
    // Default (white-light) colors per feature type
    let color = kind === 'cme'
      ? '#ffb67f'
      : kind === 'plume'
        ? '#ffd7a7'
        : '#fff1d2';

    // DEM channel-aware coloring for coronal loops
    const channelKey = `${activeChannel ?? ''}`.toLowerCase();
    let demOpacityMod = 1.0;  // channel-based opacity multiplier
    if (channelKey === 'aia_094') {
      // 094Å (Fe XVIII, 6.3 MK): only flare-heated loops visible
      color = kind === 'cme' ? '#44ff44' : '#22cc22';
      demOpacityMod = kind === 'cme' ? 1.8 : 0.15;  // dim quiet loops, boost CMEs
    } else if (channelKey === 'aia_171') {
      // 171Å (Fe IX, 0.63 MK): quiet coronal loops are brightest
      color = kind === 'cme' ? '#8888ff' : '#aabbff';
      demOpacityMod = kind === 'cme' ? 0.4 : 1.6;  // boost quiet loops
    } else if (channelKey === 'aia_193') {
      // 193Å (Fe XII, 1.6 MK): hot active region loops
      color = kind === 'cme' ? '#cc8844' : '#ddaa55';
      demOpacityMod = 1.3;
    } else if (channelKey === 'aia_211') {
      // 211Å (Fe XIV, 2.0 MK): active region loops
      color = kind === 'cme' ? '#9944cc' : '#bb66dd';
      demOpacityMod = 1.2;
    } else if (channelKey === 'aia_304') {
      // 304Å (He II, 0.05 MK): coronal loops are too hot — dim them
      color = '#992222';
      demOpacityMod = 0.2;
    }

    const loopMaterial = loop.material as LineBasicMaterial | undefined;
    if (loopMaterial?.isLineBasicMaterial) {
      loopMaterial.color.set(color);
      const emission = solarFeatureEntryBrightness(entry, blendAlpha, 'emission');
      // Loops and plumes share a gain. Keep CME traces faint beneath moving fronts.
      const traceGain = kind === 'loop' || kind === 'plume' ? 0.32 : 0.09;
      const brightnessPhase = solarFeaturePhase(entry, 'flicker', timeSec, blendAlpha, startSec);
      const flicker = 0.84 + 0.16 * Math.sin(timeSec * 0.9 + brightnessPhase + featureSeed * TWO_PI * 1.3);
      loopMaterial.opacity = gain * Math.min(0.55, emission * traceGain * flicker * demOpacityMod);
    }
    loop.visible = brightness * gain > 0.003;
  }

  for (let i = loopEntries.length; i < sunCoronalLoopGroup.children.length; i += 1) {
    sunCoronalLoopGroup.children[i].visible = false;
  }
}

type ParkerArm = { id?: unknown; arc?: unknown; wind_speed_kms?: unknown; polarity?: unknown };
interface ParkerBlend {
  from: ParkerArm[] | null;
  to: ParkerArm[];
  startSec: number;
}

const parkerBlends = new WeakMap<Group, ParkerBlend>();

// The arm IDs persist even when a new wind solution changes the spiral by
// several AU. Fade complete inertial arcs without moving or joining vertices.
// During a fade the caller continues to supply the latest admitted solution.
function parkerBlend(group: Group, arms: ParkerArm[], timeSec: number, animate: boolean) {
  let blend = parkerBlends.get(group);
  if (!blend || !animate || !arms.length || !blend.to.length) {
    blend = { from: null, to: arms, startSec: timeSec };
    parkerBlends.set(group, blend);
    return { ...blend, alpha: 1 };
  }
  let alpha = blend.from ? solarBlendProgress(blend.startSec, timeSec, 1.5) : 1;
  if (alpha >= 1) blend.from = null;
  // Once both solutions contribute, finish their handover before starting
  // another. A target that still has zero weight can be replaced immediately.
  if (arms !== blend.to && (!blend.from || alpha === 0)) {
    if (JSON.stringify(arms) !== JSON.stringify(blend.to)) {
      blend.from ??= blend.to;
      blend.startSec = timeSec;
      alpha = 0;
    }
    blend.to = arms;
  }
  return { ...blend, alpha };
}

export function updateSunParkerSpiralFromPhysicsState(
  sunParkerSpiralGroup: Group | null | undefined,
  physicsState: SolarPhysicsStateLike | null | undefined,
  sunRadiusAu: number,
  maxLines = 6,
  maxPoints = 96,
  timeSec = 0,
  camera: Camera | null = null,
  blendSnapshots = false
) {
  if (!sunParkerSpiralGroup) return;
  const sourceLines = Array.isArray(physicsState?.heliosphere?.parker_spiral?.lines)
    ? physicsState.heliosphere.parker_spiral.lines
    : [];
  const cameraDistanceAu = camera?.position
    ? Math.hypot(
      Number(camera.position.x) || 0,
      Number(camera.position.y) || 0,
      Number(camera.position.z) || 0
    )
    : null;
  const cameraFade = cameraDistanceAu !== null && Number.isFinite(cameraDistanceAu)
    ? clampUnit((cameraDistanceAu - 0.5) / 1.5)
    : 1;

  const { from, to, alpha } = parkerBlend(sunParkerSpiralGroup, sourceLines, timeSec, blendSnapshots);
  const limit = Math.max(1, Math.floor(maxLines));
  const oldCount = Math.min(from?.length ?? 0, limit);
  const count = oldCount + Math.min(to.length, limit);
  for (let i = 0; i < count; i += 1) {
    const index = i < oldCount ? i : i - oldCount;
    const entry = i < oldCount ? from?.[index] : to[index];
    const weight = i < oldCount ? 1 - alpha : alpha;
    const line = ensureSunParkerSpiralLine(sunParkerSpiralGroup, i);
    if (!line) continue;

    const arcRaw = Array.isArray(entry?.arc) ? entry.arc : [];
    // Reserve the unclipped arm once. Zoom and scale redraws then change just
    // the draw range, without detaching uploaded buffers from either pool.
    const capacity = Math.max(2, Math.min(arcRaw.length, Math.floor(maxPoints)));
    const geometry = line.geometry;
    let positionAttr = geometry.getAttribute('position');
    if (!positionAttr || positionAttr.count < capacity) {
      if (positionAttr) geometry.dispose();
      positionAttr = new Float32BufferAttribute(new Float32Array(capacity * 3), 3);
      geometry.setAttribute('position', positionAttr);
    }
    let pointCount = 0;
    for (let p = 0; p < arcRaw.length && pointCount < capacity; p += 1) {
      const sample = arcRaw[p];
      if (!Array.isArray(sample) || sample.length !== 3) continue;
      const x = Number(sample[0]);
      const y = Number(sample[1]);
      const z = Number(sample[2]);
      if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) continue;
      // The heliosphere is drawn at true distances so the spiral crosses 1 AU at Earth's orbit;
      // the part that would sit inside the enlarged Sun is clipped (owner decision D3).
      if (Math.hypot(x, y, z) * SOLAR_RADIUS_AU < sunRadiusAu * 1.05) continue;
      positionAttr.setXYZ(pointCount++, x * SOLAR_RADIUS_AU, y * SOLAR_RADIUS_AU, z * SOLAR_RADIUS_AU);
    }
    geometry.setDrawRange(0, pointCount);
    if (pointCount < 2) {
      line.visible = false;
      continue;
    }
    positionAttr.needsUpdate = true;

    const lineMaterial = line.material as LineBasicMaterial | undefined;
    if (lineMaterial?.isLineBasicMaterial) {
      const seed = stableHash01(`${entry?.id ?? `spiral-${index}`}`);
      const windKmsRaw = Number(entry?.wind_speed_kms);
      const windKms = Number.isFinite(windKmsRaw) ? windKmsRaw : 420;
      const windFactor = clampUnit((windKms - 300) / 560);
      const slowWindFactor = 1 - windFactor;
      const polarity = Number(entry?.polarity);
      const flicker = 0.84 + 0.16 * Math.sin(timeSec * (0.38 + seed * 0.22) + seed * TWO_PI);
      if (polarity < 0) {
        lineMaterial.color.setRGB(0.73 + slowWindFactor * 0.09, 0.53 + slowWindFactor * 0.07, 0.40 + slowWindFactor * 0.06);
      } else {
        lineMaterial.color.setRGB(0.40 + slowWindFactor * 0.08, 0.53 + slowWindFactor * 0.07, 0.73 + slowWindFactor * 0.09);
      }
      const sectorOpacity = 0.06 + slowWindFactor * 0.06;
      lineMaterial.opacity = weight * Math.max(0.0, Math.min(0.34, sectorOpacity * flicker * cameraFade));
    }
    line.visible = cameraFade > 0.01 && weight > 0;
  }

  for (let i = count; i < sunParkerSpiralGroup.children.length; i += 1) {
    sunParkerSpiralGroup.children[i].visible = false;
  }
}

// Decorative seconds a 400 km/s particle takes to cross the filled range; faster
// backend wind crosses proportionally sooner.
const SOLAR_WIND_CROSSING_SEC_AT_400_KMS = 14;
// https://ssd.jpl.nasa.gov/astro_par.html
const KMS_TO_AU_PER_DAY = DAY_SECONDS / AU_KM;
const WIND_OUTER_AU = 3; // Same extent as the backend Parker grid.
// Golden-ratio sequence. Changing the active count preserves existing ages.
const GOLDEN_STEP = (Math.sqrt(5) - 1) / 2;
function windPhase(index: number) {
  return ((index + 1) * GOLDEN_STEP) % 1;
}

/** Allocate once. In JD mode only the parcel population selected by the source is drawn. */
export function createSolarWindLayer(count = 8192, streamlines = 48): Points {
  const sizes = new Float32Array(count);
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  // These streamline samples belong only to the legacy five-argument renderer.
  // The app samples its own physical flights from the admitted backend arms.
  const lons = new Float32Array(count);
  const sinLats = new Float32Array(count);
  // Keep CPU flight state at JS precision so a frozen frame reproduces the same XYZ.
  const progress = new Float64Array(count);
  const curvatures = new Float64Array(count).fill(NaN);
  const lineLons = Array.from({ length: streamlines }, (_, i) => stableHash01(`wind-lon-${i}`) * TWO_PI);
  const lineSinLats = Array.from({ length: streamlines }, (_, i) => stableHash01(`wind-lat-${i}`) * 2 - 1);
  for (let i = 0; i < count; i += 1) {
    // Particles share their streamline with a little scatter, so a stream has width.
    const line = i % streamlines;
    lons[i] = lineLons[line] + (stableHash01(`wind-x-${i}`) - 0.5) * 0.03;
    sinLats[i] = Math.max(-1, Math.min(1, lineSinLats[line] + (stableHash01(`wind-y-${i}`) - 0.5) * 0.03));
    progress[i] = windPhase(i);
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(positions, 3));
  geometry.setAttribute('color', new BufferAttribute(colors, 3));
  geometry.setAttribute('windSize', new BufferAttribute(sizes, 1));
  const material = createSolarWindMaterial(createSoftDiscAlphaMap());
  const points = new Points(geometry, material);
  points.userData.bodyId = 'sun-solar-wind';
  points.userData.solarWind = {
    capacity: count, count, positions, colors, sizes, lons, sinLats, progress, curvatures, lastTimeSec: null as number | null
  };
  // Positions span up to 3 AU and move every frame.
  points.frustumCulled = false;
  points.renderOrder = 5;
  points.visible = false;
  return points;
}

interface WindFlight {
  originDay: number;
  launchDay: number;
  durationDays: number;
  sourceAu: number;
  x: number;
  y: number;
  z: number;
  brightness: number;
  fast: number;
}

type WindState = SolarPhysicsStateLike & { solar_radius_au?: unknown };

function windColor(colors: Float32Array, base: number, fade: number, fast: number) {
  // Slow wind is amber and fast wind cyan-blue on the spiral lines' 300–860 km/s scale.
  colors[base] = fade * (1 - 0.5 * fast);
  colors[base + 1] = fade * (0.72 + 0.03 * fast);
  colors[base + 2] = fade * (0.45 + 0.55 * fast);
}

/**
 * Constant-speed radial bulk flow. The rotating launch sites trace a spiral as
 * a population. A parcel keeps its launch vector in SOLAR_EQUATORIAL_J2000.
 * The controller admits the Parker frame before calling this function.
 * Radial approximation in https://ntrs.nasa.gov/citations/19760014023
 */
function updateBallisticWind(
  layer: Points, state: WindState | null | undefined, sunRadiusAu: number, jdTdb: number
): number {
  const wind = layer.userData.solarWind;
  const spiral = state?.heliosphere?.parker_spiral;
  if (!state || !spiral || !Number.isFinite(sunRadiusAu) || sunRadiusAu <= 0) return 0;
  // Defaults mirror _build_parker_spiral for older partial snapshots. Never
  // substitute a display-scaled radius for the physical source surface.
  const { epoch_jd_tdb: epoch = J2000_JD, solar_radius_au: solarRadius = SOLAR_RADIUS_AU } = state;
  const { source_surface_radii: radii = 2.5, omega_sun_rad_day: omega = TWO_PI / 25.38 } = spiral;
  if (!Number.isFinite(jdTdb) || Math.abs(jdTdb) > Number.MAX_SAFE_INTEGER
      || typeof epoch !== 'number' || !Number.isFinite(epoch) || Math.abs(epoch) > Number.MAX_SAFE_INTEGER
      || typeof solarRadius !== 'number' || !Number.isFinite(solarRadius) || solarRadius <= 0
      || typeof radii !== 'number' || !(radii > 1 && radii <= 10)
      || typeof omega !== 'number' || !(omega >= 0 && omega <= TWO_PI)) return 0;
  const sourceAu = radii * solarRadius;
  if (sourceAu >= WIND_OUTER_AU) return 0;
  const source = createSolarWindSource(state, wind.capacity);
  if (!source) return 0;

  const day = jdTdb - J2000_JD;
  const flights: WindFlight[] = wind.flights ??= [];
  flights.length = source.count;
  const maskAu = Math.max(sourceAu, 1.05 * sunRadiusAu);
  for (let i = 0; i < source.count; i++) {
    let flight = flights[i];
    if (!flight || day < flight.launchDay || day >= flight.launchDay + flight.durationDays) {
      const durationDays = (WIND_OUTER_AU - sourceAu) / (source.speedKms(i) * KMS_TO_AU_PER_DAY);
      // Anchor to J2000 for reproducible seeks, jumping whole flights in O(1).
      let originDay = -windPhase(i) * durationDays;
      if (flight) {
        // Apply new conditions at the next boundary, even in reverse. If a
        // seek skipped an entire flight, reconstruct from the current snapshot.
        const boundary = day < flight.launchDay ? flight.launchDay : flight.launchDay + flight.durationDays;
        if (Math.abs(day - boundary) < durationDays) {
          originDay = durationDays === flight.durationDays ? flight.originDay : boundary;
        }
      }
      const launchDay = originDay + Math.floor((day - originDay) / durationDays) * durationDays;
      const parcel = source.sample(i, Math.floor(launchDay));
      const lon = parcel.lon + omega * (launchDay - (epoch - J2000_JD));
      const cosLat = Math.sqrt(Math.max(0, 1 - parcel.sinLat ** 2));
      flight = flights[i] = {
        originDay, launchDay, durationDays, sourceAu,
        x: cosLat * Math.cos(lon), y: cosLat * Math.sin(lon), z: parcel.sinLat,
        brightness: parcel.brightness, fast: clampUnit((parcel.kms - 300) / 560)
      };
      wind.sizes[i] = parcel.size;
    }

    const progress = clampUnit((day - flight.launchDay) / flight.durationDays);
    const rAu = flight.sourceAu + progress * (WIND_OUTER_AU - flight.sourceAu);
    const base = i * 3;
    wind.positions[base] = rAu * flight.x;
    wind.positions[base + 1] = rAu * flight.y;
    wind.positions[base + 2] = rAu * flight.z;
    // Mask the enlarged Sun without rescaling any flight. Fade in over one
    // physical solar radius to keep near-Sun samples legible at realistic scale.
    const fade = clampUnit(Math.min((rAu - maskAu) / solarRadius, (1 - progress) / 0.15));
    windColor(wind.colors, base, fade * flight.brightness, flight.fast);
  }
  for (const name of ['position', 'color', 'windSize']) layer.geometry.getAttribute(name).needsUpdate = true;
  return source.count;
}

/** Invalidate launch conditions without advancing time or touching GPU buffers. */
export function discardSolarWindFlights(layer: Points) {
  const wind = layer.userData.solarWind;
  if (wind) wind.flights = [];
}

/** Supply a simulation JD for radial flow. Omit it for the legacy illustrative Parker curves. */
export function updateSolarWindLayer(
  solarWindLayer: Points | null | undefined,
  physicsState: WindState | null | undefined,
  sunRadiusAu: number,
  timeSec = 0,
  camera: Camera | null = null,
  jdTdb?: number
) {
  const wind = solarWindLayer?.userData?.solarWind;
  if (!solarWindLayer || !wind) return;
  if (jdTdb !== undefined) {
    wind.lastTimeSec = null;
    wind.count = updateBallisticWind(solarWindLayer, physicsState, sunRadiusAu, jdTdb);
    solarWindLayer.visible = wind.count > 0;
    solarWindLayer.geometry.setDrawRange(0, wind.count);
    if (!wind.count) discardSolarWindFlights(solarWindLayer);
    return;
  }
  if (wind.flights) {
    wind.flights = undefined;
    wind.count = wind.capacity;
    wind.sizes.fill(0);
    solarWindLayer.geometry.getAttribute('windSize').needsUpdate = true;
    solarWindLayer.geometry.setDrawRange(0, wind.count);
  }
  const spiral = physicsState?.heliosphere?.parker_spiral;
  const arms: Array<{ lon: number; kms: number }> = [];
  for (const line of Array.isArray(spiral?.lines) ? spiral.lines : []) {
    const start = Array.isArray(line?.arc) ? line.arc[0] : null;
    const x = Number(start?.[0]);
    const y = Number(start?.[1]);
    const kms = Number(line?.wind_speed_kms);
    if (Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(kms) && kms > 0) {
      arms.push({ lon: Math.atan2(y, x), kms });
    }
  }
  solarWindLayer.visible = arms.length > 0;
  if (!arms.length) {
    // Readmission resumes the existing flight without consuming hidden time.
    wind.lastTimeSec = null;
    return;
  }

  const omegaRaw = Number(spiral?.omega_sun_rad_day);
  const omegaRadDay = Number.isFinite(omegaRaw) ? omegaRaw : TWO_PI / 25.38;
  const sourceRaw = Number(spiral?.source_surface_radii);
  const sourceAu = (Number.isFinite(sourceRaw) && sourceRaw > 1 ? sourceRaw : 2.5) * SOLAR_RADIUS_AU;
  // Start outside the displayed (possibly enlarged) Sun, like the spiral lines (D3),
  // and fill about one and a half camera distances, up to the backend's 3 AU extent.
  const innerAu = Math.max(sourceAu, sunRadiusAu * 1.05);
  const cameraDistanceAu = camera?.position
    ? Math.hypot(Number(camera.position.x) || 0, Number(camera.position.y) || 0, Number(camera.position.z) || 0)
    : 1;
  const outerAu = Math.max(innerAu * 2, Math.min(3, cameraDistanceAu * 1.5));
  // Advance by the clock's step, never by absolute time, so a speed change from a
  // backend poll alters the rate without moving any particle.
  const dt = wind.lastTimeSec === null ? 0 : Math.max(0, timeSec - wind.lastTimeSec);
  wind.lastTimeSec = timeSec;
  const armCos = arms.map(arm => Math.cos(arm.lon));
  const armSin = arms.map(arm => Math.sin(arm.lon));

  for (let i = 0; i < wind.count; i += 1) {
    const lon0 = wind.lons[i];
    const cos0 = Math.cos(lon0);
    const sin0 = Math.sin(lon0);
    let arm = arms[0];
    let best = -Infinity;
    for (let a = 0; a < arms.length; a += 1) {
      const alignment = cos0 * armCos[a] + sin0 * armSin[a];
      if (alignment > best) {
        best = alignment;
        arm = arms[a];
      }
    }
    const advancedProgress = wind.progress[i] + (dt * arm.kms) / (400 * SOLAR_WIND_CROSSING_SEC_AT_400_KMS);
    if (Number.isNaN(wind.curvatures[i]) || advancedProgress >= 1) {
      // Adopt the latest Parker curve only at initialization or a new flight.
      wind.curvatures[i] = omegaRadDay / (arm.kms * KMS_TO_AU_PER_DAY);
    }
    const progress = advancedProgress % 1;
    wind.progress[i] = progress;
    const rAu = innerAu + (outerAu - innerAu) * progress;
    const lon = lon0 - wind.curvatures[i] * (rAu - sourceAu);
    const sinLat = wind.sinLats[i];
    const cosLat = Math.sqrt(Math.max(0, 1 - sinLat * sinLat));
    const base = i * 3;
    wind.positions[base] = rAu * cosLat * Math.cos(lon);
    wind.positions[base + 1] = rAu * cosLat * Math.sin(lon);
    wind.positions[base + 2] = rAu * sinLat;
    const fade = Math.max(0, Math.min(1, progress / 0.1, (1 - progress) / 0.3));
    windColor(wind.colors, base, fade, clampUnit((arm.kms - 300) / 560));
  }

  const geometry = solarWindLayer.geometry;
  geometry.getAttribute('position').needsUpdate = true;
  geometry.getAttribute('color').needsUpdate = true;
}

export function updateSunEruptionLayerFromBlendView({
  sunEruptionLayer,
  blendView,
  sunRadiusAu,
  timeSec,
  activity
}: {
  sunEruptionLayer: Points | null | undefined;
  blendView: SolarFeatureBlendView | null | undefined;
  sunRadiusAu: number;
  timeSec: number;
  activity: number;
}) {
  const bursts = sunEruptionLayer?.userData?.sunBursts;
  if (!bursts) return;
  const geometry = sunEruptionLayer.geometry;
  if (!geometry || typeof geometry.getAttribute !== 'function') return;
  const positionAttr = geometry.getAttribute('position');
  if (!positionAttr) return;

  const blendAlpha = clampUnit(finiteOrNull(blendView?.blendAlpha) ?? 1);
  const startSec = (blendView?.nextBlendStartMs ?? 0) / 1000;
  bursts.baseRadius = sunRadiusAu;
  const hasPaths = forEachMarkerSlot(blendView, bursts.burstCount, blendAlpha,
    (i, featureEntry, gain, opacity) => {
      const base = i * 3;
      const color = i * 4;
      const motion = solarFeaturePhase(featureEntry, 'particle', timeSec, blendAlpha, startSec);
      const offset = motion + i * 0.013 + bursts.phases[i] * 0.17;
      const phase = offset - Math.floor(offset);
      const sampled = sampleSolarFeatureEntryPoint(featureEntry, phase, blendAlpha);
      if (!sampled) {
        bursts.positions[base] = bursts.directions[base] * sunRadiusAu * 1.03;
        bursts.positions[base + 1] = bursts.directions[base + 1] * sunRadiusAu * 1.03;
        bursts.positions[base + 2] = bursts.directions[base + 2] * sunRadiusAu * 1.03;
        bursts.colors.fill(0, color, color + 4);
        return;
      }

      const brightness = solarFeatureEntryBrightness(featureEntry, blendAlpha);
      const emission = solarFeatureEntryBrightness(featureEntry, blendAlpha, 'emission');
      const sampledLen = Math.hypot(sampled[0], sampled[1], sampled[2]) || 1;
      // Let streams fade with height, at both ends and during snapshot changes.
      const glow = gain * Math.max(0, Math.sin(Math.PI * phase)) * emission / Math.max(1, sampledLen);
      bursts.colors.fill(glow, color, color + 3);
      bursts.colors[color + 3] = opacity;
      const radialBoost = 1 + brightness * 0.065;
      const displayScale = (coronalToDisplay(sampledLen, sunRadiusAu) / sampledLen) * radialBoost;
      bursts.positions[base] = sampled[0] * displayScale;
      bursts.positions[base + 1] = sampled[1] * displayScale;
      bursts.positions[base + 2] = sampled[2] * displayScale;
    });
  if (!hasPaths) {
    const plumeFactor = 0.45 + activity * 0.95;
    for (let i = 0; i < bursts.burstCount; i += 1) {
      const base = i * 3;
      const wave = Math.sin(timeSec * bursts.speeds[i] + bursts.phases[i]);
      const plume = Math.max(0, wave) * bursts.amplitudes[i] * plumeFactor;
      const swirl = Math.sin(timeSec * bursts.speeds[i] * 0.53 + bursts.phases[i] * 1.7) * bursts.amplitudes[i] * 0.36;
      const radius = bursts.baseRadius * (1.03 + plume);
      const tangentOffset = bursts.baseRadius * swirl;

      bursts.positions[base] = bursts.directions[base] * radius + bursts.tangents[base] * tangentOffset;
      bursts.positions[base + 1] = bursts.directions[base + 1] * radius + bursts.tangents[base + 1] * tangentOffset;
      bursts.positions[base + 2] = bursts.directions[base + 2] * radius + bursts.tangents[base + 2] * tangentOffset;
      // Dark while resting on the surface, so idle particles do not pile up as a ring.
      bursts.colors.fill(Math.max(0, wave), i * 4, i * 4 + 3);
      bursts.colors[i * 4 + 3] = 1;
    }
  }

  positionAttr.needsUpdate = true;
  const colorAttr = geometry.getAttribute('color');
  if (colorAttr) colorAttr.needsUpdate = true;
  geometry.computeBoundingSphere();
  const burstMaterial = sunEruptionLayer.material as PointsMaterial | undefined;
  if (burstMaterial?.isPointsMaterial) {
    burstMaterial.opacity = hasPaths ? 0.12 + 0.12 * activity : 0.055 + 0.04 * activity;
    burstMaterial.size = bursts.baseRadius * (hasPaths ? 0.032 : 0.012);
  }
}

export function setSunObservationTexture({
  sunSurfaceMaterial,
  observationTexture
}: {
  sunSurfaceMaterial: ShaderMaterial | null | undefined;
  observationTexture: Texture | null | undefined;
}) {
  if (!sunSurfaceMaterial?.uniforms?.observationMap) return;
  const baseMap = sunSurfaceMaterial.uniforms.baseMap?.value ?? null;
  sunSurfaceMaterial.uniforms.observationMap.value = observationTexture ?? baseMap;
}

export function updateSunMaterialUniforms({
  sunSurfaceMaterial = undefined as ShaderMaterial | null | undefined,
  sunCoronaMaterial = undefined as ShaderMaterial | null | undefined,
  timeSec = 0,
  activity = 0,
  observationBlend = 0,
  observationEmission = 0.25,
  coronaHue = undefined as number[] | null | undefined,
  sunDisplayRadius = 1.0,
  activeChannel = undefined as string | null | undefined,
  coronalHoleData = undefined as { holes?: Array<{ center_lon_rad?: unknown; center_lat_rad?: unknown; extent_lon_rad?: unknown; extent_lat_rad?: unknown }> | null } | null | undefined
}) {
  const obsBlend = clampUnit(Number(observationBlend) || 0);
  const obsEmission = clampUnit(Number(observationEmission) || 0);
  if (sunSurfaceMaterial?.uniforms) {
    sunSurfaceMaterial.uniforms.time.value = timeSec * SURFACE_TIME_SCALE;
    sunSurfaceMaterial.uniforms.activity.value = activity;
    if (sunSurfaceMaterial.uniforms.observationBlend) {
      sunSurfaceMaterial.uniforms.observationBlend.value = obsBlend;
    }
    if (sunSurfaceMaterial.uniforms.observationEmission) {
      sunSurfaceMaterial.uniforms.observationEmission.value = obsEmission;
    }
  }

  if (sunCoronaMaterial?.uniforms) {
    sunCoronaMaterial.uniforms.time.value = timeSec * 0.54;
    sunCoronaMaterial.uniforms.activity.value = activity;
    if (sunCoronaMaterial.uniforms.coronalHoleActivity) {
      sunCoronaMaterial.uniforms.coronalHoleActivity.value = activity;
    }
    if (sunCoronaMaterial.uniforms.sunRadius) {
      sunCoronaMaterial.uniforms.sunRadius.value = sunDisplayRadius;
    }
    if (sunCoronaMaterial.uniforms.observationBlend) {
      sunCoronaMaterial.uniforms.observationBlend.value = obsBlend;
    }
    if (sunCoronaMaterial.uniforms.observationEmission) {
      sunCoronaMaterial.uniforms.observationEmission.value = obsEmission;
    }
    const coronaColor = sunCoronaMaterial.uniforms.coronaColor?.value;
    if (coronaColor?.isColor) {
      if (coronaHue && Array.isArray(coronaHue) && coronaHue.length === 3) {
        // Apply the channel-specific corona color directly
        coronaColor.setRGB(coronaHue[0], coronaHue[1], coronaHue[2]);
      } else {
        // Default activity-driven orange tint
        coronaColor.setRGB(1.0, 0.66 + activity * 0.14, 0.34 + activity * 0.1);
      }
    }

    // DEM channel mode: map AIA channel key to numeric mode
    if (sunCoronaMaterial.uniforms.channelMode) {
      const channelKey = `${activeChannel ?? ''}`.toLowerCase();
      let mode = 0.0;
      if (channelKey === 'aia_094') mode = 1.0;
      else if (channelKey === 'aia_171') mode = 2.0;
      else if (channelKey === 'aia_193') mode = 3.0;
      else if (channelKey === 'aia_211') mode = 4.0;
      else if (channelKey === 'aia_304') mode = 5.0;
      sunCoronaMaterial.uniforms.channelMode.value = mode;
    }

    // ─── Coronal Hole Uniform Update ────────────────────────────────────────
    if (sunCoronaMaterial.uniforms.coronalHoles && sunCoronaMaterial.uniforms.coronalHoleCount) {
      const holesArray = sunCoronaMaterial.uniforms.coronalHoles.value;
      const holesList = coronalHoleData?.holes;
      if (Array.isArray(holesList) && holesList.length > 0) {
        const count = Math.min(8, holesList.length);
        for (let i = 0; i < count; i++) {
          const h = holesList[i];
          const cLon = Number(h?.center_lon_rad) || 0;
          const cLat = Number(h?.center_lat_rad) || 0;
          const eLon = Number(h?.extent_lon_rad) || 0.1;
          const eLat = Number(h?.extent_lat_rad) || 0.1;
          holesArray[i].set(cLon, cLat, eLon, eLat);
        }
        for (let i = count; i < 8; i++) {
          holesArray[i].set(0, 0, 0, 0);
        }
        sunCoronaMaterial.uniforms.coronalHoleCount.value = count;
      } else {
        // No data — reset to fallback (coronalHoleActivity-driven)
        sunCoronaMaterial.uniforms.coronalHoleCount.value = 0.0;
        for (let i = 0; i < 8; i++) {
          holesArray[i].set(0, 0, 0, 0);
        }
      }
    }
  }
}
