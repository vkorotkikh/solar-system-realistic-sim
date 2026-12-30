import assert from 'node:assert/strict';
import test from 'node:test';
import { Ray, Vector3 } from 'three';
import { missionObstacles, missionState } from './missionState.mjs';
import { createSquad } from './squad.mjs';
import { crouchDrop } from './step.mjs';

const at = ({x,y},z) => new Vector3(x,y,z);
const radius = .475;

function checkPaths({plan,hall,route,walkable,blocked}) {
  const {spawn,starts,exit,gate} = plan;
  const points = [spawn,...starts];
  if (exit) points.push(exit);
  const interior = hall.clone().expandByScalar(-radius);
  // The pod encloses only the spawn. On Earth the plaza patrols can
  // reach the operator while the interior squad remains isolated.
  const outside = p => plan.kind==='earth' ? p.y>gate.y : p===spawn;
  for (const from of points) {
    assert.ok(walkable(from));
    for (const to of points) {
      if (from===to) continue;
      const label = '('+[from.x,from.y]+') to ('+[to.x,to.y]+')';
      // Sweep low so even the planters count. Use the field's independent
      // slab tracer to check suit clearance on every navigation leg.
      let previous = at(from,.5);
      const path = route(previous,to);
      if (gate && !gate.open && outside(from)!==outside(to)) {
        assert.deepEqual(path,[],label);
        continue;
      }
      assert.ok(path.length,label);
      for (const step of path) {
        assert.ok(interior.containsPoint(step),label);
        assert.equal(blocked(previous,step,radius),false,label);
        previous = step;
      }
      assert.deepEqual(previous,at(to,.5),label);
    }
  }
}

for (const [kind,deck] of [['earth',1],['ship',1],['ship',2],['ship',3]]) {
  const name = kind==='earth' ? 'Earth' : 'Ship deck '+deck;
  test(name+' routes leave suit clearance between all starts and objectives', () => {
    const {plan,field,open} = missionState(kind,deck);
    const {gate,spawn,exit,starts} = plan;
    assert.equal(plan.kind,kind);
    assert.equal(plan.deck,deck);
    assert.ok(starts.length);
    assert.equal(!!exit,kind==='ship' && deck<3);
    if (exit) assert.ok(exit.y<Math.min(...starts.map(p => p.y)));
    assert.equal(!!gate,deck===1);
    checkPaths(field);
    if (!gate) return;
    assert.equal(gate.open,false);
    assert.ok(field.walkable(spawn,{x:gate.x,y:gate.y+2.5}));
    open(missionObstacles(plan));
    assert.ok(gate.open);
    checkPaths(field);
    for (const side of [-1,1]) {
      const margin = gate.hx-radius;
      assert.ok(field.walkable({x:gate.x+side*(margin-.01),y:gate.y}));
      assert.equal(field.walkable({x:gate.x+side*(margin+.01),y:gate.y}),false);
    }
    const reset = missionState(kind,deck);
    assert.equal(reset.plan.gate.open,false);
    checkPaths(reset.field);
  });

  test(name+' visor shots respect cover between the spawn and sentries', () => {
    const {plan,field,open} = missionState(kind,deck);
    const {spawn,gate,starts} = plan;
    const eye = at(spawn,2.048);
    const {targets} = createSquad(field);
    assert.equal(targets.length,starts.length);
    // The watch exposes its helmets above the screen facing the pod.
    const aim = target => plan.corridor ? at(target.position,1.82) : target.position;
    function fire(target,origin=eye) {
      const direction = aim(target).clone().sub(origin).normalize();
      const end = new Ray(origin,direction).intersectBox(field.hall,new Vector3());
      const hit = field.traceHouse(origin,direction,targets,end);
      return {hit,end};
    }
    const before = targets.map(t => fire(t));
    if (gate) {
      if (kind==='earth') assert.ok(targets.some(t => t.position.y>gate.y && before[t.id].hit===t));
      else assert.ok(before.every(shot => !shot.hit));
      for (const t of targets) if (t.position.y<gate.y) assert.ok(field.blocked(t.position,eye));
      open(missionObstacles(plan));
    }

    const sentry = targets.find(t => (!gate || t.position.y<gate.y) && fire(t).hit===t);
    assert.ok(sentry);
    assert.equal(field.blocked(aim(sentry),eye),false);
    if (plan.corridor) assert.ok(field.blocked(sentry.position,eye));
    if (kind==='ship') {
      // The low barrier at each arrival blocks the same shot from a crouch.
      assert.equal(fire(sentry,at(spawn,eye.z-crouchDrop)).hit,undefined);
    }
    if (!gate) return;
    const {hit,end} = before[sentry.id];
    assert.equal(hit,undefined);
    assert.ok(Math.abs(end.y-gate.y-gate.hy)<1e-8);
  });
}
