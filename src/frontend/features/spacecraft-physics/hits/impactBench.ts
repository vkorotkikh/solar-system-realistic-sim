import type { SpacecraftModel } from '../../satellites/models/spacecraftModel';
import { STANDARD_CABIN_PRESSURE_PA } from '../cabin/depressurisation';
import type { ImpactCraft } from '../craft/impactCraft';
import type { Facing } from '../craft/modelHull';
import { dot, type Hull, type Vec3 } from '../hull/hull';
import type { Shield } from '../hull/shields';
import { Range, seededRandom, type Strike } from '../impact/strikes';
import { SpacecraftCondition } from '../spacecraftCondition';
import { motionChange, type MotionChange } from '../spacecraftMotion';

/** The way a particle travels when it comes from a side of the craft, body frame. */
const TRAVEL_FROM: Readonly<Record<Facing, Vec3>> = {
  forward: [-1, 0, 0], aft: [1, 0, 0], starboard: [0, -1, 0], port: [0, 1, 0], nadir: [0, 0, -1], zenith: [0, 0, 1]
};
/** Places tried on a module, on the walls that face the particle and then on the flatter ones, before it is called hidden from that side. */
const AIMS = 60;
/** Walls that face the particle: within 45 degrees of square on, as a side of a module is told. Flatter walls are tried only when no such place is in view. */
const FACING_COS = Math.SQRT1_2;
const FLATTEST_COS = 0.1;

export interface Shot {
  moduleId: string;
  from: Facing;
  diameterCm: number;
  speedKmS: number;
  densityGcm3: number;
}

/** What the panel shows for one compartment. */
export interface ModuleFigures {
  name: string;
  /** Hits on it, and on the whole craft. */
  hits: number;
  hitsInAll: number;
  openHoles: number;
  patched: number;
  sealedOff: boolean;
  pressurePa: number;
  pressureFallPaS: number;
  reserveTimeS: number;
}

/**
 * One spacecraft under fire: shots aimed at its modules, the damage they add
 * up to, and its air leaking as the clock runs. Knows nothing of the page or
 * of how the craft is drawn. The hull is built at the first shot, which takes
 * a few tenths of a second.
 */
export class ImpactBench {
  readonly modules: ReadonlyArray<{ id: string; name: string }>;
  /** The last particle that hit, or null before one has. */
  last: Strike | null = null;
  /** Every hit since the damage was last cleared. */
  readonly strikes: Strike[] = [];
  private readonly random: () => number;
  private built: { hull: Hull; range: Range } | null = null;
  private condition: SpacecraftCondition | null = null;

  constructor(readonly craft: ImpactCraft, private readonly model: SpacecraftModel, seed = 1) {
    this.modules = craft.modules(model);
    this.random = seededRandom(seed);
  }

  private ready(): { hull: Hull; range: Range } {
    if (!this.built) {
      const hull = this.craft.hull(this.model);
      this.built = { hull, range: new Range(hull) };
    }
    return this.built;
  }

  /**
   * Fires one particle at a place picked at random on the side of a module
   * that faces it. Null when everything tried is hidden behind other parts.
   */
  fire(shot: Shot): Strike | null {
    return this.aim(shot, FACING_COS, 1) ?? this.aim(shot, FLATTEST_COS, FACING_COS);
  }

