// Standalone, deterministic comparison. See ../mission-review.md for the setup.
import { Vector3 } from 'three';
import { missionState, missionObstacles } from './missionState.mjs';
import { createSquad } from './squad.mjs';

function sample(deck) {
  const { plan, field, open } = missionState(deck ? 'ship' : 'earth', deck || 1);
  if (deck === 1) open(missionObstacles(plan));
  const eye = new Vector3(plan.spawn.x, plan.spawn.y, 2.048);
  const squad = createSquad(field);
  const hz = 120;
  let shots = 0, protectedShots = 0, partnerMoving = 0;
  for (let tick = 0; tick < 10 * hz; tick++) {
    const events = [];
    squad.step(1 / hz, eye, events);
    for (const shot of events) {
      if (shot.type !== 'hostile') continue;
      shots++;
      const shooter = squad.targets[shot.targetId];
      if (!field.blocked(shooter.position, eye) || field.blocked(shot.position, eye)) continue;
      protectedShots++;
      if (squad.targets[shooter.partner]?.speed > 0.55) partnerMoving++;
    }
  }
  return { site: deck ? 'Ship D' + deck : 'Earth', shots, protectedShots, partnerMoving };
}

console.table([0, 1, 2, 3].map(sample));
