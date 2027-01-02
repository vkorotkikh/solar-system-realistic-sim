import { createLean } from './lean.mjs';
import { earthPlan } from './earthPlan.mjs';
import { trainerPlan } from './trainerPlan.mjs';
import { shipPlan } from './shipPlan.mjs';
import { createField } from './houseView.mjs';
import { createRoutes } from './route.mjs';

export function exercise(hash) {
  if (hash==='#lanes' || hash==='#lanes-visor') return 'lanes';
  if (hash==='#trainer') return 'trainer';
  if (hash==='#house') return 'house';
  return hash==='#ship' ? 'ship' : 'earth';
}

// All gameplay queries use the same floor plan. Low obstacles stop walking,
// while a crouched or standing eye and projectile traces use the actual top.
export function missionObstacles(plan) {
  const {minX,maxX,minY,maxY} = plan.bounds;
  const x = (minX+maxX)/2, y = (minY+maxY)/2;
  const hx = (maxX-minX)/2+1, hy = (maxY-minY)/2+1;
  return [
    ...plan.panels.filter(p => !p.open),
    // These overhead solids block an upward boost while leaving floor routes free.
    ...(plan.tracePanels ?? []).filter(p => p.kind==='deckhead'),
    {x:minX-1,y,hx:1,hy,angle:0},
    {x:maxX+1,y,hx:1,hy,angle:0},
    {x,y:minY-1,hx,hy:1,angle:0},
    {x,y:maxY+1,hx,hy:1,angle:0},
  ];
}

export function missionState(kind,deck=1) {
  const plan = kind==='trainer' ? trainerPlan(deck) : kind==='ship' ? shipPlan(deck) : earthPlan();
  const {gate,exit,airlock} = plan;
  plan.entered = !gate;
  if (kind==='ship' && gate) gate.opening = true;
  const field = {...createField(plan),...createRoutes(plan)};

  field.lean = createLean(field);

  function action(position,clear) {
    const {x,y} = position;
    if (airlock?.open && y<=plan.spawn.y+.3 && y>gate.y+gate.hy && Math.abs(x)<.95) return 'seal';
    if (kind==='earth' && gate && !gate.open && !gate.opening && Math.abs(x-gate.x)<gate.hx+.35
      && Math.hypot(x-gate.x,y-gate.y)<3.3) return 'breach';
    if (exit && plan.entered && clear && Math.hypot(x-exit.x,y-exit.y)<=2.6) return 'lift';
    return null;
  }

  // Close the gangway before the mock hull can open. The ray test retains
  // the source panel. The crew solver keeps its own transformed copy.
  function seal(obstacles,position) {
    if (action(position,false)!=='seal') return false;
    airlock.open = false;
    obstacles.push({...airlock,c:1,s:0});
    field.refresh();
    return true;
  }

  function breach() {
    if (kind==='earth' && gate && !gate.open) gate.opening = true;
  }

  // Movement, routes and shots must all see the new opening on the same
  // frame, whether the entrance slides apart or the hull is ruptured.
  function open(obstacles) {
    if (!gate || gate.open) return;
    const index = obstacles.findIndex(p => p.kind==='gate');
    if (index<0) throw Error('Missing gate collider');
    gate.opening = false;
    gate.open = true;
    obstacles.splice(index,1);
    field.refresh();
  }

  function visit(position) {
    if (gate?.open && position.y<gate.y-gate.hy) plan.entered = true;
  }
  return {field,plan,action,seal,breach,open,visit};
}