  private aim(shot: Shot, leastCos: number, mostCos: number): Strike | null {
    const { hull, range } = this.ready();
    const travel = TRAVEL_FROM[shot.from];
    const facing = hull.elements.flatMap((element, index) => {
      const cos = -dot(element.normal, travel);
      const aimed = hull.zones[element.zone].compartmentId === shot.moduleId && cos >= leastCos && cos <= mostCos + 1e-9;
      return aimed ? [{ index, weight: element.areaM2 * cos }] : [];
    });
    const total = facing.reduce((sum, entry) => sum + entry.weight, 0);
    if (total === 0) return null;
    for (let aim = 0; aim < AIMS; aim += 1) {
      let left = this.random() * total;
      const chosen = facing.find((entry) => (left -= entry.weight) <= 0) ?? facing[facing.length - 1];
      const { a, b, c } = hull.elements[chosen.index];
      let u = this.random();
      let v = this.random();
      if (u + v > 1) { u = 1 - u; v = 1 - v; }
      const target = [0, 1, 2].map((k) => a[k] + u * (b[k] - a[k]) + v * (c[k] - a[k])) as Vec3;
      const strike = range.fireAt(target, { ...shot, travel });
      if (strike?.compartmentId !== shot.moduleId) continue;
      this.condition ??= new SpacecraftCondition(hull);
      this.condition.take(strike);
      this.strikes.push(strike);
      this.last = strike;
      return strike;
    }
    return null;
  }

  /** What one hit does to the way the craft moves, body axes. */
  motionOf(strike: Strike): MotionChange {
    return motionChange(this.ready().hull, strike.impulseNs, strike.angularImpulseNms);
  }

  /** The shield a strike met. */
  shieldOf(strike: Strike): Shield {
    const { hull } = this.ready();
    return hull.shields[hull.zones[hull.elements[strike.element].zone].shieldId];
  }

  /** The outward normal of the wall a strike met. */
  normalOf(strike: Strike): Vec3 {
    return this.ready().hull.elements[strike.element].normal;
  }

  /** Whether a strike's hole is open and losing air. */
  leaksAt(strike: Strike): boolean {
    return Boolean(this.condition?.compartment(strike.compartmentId).holes.includes(strike))
      && this.condition!.cabinPressurePa(strike.compartmentId) > 100;
  }

  /**
   * Lets the air leak for some seconds and gives what its jets did to the
   * craft's motion, or null when nothing leaks. The push is the mean of the
   * start and the end, so a long frame does not overstate it.
   */
  advance(seconds: number): MotionChange | null {
    const { condition } = this;
    if (!condition || !(seconds > 0)) return null;
    const before = condition.leakPush();
    if (Math.hypot(...before.forceN) === 0 && Math.hypot(...before.torqueNm) === 0) return null;
    condition.advance(seconds);
    const after = condition.leakPush();
    const mean = (a: Vec3, b: Vec3): Vec3 => [0, 1, 2].map((k) => ((a[k] + b[k]) / 2) * seconds) as Vec3;
    return motionChange(condition.hull, mean(before.forceN, after.forceN), mean(before.torqueNm, after.torqueNm));
  }

  sealOff(moduleId: string, shut: boolean): void {
    if (shut) this.condition?.sealOff(moduleId);
    else this.condition?.openHatches(moduleId);
  }

  patch(moduleId: string): void {
    this.condition?.patch(moduleId);
  }

  /** Puts the craft back as it was: no hits, no holes, sea-level air. */
  clear(): void {
    this.condition = null;
    this.strikes.length = 0;
    this.last = null;
  }

  figures(moduleId: string): ModuleFigures {
    const name = this.modules.find((entry) => entry.id === moduleId)?.name ?? moduleId;
    const { condition } = this;
    if (!condition) {
      return {
        name, hits: 0, hitsInAll: 0, openHoles: 0, patched: 0, sealedOff: false,
        pressurePa: STANDARD_CABIN_PRESSURE_PA, pressureFallPaS: 0, reserveTimeS: Infinity
      };
    }
    const entry = condition.compartment(moduleId);
    return {
      name, hits: entry.strikes, hitsInAll: this.strikes.length, openHoles: entry.holes.length, patched: entry.patched,
      sealedOff: entry.sealedOff, pressurePa: condition.cabinPressurePa(moduleId),
      pressureFallPaS: condition.pressureFallPaS(moduleId), reserveTimeS: condition.reserveTimeS(moduleId)
    };
  }
}
