import { AdditiveBlending, PointsMaterial, type DataTexture } from 'three';

/**
 * A glyph represents a parcel, not a resolved solar image. A transverse flow
 * has a short soft tail. Fade flow that would appear stationary along the sightline.
 * Keep the built-in point shader's log-depth, colour and clipping chunks.
 */
export function createSolarWindMaterial(alphaMap: DataTexture): PointsMaterial {
  const material = new PointsMaterial({
    alphaMap, vertexColors: true, size: 2.5, sizeAttenuation: false,
    transparent: true, opacity: 0.55, blending: AdditiveBlending, depthWrite: false
  });
  material.customProgramCacheKey = () => 'solar-wind-parcels-v2';
  material.onBeforeCompile = shader => {
    const varyings = 'varying vec2 vWindAxis;\nvarying float vWindSide;\nvarying float vWindVisibility;\n';
    shader.vertexShader = varyings + 'attribute float windSize;\n' + shader.vertexShader.replace(
      'gl_PointSize = size;', `
      // The built-in size uniform already includes the device pixel ratio.
      gl_PointSize = size * (windSize > 0.0 ? windSize / 2.5 : 1.0);
      vec3 radial = mat3(modelViewMatrix) * position;
      float rangeAu = max(length(mvPosition.xyz), 1e-12);
      vec3 sight = mvPosition.xyz / rangeAu;
      vec3 velocity = radial / max(length(radial), 1e-12);
      vWindSide = windSize > 0.0 ? length(cross(velocity, sight)) : 0.0;
      // Apparent radians per AU of radial travel. A nearby parcel can still
      // sweep across the screen at a shallow angle. Limit the range weight to
      // the 3 AU wind domain so a distant overview retains its tracers.
      float angularTravel = vWindSide / min(rangeAu, 3.0);
      vWindVisibility = windSize > 0.0 ? smoothstep(0.020, 0.075, angularTravel) : 1.0;
      // Direction of d(x/-z, y/-z) for motion along the solar radius.
      vec2 axis = velocity.xy * (-sight.z) + sight.xy * velocity.z;
      vWindAxis = length(axis) > 1e-6 ? normalize(axis) : vec2(1., 0.);
    `);
    shader.fragmentShader = varyings + shader.fragmentShader.replace(
      '#include <map_particle_fragment>', `
      #include <map_particle_fragment>
      vec2 p = (gl_PointCoord - 0.5) * vec2(2., -2.);
      float along = dot(p, vWindAxis);
      float across = dot(p, vec2(-vWindAxis.y, vWindAxis.x));
      float squeeze = 1.0 + 2.0 * vWindSide;
      float head = 0.18 * vWindSide;
      float trail = 1.0 - smoothstep(-1., 0., along);
      float shape = exp(-1.4 * (across * across * (squeeze * squeeze - 1.0)
                    + vWindSide * (along - head) * (along - head) * (1.0 - trail)));
      diffuseColor.a *= shape * vWindVisibility;
    `);
  };
  return material;
}
