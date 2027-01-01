// Visual finishes for Drover Heavy. Surface relief, fibre pitches and optical
// constants are illustrative. Physical joints, apertures and markings belong
// to the individual parts. No new geometry or passes, including on a cut.
function landerFinishes({ THREE, parts }) {
  // Periodic value noise. Build the small, shared maps once, in linear space.
  // Filtering the signed slopes as well as colour avoids foil glitter and
  // textile moiré when a whole vehicle fits in a few dozen pixels.
  const random = new Float32Array(256 * 256);
  let seed = 613;
  for (let i = 0; i < random.length; i++) {
    seed = Math.imul(1664525, seed) + 1013904223 | 0;
    random[i] = seed / 2147483648;
  }
  function noise(u, v, cols, rows = cols) {
    const x = u * cols, y = v * rows;
    const ix = Math.floor(x), iy = Math.floor(y);
    const a = (ix + cols) % cols, b = (a + 1) % cols;
    const c = (iy + rows) % rows, d = (c + 1) % rows;
    const s = x - ix, t = y - iy;
    return (1 - t) * ((1 - s) * random[c * 256 + a] + s * random[c * 256 + b])
              + t  * ((1 - s) * random[d * 256 + a] + s * random[d * 256 + b]);
  }
  const tau = Math.PI * 2, { abs, sin, cos, sqrt } = Math;
  // Each recipe gives the texture repeat in metres followed by a height
  // in mm and two signed offsets controlling reflectance and roughness.
  const recipes = {
    coat: [.72, (u, v, grit) => {
      const flow = noise(u, v, 6), grain = noise(u, v, 38);
      return [.14 * flow + .085 * grain + .034 * grit, .32 * flow + .24 * grain + .44 * grit, grit + .45 * flow];
    }],
    brushed: [.64, (u, v, grit) => {
      const lines = .66 * noise(u, v, 4, 229) + .34 * noise(u, v, 12, 85);
      const mill = noise(u, v, 3, 9);
      return [.16 * lines + .025 * grit, lines + .27 * mill + .13 * grit, .9 * lines + .4 * mill];
    }],
    foil: [2.08, (u, v, grit) => {
      // Unevenly stretched, overlapping folds. Nested ridges leave crisp
      // creases between relatively flat, specular sheets of metallised film.
      const x = u + .022 * noise(u, v, 5), y = v + .019 * noise(v, u, 7);
      const a = abs(noise(x, y, 8, 5)), b = abs(noise(y, x, 10, 24));
      const c = abs(noise(x, y, 42, 31)), d = abs(noise(y, x, 87, 68));
      return [21 * sqrt(a) + 12 * sqrt(b) + 5 * sqrt(c) + 2 * sqrt(d) + .27 * grit,
              .52 * a + .6 * b + .4 * c + .25 * d - .57, .54 - .86 * a - .75 * b + .28 * grit];
    }],
    quilt: [.82, (u, v, grit) => {
      // Compressed stitching on a 145 mm diamond grid, loft about 9 mm.
      const r = noise(u, v, 18);
      const s = abs(sin(2 * tau * (u + v) + .06 * r)), t = abs(sin(2 * tau * (u - v) + .06 * r));
      const seam = Math.max(0, 1 - 7 * Math.min(s, t)), loft = sqrt(s * t);
      return [(9 + 1.25 * r) * loft + .15 * grit, .36 * loft - .13 - .95 * seam + .18 * grit, .6 * seam + .4 * r];
    }],
    cloth: [.088, (u, v, grit) => {
      const x = tau * 11 * u, y = tau * 11 * v;
      const warp = .5 * (1 + cos(x) * cos(y));
      const yarn = warp * cos(2 * x) + (1 - warp) * cos(2 * y);
      return [.17 * yarn + .034 * grit, .76 * yarn + .24 * grit, .44 * sin(x) + .44 * cos(y)];
    }],
    wire: [.16, (u, v, grit) => {
      const a = abs(sin(5 * tau * (u + v))), b = abs(sin(5 * tau * (u - v)));
      const strand = Math.max(0, 1 - 2 * Math.min(a, b));
      return [1.4 * strand, 1.8 * strand - .58 + .1 * grit, .38 - strand];
    }],
    grip: [.192, (u, v, grit) => {
      // Alternating raised lozenges on the medical and freight lift linings.
      const x = 4 * u, y = 4 * v;
      const a = x % 1 - .5, b = y % 1 - .5;
      const dir = (Math.floor(x) + Math.floor(y)) % 2 ? -1 : 1;
      const bar = Math.max(0, Math.min(1, 2 - abs(a + dir * b) * 12 - abs(a - dir * b) * 3.5));
      return [1.35 * bar + .05 * grit, .86 * bar - .15 + .21 * grit, .4 * grit - .62 * bar];
    }],
  };
  const maps = new Map();
  function finishMap(name) {
    if (maps.has(name)) return maps.get(name);
    const [metres, sample] = recipes[name], n = name === 'foil' ? 512 : 256;
    const h = new Float32Array(n * n), data = new Uint8ClampedArray(4 * n * n);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const k = n * j + i;
      const [height, shade, roughness] = sample((i + .5) / n, (j + .5) / n, random[k & 65535]);
      h[k] = height;
      data[4*k + 2] = 127.5 * (1 + shade);
      data[4*k + 3] = 127.5 * (1 + roughness);
    }
    const slope = .001 * n / (2 * metres);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const k = n * j + i;
      data[4*k]     = 127.5 * (1 + slope * (h[j*n + (i+1)%n] - h[j*n + (i+n-1)%n]));
      data[4*k + 1] = 127.5 * (1 + slope * (h[((j+1)%n)*n + i] - h[((j+n-1)%n)*n + i]));
    }
    const map = new THREE.DataTexture(new Uint8Array(data.buffer), n, n);
    map.name = 'Drover · ' + name;
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.generateMipmaps = true;
    map.minFilter = THREE.LinearMipmapLinearFilter;
    map.magFilter = THREE.LinearFilter;
    map.needsUpdate = true;
    maps.set(name, map);
    return map;
  }

  // One shared shader. Work in the part's own metre frame so the finish stays
  // attached through a mission change, including rotation for docking.
  const varying = 'varying vec3 landP, landN;\n';
  const surface = `
    uniform sampler2D landMap;
    uniform mat3 normalMatrix;
    uniform bool landMaterial;
    uniform vec4 landOptics;  // inverse repeat, bump, albedo, roughness gains
    uniform vec4 landBounds;  // half width or radius, lower and upper z, hub radius
    uniform vec3 landStations;  // x positions of forward cargo frames
    uniform int landMode;
    float landBand(float d, float halfWidth, float px) {
      float f = max(px * 0.55, 0.0001);
      return (1.0 - smoothstep(halfWidth - f, halfWidth + f, abs(d))) * min(1.0, halfWidth / f);
    }
    // The flexible entry covers separate at x=0. Show that seam on both
    // halves. The stowed cover wraps the compressed folds with webbing
    // from the central retention ring onto the rim of the pack.
    void landShield(inout vec3 colour, inout vec3 slope) {
      float px = max(length(fwidth(landP)), 0.0001);
      float r = length(landP.xy), a = atan(landP.y, landP.x + 1.e-7) / 6.2831853;
      float line = landBand(landP.x, 0.013, px);
      if (landMode == 4) {
        float z = (landP.z - landBounds.y) / (landBounds.z - landBounds.y);
        float edge = abs(landN.z) > 0.5 ? landBounds.x - r : min(z, 1.0 - z) * (landBounds.z - landBounds.y);
        float hood = 1.0 - smoothstep(0.02, 0.18, edge);
        float fold = sin(37.6991 * z) * (1.0 - abs(landN.z));
        slope.z += 0.23 * fold;
        colour *= 1.0 - 0.14 * hood + 0.22 * fold;
        float spoke = abs(fract(a * 16.0) - 0.5) * 0.3926991 * r;
        float web = min(abs(edge - 0.074), abs(r - landBounds.w));
        web = min(web, max(spoke, landBounds.w - r));
        float tape = landBand(web, 0.048, px);
        float stitch = landBand(web - 0.034, 0.003, px);
        vec3 strap = vec3(0.39, 0.38, 0.32) * (1.0 - 0.65 * stitch);
        colour = mix(colour, strap, 0.8 * tape);
        slope *= 1.0 - 0.78 * tape;
      } else if (landMode == 8) {
        // Bias fabric on the ring stack. Each half has eight radial tapes
        // between its two release edges. The latter retain a stitched hem.
        float band = abs(fract(a * 16.0) - 0.5) * 0.3926991 * r;
        band = min(band, abs(landP.x));
        float strap = landBand(band, 0.066, px);
        float piping = landBand(band - 0.052, 0.004, px);
        colour = mix(colour, vec3(0.015, 0.021, 0.028), 0.78 * strap);
        colour += vec3(0.17, 0.15, 0.13) * piping;
      } else {
        float gore = abs(fract(a * 32.0 + 0.5) - 0.5) * 0.1963495 * r;
        float join = landBand(gore, 0.019, px) * smoothstep(0.7, 1.0, r);
        colour *= 1.0 - 0.54 * join + 0.06 * sin(6.2831853 * 32.0 * a);
      }
      colour *= 1.0 - 0.83 * line;
    }
    // Countersinks follow the removable covers and cargo portal frames.
    // Leave the two moving shutters clear for their physical seals and pins.
    void landPlate(vec3 n, inout vec3 colour, inout float rough) {
      vec2 uv = vec2(dot(landP.xy, vec2(-n.y, n.x)), landP.z - landBounds.y);
      float px = max(length(fwidth(landP)), 0.0001);
      float h = landBounds.z - landBounds.y;
      float side = landBounds.x - abs(uv.x);
      float outer = step(0.0, side) * step(2.4, dot(landP.xy, n.xy));
      if (landMode == 7) {
        vec3 frames = abs(abs(landP.x) - landStations);
        side = min(min(frames.x, frames.y), frames.z);
        outer = step(landBounds.x - 0.001, landP.y * n.y);
      }
      float d = min(side, min(uv.y, h - uv.y));
      float seal = landBand(d, 0.009, px);
      float count = max(round(h / 0.34), 1.0);
      float v = (h - 0.112) / count;
      float head = length(vec2(side - 0.036, mod(uv.y - 0.056 + v * 0.5, v) - v * 0.5));
      float fastener = landBand(head, 0.012, px);
      float socket = landBand(head, 0.004, px);
      float wear = 1.0 - smoothstep(0.009, 0.047, d);
      float batch = 0.05 * sin(dot(n.xy, vec2(35.0, 87.0)));
      colour *= 1.0 + outer * (batch - 0.12 * wear - 0.54 * seal);
      colour = mix(colour, vec3(0.36, 0.40, 0.42) * (1.0 - socket), outer * fastener);
      rough += outer * (0.16 * seal - 0.12 * fastener);
    }
    vec4 sampleLander(vec3 n, out vec3 slope) {
      if (landMode == 1) {
        // Sewn blankets wrap around the landing barrel, z=4.94..5.76 m.
        vec2 r = normalize(landP.xy);
        vec2 uv = vec2(atan(r.y, r.x) * (38.0 / 6.2831853), (landP.z - 4.94) * landOptics.x);
        vec4 m = texture2D(landMap, uv) * 2.0 - 1.0;
        slope = vec3(vec2(-r.y, r.x) * m.x, m.y);
        return m;
      }
      if (landMode == 2) {
        // Native rover wheels rotate about Y. Unroll each woven tyre
        // separately so the braid turns from the tread onto its shoulders.
        vec2 r = landP.xz - vec2(round(landP.x / 1.41) * 1.41, 0.36);
        float side = landP.y - sign(landP.y) * 0.845;
        vec2 uv = vec2(atan(r.x, r.y) * (14.0 / 6.2831853), atan(side, length(r) - 0.255) * 0.75);
        vec4 m = texture2D(landMap, uv) * 2.0 - 1.0;
        vec3 tangent = normalize(vec3(r.y, 0.0, -r.x));
        slope = tangent * m.x + cross(n, tangent) * m.y;
        return m;
      }
      // Triplanar projection also works on dished heads and merged solids.
      // The brush direction stays horizontal on the sides of tanks.
      vec3 w = n*n; w *= w; w *= w; w /= dot(w, vec3(1.0));
      vec3 p = landP * landOptics.x;
      vec4 a = w.x * (texture2D(landMap, p.yz) * 2.0 - 1.0);
      vec4 b = w.y * (texture2D(landMap, p.xz) * 2.0 - 1.0);
      vec4 c = w.z * (texture2D(landMap, p.xy) * 2.0 - 1.0);
      slope = vec3(b.x + c.x, a.x + c.y, a.y + b.y);
      return a + b + c;
    }
  `;
  const shade = `
    if (!landMaterial) {
      // Restore the viewer's unmodified standard surface for evidence.
      metalnessFactor = 0.25;
      roughnessFactor = 0.62;
    } else if (landMode == 3) {
      totalEmissiveRadiance += diffuseColor.rgb * 0.9;
    } else {
      vec3 n = normalize(landN), slope;
      vec4 m = sampleLander(n, slope);
      diffuseColor.rgb *= 1.0 + m.b * landOptics.z;
      roughnessFactor = clamp(roughnessFactor + m.a * landOptics.w, 0.06, 1.0);
      if (landMode == 4 || landMode == 5 || landMode == 8) landShield(diffuseColor.rgb, slope);
      if (landMode == 6 || landMode == 7) landPlate(n, diffuseColor.rgb, roughnessFactor);
      vec3 tangentSlope = slope - n * dot(n, slope);
      normal = normalize(normal - faceDirection * normalMatrix * tangentSlope * landOptics.y);
    }
  `;

  // Map, metalness, roughness, bump, albedo variation, roughness variation,
  // projection mode. Keep the manifest colour, including safety trim.
  const finishes = {
    paint:   ['coat',    .08, .43,  .75, .10, .07],
    enamel:  ['coat',    .06, .33,  .55, .08, .06],
    ceramic: ['coat',    .02, .77, 2.40, .32, .14],
    carbon:  ['cloth',   .18, .50,  .38, .18, .14],
    textile: ['cloth',   .01, .84,  .84, .23, .10],
    metal:   ['brushed', .82, .34, 1.10, .15, .17],
    anodic:  ['brushed', .54, .43,  .95, .12, .14],
    foil:    ['foil',    .77, .30, 1.00, .33, .17],
    quilt:   ['quilt',   .02, .76, 1.00, .49, .12, 1],
    tire:    ['wire',    .61, .52,  .76, .69, .23, 2],
    grip:    ['grip',    .12, .66, 1.00, .44, .16],
    glass:   ['coat',    .36, .12,  .12, .03, .02],
    mirror:  ['coat',    .61, .24,  .30, .04, .05],
    lamp:    ['coat',    .01, .22,    0,   0,   0, 3],
    pack:    ['quilt',   .08, .69, 1.10, .52, .13, 4],
    shield:  ['quilt',   .03, .81,  .86, .34, .12, 5],
    plate:   ['coat',    .09, .44, 1.00, .13, .08, 6],
    walls:   ['coat',    .09, .44, 1.00, .13, .08, 7],
    torus:   ['cloth',   .05, .71,  .95, .35, .13, 8],
  };
  const halfWidths = { 'cr-af-skirts': .239, 'cr-af-cabin-jackets': .501 };
  // Each portal frame is a closed eight-corner box. The first two corners
  // straddle its station. Reflect the positive centres onto the aft bays.
  const ribs = parts.find(p => p.key === 'fr-ribs')?.position;
  const stations = [];
  for (let i = 0; i < (ribs?.length ?? 0); i += 24) {
    const x = (ribs[i] + ribs[i + 3]) * .5;
    if (x > 0) stations.push(x);
  }
  const portal = { value: new THREE.Vector3(...stations) };
  function finishFor(p, key) {
    const mat = p.material.split('-').pop();
    if (key in halfWidths) return 'plate';
    if (key === 'fr-walls' && stations.length === 3) return 'walls';
    if (['cr-pack-east', 'cr-pack-west', 'fr-pack'].includes(key)) return 'pack';
    if (['cr-web-east', 'cr-web-west', 'fr-membrane'].includes(key)) return 'shield';
    if (['cr-toroids-east', 'cr-toroids-west', 'fr-tori'].includes(key)) return 'torus';
    if (['cr-lift-deck', 'cr-bridge', 'fr-aisle', 'fr-lift-floor', 'fr-toe'].includes(key)) return 'grip';
    if (['cr-privacy', 'cr-retention', 'cr-litter'].includes(key)) return 'textile';
    if (key === 'cr-bridge-lights') return 'lamp';
    if (['ch4', 'o2', 'n2', 'fluid', 'fuel'].includes(mat)) return null;
    if (['kapton', 'blanket', 'foil'].includes(mat)) return 'foil';
    if (['alloy', 'metal', 'steel', 'rope', 'hot', 'line'].includes(mat)) return 'metal';
    if (['cask', 'track', 'spar', 'black'].includes(mat)) return 'anodic';
    if (['suit', 'seat', 'harness', 'stock', 'tps', 'bellows'].includes(mat)) return 'textile';
    if (['glass', 'visor', 'display'].includes(mat)) return 'glass';
    if (['lamp', 'screen'].includes(mat)) return 'lamp';
    if (['teal', 'amber', 'green', 'paint', 'crate'].includes(mat)) return 'enamel';
    if (['tile', 'liner', 'pad', 'flex'].includes(mat)) return 'ceramic';
    if (['carbon', 'belt'].includes(mat)) return 'carbon';
    if (mat === 'radiator') return 'mirror';
    if (mat === 'quilt' || mat === 'tire') return mat;
    return 'paint';
  }
  const material = { value: true };
  for (const p of parts) {
    if (!/^(cr|fr)-/.test(p.key)) continue;
    const key = p.key.split('--')[0], finish = finishFor(p, key);
    if (!finish) continue;
    const [name, metalness, roughness, bump, albedo, rough, mode = 0] = finishes[finish];
    const { min, max } = p.geometry.boundingBox;
    const radius = finish === 'walls' ? max.y : halfWidths[key] ?? max.x;
    const uniforms = {
      landMap: { value: finishMap(name) },
      landJacket: { value: key === 'fr-quilt' || key.endsWith('-mli') },
      landOptics: { value: new THREE.Vector4(1 / recipes[name][0], bump, albedo, rough) },
      landBounds: { value: new THREE.Vector4(radius, min.z, max.z, key === 'fr-pack' ? .54 : .815) },
      landStations: portal,
      landMode: { value: mode },
      landMaterial: material,
    };
    const paint = p.paint;
    paint.metalness = metalness;
    paint.roughness = roughness;
    paint.customProgramCacheKey = () => 'lander-finish';
    paint.onBeforeCompile = shader => {
      Object.assign(shader.uniforms, uniforms);
      shader.vertexShader = varying + 'uniform bool landJacket;\n' + shader.vertexShader.replace('#include <project_vertex>', `
        #include <project_vertex>
        landP = transformed;
        landN = objectNormal;
        // World Z is minus the tank's transverse station. It is invariant
        // through release, landing and return, and dephases adjacent folds.
        if (landJacket) landP += vec3(0.31, 0.19, 0.25) * modelMatrix[3].z;
      `);
      shader.fragmentShader = varying + surface + shader.fragmentShader.replace('#include <normal_fragment_maps>',
        '#include <normal_fragment_maps>\n' + shade);
    };
  }
  return state => { material.value = state.colour === 'material'; };
}
