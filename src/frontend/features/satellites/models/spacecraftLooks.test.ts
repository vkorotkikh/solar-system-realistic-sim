import { Group } from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { savedLooks, saveLooks } from '../savedLooks';
import type { ImportedAsset } from './importedMesh';
import { allSpacecraftModels } from './spacecraftCatalog';
import { LookChoices, looksOf, PARTS_LOOK, type SpacecraftLook } from './spacecraftLooks';

function asset(): ImportedAsset & { freed: number } {
  return { scene: new Group(), shadowed: (material) => material, freed: 0, dispose() { this.freed += 1; } };
}

/** A look whose file arrives, or fails, when the test says so. */
function heldLook() {
  const waiting: { arrive(asset: ImportedAsset): void; fail(error: Error): void }[] = [];
  const look: SpacecraftLook = {
    id: 'file', name: 'From a file',
    file: { joints: [], load: () => new Promise((arrive, fail) => { waiting.push({ arrive, fail }); }) }
  };
  return { look, waiting, registry: (id: string) => (id === 'iss' ? [PARTS_LOOK, look] : [PARTS_LOOK]) };
}
const settled = () => new Promise((resolve) => { setTimeout(resolve, 0); });

describe('spacecraft looks', () => {
  beforeEach(() => { vi.spyOn(console, 'warn').mockImplementation(() => undefined); });
  afterEach(() => { vi.restoreAllMocks(); });

  it('gives every model the look built from its parts, first and by default', () => {
    const choices = new LookChoices();
    for (const { id } of allSpacecraftModels()) {
      expect(looksOf(id)[0]).toBe(PARTS_LOOK);
      expect(choices.lookOf(id)).toBe(PARTS_LOOK);
    }
    expect(looksOf('toString')).toEqual([PARTS_LOOK]);
  });

  it('fetches a file once, the first time it is wanted, and keeps it', async () => {
    const { look, waiting, registry } = heldLook();
    const choices = new LookChoices({}, registry);
    choices.choose('iss', 'file');
    expect(choices.lookOf('iss')).toBe(look);
    await settled();
    expect(waiting).toHaveLength(0);
    expect(choices.asset(look)).toBeNull();
    expect(choices.asset(look)).toBeNull();
    expect(choices.fileState(look)).toBe('loading');
    await settled();
    expect(waiting).toHaveLength(1);
    const arrived = asset();
    waiting[0].arrive(arrived);
    await settled();
    expect(choices.asset(look)).toBe(arrived);
    choices.choose('iss', 'parts');
    choices.choose('iss', 'file');
    expect(choices.asset(look)).toBe(arrived);
    choices.dispose();
    expect(arrived.freed).toBe(1);
    expect(choices.asset(look)).toBeNull();
  });

  it('says when a file failed, and tries again when its look is chosen again', async () => {
    const { look, waiting, registry } = heldLook();
    const choices = new LookChoices({ iss: 'file' }, registry);
    choices.asset(look);
    await settled();
    waiting[0].fail(new Error('404'));
    await settled();
    expect(choices.fileState(look)).toBe('failed');
    expect(choices.asset(look)).toBeNull();
    await settled();
    expect(waiting).toHaveLength(1);
    choices.choose('iss', 'parts');
    choices.choose('iss', 'file');
    choices.asset(look);
    await settled();
    expect(waiting).toHaveLength(2);
    const unusable = asset();
    waiting[1].arrive(unusable);
    await settled();
    choices.reject(look, new Error('no such joint'));
    expect(choices.fileState(look)).toBe('failed');
    expect(unusable.freed).toBe(1);
  });

  it('frees a file that arrives after it was let go', async () => {
    const { look, waiting, registry } = heldLook();
    const choices = new LookChoices({ iss: 'file' }, registry);
    choices.asset(look);
    await settled();
    choices.dispose();
    const late = asset();
    waiting[0].arrive(late);
    await settled();
    expect(late.freed).toBe(1);
  });

  it('refuses an unknown look, and takes a saved one that is gone as the one built from parts', () => {
    const { registry } = heldLook();
    const choices = new LookChoices({ iss: 'retired', mir: 'file' }, registry);
    expect(choices.lookOf('iss')).toBe(PARTS_LOOK);
    expect(choices.lookOf('mir')).toBe(PARTS_LOOK);
    expect(() => choices.choose('mir', 'file')).toThrow(RangeError);
  });

  it('keeps choices between visits and starts afresh from anything it cannot read', () => {
    let kept: string | null = null;
    const store = { setItem: (_key: string, value: string) => { kept = value; }, removeItem: () => { kept = null; } };
    const { registry } = heldLook();
    const choices = new LookChoices({}, registry);
    choices.choose('iss', 'file');
    saveLooks(choices.choices(), () => store);
    expect(savedLooks(() => kept)).toEqual({ iss: 'file' });
    choices.choose('iss', 'parts');
    saveLooks(choices.choices(), () => store);
    expect(kept).toBeNull();
    for (const text of [null, '', '{', '[]', 'null', '7', '{"iss":3}']) expect(savedLooks(() => text)).toEqual({});
    const blocked = () => { throw new Error('storage is blocked'); };
    expect(savedLooks(blocked)).toEqual({});
    expect(() => saveLooks({ iss: 'file' }, blocked)).not.toThrow();
  });
});
