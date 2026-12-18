import { atmosphereGLSL } from './atmosphereShaders';

const nightGLSL = /* glsl */`
    // NASA Black Marble 2016. Illustrative warm emission beneath the clouds,
    // full below -6 degrees solar elevation and zero from sunrise onward.
    if (uNightReady > 0.5) {
        float nightShare = 1.0 - smoothstep(-0.104528463, 0.0, dot(up, lightDir));
        finalColor += vec3(1.0, 0.82, 0.55) * (0.8 * nightShare * texture2D(uNightMap, mapCoord).r);
    }
`;

const aerialPerspectiveGLSL = /* glsl */`
    if (uAtmosphereReady > 0.5) {
        AtmosphereTransport air = atmosphereSegment(uCameraPositionLocal, vPosition, lightDir);
        finalColor = atmosphereLinearToSrgb(atmosphereSrgbToLinear(finalColor) * air.transmittance + air.radiance);
    }
`;

/** Keep unused samplers and scattering loops out of the fallback programs. */
export function lightEarthSurface(source: string, air: boolean, night: boolean) {
  if (!air && !night) return source;
  const rim = '// EARTH_RIM', output = '// EARTH_OUTPUT';
  if (!source.includes(rim) || source.indexOf(output) <= source.indexOf(rim)) {
    throw new Error('Missing Earth lighting shader hooks');
  }
  const declarations = (night ? 'uniform sampler2D uNightMap;\nuniform float uNightReady;\n' : '')
    + (air ? atmosphereGLSL : '');
  return declarations + source
    .replace(rim, air ? 'if (uAtmosphereReady < 0.5) {' : '')
    .replace(output, (air ? '}\n' : '') + (night ? nightGLSL : '') + (air ? aerialPerspectiveGLSL : ''));
}
