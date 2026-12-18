/// <reference types="node" />
// From a staged installation: set TERRAIN_DIR, TILE_TEST_DIR=$TERRAIN_DIR/tiles and
// EARTH_COAST_GPU_TEST=1. Run this file with flock /tmp/earth-gpu.lock npx vitest run ...
import { closeSync, openSync, readFileSync, readSync } from 'node:fs';
import { join } from 'node:path';
import { DataUtils } from 'three';
import { expect, it } from 'vitest';
import { planetFragmentShader, planetVertexShader } from '../planetShaders';
import { cellSteradians, directionToFace, latLon } from '../sim/cubeFaces';
import { blendSurface, decodeSurface } from '../terrain/surfaceSampling';
import { sampleTileCoast } from './coast';
import { readLocalTile } from './localTile.testSupport';
import type { TileKey } from './reader';

interface Point { u: number; v: number; lod?: number; fade?: number }
interface Location extends Point { key: TileKey }
const SIDE = 256 * 512;
function location(lat: number, lon: number): Location {
  const a = lat * Math.PI / 180, b = lon * Math.PI / 180;
  const { face, s, t } = directionToFace([Math.cos(a) * Math.sin(b), Math.sin(a), Math.cos(a) * Math.cos(b)]);
  const i = (s + 0.5) * 512, j = (t + 0.5) * 512;
  const x = Math.floor(i), y = Math.floor(j);
  return { key: { face, x, y, level: 9 }, u: ((i - x) * 256 + 4) / 264, v: ((j - y) * 256 + 4) / 264 };
}

// T20 named_places searches every interior sample of every possible candidate.
// Two level-5 bundles enclose 27..28 N, 86..87 E on the +X face.
async function highestEverestSample(): Promise<Location> {
  const tiles = [14, 15].flatMap(x => {
    const name = 'L5-2-' + x + '-24.index.json';
    return JSON.parse(readFileSync(join(process.env.TILE_TEST_DIR!, name), 'utf8')).tiles as number[][];
  });
  let best: Location | undefined, metres = -Infinity;
  for (const row of tiles) {
    if (row[0] !== 9 || row[7] < 8000) continue;
    const key: TileKey = { face: 2, x: row[1], y: row[2], level: 9 };
    const { heights } = await readLocalTile(key);
    for (let j = 0; j < 256; j++) for (let i = 0; i < 256; i++) {
      const h = 1000 * decodeSurface(heights[0][(j + 4) * 264 + i + 4])[0];
      if (h <= metres) continue;
      const [lat, lon] = latLon(2, 256 * key.x + i, 256 * key.y + j, SIDE);
      if (lat >= 27 && lat < 28 && lon >= 86 && lon < 87) {
        metres = h;
        best = { key, u: (4.5 + i) / 264, v: (4.5 + j) / 264 };
      }
    }
  }
  expect(Math.round(metres)).toBe(8719);
  return best!;
}

/** The real static spill map, sampled with bilinear filtering, repeat S and clamp T.
 * Read only rows needed for the two coastal windows. */
function referenceGrid() {
  const fd = openSync(join(process.env.TERRAIN_DIR!, 'static/heights.f16'), 'r');
  const rows = new Map<number, Buffer>();
  const texel = (x: number, y: number) => {
    y = Math.max(0, Math.min(4095, y));
    if (!rows.has(y)) {
      const row = Buffer.alloc(8192 * 8);
      if (readSync(fd, row, 0, row.length, y * row.length) !== row.length) throw new Error('Short height grid');
      rows.set(y, row);
    }
    return DataUtils.fromHalfFloat(rows.get(y)!.readUInt16LE((x & 8191) * 8 + 4));
  };
  return {
    close: () => closeSync(fd),
    sea(lat: number, lon: number) {
      const x = (lon / 360 + 0.5) * 8192 - 0.5, y = (0.5 - lat / 180) * 4096 - 0.5;
      const i = Math.floor(x), j = Math.floor(y);
      const row = (q: number) => texel(i, q) * (1 - (x - i)) + texel(i + 1, q) * (x - i);
      return row(j) * (1 - (y - j)) + row(j + 1) * (y - j) < 0;
    },
  };
}

