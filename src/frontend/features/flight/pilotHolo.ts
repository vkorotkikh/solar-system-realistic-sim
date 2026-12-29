import { Triangle, Vector3, type PerspectiveCamera, type Quaternion } from 'three';
import type { CourseReference } from './courseTypes';
import type { MarsFlight } from './marsFlight';
import type { FlightVehicle } from './vehicles';
import { pilotHoloDrive } from './pilotHoloDrive';
import { pilotHoloModel } from './pilotHoloModel';
import { projectPilotHolo } from './pilotHoloProjection';
import './pilotHolo.css';

type Paint = CanvasRenderingContext2D;
type Drive = ReturnType<typeof pilotHoloDrive>;
const tau = 2 * Math.PI;
const light = new Vector3(-.35, .8, .48).normalize();
const shades = ['#012e478a', '#02496491', '#066d908c', '#0f9ebca3', '#48dbe59c', '#91fffcaf'];

function projector(ctx: Paint, up: Vector3 | null) {
  ctx.save();
  ctx.translate(0, 62);
  const beam = ctx.createLinearGradient(0, 0, 0, -88);
  beam.addColorStop(0, '#54faff52');
  beam.addColorStop(.55, '#13ddff14');
  beam.addColorStop(1, '#18dcff00');
  ctx.fillStyle = beam;
  ctx.beginPath();
  ctx.moveTo(-36, 0);
  ctx.lineTo(-64, -88);
  ctx.lineTo(64, -88);
  ctx.lineTo(36, 0);
  ctx.fill();
  ctx.beginPath();
  for (let i = -4; i <= 4; i++) {
    ctx.moveTo(i * 4 - 1.5, 0);
    ctx.lineTo(i * 13, -88);
    ctx.lineTo(i * 4 + 1.5, 0);
  }
  ctx.fill();

  // A shallow viewing angle flattens the circular emitter and its graduations.
  const tilt = .185;
  ctx.save();
  ctx.scale(1, tilt);
  const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, 70);
  glow.addColorStop(0, '#ceffffbd');
  glow.addColorStop(.28, '#45e9ff50');
  glow.addColorStop(1, '#17bfff00');
  ctx.fillStyle = glow;
  ctx.fillRect(-70, -70, 140, 140);
  ctx.restore();

  ctx.strokeStyle = '#79f9ffd9';
  ctx.lineWidth = .9;
  ctx.beginPath();
  for (const r of [12, 35, 49, 61]) {
    ctx.moveTo(r, 0);
    ctx.ellipse(0, 0, r, r * tilt, 0, 0, tau);
  }
  ctx.shadowBlur = 5;
  ctx.shadowColor = '#16dcff';
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.beginPath();
  for (let i = 0; i < 72; i++) {
    const a = tau * i / 72;
    const x = Math.cos(a), y = tilt * Math.sin(a);
    const r = i % 6 ? 55 : 51;
    ctx.moveTo(r * x, r * y);
    ctx.lineTo(59 * x, 59 * y);
  }
  ctx.stroke();
  // The radial-up index moves around the rim during a bank, even when the
  // camera follows the hull and the projected ship itself stays fixed.
  if (up) {
    const bank = Math.atan2(-up.y, up.x);
    ctx.beginPath();
    ctx.ellipse(0, 0, 61, 61 * tilt, 0, bank - .16, bank + .16);
    ctx.strokeStyle = '#ffdf9f';
    ctx.lineWidth = 2.2;
    ctx.stroke();
  }
  ctx.restore();
}

