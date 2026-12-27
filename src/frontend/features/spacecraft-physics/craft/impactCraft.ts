import type { SpacecraftModel } from '../../satellites/models/spacecraftModel';
import type { Hull } from '../hull/hull';
import { ISS_RISK_SOURCE, issHull, issRules, nasaRiskPerYr } from './internationalSpaceStation';

/** What a spacecraft model needs before particles can be fired at it in the app. */
export interface ImpactCraft {
  /** Its compartments, without building the hull. The first is offered first. */
  modules(model: SpacecraftModel): ReadonlyArray<{ id: string; name: string }>;
  hull(model: SpacecraftModel): Hull;
  /** Beaten shields a year in a published assessment of one compartment, when there is one. */
  publishedRiskPerYr(moduleId: string): number | null;
  riskSource: string;
}

/** Depth of the wall pieces a shot is aimed over, m. A single shot needs no fine pieces. */
const SHOT_EDGE_M = 4;

/** By the id of the 3D model. Add a craft here and the panel offers it. */
const CRAFT: Readonly<Record<string, ImpactCraft>> = {
  iss: {
    modules: (model) => issRules(model).map(({ id, name }) => ({ id, name })),
    hull: (model) => issHull(model, SHOT_EDGE_M),
    publishedRiskPerYr: nasaRiskPerYr,
    riskSource: ISS_RISK_SOURCE
  }
};

export function impactCraftFor(model: SpacecraftModel): ImpactCraft | null {
  return CRAFT[model.id] ?? null;
}
