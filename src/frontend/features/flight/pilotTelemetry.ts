import type { Quaternion, Vector3 } from 'three';
import type { CourseReference } from './courseTypes';
import { flightMotion } from './flightMotion';
import type { MarsFlight } from './marsFlight';

function measure(value: number, distance: boolean) {
  if (!Number.isFinite(value)) return { amount: '—', unit: '' };
  const abs = Math.abs(value);
  const step = abs >= 1e11 ? 1e9 : abs >= 1e8 ? 1e6 : abs >= 1000 ? 1000 : 1;
  const unit = (step === 1e9 ? 'Gm' : step === 1e6 ? 'Mm' : step === 1000 ? 'km' : 'm') + (distance ? '' : '/s');
  const digits = distance ? (abs >= step * 10000 ? 0 : 1) : (step === 1 ? 1 : abs >= step * 1000 ? 2 : 3);
  return { amount: (value / step).toFixed(digits), unit };
}
export function speedLabel(speed: number) {
  const { amount, unit } = measure(speed, false);
  return (amount + ' ' + unit).trim();
}

/** Hull +Z points forward. Looking down +Z, starboard is -X. */
export function hullMotion(relativeVelocity: Vector3, orientation: Quaternion) {
  const v = relativeVelocity.clone().applyQuaternion(orientation.clone().invert());
  return { forward: v.z, starboard: -v.x, up: v.y };
}

/** The hull (not the gaze or the requested turn) defines lateral drift.
 * Use centre-to-centre range in transit and surface clearance near a planet.
 * Traffic has no geographic altitude. Keep the chart and hologram in this frame. */
export function pilotTelemetry(f: MarsFlight, reference: CourseReference) {
  const { velocity, radial, across } = flightMotion(f, reference);
  const speed = velocity.length();
  const range = f.position.distanceTo(reference.centre);
  const local = f.localBody?.name === reference.name;
  const lateral = velocity.clone().cross(f.bow).length();
  const drift = speed > .1 ? (velocity.angleTo(f.bow) * 180 / Math.PI).toFixed(1) + '°' : '—';
  // Use the diamond's bearing from the bow. turnRemaining also includes roll.
  const aimAngle = f.aim.lengthSq() ? f.bow.angleTo(f.aim) * 180 / Math.PI : 0;
  const steering = !f.impact && aimAngle >= .1;
  const manualTurn = steering && f.heading === 'manual' && !f.route && !f.pilot?.active
    ? aimAngle.toFixed(1) + '°' : '';
  const trend = Math.abs(radial) < .05 ? 'STEADY' : radial < 0 ? 'CLOSING' : 'RECEDING';
  return {
    frame: reference.name.toUpperCase(), local, drift, steering, manualTurn, trend,
    speed: measure(speed, false), distance: measure(local ? range - reference.radius : range, true),
    lateral: speedLabel(lateral), crossing: speedLabel(across), rate: speedLabel(Math.abs(radial)),
    momentum: Number.isFinite(speed) ? (speed * f.mass).toExponential(2) + ' kg·m/s' : '—',
  };
}
