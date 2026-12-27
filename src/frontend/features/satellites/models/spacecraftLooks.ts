import type { ImportedAsset, ImportedJoint } from './importedMesh';

/**
 * What a spacecraft can be drawn from. Every model has the look built from its
 * own parts; some can have a second one from a model file. A look changes only
 * the drawing: the physics, the steering and the panel's figures always take
 * the `SpacecraftModel`.
 */
export interface SpacecraftLook {
  id: string;
  /** As the panel lists it. */
  name: string;
  /** Where the drawing comes from; left out for the look built from parts. */
  file?: LookFile;
}

export interface LookFile {
  load(): Promise<ImportedAsset>;
  /** The joints of the file and the drives that turn them. */
  joints: readonly ImportedJoint[];
}

/** The look every model has, and the one it starts with. */
export const PARTS_LOOK: SpacecraftLook = { id: 'parts', name: 'Built from parts' };

/** Looks from model files, by model id. None is installed yet: each arrives with its file, its joints and its credit. */
const FILE_LOOKS: Readonly<Record<string, readonly SpacecraftLook[]>> = {};

/** The looks of a model, the one built from parts first. */
export function looksOf(modelId: string): readonly SpacecraftLook[] {
  return [PARTS_LOOK, ...(Object.hasOwn(FILE_LOOKS, modelId) ? FILE_LOOKS[modelId] : [])];
}

export type LookFileState = 'idle' | 'loading' | 'ready' | 'failed';

/**
 * Which look each model is drawn in, and the files behind them. A file is
 * fetched the first time its look is drawn and kept, so that switching back
 * and forth does not fetch it again.
 */
export class LookChoices {
  private readonly chosen = new Map<string, string>();
  private readonly files = new Map<LookFile, { state: LookFileState; asset: ImportedAsset | null }>();
  private readonly listed = new Map<string, readonly SpacecraftLook[]>();
  private disposed = false;

  constructor(saved: Readonly<Record<string, string>> = {}, private readonly registry: typeof looksOf = looksOf) {
    for (const [modelId, lookId] of Object.entries(saved)) this.chosen.set(modelId, lookId);
  }

  looks(modelId: string): readonly SpacecraftLook[] {
    let looks = this.listed.get(modelId);
    if (!looks) {
      looks = this.registry(modelId);
      this.listed.set(modelId, looks);
    }
    return looks;
  }

  /** The look a model is to be drawn in. A saved look that is no longer there gives the one built from parts. */
  lookOf(modelId: string): SpacecraftLook {
    const id = this.chosen.get(modelId);
    return this.looks(modelId).find((look) => look.id === id) ?? PARTS_LOOK;
  }

  /** Choose a model's look. Choosing one whose file failed tries the file again. */
  choose(modelId: string, lookId: string): void {
    const look = this.looks(modelId).find(({ id }) => id === lookId);
    if (!look) throw new RangeError(`${modelId} has no look called "${lookId}"`);
    this.chosen.set(modelId, lookId);
    if (look.file && this.fileState(look) === 'failed') this.files.delete(look.file);
  }

  /** What has been chosen, for keeping. The look built from parts is where every model starts, so it is left out. */
  choices(): Record<string, string> {
    return Object.fromEntries([...this.chosen].filter(([, lookId]) => lookId !== PARTS_LOOK.id));
  }

  fileState(look: SpacecraftLook): LookFileState {
    return (look.file && this.files.get(look.file)?.state) ?? 'idle';
  }

  /** The file behind a look once it is in, or null until then. The first call starts fetching it. */
  asset(look: SpacecraftLook): ImportedAsset | null {
    const { file } = look;
    if (!file || this.disposed) return null;
    const known = this.files.get(file);
    if (known) return known.asset;
    const entry: { state: LookFileState; asset: ImportedAsset | null } = { state: 'loading', asset: null };
    this.files.set(file, entry);
    // Inside a promise, so that a loader that throws at once is a failed file like any other.
    void Promise.resolve().then(() => file.load()).then((asset) => {
      if (this.disposed || this.files.get(file) !== entry) asset.dispose();
      else Object.assign(entry, { state: 'ready', asset });
    }, (error: unknown) => {
      entry.state = 'failed';
      if (!this.disposed) console.warn(`The look "${look.name}" could not be loaded.`, error);
    });
    return null;
  }

  /** Give a look up because its file, though read, cannot be drawn. */
  reject(look: SpacecraftLook, error: unknown): void {
    const entry = look.file && this.files.get(look.file);
    if (!entry) return;
    entry.asset?.dispose();
    entry.asset = null;
    entry.state = 'failed';
    console.warn(`The look "${look.name}" could not be drawn.`, error);
  }

  dispose(): void {
    this.disposed = true;
    for (const { asset } of this.files.values()) asset?.dispose();
    this.files.clear();
  }
}
