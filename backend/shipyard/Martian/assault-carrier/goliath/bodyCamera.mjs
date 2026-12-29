import { MathUtils } from 'three';

export function bodyCamera() {
  const reduce = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
  let mounted, brace=0, recovery=0;

  function reset() {
    mounted = undefined;
    brace = recovery = 0;
  }

  // Apply after lookAt. Leave the horizon steady through every stride and
  // let the visor's aim transition own the field of view.
  function update(camera,crew,dt,{inside,aiming,kick}={}) {
    if (!inside || reduce?.matches) return reset();
    if (camera !== mounted) {
      reset();
      mounted = camera;
    }
    dt = Number.isFinite(dt) ? MathUtils.clamp(dt,0,.1) : 0;
    brace = MathUtils.damp(brace,aiming ? 1 : 0,16,dt);

    // A small shoulder recoil around the optical axis keeps the reticle
    // and shot on the same ray at every depth, including while leaning.
    const impulse = Number.isFinite(kick) ? MathUtils.clamp(kick,0,1) : 0;
    recovery = MathUtils.damp(recovery,impulse,12,dt);
    const recoil = impulse-.62*recovery;
    if (recoil) camera.rotateZ(-.004*recoil*(1-.28*brace));
  }

  return {update,reset};
}