// Retain projected vertices across frames. The hull is small enough to paint
// its outward-facing panels back to front without another WebGL renderer.
function makeHull(vehicle: FlightVehicle) {
  const model = pilotHoloModel(vehicle);
  const scale = 136 / vehicle.lengthM;
  const points = model.points.map(() => new Vector3());
  const faces = model.faces.map(({ indices, tone }) => ({
    corners: indices.map(i => points[i]), tone, normal: new Vector3(), depth: 0,
  }));
  const visible: typeof faces = [];

  function project(attitude: Quaternion) {
    // Fit near-vertical free-look poses above the emitter without clipping the bow.
    let halfHeight = 0;
    model.points.forEach((p, i) => {
      points[i].copy(p).applyQuaternion(attitude).multiplyScalar(scale);
      halfHeight = Math.max(halfHeight, Math.abs(points[i].y));
    });
    return Math.min(1, 39 / halfHeight);
  }

  function draw(ctx: Paint) {
    visible.length = 0;
    for (const face of faces) {
      const { corners, normal } = face;
      Triangle.getNormal(corners[0], corners[1], corners[2], normal);
      if (normal.z <= 0) continue;
      face.depth = corners.reduce((sum, p) => sum + p.z, 0) / corners.length;
      visible.push(face);
    }
    visible.sort((a, b) => a.depth - b.depth);
    ctx.lineWidth = .72;
    ctx.strokeStyle = '#9afcffd6';
    for (const { corners, tone, normal } of visible) {
      const brightness = Math.max(0, normal.dot(light));
      ctx.fillStyle = tone === 'glass' ? '#ebffff' : tone === 'drive' ? '#031e2dac'
        : shades[Math.round(brightness * 4) + Number(tone === 'detail')];
      ctx.beginPath();
      for (const p of corners) ctx.lineTo(p.x, -p.y);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  }
  return { project, draw, vehicle, scale };
}

function jets(ctx: Paint, attitude: Quaternion, scale: number, drive: Drive, front: boolean) {
  const { power, mode } = drive;
  for (const jet of drive.jets) {
    const direction = jet.direction.clone().applyQuaternion(attitude);
    if ((direction.z >= 0) !== front) continue;
    const p = jet.origin.clone().applyQuaternion(attitude).multiplyScalar(scale);
    const span = (10 + 21 * power) * Math.hypot(direction.x, direction.y);
    const width = 2 + power * 2;
    ctx.save();
    ctx.translate(p.x, -p.y);
    ctx.rotate(Math.atan2(-direction.y, direction.x));
    ctx.shadowColor = mode === 'main' ? '#49f9ff' : '#ffac48';
    ctx.shadowBlur = 8;
    const glow = ctx.createLinearGradient(-width, 0, span, 0);
    glow.addColorStop(0, '#ffffff');
    glow.addColorStop(.26, mode === 'main' ? '#8bffff' : '#fff0b2');
    glow.addColorStop(1, mode === 'main' ? '#28baff00' : '#ff7b2100');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 0, width, Math.PI / 2, 3 * Math.PI / 2);
    ctx.lineTo(span, 0);
    ctx.fill();
    ctx.restore();
  }
}

// Stagger the sight, travel and bow symbols along their projected rays so
// they remain distinct when all three directions coincide at launch.
function rays(ctx: Paint, { sight, travel }: ReturnType<typeof projectPilotHolo>) {
  ctx.lineWidth = 1;
  ctx.strokeStyle = '#9dffd4bc';
  ctx.setLineDash([3, 3]);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(sight.x * 102, -sight.y * 102);
  ctx.stroke();
  ctx.setLineDash([]);
  if (travel) {
    const radius = Math.min(87, 35 / Math.abs(travel.y), 75 / Math.hypot(travel.x, travel.y));
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(travel.x * radius, -travel.y * radius);
    ctx.strokeStyle = '#80eaff';
    ctx.stroke();
  }
}

