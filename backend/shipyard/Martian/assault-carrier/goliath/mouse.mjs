// Source convention, expressed in radians per unit of browser mouse movement.
// A browser may apply platform pointer scaling before delivering a delta.
const unit = .022 * Math.PI / 180;
export const minSensitivity = .05;
export const maxSensitivity = 8;
export const defaultSensitivity = 3.91; // Approximately half the old .003 rad gain.
const key = 'goliath.controls';
const limit = n => Math.max(minSensitivity,Math.min(maxSensitivity,n));

export function createMouseSettings() {
  const preference = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
  let sensitivity = defaultSensitivity, invertY = false, reducedMotion;
  try {
    const saved = JSON.parse(localStorage.getItem(key));
    if (Number.isFinite(saved?.sensitivity)) sensitivity=limit(saved.sensitivity);
    invertY = saved?.invertY===true;
    if (typeof saved?.reducedMotion==='boolean') reducedMotion=saved.reducedMotion;
  } catch { /* Storage can be unavailable when running the downloaded HTML. */ }
  function save() {
    try { localStorage.setItem(key,JSON.stringify({sensitivity,invertY,reducedMotion})); }
    catch { /* The current session still uses the new values. */ }
  }
  return {
    get sensitivity() { return sensitivity; },
    get gain() { return sensitivity*unit; },
    get invertY() { return invertY; },
    get reducedMotion() { return reducedMotion ?? !!preference?.matches; },
    setSensitivity(value) {
      if (!Number.isFinite(value)) return;
      sensitivity = limit(value);
      save();
    },
    setInvertY(value) { invertY = !!value; save(); },
    setReducedMotion(value) { reducedMotion = !!value; save(); },
  };
}
