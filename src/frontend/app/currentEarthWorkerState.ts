import type { SampledBodyState, SolarSystemModel } from '../../sim/solarSystemModel';
import {
  MODEL_WORKER_RECORD_SIZE, type CatalogIndexContract, type ModelWorkerStateMessage,
} from '../../workers/modelWorkerContract';

/** Resolve an admitted worker tick before deriving relative states. Even one
 * frame of skew can move Earth by many radii at the default simulation speed.
 * Preserve the worker's original vectors and epoch for all other consumers. */
export function currentEarthWorkerState(
  message: ModelWorkerStateMessage,
  julianDate: number,
  model: SolarSystemModel,
  contract: CatalogIndexContract,
  moonId: string | undefined,
): Pick<ModelWorkerStateMessage, 'bodies' | 'availability'> {
  if (message.tickJd === julianDate) return message;

  const bodies = message.bodies.slice();
  const availability = message.availability.slice();
  const memo = new Map<string, SampledBodyState>();
  for (const id of ['sun', 'earth', moonId]) {
    if (!id) continue;
    const index = contract.idToIndex.get(id);
    if (index === undefined) continue;
    const state = model.sampleBodyStateAt(id, julianDate, memo);
    const offset = index * MODEL_WORKER_RECORD_SIZE;
    availability[index] = 0;
    if (!state) continue;
    state.position.toArray(bodies, offset);
    state.velocity.toArray(bodies, offset + 3);
    if (bodies.subarray(offset, offset + MODEL_WORKER_RECORD_SIZE).every(Number.isFinite)) {
      availability[index] = 1;
    }
  }
  return { bodies, availability };
}
