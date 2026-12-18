// Only the initial probe and the static reference worker use these requests.
// The base and colour loaders transfer their own range buffers through fetchWorker.
export class TerrainChanged extends Error {}
export class TerrainMissing extends Error {}
const MAX_RANGE = 8 * 1024 ** 2;

export interface TerrainRange { start: number; end: number; total: number }

export async function requestTerrain(
  url: string, pack?: string, range?: TerrainRange, probe?: AbortSignal,
) {
  const headers = new Headers();
  if (probe) headers.set('X-Terrain-Probe', '1');
  if (range) headers.set('Range', `bytes=${range.start}-${range.end}`);
  const mime = url.endsWith('.json') ? 'application/json' : url.endsWith('.png') ? 'image/png' : 'application/octet-stream';
  for (let attempt = 0; ; attempt++) {
    const deadline = AbortSignal.timeout(15_000);
    const signal = probe ? AbortSignal.any([probe, deadline]) : deadline;
    let response: Response | undefined;
    try {
      response = await fetch(url, {
        method: probe ? 'HEAD' : 'GET', mode: 'same-origin', redirect: 'error', cache: 'no-store', headers, signal,
      });
      if (response.status === 409) throw new TerrainChanged();
      const type = response.headers.get('Content-Type')?.split(';')[0];
      // A static-only host may answer unknown URLs with its SPA entry page.
      if (response.status === 404 || (probe && (response.status === 204 || type === 'text/html'))) {
        throw new TerrainMissing();
      }
      if (response.status !== (range ? 206 : 200) || type !== mime || response.headers.has('Content-Encoding')) {
        throw new Error('Unexpected terrain response');
      }
      const identity = response.headers.get('X-Terrain-Pack');
      if (!identity || !/^[0-9a-f]{64}$/.test(identity) || (pack && identity !== pack)) throw new TerrainChanged();
      const length = Number(response.headers.get('Content-Length'));
      if (!Number.isSafeInteger(length) || length < 1 || length > MAX_RANGE) throw new Error('Invalid terrain length');
      if (range && (length !== range.end - range.start + 1
        || response.headers.get('Content-Range') !== `bytes ${range.start}-${range.end}/${range.total}`)) {
        throw new Error('Invalid terrain range');
      }
      const body = probe ? new ArrayBuffer(0) : await response.arrayBuffer();
      if (!probe && body.byteLength !== length) throw new Error('Truncated terrain body');
      return { identity, body };
    } catch (error) {
      if (response?.body && !response.bodyUsed) void response.body.cancel().catch(() => {});
      const transient = !response || deadline.aborted || response.status >= 500 || response.status === 408
        || response.status === 429 || error instanceof TypeError;
      if (probe?.aborted || attempt || !transient) throw error;
    }
  }
}

export async function probeTerrain(url: string, signal: AbortSignal, pack?: string) {
  return (await requestTerrain(url, pack, undefined, signal)).identity;
}
