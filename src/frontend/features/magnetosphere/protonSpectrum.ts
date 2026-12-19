import { Vector3 } from 'three';
import { LAUNCH_RE, MAX_ENERGY_MEV, MIN_ENERGY_MEV, type ProtonInput } from './protons';

export type ProtonEnergy = number | 'mixed';
export const BEAM_COUNT = 11;
const CORE_COUNT = 5;
const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));

function phase(seconds: number, hours: number): number {
  const period = hours * 3600;
  return 2 * Math.PI * ((seconds % period) / period);
}

/**
 * Synthetic solar energetic protons, separate from the keV bulk wind. The
 * range spans STEREO/IMPACT proton channels and the much rarer GeV protons
 * detected by PAMELA in December 2006. Equal log bins deliberately emphasize
 * high energies for comparison. The sample carries no flux weights.
 * https://stereo-ssc.nascom.nasa.gov/publications/stereo_pdmp.pdf#page=18
 * https://arxiv.org/abs/1107.4519 (doi:10.1088/0004-637X/742/2/102)
 *
 * Signed TDB seconds since J2000 select the launch independently of playback
 * history. Directions, offsets and modulation periods are illustrative.
 */
export function protonLaunch(
  index: number, energy: ProtonEnergy, simulationSeconds: number,
): Pick<ProtonInput, 'startRe' | 'direction' | 'energyMeV'> {
  if (!Number.isInteger(index) || index < 0 || index >= BEAM_COUNT || !Number.isFinite(simulationSeconds)) {
    throw new RangeError('Expected a valid beam index and finite simulation time');
  }
  if (energy !== 'mixed' && !(energy >= MIN_ENERGY_MEV && energy <= MAX_ENERGY_MEV)) {
    throw new RangeError('Proton energy outside the supported range');
  }

  const angle = index * GOLDEN_ANGLE;
  const fast = phase(simulationSeconds, 13 + 0.57 * index);
  const slow = phase(simulationSeconds, 38 + 1.3 * index);

  // Select intercepts on x = 0, then project back to the sunward plane.
  // Five rays pass within 0.94 Re in the straight control. The others miss
  // even at the steepest incidence (<4 degrees from the −X direction).
  const wobble = Math.sin(fast + angle);
  const radius = index < CORE_COUNT
    ? 0.2 + 0.16 * index + 0.09 * wobble
    : 1.7 + 0.72 * (index - CORE_COUNT) + 0.28 * wobble;
  const azimuth = angle + slow;
  const slopeY = 0.045 * Math.sin(fast - 2 * angle);
  const slopeZ = 0.045 * Math.cos(slow + 3 * angle);
  const startRe = new Vector3(
    LAUNCH_RE,
    radius * Math.cos(azimuth) - LAUNCH_RE * slopeY,
    radius * Math.sin(azimuth) - LAUNCH_RE * slopeZ,
  );
  const direction = new Vector3(-1, slopeY, slopeZ).normalize();

  // Permute bins relative to impact radius. Stay just inside each bin so
  // adjacent energies remain distinct even for staggered launch epochs.
  const bin = (7 * index) % BEAM_COUNT;
  const within = 0.5 + 0.49 * Math.sin(fast + 2 * angle + Math.sin(slow));
  const energyMeV = energy === 'mixed'
    ? MIN_ENERGY_MEV * (MAX_ENERGY_MEV / MIN_ENERGY_MEV) ** ((bin + within) / BEAM_COUNT)
    : energy;
  return { startRe, direction, energyMeV };
}
