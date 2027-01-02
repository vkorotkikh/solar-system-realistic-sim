import type { MarsFlight } from '../marsFlight';

export type Pen = CanvasRenderingContext2D;
export const dark = '#08141e', grid = '#294553', dim = '#97b2bf', white = '#dfebe9';
export const ice = '#86dbe9', mint = '#8cdbb8', amber = '#efb36c', red = '#ff765e';
export const tau = Math.PI * 2, degrees = 180 / Math.PI;

export function label(p: Pen, text: string, x: number, y: number, size: number, ink = white, width?: number) {
  p.font = `bold ${size}px monospace`;
  p.fillStyle = ink;
  p.fillText(text,x,y,width);
}

export function bar(p: Pen, x: number, y: number, w: number, h: number, ink: string) {
  p.fillStyle = ink;
  p.fillRect(x,y,w,h);
}

export function line(p: Pen, x1: number, y1: number, x2: number, y2: number, ink = grid, width = 2) {
  p.beginPath();
  p.moveTo(x1,y1);
  p.lineTo(x2,y2);
  p.strokeStyle = ink;
  p.lineWidth = width;
  p.stroke();
}

export function ring(p: Pen, r: number, ink: string, width = 2) {
  p.beginPath();
  p.arc(0,0,r,0,tau);
  p.strokeStyle = ink;
  p.lineWidth = width;
  p.stroke();
}

export function distance(m: number) {
  if (!Number.isFinite(m)) return '—';
  if (Math.abs(m) < 1000) return m.toFixed(1)+' m';
  return Math.abs(m) < 1e9 ? (m/1000).toFixed(2)+' km' : (m/1e9).toFixed(4)+' Gm';
}

export function speed(mps: number) {
  if (!Number.isFinite(mps)) return '—';
  return Math.abs(mps) < 1000 ? (Math.round(mps*100)/100).toFixed(2)+' m/s' : (mps/1000).toFixed(3)+' km/s';
}

export function guidanceMode(f: MarsFlight) {
  return f.pilot?.active ? f.pilot.mode === 'brake' ? 'AUTO TURN' : 'AUTOPILOT' : f.heading.toUpperCase();
}

export function phase(f: MarsFlight) {
  return f.impact ? 'IMPACT' : f.pilot?.active || f.pilot?.complete ? f.pilot.phase.toUpperCase() : 'MANUAL CONTROL';
}