function symbols(ctx: Paint, bow: Vector3, fit: number, { sight, travel }: ReturnType<typeof projectPilotHolo>) {
  function mark(color: string) {
    ctx.lineWidth = 2.6;
    ctx.strokeStyle = '#021821b8';
    ctx.stroke();
    ctx.lineWidth = 1.25;
    ctx.strokeStyle = color;
    ctx.stroke();
  }

  const x = sight.x * 102, y = -sight.y * 102;
  ctx.beginPath();
  ctx.moveTo(x - 7, y);
  ctx.quadraticCurveTo(x, y - 8, x + 7, y);
  ctx.quadraticCurveTo(x, y + 8, x - 7, y);
  ctx.moveTo(x + 1, y);
  ctx.arc(x, y, 1, 0, tau);
  mark('#9dffd4');
  if (travel) {
    const radius = Math.min(87, 35 / Math.abs(travel.y), 75 / Math.hypot(travel.x, travel.y));
    const x = travel.x * radius, y = -travel.y * radius;
    ctx.beginPath();
    ctx.arc(x, y, 4, 0, tau);
    ctx.moveTo(x - 7, y);
    ctx.lineTo(x - 4, y);
    ctx.moveTo(x + 7, y);
    ctx.lineTo(x + 4, y);
    ctx.moveTo(x, y - 7);
    ctx.lineTo(x, y - 4);
    mark('#80eaff');
  }
  ctx.save();
  const radius = Math.min(74 * fit, 39 / Math.abs(bow.y));
  ctx.translate(bow.x * radius, -bow.y * radius);
  ctx.rotate(Math.atan2(-bow.y, bow.x));
  ctx.beginPath();
  ctx.moveTo(-3, -4.5);
  ctx.lineTo(3, 0);
  ctx.lineTo(-3, 4.5);
  mark('#efffee');
  ctx.restore();
}

const angle = (a: Vector3, b: Vector3) => Math.round(a.angleTo(b) * 180 / Math.PI) + '°';

export function createPilotHolo(host: HTMLElement) {
  const original = host.getAttribute('aria-label');
  const canvas = document.createElement('canvas');
  canvas.className = 'pilot-holo';
  canvas.width = 552;
  canvas.height = 378;
  let ctx: Paint | null = null;
  let hull: ReturnType<typeof makeHull> | undefined;

  function render(f: MarsFlight, camera: PerspectiveCamera, reference: CourseReference) {
    if (!canvas.parentNode) {
      host.append(canvas);
      ctx = canvas.getContext('2d');
      ctx?.setTransform(3, 0, 0, 3, 276, 135);
    }
    const view = projectPilotHolo(f, camera, reference);
    const { attitude, sight, travel, up } = view;
    const drive = pilotHoloDrive(f);
    const bow = new Vector3(0, 0, 1).applyQuaternion(attitude);
    const mode = drive.mode !== 'idle' ? drive.mode + ' thrust'
      : f.brakesSelected && f.brakeDoors < 1 && f.requestedThrust > 0 ? 'brake doors opening' : 'coasting';
    const label = f.vehicle.name + ', ' + mode + '. Bow ' + angle(bow, sight) + ' from sight. '
      + (travel ? 'Bow ' + angle(bow, travel) + ' from travel' : 'No travel direction')
      + ' relative to ' + reference.name + '.';
    if (host.getAttribute('aria-label') !== label) host.setAttribute('aria-label', label);
    if (!ctx) return;
    if (hull?.vehicle !== f.vehicle) hull = makeHull(f.vehicle);
    ctx.clearRect(-92, -45, 184, 126);
    ctx.lineJoin = 'round';
    projector(ctx, up);
    rays(ctx, view);
    const fit = hull.project(attitude);
    ctx.save();
    ctx.scale(fit, fit);
    jets(ctx, attitude, hull.scale, drive, false);
    hull.draw(ctx);
    jets(ctx, attitude, hull.scale, drive, true);
    ctx.restore();
    symbols(ctx, bow, fit, view);
  }

  function dispose() {
    canvas.remove();
    if (original === null) host.removeAttribute('aria-label');
    else host.setAttribute('aria-label', original);
  }
  return { render, dispose };
}
