import type { Vector3 } from 'three';

type Paint = CanvasRenderingContext2D;
const ink = '#021821';
const cyan = '#80eaff';
const depthTolerance = .01;
const minArrowSpan = 32;

// Fit one unit ray inside the projector. A common scale on both axes preserves
// its bearing, including when a nearly vertical ray needs the shorter limit.
export function momentumCue(travel: Vector3 | null) {
  if (!travel) return null;
  const length = travel.length();
  if (!length || !Number.isFinite(length)) return null;
  const scale = Math.min(118 / length, 96 / Math.abs(travel.x), 59 / Math.abs(travel.y));
  const x = travel.x * scale, y = -travel.y * scale;
  const span = Math.hypot(x, y);
  const head = Math.min(14, span / 4);
  // Reserve room for the ring tabs and their dark keyline on short arrows.
  const ringScale = Math.max(.35, Math.min(.55, 1 - (head + 12) / span));
  return { x, y, span, head, depth: travel.z / length, ringX: x * ringScale, ringY: y * ringScale };
}

function outline(ctx: Paint, width: number) {
  ctx.lineWidth = width + 2.4;
  ctx.strokeStyle = ink;
  ctx.stroke();
  ctx.lineWidth = width;
  ctx.strokeStyle = cyan;
  ctx.stroke();
}

// The three tabs match the visor's VEL symbol. The point of the arrow seen
// end-on is a dot, its departing tail a cross. Keep the symbol screen upright.
function ring(ctx: Paint, depth: number) {
  ctx.beginPath();
  ctx.arc(0, 0, 5, 0, 2 * Math.PI);
  ctx.fillStyle = ink;
  ctx.fill();
  ctx.moveTo(-9, 0);
  ctx.lineTo(-5, 0);
  ctx.moveTo(5, 0);
  ctx.lineTo(9, 0);
  ctx.moveTo(0, -9);
  ctx.lineTo(0, -5);
  outline(ctx, 1.5);

  // A narrow dead band keeps the in-plane glyph open through rounding noise.
  if (depth > depthTolerance) {
    ctx.beginPath();
    ctx.arc(0, 0, 2.1, 0, 2 * Math.PI);
    ctx.fillStyle = '#efffff';
    ctx.fill();
  } else if (depth < -depthTolerance) {
    ctx.beginPath();
    ctx.moveTo(-2, -2);
    ctx.lineTo(2, 2);
    ctx.moveTo(-2, 2);
    ctx.lineTo(2, -2);
    ctx.strokeStyle = '#efffff';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
}

function arrowhead(ctx: Paint, length: number) {
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(-length, -.46 * length);
  ctx.lineTo(-.62 * length, 0);
  ctx.lineTo(-length, .46 * length);
  ctx.closePath();
  ctx.lineWidth = 2.6;
  ctx.strokeStyle = ink;
  ctx.stroke();
  ctx.fillStyle = '#36d4ff';
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(-length, -.46 * length);
  ctx.lineTo(-.62 * length, 0);
  ctx.fillStyle = '#efffff';
  ctx.fill();
}

// Depth-sort the stem against the hull, but always lift the arrowhead and
// ring above it. End-on travel has no reliable screen direction for a head.
export function drawMomentum(ctx: Paint, cue: ReturnType<typeof momentumCue>, front: boolean) {
  if (!cue) return;
  const { x, y, span, head, depth } = cue;
  const receding = depth < -depthTolerance;
  if (!front && (!receding || span < minArrowSpan)) return;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (span >= minArrowSpan) {
    ctx.save();
    ctx.rotate(Math.atan2(y, x));
    const hidden = receding && front;
    if (!hidden || span >= 48) {
      ctx.save();
      if (receding) ctx.setLineDash([5, 4]);
      // Repeat the last section as a faint hidden line when the hull
      // obscures the receding shaft, particularly when flying straight.
      const start = hidden ? Math.hypot(cue.ringX, cue.ringY) : 0;
      if (hidden) {
        ctx.lineDashOffset = start;
        ctx.globalAlpha = .7;
      }
      ctx.beginPath();
      ctx.moveTo(start, 0);
      ctx.lineTo(span - head / 2, 0);
      outline(ctx, 1.8);
      ctx.restore();
    }
    if (front) {
      ctx.translate(span, 0);
      arrowhead(ctx, head);
    }
    ctx.restore();
  }
  if (front) {
    ctx.translate(cue.ringX, cue.ringY);
    ring(ctx, depth);
  }
  ctx.restore();
}
