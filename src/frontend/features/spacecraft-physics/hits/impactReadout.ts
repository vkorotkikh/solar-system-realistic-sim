import { PA_PER_MMHG } from '../cabin/depressurisation';
import { bumperOf, type Shield } from '../hull/shields';
import type { Strike } from '../impact/strikes';
import type { ModuleFigures } from './impactBench';

/** The words of the impact panel. Kept apart from the page so that they can be tested. */
const whole = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });
const two = new Intl.NumberFormat('en-US', { maximumSignificantDigits: 2 });

/** A size in millimetres from centimetres: "0.5 mm", "12 mm". */
export function millimetres(cm: number): string {
  return two.format(cm * 10) + ' mm';
}

/** A time in the largest unit that fits: "42 s", "3.8 hours", "12 days". */
export function duration(seconds: number): string {
  if (!Number.isFinite(seconds)) return 'No limit: it holds its air';
  if (seconds < 90) return `${whole.format(seconds)} s`;
  if (seconds < 5_400) return `${whole.format(seconds / 60)} minutes`;
  if (seconds < 172_800) return `${two.format(seconds / 3_600)} hours`;
  if (seconds < 86_400 * 730) return `${whole.format(seconds / 86_400)} days`;
  return 'More than two years';
}

export interface StrikeReadout {
  /** One or two sentences on what happened, for the panel's message. */
  headline: string;
  shield: string;
  bumper: string;
  wall: string;
  limit: string;
  push: string;
}

export function strikeReadout(strike: Strike, shield: Shield, moduleName: string, velocityMS: readonly number[]): StrikeReadout {
  const { impact, damage } = strike;
  const particle = `A ${millimetres(impact.diameterCm)} particle at ${two.format(impact.speedKmS)} km/s`;
  const plate = bumperOf(shield) ? 'the outer plate' : 'the wall';
  const headline = damage.wall === 'holed'
    ? `${moduleName} is holed. ${particle} went through its shield.`
    : damage.wall === 'untouched'
      ? `${moduleName} held. ${particle} did not get through ${plate}.`
      : `${moduleName} held. ${particle} ${damage.bumper ? 'went through the outer plate and was stopped behind it' : 'left a crater'}.`;
  return {
    headline,
    shield: shield.name,
    bumper: !damage.bumper ? 'None on this shield'
      : damage.bumper.holed ? `Holed, ${millimetres(damage.bumper.holeCm ?? 0)} across` : 'Marked, not holed',
    wall: damage.wall === 'holed' ? `Holed, about ${millimetres(damage.wallHoleCm ?? 0)} across`
      : damage.wall === 'untouched' ? 'Untouched'
        : damage.craterDepthCm === null ? 'Still whole' : `Crater ${millimetres(damage.craterDepthCm)} deep, still whole`,
    limit: `${millimetres(damage.limitCm)} across, at this speed and angle`,
    push: `${two.format(Math.hypot(...strike.impulseNs))} N·s · ${two.format(Math.hypot(...velocityMS) * 1_000)} mm/s`
  };
}

export interface CabinReadout {
  hits: string;
  holes: string;
  pressure: string;
  falling: string;
  reserve: string;
}

export function cabinReadout(figures: ModuleFigures): CabinReadout {
  const mmHg = figures.pressurePa / PA_PER_MMHG;
  const fall = (figures.pressureFallPaS * 3_600) / PA_PER_MMHG;
  const patched = figures.patched ? ` · ${figures.patched} patched` : '';
  return {
    hits: `${whole.format(figures.hits)} here · ${whole.format(figures.hitsInAll)} in all`,
    holes: `${whole.format(figures.openHoles)} open${patched}`,
    pressure: `${whole.format(mmHg)} mmHg`,
    falling: figures.pressureFallPaS > 0 ? `${two.format(fall)} mmHg an hour` : 'Not falling',
    reserve: figures.reserveTimeS === 0 ? 'Past it: the crew must leave' : duration(figures.reserveTimeS)
  };
}

/** "One beaten shield in about 4,100 years". */
export function riskReadout(perYear: number | null): string {
  if (perYear === null) return 'Not given for this craft alone';
  return `One beaten shield in about ${two.format(1 / perYear)} years`;
}
