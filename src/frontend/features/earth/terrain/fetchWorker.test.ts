import { afterEach, describe, expect, it, vi } from 'vitest';
import { TerrainPackChanged, terrainRead, workerFetcher } from './baseHeights';
import { handleRead } from './fetchWorker';

const pack = '4'.repeat(64);
const headers = { 'x-terrain-pack': pack, 'content-length': '8', 'content-type': 'application/octet-stream', 'content-range': 'bytes 8-15/16' };

function fakeWorker() {
  const postMessage = vi.fn(), terminate = vi.fn();
  const worker = { postMessage, terminate } as unknown as Worker;
  const answer = (id: number, body: ArrayBuffer, status = 206, responseHeaders: Record<string, string> = headers) => {
    worker.onmessage!({ data: { id, status, headers: Object.entries(responseHeaders), body } } as MessageEvent);
  };
  return { worker, postMessage, terminate, answer };
}

describe('worker response lifetime', () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

  it('routes out-of-order replies and transfers each body back once, including late cancellation', async () => {
    const { worker, postMessage, terminate, answer } = fakeWorker();
    const lifetime = new AbortController(), cancel = new AbortController();
    const fetcher = workerFetcher(worker, lifetime.signal, pack);
    const a = fetcher('a', { signal: cancel.signal }), b = fetcher('b', {});
    const bodyA = new ArrayBuffer(8), bodyB = new ArrayBuffer(8);
    answer(1, bodyB);
    const reply = await b;
    expect(await reply.arrayBuffer()).toBe(bodyB);
    reply.discard!(); reply.discard!();
    cancel.abort();
    await expect(a).rejects.toThrow('cancelled');
    expect(postMessage).toHaveBeenCalledWith({ id: 0, cancel: true });
    answer(0, bodyA);
    expect(postMessage.mock.calls.filter(([msg]) => !Object.keys(msg).length)).toEqual([[{}, [bodyB]], [{}, [bodyA]]]);
    lifetime.abort();
    expect(terminate).toHaveBeenCalledOnce();
  });

  it.each([206, 409])('invalidates all requests on a changed terrain pack (%i)', async (status) => {
    const { worker, terminate, answer } = fakeWorker();
    const changed = vi.fn();
    const fetcher = workerFetcher(worker, undefined, pack, changed);
    const replies = Promise.allSettled([fetcher('a', {}), fetcher('b', {})]);
    answer(0, new ArrayBuffer(0), status, status === 409 ? {} : { ...headers, 'x-terrain-pack': '5'.repeat(64) });
    for (const result of await replies) expect(result).toMatchObject({ status: 'rejected', reason: expect.any(TerrainPackChanged) });
    expect(changed).toHaveBeenCalledOnce();
    expect(terminate).toHaveBeenCalledOnce();
  });

  it('bounds the wait even if the worker itself stalls', async () => {
    vi.useFakeTimers();
    const { worker, terminate } = fakeWorker();
    const expected = expect(workerFetcher(worker)('a', {})).rejects.toThrow('timed out');
    await vi.advanceTimersByTimeAsync(33000);
    await expected;
    expect(terminate).toHaveBeenCalledOnce();
  });

  it.each(['content-type', 'content-range', 'content-length', 'x-terrain-pack', 'body'])('rejects and retires an invalid %s', async (field) => {
    const invalid = new Headers(headers);
    if (field !== 'body') invalid.set(field, 'wrong');
    const discard = vi.fn();
    const fetcher = async () => ({ status: 206, ok: true, headers: invalid, discard,
      arrayBuffer: async () => new ArrayBuffer(field === 'body' ? 7 : 8), json: async () => ({}) });
    await expect(terrainRead(fetcher, 'a', pack, 16, { start: 8, bytes: 8 })).rejects.toThrow();
    expect(discard).toHaveBeenCalledOnce();
  });

  it('retries one transient download and transfers the validated body', async () => {
    const download = vi.fn().mockResolvedValueOnce(new Response(null, { status: 503 }))
      .mockResolvedValueOnce(new Response(new ArrayBuffer(8), { status: 206, headers }));
    const send = vi.fn();
    vi.stubGlobal('fetch', download);
    vi.stubGlobal('postMessage', send);
    await handleRead(new MessageEvent('message', { data: { id: 8, url: '/sol/terrain/colour/f1.bc1', init: {} } }));
    expect(download).toHaveBeenCalledTimes(2);
    const [message, options] = send.mock.calls[0];
    expect(message).toMatchObject({ id: 8, status: 206 });
    expect(options.transfer[0]).toBe(message.body);
    expect(message.body.byteLength).toBe(8);
  });

  it('refuses an over-limit response before reading its body', async () => {
    const arrayBuffer = vi.fn(), send = vi.fn();
    const download = vi.fn().mockResolvedValue({ ok: true, headers: new Headers({ 'content-length': String(8 * 1024 ** 2 + 1) }), arrayBuffer });
    vi.stubGlobal('fetch', download);
    vi.stubGlobal('postMessage', send);
    await handleRead(new MessageEvent('message', { data: { id: 9, url: '/sol/terrain/base/faces/f1.u16', init: {} } }));
    expect(arrayBuffer).not.toHaveBeenCalled();
    expect(send).toHaveBeenCalledWith({ id: 9, error: expect.stringContaining('length') });
  });
});
