import assert from 'node:assert/strict';
import test from 'node:test';
import { Vector3 } from 'three';
import { squadRadio } from './squadRadio.mjs';
import { missionState, missionObstacles } from './missionState.mjs';
import { createSquad } from './squad.mjs';

test('an intercepted reply requires a live pair and an actual covering shot',()=>{
  const listen = squadRadio();
  const eye = new Vector3(0,0,2);
  const team = ['left','cover','reserve'].map((role,id)=>({
    id,role,position:new Vector3(3,id,1.38),visible:false,speed:2,partner:1-id,health:100,
  }));
  const call = (time,id=1)=>listen(time,team,[{type:'hostile',targetId:id}],eye);
  assert.equal(call(0),undefined);
  team[1].visible = true;
  team[0].speed = 0;
  assert.equal(call(1),undefined);
  team[0].speed = 2;
  assert.equal(call(2).unit,'UNN 01');
  assert.equal(call(3),undefined);
  assert.equal(call(3.5,2),undefined);
  assert.equal(call(4).unit,'UNN 02');
  assert.equal(call(8),undefined);
  team[0].health = 0;
  team[2].role = 'right';
  team[2].partner = 1;
  assert.equal(call(9),undefined);
  team[1].partner = 2;
  assert.equal(call(10).unit,'UNN 03');
});

for (const [kind,deck] of [['earth',1],['ship',1],['ship',2],['ship',3]]) {
  test(kind+' '+deck+' sends a real mover across the entry while a partner fires',()=>{
    const {field,plan,open} = missionState(kind,deck);
    const {targets,step} = createSquad(field);
    const eye = new Vector3(plan.spawn.x,plan.spawn.y,2.048);
    const listen = squadRadio();
    if (kind==='ship' && deck===1) open(missionObstacles(plan));
    const start = targets.map(t=>t.position.clone());
    let moved = 0, shots = 0, calls = 0;
    for (let tick=0;tick<720;tick++) {
      const events = [];
      step(1/120,eye,events);
      if (listen(tick/120,targets,events,eye)) calls++;
      for (const event of events) {
        const guard = targets[event.targetId];
        if (guard.role!=='cover' || guard.partner==null) continue;
        const mover = targets[guard.partner];
        if (mover.speed>.55 && mover.partner===guard.id) {
          shots++;
          moved = Math.max(moved,start[mover.id].distanceTo(mover.position));
        }
      }
    }
    assert.ok(shots>=2,'partner did not fire during crossing');
    assert.ok(moved>1,'mover did not leave starting position');
    assert.ok(calls>=1,'no radio activity');
  });
}
