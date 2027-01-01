import { Vector3 } from 'three';
import { expect, it, vi } from 'vitest';
import { drawMomentum, momentumCue } from './pilotHoloMomentum';

function paint(travel: Vector3 | null, front = true) {
  const ctx = {
    save: vi.fn(), restore: vi.fn(), rotate: vi.fn(), translate: vi.fn(), setLineDash: vi.fn(),
    beginPath: vi.fn(), closePath: vi.fn(), arc: vi.fn(), moveTo: vi.fn(), lineTo: vi.fn(),
    fill: vi.fn(), stroke: vi.fn(),
  };
  drawMomentum(ctx as unknown as CanvasRenderingContext2D, momentumCue(travel), front);
  expect(ctx.restore).toHaveBeenCalledTimes(ctx.save.mock.calls.length);
  return ctx;
}

it('paints neither pass for stationary, missing or invalid travel', () => {
  for (const v of [null, new Vector3(), new Vector3(1, NaN, 0), new Vector3(0, 1, Infinity)]) {
    expect(momentumCue(v)).toBeNull();
    for (const front of [false, true]) expect(paint(v, front).beginPath).not.toHaveBeenCalled();
  }
});

it('preserves projected bearing and depth while fitting a unit arrow at every roll angle', () => {
  for (let i = 0; i < 36; i++) {
    const angle = i * Math.PI / 18;
    for (const z of [-2, 0, 2]) {
      const v = new Vector3(Math.cos(angle), Math.sin(angle), z).normalize();
      const { x, y, span, depth } = momentumCue(v)!;
      expect(Math.abs(x)).toBeLessThanOrEqual(96 + 1e-9);
      expect(Math.abs(y)).toBeLessThanOrEqual(59 + 1e-9);
      expect(x / span).toBeCloseTo(Math.cos(angle));
      expect(-y / span).toBeCloseTo(Math.sin(angle));
      expect(depth).toBeCloseTo(v.z);
      expect(momentumCue(v.clone().multiplyScalar(8_000))?.span).toBeCloseTo(span);
    }
  }
});

it('preserves space between the VEL tabs and the head as the arrow foreshortens', () => {
  for (let i = 0; i < 90; i++) {
    const tilt = i * Math.PI / 180;
    const travel = new Vector3(Math.cos(tilt), 0, Math.sin(tilt));
    const { ringX, span, head } = momentumCue(travel)!;
    if (span >= 32) expect(span - head - ringX).toBeGreaterThanOrEqual(12 - 1e-9);
  }
});

it('foreshortens axial motion to a point or cross without inventing a heading', () => {
  for (const x of [0, 1e-7]) {
    const toward = paint(new Vector3(x, 0, 1));
    const away = paint(new Vector3(x, 0, -1));
    for (const mark of [toward, away]) {
      expect(mark.rotate).not.toHaveBeenCalled();
      expect(mark.translate.mock.calls[0][0]).toBeCloseTo(0);
    }
    expect(toward.arc).toHaveBeenCalledTimes(2);
    expect(away.arc).toHaveBeenCalledOnce();
    expect(away.lineTo).toHaveBeenCalledWith(2, 2);
    expect(away.lineTo).toHaveBeenCalledWith(2, -2);
  }
});

it('keeps the in-plane ring open when floating point noise flips the sign of depth', () => {
  for (const z of [-Number.EPSILON, 0, Number.EPSILON]) {
    const mark = paint(new Vector3(0, 1, z));
    expect(mark.rotate).toHaveBeenCalledWith(-Math.PI / 2);
    expect(mark.arc).toHaveBeenCalledOnce();
    expect(mark.lineTo).not.toHaveBeenCalledWith(2, 2);
    expect(mark.setLineDash).not.toHaveBeenCalled();
  }
});

it('puts a dashed receding stem behind the hull and keeps its ring and head visible', () => {
  const travel = new Vector3(1, 1, -1);
  const behind = paint(travel, false);
  expect(behind.rotate).toHaveBeenCalledWith(-Math.PI / 4);
  expect(behind.setLineDash).toHaveBeenCalledOnce();
  expect(behind.stroke).toHaveBeenCalled();
  expect(behind.fill).not.toHaveBeenCalled();
  const over = paint(travel);
  expect(over.arc).toHaveBeenCalled();
  expect(over.closePath).toHaveBeenCalled();
  expect(over.setLineDash).toHaveBeenCalledOnce();
  expect(over.moveTo.mock.calls[0][0]).toBeGreaterThan(0);
  expect(travel).toEqual(new Vector3(1, 1, -1));
});

it('paints an approaching shaft as a solid arrow in the lower left quadrant', () => {
  const travel = new Vector3(-1, -1, 1);
  expect(paint(travel, false).stroke).not.toHaveBeenCalled();
  const toward = paint(travel);
  expect(toward.rotate).toHaveBeenCalledWith(3 * Math.PI / 4);
  expect(toward.setLineDash).not.toHaveBeenCalled();
  expect(toward.lineTo).toHaveBeenCalledWith(expect.closeTo(Math.hypot(59, 59) - 7), 0);
  expect(toward.closePath).toHaveBeenCalled();
});
