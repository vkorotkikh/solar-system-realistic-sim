import * as T from 'three';
import { makePracticeRound } from './feeder.mjs';

// Draw the same jacketed round in the cutaway and in flight. No independent
// case or fragments outlive the corresponding projectile in the exercise.
function flyingRound() {
  const {root, core} = makePracticeRound();
  core.material = core.material.clone();
  core.material.emissive.set(0x155268);
  const trace = new T.Mesh(new T.CylinderGeometry(.16, .015, 1, 12).rotateX(Math.PI/2),
    new T.MeshBasicMaterial({color:0x94eeff, transparent:true, opacity:.8, toneMapped:false}));
  root.add(trace);
  return {root, trace};
}

export function shotDisplay(scene) {
  const pool = [];
  function sync({projectiles}) {
    while (pool.length < projectiles.length) {
      const entry = flyingRound();
      scene.add(entry.root);
      pool.push(entry);
    }
    pool.forEach(({root, trace}, index) => {
      const shot = projectiles[index];
      root.visible = !!shot;
      if (!shot) return;
      root.position.copy(shot.position);
      root.quaternion.copy(shot.orientation);
      root.scale.x = shot.mount === 0 ? 1 : -1;
      trace.visible = shot.age > 0;
      trace.scale.z = Math.min(13, shot.age * 60);
      trace.position.z = -3.33 - trace.scale.z / 2;
    });
  }
  return {sync};
}
