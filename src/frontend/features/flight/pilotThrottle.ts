import type { MarsFlight } from './marsFlight';

function limit(f: MarsFlight) {
  return f.brakesSelected ? f.brakeMaxG : f.vehicle.maxGravityG;
}

export function hasDriveAssist({ vehicle }: MarsFlight) {
  return vehicle.nozzles.length > 1 || (vehicle.brakes?.mountsM.length ?? 0) > 1;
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
  // Stop at 1 g in either direction, even after a fine adjustment in the drawer.
  const g = Math.abs(f.demand);
  const next = increase ? (g < 1 ? Math.min(1, g + .1) : g + 1)
    : g > 1 ? Math.max(1, g - 1) : Math.max(0, g - .1);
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
