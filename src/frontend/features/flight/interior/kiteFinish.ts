import {
  Data3DTexture, LinearFilter, LinearMipMapLinearFilter, RedFormat,
  Vector3, type BufferGeometry, type MeshStandardMaterial,
} from 'three';

// Bake a static occupancy field for each assembled cabin, including the actual
// furniture. Mip levels give contact shadows at several scales without having
// to draw the whole ship into a shadow map for each practical light.
function occupancy(geometry: BufferGeometry) {
  geometry.computeBoundingBox();
  const bounds = geometry.boundingBox!.clone().expandByScalar(.6);
  const size = bounds.getSize(new Vector3());
  const [w,h,d] = size.multiplyScalar(13).ceil().toArray();
  const data = new Uint8Array(w * h * d);
  const index = geometry.index!, p = geometry.attributes.position;
  const a = new Vector3(), b = new Vector3(), c = new Vector3();
  const vertex = (out: Vector3, i: number) =>
    out.fromBufferAttribute(p, index.getX(i)).sub(bounds.min).multiplyScalar(13);
  // Triangles are sampled across parallel rows at sub-cell intervals.
  for (let i = 0; i < index.count; i += 3) {
    vertex(a, i);
    vertex(b, i + 1);
    vertex(c, i + 2);
    const rows = Math.max(1, Math.ceil(1.4 * Math.max(a.distanceTo(b), a.distanceTo(c))));
    const span = b.distanceTo(c) * 1.4;
    b.sub(a);
    c.sub(a);
    for (let row = 0; row <= rows; row++) {
      const t = row / rows;
      const cols = Math.max(1, Math.ceil(span * t));
      for (let col = 0; col <= cols; col++) {
        const v = t * col / cols, u = t - v;
        const x = Math.floor(a.x + b.x * u + c.x * v);
        const y = Math.floor(a.y + b.y * u + c.y * v);
        const z = Math.floor(a.z + b.z * u + c.z * v);
        data[(z * h + y) * w + x] = 255;
      }
    }
  }
  const field = new Data3DTexture(data, w, h, d);
  field.format = RedFormat;
  field.magFilter = LinearFilter;
  field.minFilter = LinearMipMapLinearFilter;
  field.generateMipmaps = true;
  field.needsUpdate = true;
  return {field, size, origin: bounds.min};
}

export function cabinFinish(geometry: BufferGeometry, material: MeshStandardMaterial) {
  let volume: ReturnType<typeof occupancy> | undefined;
  material.addEventListener('dispose', () => volume?.field.dispose());
  material.metalness = .31;
  material.roughness = .44;
  material.customProgramCacheKey = () => 'kite-cabin';
  material.onBeforeCompile = shader => {
    const {field, size, origin} = volume ??= occupancy(geometry);
    shader.uniforms.obstruction = { value: field };
    shader.uniforms.fieldSize = { value: size };
    shader.uniforms.fieldOrigin = { value: origin };
    const varyings = 'varying vec3 roomPoint, roomNormal;\n';
    shader.vertexShader = varyings + shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\n roomPoint = position; roomNormal = normal;');
    shader.fragmentShader = varyings + `
      uniform highp sampler3D obstruction;
      uniform vec3 fieldSize, fieldOrigin;
      float steelGrain(vec2 p) {
        vec3 v = fract(vec3(p.xyx) * vec3(.1031, .103, .0973));
        v += dot(v, v.yzx + 33.33);
        return fract((v.x + v.y) * v.z);
      }
    ` + shader.fragmentShader.replace('#include <color_fragment>', `
      #include <color_fragment>
      vec3 wall = normalize(roomNormal);
      vec3 axis = abs(wall);
      vec2 plate = axis.z > max(axis.x,axis.y) ? roomPoint.xy
        : vec2(axis.x > axis.y ? roomPoint.y : roomPoint.x, roomPoint.z);
      float span = length(fwidth(plate));
      float brush = steelGrain(floor(plate * vec2(18.,510.))) - .5;
      float fleck = steelGrain(floor(plate * 360.)) - .5;
      float grain = (.11 * brush + .19 * fleck) * (1. - smoothstep(.002,.009,span));
      diffuseColor.rgb *= 1. + grain;
      // Sample out along the face so a flat bulkhead cannot shade itself.
      vec3 cell = (roomPoint - fieldOrigin) * 13.;
      float occlusion = textureLod(obstruction, (cell + 1.95 * wall) / fieldSize, 1.).r
                + 1.35 * textureLod(obstruction, (cell + 3.7 * wall) / fieldSize, 2.).r
                + 1.75 * textureLod(obstruction, (cell + 7.2 * wall) / fieldSize, 3.).r;
    `).replace('#include <roughnessmap_fragment>', `
      #include <roughnessmap_fragment>
      roughnessFactor = clamp(roughnessFactor + .7 * grain, .27, .72);
    `).replace('#include <opaque_fragment>', `
      outgoingLight *= .21 + .79 * exp(-1.9 * occlusion);
      #include <opaque_fragment>
    `);
  };
}
