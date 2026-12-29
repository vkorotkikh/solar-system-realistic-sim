import assert from 'node:assert/strict';
import test from 'node:test';
import { Vector3 } from 'three';
import { squadRadio } from './squadRadio.mjs';
import { radioClips } from './radioClips.mjs';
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
  const request = call(2);
  assert.equal(request.unit,'UNN 01');
  assert.ok(radioClips[request.voice][request.message]);
  assert.equal(call(3),undefined);
  assert.equal(call(3.5,2),undefined);
  const answer = call(4);
  assert.equal(answer.unit,'UNN 02');
  assert.notEqual(request.voice,answer.voice);
  assert.ok(radioClips[answer.voice][answer.message]);
  assert.equal(call(8),undefined);
  team[0].health = 0;
  team[2].role = 'right';
  team[2].partner = 1;
  assert.equal(call(9),undefined);
  team[1].partner = 2;
  assert.equal(call(10).unit,'UNN 03');
});

test('ally actions produce matching speech, with no delayed reports, idle loops or posthumous calls',()=>{
  const eye = new Vector3(0,0,2), wing = {position:new Vector3(2,0,2),health:100};
  const listen = squadRadio();
  const call = (time,type,damage) => listen(time,[],[{type,wing:true,damage}],eye,wing);
  assert.equal(listen(0,[],[{type:'shot'}],eye,wing),undefined);
  assert.equal(call(NaN,'kill'),undefined);
  assert.equal(call(0,'shot').message,'Engaging!');
  assert.equal(call(1,'kill'),undefined);
  assert.equal(call(4,'shot'),undefined);
  assert.equal(call(5,'kill').message,'Target down.');
  assert.equal(call(9,'hostile',0).message,'Taking fire!');
  const hit = call(14,'hostile',6);
  assert.ok(hit.wing && radioClips.wing[hit.message]);
  assert.equal(hit.message,"My suit's hit!");
  assert.equal(call(21,'shot'),undefined);
  wing.health = 0;
  assert.equal(call(33,'shot'),undefined);
  wing.health = 100;
  wing.position.x = 100;
  assert.equal(call(34,'shot'),undefined);
  assert.equal(hit.position.x,2);
});

test('a moving patrol reports cover only after settling at a shielded post with contact',()=>{
  const listen = squadRadio(), eye = new Vector3(0,0,2);
  const target = {id:0,health:100,position:new Vector3(0,-9,1.4),sheltered:true,speed:0};
  const call = t=>listen(t,[target],[],eye);
  assert.equal(call(1),undefined);
  target.contact = eye;
  target.speed = 1;
  assert.equal(call(2),undefined);
  target.speed = .1;
  const cover = call(3);
  assert.equal(cover.message,"I'm in cover.");
  assert.equal(call(30),undefined);
  target.health = 43;
  target.breaking = true;
  const hurt = call(31);
  assert.equal(hurt.voice,cover.voice);
  assert.equal(hurt.message,"I'm hit! Falling back!");
  assert.equal(call(36),undefined);
});

test('deck changes and restart each start a fresh channel with a matching insertion call',()=>{
  for (const [kind,deck,message] of [
    ['earth',1,'Stay low on the ramp.'],['ship',1,'Watch the breach.'],
    ['ship',2,'Check those corners.'],['ship',3,"I'm with you. Move out."],
  ]) {
    const {plan} = missionState(kind,deck);
    const {x,y} = plan.insertion ?? plan.spawn;
    const eye = new Vector3(x,y,2), wing = {health:100,position:eye.clone()};
    const listen = squadRadio(plan);
    const call = listen(.02,[],[],eye,wing);
    assert.ok(call.wing && radioClips.wing[message]);
    assert.equal(call.message,message);
    assert.equal(listen(.1,[],[],eye,wing),undefined);
    assert.equal(listen(4,[],[],eye,wing),undefined);
    assert.equal(squadRadio(plan)(.02,[],[],eye,wing).message,message);
  }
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