type Pair = { heights: string[]; flags: string[] };
type Probe = { vertex: string; fragment: string; fine: Pair; parent?: Pair; points: number[] };

// Instrument only the projection and output. Run the actual material's vertex displacement,
// fragment height and glint at identical sub-texel coordinates. At normal incidence
// over black albedo the red channel is water * 0.02 * (160 + 8) / 8.
function readBack({ vertex, fragment, fine, parent, points }: Probe) {
  const canvas = document.createElement('canvas'), count = points.length / 6;
  canvas.width = count; canvas.height = 1;
  const gl = canvas.getContext('webgl2')!;
  const renderer = String(gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info')!.UNMASKED_RENDERER_WEBGL));
  const r16 = gl.getExtension('EXT_texture_norm16')?.R16_EXT;
  if (/swiftshader|llvmpipe|software/i.test(renderer) || !r16 || !gl.getExtension('EXT_color_buffer_float')) {
    throw new Error('Hardware R16 and float readback required, got ' + renderer);
  }
  const program = gl.createProgram()!;
  const stage = (type: number, source: string) => {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, '#version 300 es\nprecision highp float; precision highp int;\n' +
      '#define TERRAIN_HEIGHTS\n#define TERRAIN_COARSE\n#define PLANET_EARTH_HEIGHTS\n' + source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader)!);
    gl.attachShader(program, shader);
  };
  stage(gl.VERTEX_SHADER, '#define attribute in\n#define varying out\nin vec3 position; uniform mat4 projectionMatrix, modelViewMatrix; out float elevation;\n' +
    vertex.replace('vSpherePosition = n;', 'vSpherePosition = n; elevation = h; gl_PointSize = 1.; gl_Position = vec4((float(gl_VertexID)+0.5)*2./' + count + '.-1.,0.,0.,1.);'));
  stage(gl.FRAGMENT_SHADER, '#define varying in\n#define texture2D texture\nin float elevation; out vec4 result;\n#define gl_FragColor result\n' +
    fragment.replace('vec4(finalColor, 1.0)', 'vec4(elevation, coast.x, finalColor.r / 0.42, coast.z)'));
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program)!);
  gl.useProgram(program);
  const uniform = (name: string) => gl.getUniformLocation(program, name);
  const records: number[] = [];
  for (let i = 0; i < points.length; i += 6) {
    records.push(1, 1, points[i], points[i + 1], 0, points[i + 2], 0, points[i + 3], 0.5, points[i + 4], points[i + 5], 0);
  }
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, Float32Array.from(records), gl.STATIC_DRAW);
  for (const [i, name] of ['aTileRect', 'aTile', 'aAncestor'].entries()) {
    const attribute = gl.getAttribLocation(program, name);
    gl.enableVertexAttribArray(attribute);
    gl.vertexAttribPointer(attribute, 4, gl.FLOAT, false, 48, i * 16);
  }
  gl.uniform3f(uniform('uLightDirection'), 0, 0, 1);
  gl.uniform3f(uniform('uCameraPositionLocal'), 0, 0, 6500);
  gl.vertexAttrib4f(gl.getAttribLocation(program, 'aCentre'), 0, 0, 0, 0);
  gl.vertexAttrib4f(gl.getAttribLocation(program, 'aPatch'), 0, 0, 1 / 2048, 0);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  // Force the GEBCO endpoint to static ocean for the arrival tests.
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, 1, 1, 0, gl.RGBA, gl.FLOAT, Float32Array.of(0, 0, -1, 0));
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  const { heights, flags } = parent ?? fine;
  const samplers = ['uHeights', 'uTileFlags', 'uCoarseHeights', 'uCoarseFlags'];
  for (const [i, mips] of [fine.heights, fine.flags, heights, flags].entries()) {
    const bytesPerPixel = i % 2 ? 1 : 2;
    gl.activeTexture(gl.TEXTURE1 + i);
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, gl.createTexture());
    gl.texStorage3D(gl.TEXTURE_2D_ARRAY, mips.length, bytesPerPixel === 1 ? gl.R8 : r16, 264, 264, 1);
    mips.forEach((data, k) => {
      const bytes = Uint8Array.from(atob(data), c => c.charCodeAt(0));
      gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, k, 0, 0, 0, 264 >> k, 264 >> k, 1, gl.RED,
        bytesPerPixel === 1 ? gl.UNSIGNED_BYTE : gl.UNSIGNED_SHORT, bytesPerPixel === 1 ? bytes : new Uint16Array(bytes.buffer));
    });
    gl.uniform1i(uniform(samplers[i]), i + 1);
  }
  gl.uniform2f(uniform('uSeaLevels'), 0, 3);
  gl.uniform2f(uniform('uCoarseLevels'), 0, 3);
  gl.uniform1f(uniform('uHasCoarseFlags'), parent ? 1 : 0);
  gl.uniform1f(uniform('uHasTileFlags'), 1);
  gl.uniform1f(uniform('uUseCoarse'), 1);
  gl.bindFramebuffer(gl.FRAMEBUFFER, gl.createFramebuffer());
  gl.bindRenderbuffer(gl.RENDERBUFFER, gl.createRenderbuffer());
  gl.renderbufferStorage(gl.RENDERBUFFER, gl.RGBA32F, count, 1);
  gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, gl.getParameter(gl.RENDERBUFFER_BINDING));
  gl.drawArrays(gl.POINTS, 0, count);
  const data = new Float32Array(count * 4);
  gl.readPixels(0, 0, count, 1, gl.RGBA, gl.FLOAT, data);
  if (gl.getError()) throw new Error('GL error reading terrain');
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return { renderer, samples: Array.from(data) };
}

