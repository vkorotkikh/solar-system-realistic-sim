// Fetch and retire large response buffers off the render thread. The session owns this worker.
import { verifySurfaceSupport, type SurfaceBoundsDescriptor } from './surfaceBounds';

const downloads = new Map<number, AbortController>();

async function download(url: string, init: RequestInit, lifetime: AbortSignal) {
  // Retry a transient transport failure once. A malformed range or payload is never retried.
  for (let attempt = 0; ; attempt++) {
    const signal = AbortSignal.any([lifetime, AbortSignal.timeout(15_000)]);
    try {
      const response = await fetch(url, { ...init, redirect: 'error', mode: 'same-origin', signal });
      if (!response.ok) {
        await response.body?.cancel();
        if (!attempt && (response.status === 408 || response.status === 429 || response.status >= 500)) continue;
        return { response, body: new ArrayBuffer(0) };
      }
      // Refuse an unbounded body before reading it, e.g. a proxy ignoring a range.
      const bytes = Number(response.headers.get('content-length'));
      if (!Number.isSafeInteger(bytes) || bytes <= 0 || bytes > 8 * 1024 ** 2 || response.headers.has('content-encoding')) {
        await response.body?.cancel();
        throw new Error('Invalid terrain response length or encoding');
      }
      const body = await response.arrayBuffer();
      if (body.byteLength !== bytes) throw new Error('Terrain response length mismatch');
      return { response, body };
    } catch (error) {
      if (lifetime.aborted || attempt || !(signal.aborted || error instanceof TypeError)) throw error;
    }
  }
}

type Message = { id: number; url?: string; init: RequestInit; cancel?: boolean;
  support?: { buffers: ArrayBuffer[]; identity: string; descriptor: SurfaceBoundsDescriptor; levels: number } };

export async function handleRead({ data }: MessageEvent<Message>) {
  const { id, url, init, support } = data;
  if (data.cancel) { downloads.get(id)?.abort(); return; }
  try {
    if (support) {
      const { buffers, identity, descriptor, levels } = support;
      await verifySurfaceSupport(buffers, identity, descriptor, levels);
      postMessage({ id, buffers }, { transfer: buffers });
      return;
    }
    if (!url) return; // empty messages transfer ownership of spent buffers back here
    const controller = new AbortController();
    downloads.set(id, controller);
    const { response, body } = await download(url, init, controller.signal);
    postMessage({ id, status: response.status, headers: [...response.headers], body }, { transfer: [body] });
  } catch (error) {
    postMessage({ id, error: error instanceof Error ? error.message : String(error) });
  } finally { downloads.delete(id); }
}

if (typeof self !== 'undefined') self.onmessage = handleRead;
