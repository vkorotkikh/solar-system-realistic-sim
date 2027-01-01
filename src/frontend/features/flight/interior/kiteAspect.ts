// An oblique view starts halfway between a face and its diagonal.
const diagonal = Math.tan(Math.PI / 8);

/** Observer location, from camera minus orbit target in Kite's body frame. */
export function kiteAspect(x: number, y: number, z: number): string {
  const strongest = Math.max(Math.abs(x), Math.abs(y), Math.abs(z));
  if (!strongest || !Number.isFinite(strongest)) return '—';
  const threshold = strongest * diagonal;
  // A fixed order keeps the labels still as two equally visible faces trade places.
  const faces = [];
  if (Math.abs(x) >= threshold) faces.push(x > 0 ? 'Starboard' : 'Port');
  if (Math.abs(y) >= threshold) faces.push(y > 0 ? 'Dorsal' : 'Ventral');
  if (Math.abs(z) >= threshold) faces.push(z > 0 ? 'Bow' : 'Stern');
  return faces.join(' · ');
}