it.skipIf(process.env.EARTH_COAST_GPU_TEST !== '1')('replays T20 named places and T22 ocean and inland water on WebGL2', async () => {
  if (!process.env.TERRAIN_DIR || !process.env.TILE_TEST_DIR) throw new Error('Set TERRAIN_DIR and TILE_TEST_DIR');
  const { chromium } = await import('@playwright/test');
  const env: NodeJS.ProcessEnv = { ...process.env, GALLIUM_DRIVER: 'd3d12' };
  delete env.DISPLAY; delete env.WAYLAND_DISPLAY;
  const browser = await chromium.launch({ channel: 'chromium', env,
    args: ['--ignore-gpu-blocklist', '--use-gl=angle', '--use-angle=gl-egl'] });
  const encode = (a: Uint16Array | Uint8Array) => Buffer.from(a.buffer, a.byteOffset, a.byteLength).toString('base64');
  let reference: ReturnType<typeof referenceGrid> | undefined;
  try {
    reference = referenceGrid();
    const page = await browser.newPage();
    let maxErrorM = 0, renderer = '', checked = 0;
    const probe = async (key: TileKey, points: Point[], fadeFromTile = false) => {
      const tile = await readLocalTile(key);
      const parent = fadeFromTile ? await readLocalTile({ face: key.face, level: 8, x: key.x >> 1, y: key.y >> 1 }) : undefined;
      const coarse = (u: number, index: number) => ((u * 264 - 4) / 2 + 128 * (index & 1) + 4) / 264;
      const got = await page.evaluate(readBack, {
        vertex: planetVertexShader, fragment: planetFragmentShader,
        fine: { heights: tile.heights.map(encode), flags: tile.flags.map(encode) },
        parent: parent && { heights: parent.heights.map(encode), flags: parent.flags.map(encode) },
        points: points.flatMap(({ u, v, lod = 0, fade = 1 }) => [u, v, lod, fade, coarse(u, key.x), coarse(v, key.y)]),
      });
      renderer = got.renderer;
      checked += points.length;
      return points.map(({ u, v, lod, fade = 1 }, i) => {
        const ancestor = parent ? sampleTileCoast(parent, coarse(u, key.x), coarse(v, key.y), (lod ?? 0) - 1) : [0, 1, 1] as const;
        const [km, wet, ocean] = blendSurface(ancestor, sampleTileCoast(tile, u, v, lod), fade);
        const [h, fragment, water, sea] = got.samples.slice(i * 4, i * 4 + 4);
        maxErrorM = Math.max(maxErrorM, Math.abs(km - h) * 1000, Math.abs(km - fragment) * 1000);
        if (!(Math.abs(water - wet) < 0.0001 && Math.abs(ocean - sea) < 0.0001)) {
          throw new Error('Wet/ocean coverage mismatch at ' + [key.face, key.x, key.y, u, v, lod, fade, wet, ocean, water, sea]);
        }
        return { metres: h * 1000, wet: water >= 0.5, sea: sea >= 0.5 };
      });
    };

    for (const [name, lat, lon, wet, sea, min, max] of [
      ['Sognefjord', 61.13, 6.50, true, true, 0, 0],
      ['Messina', 38.22, 15.6, true, true, 0, 0],
      ['Teide', 28.272, -16.642, false, false, 3500, 3800],
      ['Dead Sea shore', 31.46, 35.38, false, false, -400, -10],
      ['Dead Sea', 31.5, 35.5, true, false, -450, -400],
      ['Lake Geneva', 46.45, 6.52, true, false, 345, 395],
      ['Dome A', -80.4, 77.4, false, false, 4000, 4150],
      ['Fiji west', -16.8, -180, false, false, 0, 160],
      ['Fiji east', -16.8, 180, false, false, 0, 160],
    ] as const) {
      const p = location(lat, lon);
      const [got] = await probe(p.key, [p]);
      expect(got, name).toMatchObject({ wet, sea });
      expect(got.metres, name).toBeGreaterThanOrEqual(min);
      expect(got.metres, name).toBeLessThanOrEqual(max);
    }

    const disagreement = [];
    for (const p of [location(61.13, 6.5), location(38.22, 15.60)]) {
      const points = Array.from({ length: 5000 }, (_, i) => {
        const index = i * 7919 % 65536;
        return { u: (4.5 + index % 256) / 264, v: (4.5 + (index >> 8)) / 264 };
      });
      const samples = await probe(p.key, points);
      let area = 0, changed = 0;
      const { face, x, y } = p.key;
      for (const [k, { u, v }] of points.entries()) {
        const i = x * 256 + Math.round(264 * u - 4.5), j = y * 256 + Math.round(264 * v - 4.5);
        const weight = cellSteradians(face, i, j, SIDE);
        area += weight;
        if (samples[k].sea !== reference.sea(...latLon(face, i, j, SIDE))) changed += weight;
      }
      disagreement.push({ face, x, y, share: changed / area });
      expect(changed).toBeGreaterThan(0);
      // Arrivals from static ocean and the decoded level-8 ancestor, including mixed mips.
      const fade = points.slice(0, 100).map((a, k) => ({ ...a, lod: k / 40, fade: k / 100 }));
      await probe(p.key, fade);
      await probe(p.key, fade, true);
    }

    // The original northbound 0.0001 degree transect, keeping river/rim order.
    const line: number[] = [];
    for (let i = 0; i <= 3000;) {
      const first = location(36 + i / 10000, -112.1), points = [first];
      while (++i <= 3000) {
        const next = location(36 + i / 10000, -112.1);
        if (next.key.x !== first.key.x || next.key.y !== first.key.y) break;
        points.push(next);
      }
      line.push(...(await probe(first.key, points)).map(p => p.metres));
    }
    expect(line).toHaveLength(3001);
    const river = Math.min(...line), rim = Math.max(...line.slice(0, line.indexOf(river) + 1));
    const peak = await highestEverestSample(), [{ metres: everest }] = await probe(peak.key, [peak]);
    console.info({ renderer, checked, maxErrorM, river, rim, everest, disagreement });
    expect(Math.abs(rim - river - 1437)).toBeLessThan(2);
    expect(Math.abs(everest - 8719)).toBeLessThan(2);
    expect(maxErrorM).toBeLessThan(2);
  } finally {
    reference?.close();
    await browser.close();
  }
}, 60_000);
