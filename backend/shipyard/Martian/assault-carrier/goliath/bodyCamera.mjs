import { MathUtils } from 'three';

export function bodyCamera() {
  const reduce = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
  let mounted, brace=0, recovery=0, compression=0;

  function resetRecoil() {
    mounted = undefined;
    brace = recovery = 0;
  }

  function reset() {
    resetRecoil();
    compression = 0;
  }

  // The suspension takes a little of the operator's weight at speed.
  // Use actual horizontal motion so pushing into a wall settles naturally.
  // No periodic bob, lateral drift or change to the sight angle.
  function load(crew,dt,aiming,steady) {
    if (steady || reduce?.matches) {
      compression = 0;
      return 0;
    }
    const velocity = crew.velocity;
    const speed = crew.grounded && velocity ? Math.hypot(velocity.x,velocity.y) : 0;
    const target = aiming || !Number.isFinite(speed) ? 0 : Math.min(.038,.01*speed);
    compression = MathUtils.damp(compression,target,16,dt);
    if (Math.abs(compression-target)<.0001) compression = target;
    return compression;
  }

  // Apply after lookAt. Leave the horizon steady through every stride and
  // let the visor's aim transition own the field of view.
  function update(camera,crew,dt,{inside,aiming,kick}={}) {
    if (!inside || reduce?.matches) return resetRecoil();
    if (camera !== mounted) {
      resetRecoil();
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

  return {update,load,reset};
}
