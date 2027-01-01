import type { MarsFlight } from './marsFlight';
import { supportsDriveAssist } from './vehicles';

function limit(f: MarsFlight) {
  return f.brakesSelected ? f.brakeMaxG : f.vehicle.maxGravityG;
}

export function hasDriveAssist({ vehicle }: MarsFlight) {
  return supportsDriveAssist(vehicle);
}

/** On means armed. Show the bank adding counterthrust and its axial contribution. */
export function driveAssistStatus(f: Pick<MarsFlight, 'driveAssist' | 'assistBrakeG' | 'assistMainG'>, available: boolean) {
  if (!available) return 'Locked';
  if (!f.driveAssist) return 'Off';
  const brakes = f.assistBrakeG;
  const g = brakes || f.assistMainG;
  if (!g) return 'On';
  return (brakes ? 'Brakes ' : 'Mains ') + (g < .01 ? '<0.01' : g.toFixed(2)) + ' g';
}

/** Use the same interlocks for button state and commands, including keyboard input. */
export function throttleControls(f: MarsFlight) {
  const manual = !f.route && !f.pilot?.active && !f.impact && !f.driveLocked && f.propellant > 0;
  return {
    less: manual && f.demand !== 0,
    more: manual && Math.abs(f.demand) < limit(f),
    toggle: manual,
    brake: manual && f.brakeMaxG > 0,
    mix: manual && hasDriveAssist(f),
  };
}

export type ThrottleAction = keyof ReturnType<typeof throttleControls>;

function step(f: MarsFlight, increase: boolean) {
  // Stop at 1 g in either direction. Keep fine steps throughout reverse thrust.
  const g = Math.abs(f.demand);
  const highStep = f.brakesSelected ? .1 : 1;
  const next = increase ? (g < 1 ? Math.min(1, g + .1) : g + highStep)
    : g > 1 ? Math.max(1, g - highStep) : Math.max(0, g - .1);
  const magnitude = Math.min(limit(f), Math.round(next * 100) / 100);
  return magnitude && f.brakesSelected ? -magnitude : magnitude;
}

export function createPilotThrottle() {
  const previous = new WeakMap<MarsFlight, number>();
  const resume = (f: MarsFlight) => previous.get(f) ?? Math.min(.38, f.vehicle.maxGravityG);

  function request(f: MarsFlight, g: number) {
    f.stopNavigation();
    f.demand = g;
    if (f.demand > 0) previous.set(f, f.demand);
  }

  // The drawer can change orbit cruise. Only an explicit cut (including X)
  // may cancel guidance. Automated burns never replace a manual resume setting.
  function burn(f: MarsFlight, g: number) {
    if (f.impact || !Number.isFinite(g) || g < 0) return false;
    if (g && (f.route || f.driveLocked || !f.propellant || (f.pilot?.active && f.pilot.mode !== 'orbit'))) return false;
    if (g && f.pilot?.active) f.setCruiseG(g);
    else request(f, Math.min(g, f.vehicle.maxGravityG));
    return true;
  }

  function command(f: MarsFlight, action: ThrottleAction) {
    if (!throttleControls(f)[action]) return false;
    if (action === 'mix') f.driveAssist = !f.driveAssist;
    else if (action === 'brake') f.setBrakes(!f.brakesSelected);
    else if (action === 'toggle') request(f, f.demand ? 0 : resume(f));
    else request(f, step(f, action === 'more'));
    return true;
  }

  return { burn, command, resume };
}
