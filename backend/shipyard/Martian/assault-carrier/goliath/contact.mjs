import {
  DepthTexture, HalfFloatType, Mesh, OrthographicCamera, PlaneGeometry,
  Scene, ShaderMaterial, WebGLRenderTarget,
} from 'three';

// Screen-space contact shading for the film. Only the suit writes depth.
// Work in view-space metres so the overlap between two plates casts the
// same small shadow in the helmet close-up and in a full-length shot.
export function armorPass(renderer,camera) {
  if (!renderer.extensions.has('EXT_color_buffer_float')) {
    return scene => renderer.render(scene,camera);
  }
  const target = new WebGLRenderTarget(1,1,{
    type:HalfFloatType, samples:4, depthTexture:new DepthTexture(1,1),
  });
  const composite = new Scene();
  const screen = new OrthographicCamera(-1,1,1,-1,0,1);
  const shader = new ShaderMaterial({
    uniforms:{
      frame:{value:target.texture}, zBuffer:{value:target.depthTexture},
      inverse:{value:camera.projectionMatrixInverse}, projection:{value:camera.projectionMatrix},
    },
    vertexShader:`varying vec2 coord;
      void main() { coord=uv; gl_Position=vec4(position.xy,0.,1.); }`,
    fragmentShader:`varying vec2 coord;
      uniform sampler2D frame, zBuffer;
      uniform mat4 inverse, projection;
      vec3 atPixel(vec2 uv, float z) {
        vec4 v = inverse * vec4(2.*uv-1.,2.*z-1.,1.);
        return v.xyz/v.w;
      }
      vec3 sampleAt(vec2 uv) {
        return atPixel(uv,texture2D(zBuffer,uv).r);
      }
      float contact(vec3 normal, vec3 delta) {
        float d = max(length(delta),.0001);
        return max(0.,(dot(normal,delta)-.00055)/d-.06)*(1.-smoothstep(.015,.07,d));
      }
      void main() {
        float depth = texture2D(zBuffer,coord).r;
        vec3 color = texture2D(frame,coord).rgb;
        float noise = fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
        if (depth < 1.) {
          // Keep the normal on this plate at depth breaks. Reuse these
          // four neighbours for close contact within the 16-sample budget.
          vec3 p = atPixel(coord,depth);
          vec2 size = vec2(textureSize(zBuffer,0));
          vec2 pixel = 1./size;
          vec3 right = sampleAt(coord+vec2(pixel.x,0.))-p;
          vec3 left = p-sampleAt(coord-vec2(pixel.x,0.));
          vec3 up = sampleAt(coord+vec2(0.,pixel.y))-p;
          vec3 down = p-sampleAt(coord-vec2(0.,pixel.y));
          vec3 normal = normalize(cross(abs(right.z)<abs(left.z) ? right : left,
                                        abs(up.z)<abs(down.z) ? up : down));
          float shade = .85*(contact(normal,right) + contact(normal,-left)
            + contact(normal,up) + contact(normal,-down));
          // Start between the axial taps and limit angular jitter so
          // moving seams don't sparkle.
          float angle = .785398+.2*noise;
          vec2 dir = vec2(cos(angle),sin(angle));
          vec2 radius = size*vec2(projection[0][0],projection[1][1])*.034/(-p.z);
          for (int i=0; i<12; ++i) {
            float r = (float(i)+2.)/13.;
            // Nearest depth belongs to the pixel centre. A subpixel ray
            // with that depth would falsely occlude a sloping surface.
            vec2 uv = coord + round(radius*dir*r*r)*pixel;
            shade += contact(normal,sampleAt(uv)-p);
            dir = mat2(-.73737,.67549,-.67549,-.73737)*dir;
          }
          color *= 1.-min(.65,shade*.15);
        }
        gl_FragColor = vec4(color,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        gl_FragColor.rgb += (noise-.5)/190.;
      }`,
    depthTest:false,depthWrite:false,
  });
  composite.add(new Mesh(new PlaneGeometry(2,2),shader));
  return scene => {
    target.setSize(renderer.domElement.width,renderer.domElement.height);
    renderer.setRenderTarget(target);
    renderer.render(scene,camera);
    renderer.setRenderTarget(null);
    renderer.render(composite,screen);
  };
}
