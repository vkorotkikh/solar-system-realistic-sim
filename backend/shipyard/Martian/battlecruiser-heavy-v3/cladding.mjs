// Local coordinates keep the metre-scale panel pattern attached to each rotating component.
export function cladding(mat) {
  mat.customProgramCacheKey = () => 'hull-skin';
  mat.onBeforeCompile = shader => {
    shader.vertexShader = 'varying vec3 yardPos, yardN;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\n yardPos = position; yardN = normal;');
    shader.fragmentShader = `
      varying vec3 yardPos, yardN;
      float rand2(vec2 v) {
        vec3 p = fract(v.xyx * vec3(.1031,.11369,.13787));
        p += dot(p, p.yzx + 19.19);
        return fract((p.x + p.y) * p.z);
      }
      float edge(vec2 st, vec2 pitch, float width, vec2 fw) {
        vec2 d = min(fract(st), 1.-fract(st)) * pitch;
        vec2 line = (1. - smoothstep(vec2(0.), fw+width, d)) * min(vec2(1.), width * 2. / fw);
        return max(line.x, line.y);
      }
    ` + shader.fragmentShader.replace('#include <color_fragment>', `
      #include <color_fragment>
      vec3 an = abs(yardN);
      vec2 uv = an.z > max(an.x, an.y) ? yardPos.xy : vec2(an.x > an.y ? yardPos.y : yardPos.x, yardPos.z);
      vec2 fw = max(vec2(.001), fwidth(uv));
      vec2 pitch = vec2(4.8, 7.2);
      vec2 st = uv / pitch;
      st.y += floor(st.x)*.31;
      vec2 id = floor(st);
      float tint = rand2(id);
      float seam = edge(st, pitch, .092, fw);
      float trim = edge(st + .035, pitch, .05, fw);
      vec2 sub = st * vec2(3., 4.);
      float fine = edge(sub, pitch/vec2(3., 4.), .028, fw);
      float grain = rand2(floor(uv*22.));
      float scuff = rand2(floor(uv*vec2(10.,1.6)));
      float panel = .72 + .42*tint + .18*rand2(floor(sub)) + .06*grain + .07*scuff;
      float grooves = step(.86, tint)*edge(st*vec2(11.,1.),pitch/vec2(11.,1.),.07,fw);
      diffuseColor.rgb *= panel * (1. - .68*seam) * (1. - .38*fine) * (1. - .5*grooves);
      diffuseColor.rgb += (.012 + .06*grain)*trim;
      diffuseColor.rgb *= mix(vec3(1.06,.98,.91),vec3(.87,.97,1.08),tint);
    `).replace('#include <roughnessmap_fragment>', `
      #include <roughnessmap_fragment>
      roughnessFactor = clamp(roughnessFactor + .13*(tint-.5) + .2*seam, .22, .85);
    `);
  };
}
