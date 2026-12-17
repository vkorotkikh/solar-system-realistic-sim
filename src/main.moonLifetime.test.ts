import { readFileSync } from 'node:fs';
import { RepeatWrapping, Texture, TextureLoader } from 'three';
import * as ts from 'typescript';
import { afterEach, expect, it, vi } from 'vitest';
import { createRuntimeLifetime } from './frontend/app/runtimeLifetime';
import { MoonTexturePipeline } from './frontend/features/planetary/moonTexturePipeline';
import { loadAllMoonEphemerides } from './sim/loadMoonEphemerides';

// Execute main's actual resource registrations without starting a WebGL renderer.
const source = ts.createSourceFile('main.ts', readFileSync(new URL('./main.ts', import.meta.url), 'utf8'),
  ts.ScriptTarget.ESNext, true);
function initialize<T>(name: string, bindings: Record<string, unknown>): Promise<T> {
  const statements: string[] = [];
  function visit(node: ts.Node) {
    if (ts.isFunctionDeclaration(node) && node.name?.text === 'ownDisposable') statements.push(node.getText(source));
    if (ts.isVariableDeclaration(node) && node.name.getText(source) === name) statements.push(`const ${node.getText(source)};`);
    ts.forEachChild(node, visit);
  }
  visit(source);
  const js = ts.transpileModule(statements.join('\n'), {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.None }
  }).outputText;
  return Function(...Object.keys(bindings), `return (async () => { ${js} return ${name}; })();`)(...Object.values(bindings));
}

afterEach(() => { vi.restoreAllMocks(); vi.useRealTimers(); vi.unstubAllGlobals(); });

it('aborts the outstanding manifest on page shutdown and discards a late response body', async () => {
  vi.useFakeTimers();
  const startup = createRuntimeLifetime();
  let began!: (signal: AbortSignal) => void;
  const started = new Promise<AbortSignal>(resolve => { began = resolve; });
  let deliver!: (response: Response) => void;
  const fetcher: typeof fetch = (_input, init) => new Promise(resolve => {
    deliver = resolve;
    began(init!.signal!);
  });
  vi.stubGlobal('fetch', fetcher);
  const loading = initialize('moonEphemerides', { startup, loadAllMoonEphemerides });
  const signal = await started;
  startup.dispose();
  expect(signal.aborted).toBe(true);
  await loading;
  const cancel = vi.fn();
  deliver(new Response(new ReadableStream({ cancel })));
  await vi.advanceTimersByTimeAsync(0);
  expect(cancel).toHaveBeenCalledOnce();
  expect(vi.getTimerCount()).toBe(0);
});

it('releases cached and late moon maps on page shutdown and suppresses queued callbacks', async () => {
  const startup = createRuntimeLifetime();
  const textureLoader = new TextureLoader();
  const complete: Array<() => void> = [];
  const disposals: Array<ReturnType<typeof vi.fn>> = [];
  vi.spyOn(textureLoader, 'load').mockImplementation((_url, onLoad) => {
    const texture = new Texture<HTMLImageElement>();
    const disposed = vi.fn();
    disposals.push(disposed);
    texture.addEventListener('dispose', disposed);
    complete.push(() => onLoad!(texture));
    return texture;
  });
  const configureLoadedTexture = vi.fn();
  const maps = await initialize<MoonTexturePipeline>('curatedMoonTextures', {
    startup, textureLoader, configureLoadedTexture, MoonTexturePipeline, RepeatWrapping
  });
  const europa = { id: 'europa', parentId: 'jupiter', name: 'Europa' };
  maps.requestTexture(europa);
  complete[0]();
  await Promise.all(maps.inFlight.values());
  expect(maps.cache.size).toBe(1);
  const onReady = vi.fn();
  maps.requestTexture({ ...europa, name: 'Ganymede' }, onReady);
  maps.requestTexture({ ...europa, name: 'Callisto' }, onReady, startup.signal);
  const waiting = Promise.all(maps.inFlight.values());
  complete[1]();
  startup.dispose();
  // Consumers are released even if the final transfer never completes.
  expect(await waiting).toEqual([null, null]);
  complete[2]();
  expect(configureLoadedTexture).toHaveBeenCalledOnce();
  expect(onReady).not.toHaveBeenCalled();
  expect(maps.cache.size).toBe(0);
  expect(maps.inFlight.size).toBe(0);
  expect(maps.requestTexture(europa)).toBeNull();
  expect(complete).toHaveLength(3);
  for (const dispose of disposals) expect(dispose).toHaveBeenCalledOnce();
});
