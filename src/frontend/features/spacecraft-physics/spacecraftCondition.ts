import { leak, MINIMUM_CABIN_PRESSURE_PA, STANDARD_CABIN_PRESSURE_PA } from './cabin/depressurisation';
import { cross, subtract, type Hull, type Vec3 } from './hull/hull';
import type { Strike } from './impact/strikes';

/** What a compartment has taken so far. */
export interface CompartmentCondition {
  id: string;
  name: string;
  kind: 'cabin' | 'tank' | 'equipment';
  strikes: number;
  /** Strikes that holed the last wall and are still open. */
  holes: Strike[];
  /** Holes that have been closed since. */
  patched: number;
  /** Area of its open holes, m². */
  openAreaM2: number;
  /** Cabins only: pressure now, Pa. */
  pressurePa: number | null;
  /** Cabins only: whether its hatches are shut. */
  sealedOff: boolean;
}

export interface LeakPush {
  forceN: Vec3;
  torqueNm: Vec3;
}

/**
 * A spacecraft taking hits over time. Strikes mark compartments; a holed
 * cabin leaks, and every cabin whose hatches are open leaks with it, because
 * they share one body of air. Shutting a compartment's hatches keeps its hole
 * from emptying the rest.
 *
 * Holes are kept as assumed round openings (`ShieldDamage.wallHoleCm`), so
 * leak rates rest on an assumed size. Flow between compartments is taken as
 * free: open cabins have one pressure.
 */
export class SpacecraftCondition {
  private readonly state = new Map<string, CompartmentCondition>();
  private readonly volume = new Map<string, number>();

  constructor(
    readonly hull: Hull,
    private readonly temperatureK = 295,
    private readonly dischargeCoefficient = 1
  ) {
    for (const { id, name, kind, volumeM3 } of hull.compartments) {
      this.volume.set(id, volumeM3);
      this.state.set(id, {
        id, name, kind, strikes: 0, holes: [], patched: 0, openAreaM2: 0, sealedOff: false,
        pressurePa: kind === 'cabin' ? STANDARD_CABIN_PRESSURE_PA : null
      });
    }
  }

  compartment(id: string): CompartmentCondition {
    const found = this.state.get(id);
    if (!found) throw new Error(`${this.hull.name} has no compartment ${id}.`);
    return found;
  }

  get compartments(): CompartmentCondition[] {
    return [...this.state.values()];
  }

  take(strike: Strike): void {
    const target = this.compartment(strike.compartmentId);
    target.strikes += 1;
    if (strike.damage.wall !== 'holed') return;
    target.holes.push(strike);
    target.openAreaM2 += (Math.PI / 4) * ((strike.damage.wallHoleCm ?? 0) / 100) ** 2;
  }

  sealOff(id: string): void {
    this.compartment(id).sealedOff = true;
  }

  /** Opens its hatches again: its air evens out with the rest the next time anything leaks or is read. */
  openHatches(id: string): void {
    this.compartment(id).sealedOff = false;
  }

  /** Closes every hole in a compartment, as a crew's patch does. The air already lost stays lost. */
  patch(id: string): void {
    const target = this.compartment(id);
    target.patched += target.holes.length;
    target.holes = [];
    target.openAreaM2 = 0;
  }

  /** Bodies of air that share one pressure: the open cabins together, and each sealed one alone. */
  private airGroups(): CompartmentCondition[][] {
    const cabins = this.compartments.filter((entry) => entry.kind === 'cabin');
    const open = cabins.filter((entry) => !entry.sealedOff);
    return [...(open.length > 0 ? [open] : []), ...cabins.filter((entry) => entry.sealedOff).map((entry) => [entry])];
  }

  private groupLeak(group: readonly CompartmentCondition[], pressurePa: number): ReturnType<typeof leak> | null {
    const area = group.reduce((sum, entry) => sum + entry.openAreaM2, 0);
    if (area === 0 || pressurePa <= 0) return null;
    return leak({
      holeDiameterM: Math.sqrt((4 * area) / Math.PI), volumeM3: this.groupVolume(group), pressurePa,
      temperatureK: this.temperatureK, dischargeCoefficient: this.dischargeCoefficient
    });
  }

  private groupVolume(group: readonly CompartmentCondition[]): number {
    return group.reduce((sum, entry) => sum + (this.volume.get(entry.id) ?? 0), 0);
  }

  private groupPressure(group: readonly CompartmentCondition[]): number {
    // Cabins that have just been joined even out.
    const volume = this.groupVolume(group);
    return group.reduce((sum, entry) => sum + (entry.pressurePa ?? 0) * (this.volume.get(entry.id) ?? 0), 0) / volume;
  }

  /** Lets the air leak for a time. */
  advance(seconds: number): void {
    for (const group of this.airGroups()) {
      const pressure = this.groupPressure(group);
      const after = this.groupLeak(group, pressure)?.pressureAtPa(seconds) ?? pressure;
      for (const entry of group) entry.pressurePa = after;
    }
  }

  private groupOf(id: string): CompartmentCondition[] {
    const group = this.airGroups().find((entries) => entries.some((entry) => entry.id === id));
    if (!group) throw new Error(`${id} is not a cabin.`);
    return group;
  }

  /** Pressure in a cabin, Pa, with every cabin it is open to. */
  cabinPressurePa(id: string): number {
    return this.groupPressure(this.groupOf(id));
  }

  /** How fast the pressure in a cabin is falling, Pa/s; 0 when it holds. */
  pressureFallPaS(id: string): number {
    const group = this.groupOf(id);
    return this.groupLeak(group, this.groupPressure(group))?.pressureFallPaS ?? 0;
  }

  /**
   * Time until a cabin is down to the pressure a crew may not stay under, s:
   * the crew's "reserve time". Infinity when it holds.
   */
  reserveTimeS(id: string, minimumPa = MINIMUM_CABIN_PRESSURE_PA): number {
    const group = this.groupOf(id);
    const pressure = this.groupPressure(group);
    if (pressure <= minimumPa) return 0;
    return this.groupLeak(group, pressure)?.timeToPressureS(minimumPa) ?? Infinity;
  }

  /**
   * The push of the escaping air, for the attitude physics: each hole a jet
   * straight out along its wall's normal, the spacecraft pushed the other way.
   */
  leakPush(): LeakPush {
    const forceN: Vec3 = [0, 0, 0];
    const torqueNm: Vec3 = [0, 0, 0];
    for (const group of this.airGroups()) {
      const pressurePa = this.groupPressure(group);
      if (pressurePa <= 0) continue;
      for (const hole of group.flatMap((entry) => entry.holes)) {
        const { thrustN } = leak({
          holeDiameterM: (hole.damage.wallHoleCm ?? 0) / 100, volumeM3: 1, pressurePa,
          temperatureK: this.temperatureK, dischargeCoefficient: this.dischargeCoefficient
        });
        const { normal } = this.hull.elements[hole.element];
        const force: Vec3 = [-thrustN * normal[0], -thrustN * normal[1], -thrustN * normal[2]];
        const torque = this.hull.centreOfMassM ? cross(subtract(hole.pointM, this.hull.centreOfMassM), force) : [0, 0, 0];
        for (let k = 0; k < 3; k += 1) { forceN[k] += force[k]; torqueNm[k] += torque[k]; }
      }
    }
    return { forceN, torqueNm };
  }
}
