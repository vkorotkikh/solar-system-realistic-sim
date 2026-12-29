import type { AttitudeSimulation, ControlMode } from './control/attitudeSimulation';
import type { ControlHardware } from './control/controlHardware';
import { PLUME_LEAST_LEVEL } from './control/plumes';
import { driveList } from './models/assembly';
import type { SpacecraftModel } from './models/spacecraftModel';

/** What the panel says about one spacecraft's control system, and which commands it can take now. */
export interface ControlReadout {
  hardware: string;
  mode: string;
  pointing: string;
  store: string;
  propellant: string;
  thrusters: string;
  /** What is published and what is estimated, and what the simulation leaves out. */
  basis: string;
  /** True while a simulation is flying the craft: knocks and the control switch then act on it. */
  flown: boolean;
  /** True when the hardware is steering: a turn can be asked for. */
  steering: boolean;
  canUnload: boolean;
  canReboost: boolean;
  turned: boolean;
  controlOn: boolean;
}

const whole = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });
const tenth = new Intl.NumberFormat('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const DEG = Math.PI / 180;

const MODES: Record<ControlMode, string> = {
  holding: 'Holding its attitude',
  slewing: 'Turning to a new attitude',
  unloading: 'Unloading momentum with thrusters',
  reboost: 'Reboost burn',
  saturated: 'Momentum store full: cannot hold',
  free: 'Turning freely'
};

function plural(count: number, one: string, many: string): string {
  return `${whole.format(count)} ${count === 1 ? one : many}`;
}

/** The hardware in a few words: "4 control moment gyros · 36 thrusters". */
export function hardwareSummary(hardware: ControlHardware | null): string {
  if (!hardware) return 'None: it cannot steer';
  const parts: string[] = [];
  if (hardware.momentum) {
    const [one, several] = hardware.momentum.called
      ?? (hardware.momentum.kind === 'gyros' ? ['control moment gyro', 'control moment gyros'] : ['reaction wheel', 'reaction wheels']);
    parts.push(plural(hardware.momentum.count, one, several));
  }
  if (hardware.torquerAm2) parts.push('magnetic torquers');
  parts.push(hardware.thrusters.length ? plural(hardware.thrusters.length, 'thruster', 'thrusters') : 'no thrusters');
  return parts.join(' · ');
}

/** An angle for the panel: thousandths of a degree below a tenth, hundredths above. */
export function formatAngle(radians: number): string {
  const degrees = Math.abs(radians) / DEG;
  return (degrees < 0.1 ? degrees.toFixed(3) : degrees < 10 ? degrees.toFixed(2) : degrees.toFixed(1)) + '°';
}

/** True when the model has arrays or masts that fold. */
export function canDeploy(model: SpacecraftModel): boolean {
  return driveList(model).some((assembly) => assembly.drive?.kind === 'extend' || assembly.drive?.kind === 'hinge');
}

/**
 * The control readout of a spacecraft. `simulation` is the one flying it, or
 * null while it is drawn as a dot; `coarse` says a simulation exists but the
 * clock is moving too fast for it to follow.
 */
export function controlReadout(hardware: ControlHardware | null, simulation: AttitudeSimulation | null, coarse = false): ControlReadout {
  const summary = hardwareSummary(hardware);
  const notes: string[] = [];
  if (hardware) notes.push(hardware.basis);
  if (!simulation || coarse) {
    return {
      hardware: summary,
      mode: !hardware ? 'Turning on its steering law'
        : coarse ? 'On its steering law: the clock is too fast to follow its dynamics'
          : 'On its steering law: follow it to fly its control system',
      pointing: '—', store: hardware?.momentum ? '—' : 'None', thrusters: hardware?.thrusters.length ? '—' : 'None fitted',
      propellant: hardware?.propellantKg ? `${tenth.format(hardware.propellantKg.value)} kg` : hardware?.thrusters.length ? '—' : 'None carried',
      basis: notes.join(' '), flown: false, steering: false, canUnload: false, canReboost: false, turned: false, controlOn: true
    };
  }
  const { store, thrusters } = simulation;
  const firing = simulation.thrusterDuty.filter((duty) => duty >= PLUME_LEAST_LEVEL).length;
  const left = simulation.propellantLeftKg;
  if (simulation.magneticUnloading === 'assumed') {
    notes.push('No model of the Earth’s magnetic field is loaded, so its torquers are taken to keep up with what the gravity gradient feeds its wheels, within what their strength allows in a usual field.');
  }
  if (simulation.steering) {
    notes.push('Not modelled: air and sunlight torques, the momentum of parts while they move, and the change in balance as propellant is used.');
  }
  return {
    hardware: summary,
    mode: !simulation.steering && hardware ? 'Control off: turning freely' : MODES[simulation.mode],
    pointing: simulation.steering ? formatAngle(simulation.pointingErrorRad) : '—',
    store: store ? `${whole.format(simulation.storeFill * 100)} % of ${whole.format(store.capacityNms)} N·m·s` : 'None',
    propellant: Number.isFinite(left)
      ? `${tenth.format(left)} kg of ${whole.format(left + simulation.propellantUsedKg)} kg`
      : thrusters.length ? `${tenth.format(simulation.propellantUsedKg)} kg used` : 'None carried',
    thrusters: thrusters.length ? `${firing} of ${thrusters.length} firing` : 'None fitted',
    basis: notes.join(' '),
    flown: true,
    steering: simulation.steering,
    canUnload: simulation.steering && simulation.canUnload,
    canReboost: simulation.steering && simulation.canReboost,
    turned: simulation.slewed,
    controlOn: simulation.controlOn
  };
}
