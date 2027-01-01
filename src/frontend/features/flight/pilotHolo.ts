import type { Vector3, PerspectiveCamera } from 'three';
import type { CourseReference } from './courseTypes';
import type { MarsFlight } from './marsFlight';
import { pilotHoloDrive } from './pilotHoloDrive';
import { drawJets, drawProjector } from './pilotHoloEmitter';
import { drawMomentum, momentumCue } from './pilotHoloMomentum';
import { projectPilotHolo } from './pilotHoloProjection';
import { makeHull } from './pilotHoloSurface';
import './pilotHolo.css';

type Paint = CanvasRenderingContext2D;
// Supersample thin hull edges before compositing the 3× visor image.
const hullResolution = 4;
const resolution = 3;
const width = 258, height = 174, top = 67;

function mark(ctx: Paint, color: string) {
  ctx.lineWidth = 3.5;
  ctx.strokeStyle = '#021821da';
  ctx.stroke();
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = color;
  ctx.stroke();
}

// Four identical drives can look level after a quarter turn. The triangle
// follows the top of the hull against fixed ecliptic ticks every 15°.
function rollScale(ctx: Paint, roll: number) {
  ctx.save();
  ctx.beginPath();
  for (let i = 0; i < 24; i++) {
    ctx.moveTo(0, -64);
    ctx.lineTo(0, i % 6 === 0 ? -56 : i % 2 === 0 ? -59 : -62);
    ctx.rotate(Math.PI / 12);
  }
  mark(ctx, '#89dae7ba');
  ctx.rotate(roll);
  ctx.beginPath();
  ctx.moveTo(0, -54);
  ctx.lineTo(-5, -64);
  ctx.lineTo(5, -64);
  ctx.closePath();
  ctx.lineWidth = 2.4;
  ctx.strokeStyle = '#021821';
  ctx.stroke();
  ctx.fillStyle = '#aaffd9';
  ctx.fill();
  ctx.restore();
}

function bowMarker(ctx: Paint, bow: Vector3, fit: number, cue: ReturnType<typeof momentumCue>) {
  const radius = Math.min(98 * fit, 49 / Math.abs(bow.y));
  const bx = bow.x * radius, by = -bow.y * radius;
  // End-on there is no lateral bearing. Keep the centre clear for velocity.
  if (Math.hypot(bx, by) < 1) return;
  // Open the chevron into two wings around an overlapping cue. Moving
  // the symbol sideways would imply a bearing error during a straight burn.
  const gap = cue ? Math.min(12, Math.max(0,
    18 - Math.hypot(cue.ringX - bx, cue.ringY - by),
    24 - Math.hypot(cue.x - bx, cue.y - by))) : 0;
  ctx.save();
  ctx.translate(bx, by);
  ctx.beginPath();
  ctx.rotate(Math.atan2(-bow.y, bow.x));
  for (const side of [-1, 1]) {
    ctx.moveTo(-3, side * (gap + 5));
    ctx.lineTo(3, side * gap);
  }
  mark(ctx, '#efffee');
  ctx.restore();
}

const angle = (a: Vector3, b: Vector3) => Math.round(a.angleTo(b) * 180 / Math.PI) + '°';

export function createPilotHolo(host: HTMLElement) {
  const original = host.getAttribute('aria-label');
  const canvas = document.createElement('canvas');
  canvas.className = 'pilot-holo';
  canvas.width = width * resolution;
  canvas.height = height * resolution;
  let ctx: Paint | null = null;
  let hull: ReturnType<typeof makeHull> | undefined;

  function render(f: MarsFlight, camera: PerspectiveCamera, reference: CourseReference, defence = 1) {
    if (!canvas.parentNode) {
      host.append(canvas);
      ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.setTransform(resolution, 0, 0, resolution, canvas.width / 2, top * resolution);
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
      }
    }
    const { attitude, bow, sight, sternRoll, travel, up } = projectPilotHolo(f, camera, reference);
    const drive = pilotHoloDrive(f);
    const mode = drive.assist ? 'main thrust with shoulder brake assist'
      : drive.mode !== 'idle' ? drive.mode + ' thrust'
      : f.brakesSelected && f.brakeDoors < 1 && f.requestedThrust > 0 ? 'brake doors opening' : 'coasting';
    const roll = sternRoll === null ? '' : 'Aft view. Roll ' + Math.round(sternRoll * 180 / Math.PI) + '°. ';
    const mounts = f.vehicle.id !== 'kite' ? '' : defence === 1 ? 'PDCs deployed. '
      : defence === 0 ? 'PDCs stowed. ' : 'PDCs moving. ';
    const label = f.vehicle.name + ', ' + mode + '. ' + mounts + roll + 'Bow ' + angle(bow, sight) + ' from sight. '
      + (travel ? 'Bow ' + angle(bow, travel) + ' from travel' : 'No travel direction')
      + ' relative to ' + reference.name + '.';
    if (host.getAttribute('aria-label') !== label) host.setAttribute('aria-label', label);
    if (!ctx) return;
    if (hull?.vehicle !== f.vehicle) hull = makeHull(f.vehicle, hullResolution);
    ctx.clearRect(-width / 2, -top, width, height);
    ctx.lineJoin = 'round';
    drawProjector(ctx, up);
    const cue = momentumCue(travel);
    drawMomentum(ctx, cue, false);
    const fit = hull.project(attitude, defence);
    ctx.save();
    ctx.scale(fit, fit);
    drawJets(ctx, attitude, hull.scale, drive, false);
    hull.draw(ctx);
    drawJets(ctx, attitude, hull.scale, drive, true);
    ctx.restore();
    if (sternRoll !== null) rollScale(ctx, sternRoll);
    else bowMarker(ctx, bow, fit, cue);
    drawMomentum(ctx, cue, true);
  }

  function dispose() {
    canvas.remove();
    hull = undefined;
    if (original === null) host.removeAttribute('aria-label');
    else host.setAttribute('aria-label', original);
  }
  return { render, dispose };
}
