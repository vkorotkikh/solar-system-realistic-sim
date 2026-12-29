import { AU_KM } from '../../../constants';

/**
 * Project a transverse velocity at the Sun's depth into CSS pixels.
 * Individual wind parcels have different depths and angles to the eye.
 */
export function windMotionLabel(
  meanKmS: number | null, depthAu: number, heightPx: number,
  verticalFovDeg: number, secondsPerSecond: number, reducedMotion: boolean,
): string {
  if (meanKmS === null || !Number.isFinite(meanKmS) || meanKmS <= 0) return '';
  const speed = Math.round(meanKmS) + ' km/s Parker mean';
  if (reducedMotion) return speed + ' · Reduced motion holds tracers still';
  if (!secondsPerSecond) return speed + ' · Clock stopped';
  if (!(depthAu > 0 && heightPx > 0 && verticalFovDeg > 0 && verticalFovDeg < 180)) return speed;
  const heightKm = 2 * depthAu * AU_KM * Math.tan(verticalFovDeg * Math.PI / 360);
  const pixelsPerSecond = heightPx * meanKmS * Math.abs(secondsPerSecond) / heightKm;
  if (!Number.isFinite(pixelsPerSecond)) return speed;
  const estimate = pixelsPerSecond < 0.001 ? '<0.001' : '≈' + Number(pixelsPerSecond.toPrecision(2));
  return speed + ' · ' + estimate + ' px/s sideways at the Sun’s distance';
}
