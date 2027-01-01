import assert from 'node:assert/strict';
import { vi } from 'vitest';
import type { ModelWorkerInboundMessage, ModelWorkerOutboundMessage } from './modelWorkerContract';

// Each run imports the real worker with fresh module state and a private message queue.
export async function withWorker(run: (
  send: (message: ModelWorkerInboundMessage) => void,
  posted: ModelWorkerOutboundMessage[],
) => void | Promise<void>): Promise<void> {
  vi.resetModules();
  const posted: ModelWorkerOutboundMessage[] = [];
  const worker = {
    onmessage: null as ((event: { data: ModelWorkerInboundMessage }) => void) | null,
    postMessage: (message: ModelWorkerOutboundMessage) => posted.push(message),
  };
  vi.stubGlobal('self', worker);
  try {
    await import('./modelWorker');
    assert.equal(typeof worker.onmessage, 'function');
    await run(data => worker.onmessage!({ data }), posted);
  } finally {
    vi.unstubAllGlobals();
    vi.resetModules();
  }
}
