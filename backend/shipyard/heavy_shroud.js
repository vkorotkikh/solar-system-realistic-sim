// Retained collision shields. The stencil is sampled by the outer material
// in the native frame of each moving half. No overlay meshes, openings or
// extra render passes. Joint, rivet and paint detail is illustrative.
function shroudFinishes({ THREE, D, parts, renderer }) {
  const shells = parts.filter(p => /^sg-(crew|freight)-(door-(left|right)|side)-outer$/.test(p.key));
  if (!shells.length) return;

  // One atlas for both berths. The two halves of each 1024 square meet at
  // the centreline. Keep all lettering on its own leaf. The bottom 512 px
  // contain the corresponding markings for both sides of each cylinder.
  const canvas = document.createElement('canvas');
  canvas.width = 2048;
  canvas.height = 1536;
  const g = canvas.getContext('2d');
  const ink = '#142938', teal = '#00776f', amber = '#ef8c24';
  function rect(colour, x, y, w, h) {
    g.fillStyle = colour;
    g.fillRect(x, y, w, h);
  }
  function legend(str, x, y, w, h, colour = ink) {
    g.save();
    g.font = '900 160px Arial,sans-serif';
    const m = g.measureText(str);
    g.translate(x, y);
    g.scale(w / m.width, h / m.actualBoundingBoxAscent);
    g.fillStyle = colour;
    g.fillText(str, 0, m.actualBoundingBoxAscent);
    g.restore();
  }
  function arrow(x, y, dir) {
    g.save();
    g.translate(x, y);
    g.scale(dir, 1);
    g.fillStyle = ink;
    g.fill(new Path2D('M-68 -8H22V-26L78 0L22 26V8H-68Z'));
    g.restore();
  }
  function berth(column, id, role, colour) {
    g.save();
    g.translate(1024 * column, 0);
    // Segmented perimeter keying and paired alignment witnesses.
    g.save();
    g.translate(512, 512);
    for (let i = 0; i < 16; i++) {
      g.beginPath();
      g.arc(0, 0, 448, .009, Math.PI / 8 - .009);
      g.strokeStyle = i % 4 === 3 ? ink : colour;
      g.lineWidth = 21;
      g.stroke();
      rect(ink, 416, -2, 11, 4);
      g.rotate(Math.PI / 8);
    }
    g.restore();
    // Hazard ribbon borders the closing line. The arrows point outwards
    // in the real direction of retraction, including at full travel.
    for (const s of [-1, 1]) {
      g.save();
      g.translate(512, 512);
      g.scale(s, 1);
      rect(ink, 3, -414, 4, 828);
      for (const y of [-384, 204]) {
        g.save();
        g.translate(12, y);
        rect('#ffb540', 0, 0, 15, 180);
        for (let j = 0; j < 6; j++) {
          g.fillStyle = ink;
          g.fill(new Path2D('M0 0L15 15V29L0 14Z'));
          g.translate(0, 30);
        }
        g.restore();
      }
      g.restore();
      arrow(512 + s * 135, 260, s);
      arrow(512 + s * 135, 764, s);
    }
    rect(colour, 127, 357, 307, 20);
    rect(colour, 444, 357, 18, 20);
    legend(id, 123, 416, 346, 136);
    rect(ink, 128, 590, 334, 5);
    legend('BERTH  0' + (column + 1), 130, 618, 194, 27);
    legend('L', 439, 618, 22, 27);
    rect(colour, 562, 357, 18, 20);
    rect(colour, 590, 357, 307, 20);
    legend(role, 560, 435, 338, 100);
    rect(ink, 562, 590, 334, 5);
    legend('R', 562, 618, 22, 27);
    legend('KEEP CLEAR', 666, 618, 229, 27);
    // Separate side roll marks, upright from both principal inspection
    // directions. The central transverse joint falls between the legends.
    rect(colour, 42, 1078, 421, 47);
    rect(colour, 481, 1078, 38, 47);
    rect(colour, 537, 1078, 441, 47);
    legend(id, 37, 1163, 418, 203);
    legend(role, 550, 1192, 433, 144);
    rect(ink, 43, 1412, 936, 8);
    legend('DROVER', 44, 1452, 210, 36);
    legend('BERTH  0' + (column + 1), 726, 1452, 251, 36);
    g.restore();
  }
  berth(0, 'D' + D.detail.seats, 'CREW', teal);
  berth(1, D.detail.payload_kg === 20000 ? 'F20' : 'F01', 'FREIGHT', amber);
  const atlas = new THREE.CanvasTexture(canvas);
  atlas.colorSpace = THREE.SRGBColorSpace;
  atlas.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
  const material = { value: true };
  const varying = 'varying vec3 sgPoint, sgNormal;\n';
  const source = `
    uniform sampler2D sgAtlas;
    uniform bool sgMaterial;
    uniform vec4 sgSpec;  // door, freight, host radius and forward z
    uniform vec3 sgAccent;
    float sgHash(vec2 p) {
      vec3 q = fract(vec3(p.xyx) * 0.1031);
      q += dot(q, q.yzx + 33.33);
      return fract((q.x + q.y) * q.z);
    }
    float sgStroke(float d, float width, float px) {
      float f = max(0.0001, 0.5 * px);
      return (1.0 - smoothstep(width - f, width + f, abs(d))) * min(1.0, width / f);
    }
    void sgPaint(inout vec3 base, inout float metal, inout float rough) {
      vec3 p = sgPoint, n = normalize(sgNormal);
      float px = max(1.e-5, length(fwidth(p)));
      float r = length(p.xy);
      float sector = atan(p.y, p.x + 1.e-7) * (16.0 / 6.2831853);
      float az = abs(fract(sector + 0.5) - 0.5) * 0.3926991 * r;
      vec2 uv, stock;
      float seam, bolt, edge, reveal;
      if (sgSpec.x > 0.5) {
        uv = p.xy / (2.0 * sgSpec.z) + 0.5;
        uv.y = (1.0 + 2.0 * uv.y) / 3.0;
        // The front cassette has three upright webs under each leaf,
        // plus cross ribs at the equator and three metres either side.
        vec3 web = abs(abs(p.x) - vec3(0.36, 2.25, 4.15));
        float upright = min(web.x, min(web.y, web.z));
        float beam = min(abs(p.y), abs(abs(p.y) - 3.0));
        beam = max(beam, max(0.36 - abs(p.x), abs(p.x) - 4.70));
        stock = vec2(step(2.25, abs(p.x)) + step(4.15, abs(p.x)), floor(p.y / 3.0));
        float rim = sgSpec.z - r;
        seam = max(sgStroke(rim - 0.46, 0.007, px), sgStroke(p.x, 0.023, px));
        seam = max(seam, 0.65 * sgStroke(min(upright, beam), 0.012, px));
        bolt = length(vec2(rim - 0.15, (fract(8.0 * sector) - 0.5) * 0.279));
        bolt = min(bolt, length(vec2(upright, mod(p.y, 0.375) - 0.1875)));
        bolt = min(bolt, length(vec2(beam, mod(abs(p.x), 0.375) - 0.1875)));
        edge = 1.0 - smoothstep(0.16, 0.26, rim);
        reveal = step(0.99, n.z);
      } else {
        float z = p.z / sgSpec.w;
        // +X observer sees -Z to the right. Viewed from -X this reverses.
        float side = atan(p.y, abs(p.x)) * sgSpec.z;
        uv = vec2(0.5 - sign(p.x) * (z - 0.5) / 0.82, 0.5 + side / min(4.5, 0.54 * sgSpec.w));
        uv.y = clamp(uv.y, 0.004, 0.996) / 3.0;
        stock = vec2(floor(sector + 0.5), floor(4.0 * z));
        float course = (fract(z * 4.0 + 0.5) - 0.5) * sgSpec.w * 0.25;
        float upright = abs(fract(sector) - 0.5) * 0.3926991 * r;
        seam = max(sgStroke(course, 0.008, px), sgStroke(upright, 0.006, px));
        bolt = length(vec2(abs(course) - 0.062, mod(az + 0.14, 0.28) - 0.14));
        edge = 1.0 - smoothstep(0.09, 0.18, min(z, 1.0 - z) * sgSpec.w);
        reveal = step(0.96 * sgSpec.z, dot(n.xy, p.xy));
        float band = sgStroke((z - 0.087) * sgSpec.w, 0.14, px) + sgStroke((z - 0.93) * sgSpec.w, 0.045, px);
        base = mix(base, sgAccent, band * reveal);
      }
      uv.x = 0.5 * (clamp(uv.x, 0.004, 0.996) + sgSpec.y);
      vec4 paint = texture2D(sgAtlas, uv);
      float tint = sgHash(stock) - 0.5;
      float grain = (sgHash(floor((p.xy + p.z * vec2(0.56, 0.81)) * 155.0)) - 0.5)
                  * (1.0 - smoothstep(0.002, 0.01, px));
      float stud = sgStroke(bolt, 0.019, px);
      float core = sgStroke(bolt, 0.007, px);
      base *= 1.0 + 0.13 * tint + 0.10 * grain;
      base *= 1.0 - 0.54 * seam;
      base = mix(base, vec3(0.12, 0.17, 0.22), edge * 0.91);
      base = mix(base, vec3(0.31, 0.35, 0.38) * (1.0 - core), stud);
      base = mix(base, paint.rgb, paint.a * reveal);
      metal = mix(0.12, 0.73, max(stud, edge));
      rough = 0.48 + 0.09 * tint + 0.10 * grain + 0.14 * seam - 0.14 * stud;
    }
  `;
  // An almost edge-on web or sleeve can win a depth test through the 2 mm
  // bumper when MSAA extrapolates depth over a partially covered pixel.
  // Bias the slope of those surfaces only, leaving clipping and caps untouched.
  const webs = parts.filter(p => /^sg-.*-(ribs|rings|rim|side-outer|side-cloth|side-inner)$/.test(p.key));
  for (const p of webs) {
    p.paint.polygonOffsetFactor = p.key.endsWith('-side-inner') ? 0.35 : 0.75;
    p.paint.polygonOffsetUnits = 1;
  }
  for (const p of shells) {
    const door = p.key.includes('-door-'), freight = p.key.startsWith('sg-freight-');
    const bounds = p.geometry.boundingBox;
    const spec = new THREE.Vector4(+door, +freight, bounds.max.y, bounds.max.z);
    p.paint.customProgramCacheKey = () => 'heavy-shroud';
    p.paint.onBeforeCompile = shader => {
      Object.assign(shader.uniforms, {
        sgMaterial: material, sgAtlas: { value: atlas }, sgSpec: { value: spec },
        sgAccent: { value: new THREE.Color(freight ? amber : teal) },
      });
      shader.vertexShader = varying + shader.vertexShader.replace('#include <project_vertex>',
        '#include <project_vertex>\n  sgPoint = transformed; sgNormal = objectNormal;');
      shader.fragmentShader = varying + source + shader.fragmentShader.replace('#include <normal_fragment_maps>',
        '#include <normal_fragment_maps>\n  if (sgMaterial) sgPaint(diffuseColor.rgb, metalnessFactor, roughnessFactor);');
    };
  }
  let biased = false;
  return state => {
    material.value = state.colour === 'material';
    const bias = material.value && state.cut === 'none';
    if (bias !== biased) {
      for (const p of webs) p.paint.polygonOffset = bias;
      biased = bias;
    }
  };
}
