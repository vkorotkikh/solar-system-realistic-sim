import { Vector3, type Quaternion } from 'three';
import type { pilotHoloDrive } from './pilotHoloDrive';

type Paint = CanvasRenderingContext2D;
type Drive = ReturnType<typeof pilotHoloDrive>;
const tau = 2 * Math.PI;
const tilt = .18;
const rim = 92;
const ticks = Array.from({ length: 72 }, (_, i) => {
  const angle = tau * i / 72;
  const x = Math.cos(angle), y = tilt * Math.sin(angle);
  const r = i % 6 ? 84 : 77;
  return [r * x, r * y, 89 * x, 89 * y];
});

export function drawProjector(ctx: Paint, up: Vector3 | null): void {
  ctx.save();
  ctx.translate(0, 83);

  // The recessed rim keeps the scale legible over illuminated terrain.
  ctx.beginPath();
  ctx.ellipse(0, 0, rim, rim * tilt, 0, 0, tau);
  ctx.fillStyle = '#001e32a3';
  ctx.fill();
  ctx.lineWidth = 1.15;
  ctx.strokeStyle = '#7cefffdd';
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(0, 3, rim, rim * tilt, 0, 0, Math.PI);
  ctx.strokeStyle = '#47c8e77a';
  ctx.stroke();
  ctx.beginPath();
  for (const [x, y, u, v] of ticks) {
    ctx.moveTo(x, y);
    ctx.lineTo(u, v);
  }
  ctx.lineWidth = 1;
  ctx.strokeStyle = '#8afaffb8';
  ctx.stroke();

  ctx.save();
  ctx.scale(1, tilt);
  const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, 76);
  glow.addColorStop(0, '#e7ffffed');
  glow.addColorStop(.25, '#6cfaff94');
  glow.addColorStop(.69, '#16bbde47');
  glow.addColorStop(1, '#11acda00');
  ctx.fillStyle = glow;
  ctx.fillRect(-76, -76, 152, 152);
  ctx.restore();

  const beam = ctx.createLinearGradient(0, 0, 0, -107);
  beam.addColorStop(0, '#54faff52');
  beam.addColorStop(.55, '#13ddff14');
  beam.addColorStop(1, '#18dcff00');
  ctx.fillStyle = beam;
  ctx.beginPath();
  ctx.moveTo(-44, 0);
  ctx.lineTo(-82, -107);
  ctx.lineTo(82, -107);
  ctx.lineTo(44, 0);
  ctx.fill();
  ctx.beginPath();
  for (let i = -4; i <= 4; i++) {
    ctx.moveTo(i * 6 - 1.6, 0);
    ctx.lineTo(i * 17, -107);
    ctx.lineTo(i * 6 + 1.6, 0);
  }
  ctx.fill();

  ctx.beginPath();
  for (const r of [18, 47, 74]) {
    ctx.moveTo(r, 0);
    ctx.ellipse(0, 0, r, r * tilt, 0, 0, tau);
  }
  ctx.strokeStyle = '#9cfbffce';
  ctx.stroke();

  // Only a radial-up direction with a screen projection defines a bank angle.
  if (up && Math.hypot(up.x, up.y) > 1e-6) {
    const bank = Math.atan2(-up.y, up.x);
    ctx.beginPath();
    ctx.ellipse(0, 0, rim, rim * tilt, 0, bank - .12, bank + .12);
    ctx.strokeStyle = '#002735';
    ctx.lineWidth = 4.5;
    ctx.stroke();
    ctx.strokeStyle = '#f3ffff';
    ctx.lineWidth = 2.3;
    ctx.stroke();
  }
  ctx.restore();
}

const direction = new Vector3();
const origin = new Vector3();
export const plumeLength = (power: number) => 9 + 24 * power;

export function drawJets(ctx: Paint, attitude: Quaternion, scale: number, drive: Drive, front: boolean): void {
  drawBank(ctx, attitude, scale, drive, front);
  if (drive.assist) drawBank(ctx, attitude, scale, drive.assist, front);
}

function drawBank(ctx: Paint, attitude: Quaternion, scale: number, drive: Drive, front: boolean): void {
  const brake = drive.mode === 'reverse';
  for (const [i, jet] of drive.jets.entries()) {
    const power = drive.jetPowers?.[i] ?? drive.power;
    if (!(power > 0)) continue;
    direction.copy(jet.direction).applyQuaternion(attitude);
    if ((direction.z >= 0) !== front) continue;
    origin.copy(jet.origin).applyQuaternion(attitude).multiplyScalar(scale);
    const width = 2 + 2.4 * power;
    const span = plumeLength(power) * Math.hypot(direction.x, direction.y);
    ctx.save();
    // When viewed straight aft the plume has no span, so dim throttled mouths too.
    ctx.globalAlpha *= Math.min(1, power / drive.power);
    ctx.translate(origin.x, -origin.y);
    ctx.rotate(Math.atan2(-direction.y, direction.x));

    // Foreshorten the plume but open the nozzle disc as it turns toward us.
    const depth = width * Math.abs(direction.z);
    const glow = ctx.createLinearGradient(0, 0, Math.max(span, depth * 3), 0);
    glow.addColorStop(0, brake ? '#afffdf' : '#87faff');
    glow.addColorStop(.3, brake ? '#52ffbae6' : '#42e9ffe6');
    glow.addColorStop(1, brake ? '#4ef9aa00' : '#1aabff00');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.ellipse(0, 0, depth, width, 0, 0, tau);
    ctx.moveTo(0, -width);
    ctx.quadraticCurveTo(span * .35, -width, span, 0);
    ctx.quadraticCurveTo(span * .35, width, 0, width);
    ctx.fill();

    ctx.fillStyle = '#f4ffff';
    ctx.beginPath();
    ctx.ellipse(0, 0, depth * .7, width * .7, 0, 0, tau);
    ctx.moveTo(0, -width * .6);
    ctx.lineTo(span * .61, 0);
    ctx.lineTo(0, width * .6);
    ctx.fill();

    // A pair of transverse bands distinguishes brake jets even without color.
    if (brake && span > 8) {
      ctx.beginPath();
      for (const fraction of [.35, .56]) {
        const x = span * fraction;
        ctx.moveTo(x, -width);
        ctx.lineTo(x, width);
      }
      ctx.lineWidth = 1.4;
      ctx.strokeStyle = '#bcffdf';
      ctx.stroke();
    }
    ctx.restore();
  }
}
