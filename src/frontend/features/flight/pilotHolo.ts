import { Vector3, type PerspectiveCamera } from 'three';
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

function sightLine(ctx: Paint, sight: Vector3) {
  ctx.save();
  ctx.lineWidth = 1.3;
  ctx.strokeStyle = '#9dffd4d6';
  ctx.setLineDash([3, 4]);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(sight.x * 132, -sight.y * 132);
  ctx.stroke();
  ctx.restore();
}

// Keep the pilot's eye and the bow distinct from the velocity arrow even
// in the initial steady, forward-facing view.
function symbols(ctx: Paint, bow: Vector3, fit: number, sight: Vector3, cue: ReturnType<typeof momentumCue>) {
  const x = sight.x * 136, y = -sight.y * 136;
  ctx.beginPath();
  ctx.moveTo(x - 8, y);
  ctx.quadraticCurveTo(x, y - 10, x + 8, y);
  ctx.quadraticCurveTo(x, y + 10, x - 8, y);
  ctx.moveTo(x + 1.5, y);
  ctx.arc(x, y, 1.5, 0, Math.PI * 2);
  mark(ctx, '#9dffd4');

  const radius = Math.min(98 * fit, 49 / Math.abs(bow.y));
  const bx = bow.x * radius, by = -bow.y * radius;
  // Open the chevron into two wings around an overlapping cue. Moving
  // the symbol sideways would imply a bearing error during a straight burn.
  const gap = cue ? Math.min(12, Math.max(0,
    18 - Math.hypot(cue.ringX - bx, cue.ringY - by),
    24 - Math.hypot(cue.x - bx, cue.y - by))) : 0;
  ctx.save();
  ctx.translate(bx, by);
  ctx.beginPath();
  if (Math.hypot(bx, by) < 1) {
    // No lateral bearing exists when the bow lies on the miniature's view axis.
    ctx.arc(0, 0, 12, 0, Math.PI * 2);
  } else {
    ctx.rotate(Math.atan2(-bow.y, bow.x));
    for (const side of [-1, 1]) {
      ctx.moveTo(-3, side * (gap + 5));
      ctx.lineTo(3, side * gap);
    }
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

  function render(f: MarsFlight, camera: PerspectiveCamera, reference: CourseReference) {
    if (!canvas.parentNode) {
      host.append(canvas);
      ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.setTransform(resolution, 0, 0, resolution, canvas.width / 2, top * resolution);
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
      }
    }
    const { attitude, sight, travel, up } = projectPilotHolo(f, camera, reference);
    const drive = pilotHoloDrive(f);
    const bow = new Vector3(0, 0, 1).applyQuaternion(attitude);
    const mode = drive.mode !== 'idle' ? drive.mode + ' thrust'
      : f.brakesSelected && f.brakeDoors < 1 && f.requestedThrust > 0 ? 'brake doors opening' : 'coasting';
    const label = f.vehicle.name + ', ' + mode + '. Bow ' + angle(bow, sight) + ' from sight. '
      + (travel ? 'Bow ' + angle(bow, travel) + ' from travel' : 'No travel direction')
      + ' relative to ' + reference.name + '.';
    if (host.getAttribute('aria-label') !== label) host.setAttribute('aria-label', label);
    if (!ctx) return;
    if (hull?.vehicle !== f.vehicle) hull = makeHull(f.vehicle, hullResolution);
    ctx.clearRect(-width / 2, -top, width, height);
    ctx.lineJoin = 'round';
    drawProjector(ctx, up);
    sightLine(ctx, sight);
    const cue = momentumCue(travel);
    drawMomentum(ctx, cue, false);
    const fit = hull.project(attitude);
    ctx.save();
    ctx.scale(fit, fit);
    drawJets(ctx, attitude, hull.scale, drive, false);
    hull.draw(ctx);
    drawJets(ctx, attitude, hull.scale, drive, true);
    ctx.restore();
    symbols(ctx, bow, fit, sight, cue);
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
