/// <reference types="node" />
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { atmosphereInterval, AtmosphereResources, decodeAtmosphereTable,
  homogeneousSegment, miePhase, rayleighPhase, sunVisible } from './atmosphere';

describe('finite single-scattering transport [CPU contract]', () => {
  // protects: actual km path length, Beer-Lambert attenuation, source integration
  // fails_when: scattering lacks dt or attenuation uses endpoint distance in metres
  // no_claim: global aerosol physics, GPU equality or observational sky validation
  it('integrates a uniform slab to its independent closed-form radiance', async () => {
    const result = homogeneousSegment([0.01, 0.02, 0.04], [0.002, 0.003, 0.005], 37);
    expect(result.transmittance).toEqual(expect.arrayContaining([
      expect.closeTo(Math.exp(-0.37), 12), expect.closeTo(Math.exp(-0.74), 12), expect.closeTo(Math.exp(-1.48), 12),
    ]));
    for (const [i, sigma, source] of [[0, .01, .002], [1, .02, .003], [2, .04, .005]]) {
      expect(result.radiance[i]).toBeCloseTo(source * (1 - Math.exp(-sigma * 37)) / sigma, 12);
    }
    expect(homogeneousSegment([0, 0, 0], [1, 2, 3], 2)).toEqual({ transmittance: [1, 1, 1], radiance: [2, 4, 6] });
  });

  it('clips an orbital ray to the atmosphere and keeps short ground rays finite', async () => {
    const interval = atmosphereInterval([0, 0, 6778.137], [0, 0, -1], 400);
    expect(interval![0]).toBeCloseTo(300, 8);
    expect(interval![1]).toBe(400);
    expect(atmosphereInterval([0, 0, 6378.237], [1, 0, 0], 0.25)).toEqual([0, .25]);
    expect(atmosphereInterval([0, 0, 7000], [0, 0, 1], 10000)).toBeNull();
    expect(atmosphereInterval([0, 0, 6378.237], [1, 0, 0], 0)).toBeNull();
  });

  it('uses the WGS84 polar radius for the horizon and shadow', async () => {
    // The application's shared WGS84 polar radius is rounded to 6356.752 km.
    expect(atmosphereInterval([0, 6756.752, 0], [0, -1, 0], 400)![0]).toBeCloseTo(300, 6);
    expect(sunVisible([0, 0, 6379.137], [0, 0, 1])).toBe(true);
    expect(sunVisible([0, 0, 6379.137], [0, 0, -1])).toBe(false);
    expect(sunVisible([0, 6357.752, 0], [1, 0, 0])).toBe(true);
  });

  it('normalizes Rayleigh and forward Mie phase functions', async () => {
    const n = 20000;
    let r = 0, m = 0;
    for (let i = 0; i < n; i++) {
      const mu = -1 + (i + .5) * 2 / n;
      r += rayleighPhase(mu) * 4 * Math.PI / n;
      m += miePhase(mu) * 4 * Math.PI / n;
    }
    expect(r).toBeCloseTo(1, 6);
    expect(m).toBeCloseTo(1, 4);
    expect(miePhase(1)).toBeGreaterThan(10 * miePhase(-1));
  });
});

describe('atmosphere asset contract [CPU, no GPU allocation claim]', () => {
  // protects: only self-consistent known model bytes may become a texture
  // fails_when: hash, dimensions, coefficients, half-float finiteness or model version are ignored
  // no_claim: hash proves the real atmosphere or that a driver upload succeeded
  it('decodes the committed table and refuses corruption or incompatible coefficients', async () => {
    const json = JSON.parse(readFileSync('public/data/atmosphere-table.json', 'utf8'));
    const bytes = Uint8Array.from(readFileSync('public/data/atmosphere-table.f16'));
    const decoded = await decodeAtmosphereTable(json, bytes.buffer);
    expect(decoded.data.length).toBe(json.width * json.height * 2);
    await expect(decodeAtmosphereTable({ ...json, width: 128, height: 256 }, bytes.buffer)).rejects.toThrow(/grid/);
    await expect(decodeAtmosphereTable({ ...json, encoding: 'big-endian-float16' }, bytes.buffer)).rejects.toThrow(/grid/);
    await expect(decodeAtmosphereTable({ ...json, channels: [...json.channels].reverse() }, bytes.buffer)).rejects.toThrow(/grid/);
    const corrupt = bytes.slice(); corrupt[4] ^= 1;
    await expect(decodeAtmosphereTable(json, corrupt.buffer)).rejects.toThrow(/digest/);
    await expect(decodeAtmosphereTable({ ...json, miePhaseG: .1 }, bytes.buffer)).rejects.toThrow(/model/);
    await expect(decodeAtmosphereTable(json, bytes.buffer.slice(2))).rejects.toThrow(/length/);
  });

  it('cannot publish a late load after disposal and reports failed retrieval', async () => {
    const resources = new AtmosphereResources();
    let release!: (response: Response) => void;
    const pending = new Promise<Response>(resolve => { release = resolve; });
    const loading = resources.load('/test', undefined, (() => pending) as typeof fetch);
    resources.dispose(); release(new Response('gone', { status: 404 }));
    await loading;
    expect(resources.state).toBe('disposed');
    expect(resources.uniforms.uAtmosphereReady.value).toBe(0);
    expect(resources.uniforms.uAtmosphereLut.value).toBeNull();
    const failed = new AtmosphereResources();
    await failed.load('/test', undefined, (async () => new Response('gone', { status: 404 })) as typeof fetch);
    expect(failed.state).toBe('error');
    expect(failed.uniforms.uAtmosphereReady.value).toBe(0);
    failed.dispose();
  });

  it('reports cancellation even when the transport ignores an abort until after bytes arrive', async () => {
    const resources = new AtmosphereResources(), abort = new AbortController();
    let release!: () => void;
    const pending = new Promise<void>(resolve => { release = resolve; });
    const loading = resources.load('/test', abort.signal, (async (url: string) => {
      await pending;
      return new Response(url.endsWith('.json') ? readFileSync('public/data/atmosphere-table.json', 'utf8') :
        Uint8Array.from(readFileSync('public/data/atmosphere-table.f16')));
    }) as typeof fetch);
    abort.abort(); release(); await loading;
    expect(resources.state).toBe('error');
    expect(resources.reason).toMatch(/cancel/);
    expect(resources.uniforms.uAtmosphereReady.value).toBe(0);
    resources.dispose();
  });
});
