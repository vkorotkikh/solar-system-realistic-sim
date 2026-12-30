import { houseObstacles } from './houseFloor.mjs';
import { blocked as houseBlocked } from './houseTrace.mjs';
import { hall } from './houseView.mjs';
import { drawRadar } from './radar.mjs';

const laneBounds = {minX:hall.min.x,minY:hall.min.y,maxX:hall.max.x,maxY:hall.max.y};

export function drawTacticalMap(canvas,{plan,field,wing,drill,eye,yaw,mode}) {
  const lanes = mode==='lanes';
  const objective = plan && (!plan.entered ? plan.gate : drill.kills===drill.targets.length && plan.exit);
  drawRadar(canvas,{
    eye,yaw,lanes,objective,
    panels:lanes ? [] : plan?.panels ?? houseObstacles,
    bounds:lanes ? laneBounds : plan?.bounds,
    allies:wing?.members ?? (wing ? [wing] : []),
    targets:drill.targets,
    blocked:lanes ? null : plan ? field.blocked : houseBlocked,
  });
}
