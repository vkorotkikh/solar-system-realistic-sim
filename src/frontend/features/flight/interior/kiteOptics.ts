import {
  LinearMipmapLinearFilter, ShaderMaterial, SRGBColorSpace, WebGLRenderTarget,
  type Camera, type Scene, type WebGLRenderer,
} from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';

// Combine the diffused light from the ceiling strips and instrument panels
// at several widths. The mip chain keeps the cost to one extra screen pass.
export function cabinOptics(renderer: WebGLRenderer) {
  const target = new WebGLRenderTarget(1, 1, {
    samples: 2, colorSpace: SRGBColorSpace,
    minFilter: LinearMipmapLinearFilter, generateMipmaps: true,
  });
  const finish = new ShaderMaterial({
    depthTest: false, depthWrite: false, toneMapped: false,
    uniforms: { image: { value: target.texture } },
    vertexShader: `
      varying vec2 st;
      void main() {
        st = uv;
        gl_Position = vec4(position.xy, 0., 1.);
      }`,
    fragmentShader: `
      uniform sampler2D image;
      varying vec2 st;
      void main() {
        vec4 source = textureLod(image, st, 0.);
        vec3 nearGlow = textureLod(image, st, 2.7).rgb;
        vec3 wideGlow = textureLod(image, st, 4.6).rgb;
        vec3 glare = .36 * max(nearGlow - .16, 0.) + .44 * max(wideGlow - .105, 0.);
        vec3 lit = source.rgb * vec3(.90, 1., 1.10) + glare * vec3(.75, .95, 1.35);
        vec2 offset = st - .5;
        lit *= 1.06 - .58 * dot(offset, offset);
        gl_FragColor = vec4(lit, source.a);
        #include <colorspace_fragment>
      }`,
  });
  const quad = new FullScreenQuad(finish);
  return {
    draw(scene: Scene, camera: Camera) {
      const {width, height} = renderer.domElement;
      target.setSize(width, height);
      renderer.setRenderTarget(target);
      renderer.render(scene, camera);
      renderer.setRenderTarget(null);
      quad.render(renderer);
    },
    dispose() { target.dispose(); finish.dispose(); quad.dispose(); },
  };
}
