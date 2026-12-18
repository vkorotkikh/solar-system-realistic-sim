import { expect, it } from 'vitest';
import { planetFragmentShader, planetVertexShader } from '../../planetShaders';

// EARTH_SHADER_WEBGL_TEST=1 npx vitest run src/frontend/features/earth/sim/glsl/drawnHeight.test.ts
// Use float texels holding normalized source words so the sampling and displacement test
// also runs on Chromium's software WebGL2 without EXT_texture_norm16 or a local data pack.
it.skipIf(import.meta.env.EARTH_SHADER_WEBGL_TEST !== '1')('projects intact ice, dry land, water, and arriving terrain at 1× in AU', async () => {
  const { chromium } = await import('@playwright/test');
  const browser = await chromium.launch({ channel: 'chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  try {
    const page = await browser.newPage();
    const results = await page.evaluate(({ vertex, fragment }) => {
      const gl = document.createElement('canvas').getContext('webgl2');
      if (!gl) throw new Error('WebGL2 unavailable');
      const au = 1 / 149597870.7;
      const programFor = (defines: string) => {
        const program = gl.createProgram()!;
        const attach = (stage: number, source: string) => {
          const shader = gl.createShader(stage)!;
          gl.shaderSource(shader, '#version 300 es\nprecision highp float;\nprecision highp int;\n' + defines + source);
          gl.compileShader(shader);
          if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader)!);
          gl.attachShader(program, shader);
        };
        attach(gl.VERTEX_SHADER, '#define attribute in\n#define varying out\nin vec3 position; uniform mat4 projectionMatrix, modelViewMatrix;\n' + vertex);
        attach(gl.FRAGMENT_SHADER, '#define varying in\n#define texture2D texture\nout vec4 colour;\n#define gl_FragColor colour\n' + fragment);
        gl.transformFeedbackVaryings(program, ['gl_Position'], gl.INTERLEAVED_ATTRIBS);
        gl.linkProgram(program);
        if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program)!);
        // Optional array samplers must have an array-bound unit even when unused.
        gl.useProgram(program);
        for (let i = 0; i < gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS); i++) {
          const info = gl.getActiveUniform(program, i)!;
          if (info.type === gl.SAMPLER_2D_ARRAY) gl.uniform1i(gl.getUniformLocation(program, info.name), 2);
        }
        return program;
      };

      const terrain = '#define TERRAIN_HEIGHTS\n';
      const water = '#define PLANET_EARTH_HEIGHTS\n';
      const coarse = '#define TERRAIN_COARSE\n';
      const globe = programFor('');
      const proxy = programFor(terrain);
      const approximate = programFor(terrain + coarse);
      const reference = programFor(terrain + water);
      const arriving = programFor(terrain + water + coarse);
      const result = gl.createBuffer();
      gl.bindBuffer(gl.TRANSFORM_FEEDBACK_BUFFER, result);
      gl.bufferData(gl.TRANSFORM_FEEDBACK_BUFFER, 16, gl.STREAM_READ);
      gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 0, result);
      gl.enable(gl.RASTERIZER_DISCARD);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(3), gl.STATIC_DRAW);

      // A patch centred on the equator under a camera 50 km above the ellipsoid.
      const height = (p: WebGLProgram, km: number, flag: number, spill = 0, lake = 0, fade = 1, morph = 0) => {
        gl.useProgram(p);
        const u = (name: string) => gl.getUniformLocation(p, name);
        const a = (name: string) => gl.getAttribLocation(p, name);
        const pos = a('position');
        gl.vertexAttribPointer(pos, 3, gl.FLOAT, false, 0, 0);
        gl.enableVertexAttribArray(pos);
        gl.vertexAttrib4f(a('aCentre'), 0, 0, -50 * au, morph);
        gl.vertexAttrib4f(a('aPatch'), 0, 0, 1 / 512, 0);
        gl.uniformMatrix4fv(u('modelViewMatrix'), false, [au,0,0,0, 0,au,0,0, 0,0,au,0, 0,0,0,1]);
        gl.uniformMatrix4fv(u('projectionMatrix'), false, [1,0,0,0, 0,1,0,0, 0,0,0,-1, 0,0,0,0]);
        if (p !== globe) {
          gl.vertexAttrib4f(a('aTileRect'), 1, 1, 0.5, 0.5);
          gl.vertexAttrib4f(a('aTile'), 0, 0, 0, fade);
          gl.uniform1f(u('uUseCoarse'), 1);
          const texel = (unit: number, name: string, array: boolean, r: number, b = 0) => {
            const kind = array ? gl.TEXTURE_2D_ARRAY : gl.TEXTURE_2D;
            gl.activeTexture(gl.TEXTURE0 + unit);
            gl.bindTexture(kind, gl.createTexture());
            gl.texParameteri(kind, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
            gl.texParameteri(kind, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
            const data = new Float32Array([r, 0, b, 1]);
            if (array) gl.texImage3D(kind, 0, gl.RGBA32F, 1, 1, 1, 0, gl.RGBA, gl.FLOAT, data);
            else gl.texImage2D(kind, 0, gl.RGBA32F, 1, 1, 0, gl.RGBA, gl.FLOAT, data);
            gl.uniform1i(u(name), unit);
          };
          const word = (h: number, bit: number) => (2 * Math.round((h + 11) * 32767 / 20) + bit) / 65535;
          texel(0, 'uEarthHeights', false, 0, spill);
          texel(1, 'uInlandWater', false, lake);
          texel(2, 'uHeights', true, word(km, flag));
          texel(3, 'uCoarseHeights', true, word(2, 0));
        }
        gl.beginTransformFeedback(gl.POINTS);
        gl.drawArrays(gl.POINTS, 0, 1);
        gl.endTransformFeedback();
        gl.disableVertexAttribArray(pos);
        const clip = new Float32Array(4);
        gl.getBufferSubData(gl.TRANSFORM_FEEDBACK_BUFFER, 0, clip);
        const error = gl.getError();
        if (error) throw new Error('WebGL error ' + error);
        return 50 - clip[3] / au;
      };
      return [
        height(globe, 0, 0), height(proxy, 4.049, 1), height(reference, 4.049, 1),
        height(reference, -0.42, 1), height(reference, -5, 0, -1), height(reference, 0.7, 1, 0, 1),
        height(approximate, 8, 1, 0, 0, 0.5, 0.5), height(arriving, 8, 1, 0, 0, 0.5, 0.5),
      ];
    }, { vertex: planetVertexShader, fragment: planetFragmentShader });
    // At 25% arrival, a flagged 8 km sample is flat in the proxy and intact under the static map.
    const expected = [0, 0, 4.049, -0.42, 0, 0, 1.5, 3.5];
    results.forEach((height, i) => expect(Math.abs(height - expected[i]), 'case ' + i).toBeLessThan(0.001));
  } finally {
    await browser.close();
  }
}, 30_000);
