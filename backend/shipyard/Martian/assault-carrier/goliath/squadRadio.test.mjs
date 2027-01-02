import assert from 'node:assert/strict';
import test from 'node:test';
import { Vector3 } from 'three';
import { squadRadio } from './squadRadio.mjs';
import { squadInspector } from './squadInspector.mjs';
import { createDrill } from './drill.mjs';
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

test('each report follows the live Goliath who fired or took the hit, even after losing the leader',()=>{
  const eye = new Vector3(0,0,2);
  const members = [0,1,2].map(x=>({health:100,position:new Vector3(x,0,2)}));
  const listen = squadRadio({kind:'ship',deck:2,entered:true});
  const call = (time,...events)=>listen(time,[],events,eye,{members});
  const shot = {type:'shot',wing:true,wingIndex:2};
  const hit = {type:'hostile',wing:true,wingIndex:1,damage:6};
  members[0].health = 0;
  assert.equal(call(.1).unit,'Goliath 3');
  const damage = call(2,shot,hit);
  assert.equal(damage.unit,'Goliath 3');
  assert.equal(damage.message,"My suit's hit!");
  assert.deepEqual(damage.position,members[1].position);
  const kill = call(6,hit,{...shot,type:'kill'});
  assert.equal(kill.unit,'Goliath 4');
  assert.equal(kill.message,'Target down.');
  assert.ok(radioClips[kill.voice][kill.message]);
  members[2].health = 0;
  assert.equal(call(12,shot,{...shot,wingIndex:undefined}),undefined);
  assert.equal(call(13,{...shot,wingIndex:1}).unit,'Goliath 3');
});

test('a withdrawal needs a visible moving pair and actual cover fire, or a wounded survivor',()=>{
  const eye = new Vector3(0,0,2);
  const team = ['fallback','cover'].map((role,id)=>({
    id,role,position:new Vector3(id,-4,1.38),visible:true,speed:0,partner:1-id,health:100,
  }));
  let wall = true;
  const listen = squadRadio(null,(_,point)=>wall && point.x===0);
  const call = (time,...events)=>listen(time,team,events,eye);
  const fire = {type:'hostile',targetId:1};
  team[0].speed = 2;
  assert.equal(call(0,fire),undefined);
  wall = false;
  const request = call(1);
  assert.equal(request.message,'Moving. Cover me!');
  assert.equal(call(3),undefined);
  assert.equal(call(3.1,fire).message,'Covering. Go!');
  team[1].health = 0;
  assert.equal(call(8),undefined);
  team[0].health = 50;
  assert.equal(call(9).message,"I'm hit! Falling back!");
  team[0].role = 'hold';
  team[0].speed = 0;
  assert.equal(call(35),undefined);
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

// Capture the labels and fire paths from the real diagnostic canvas.
function diagnostics(t) {
  const labels = [], lines = [];
  const ctx = {
    scale() {}, fillRect() {}, beginPath() {}, arc() {}, fill() {}, setLineDash() {},
    clearRect() { labels.length = lines.length = 0; },
    fillText(value) { labels.push(value); },
    moveTo() {}, lineTo() {}, stroke() { lines.push(this.strokeStyle); },
  };
  const panel = {style:{},dataset:{},setAttribute() {},getContext:()=>ctx,remove() {}};
  globalThis.document = {
    body:{append() {}},getElementById:()=>({setAttribute() {}}),createElement:()=>panel,
  };
  const inspector = squadInspector();
  t.after(()=>{ inspector.dispose(); delete globalThis.document; });
  inspector.toggle();
  const update = data=>inspector.update({dt:.1,yaw:-Math.PI/2,eye:new Vector3(0,8,2),...data});
  return {labels,lines,panel,update,inspector};
}

test('F2 shows all three wingmen and their fire while hiding blocked opponents, orders and traces',t=>{
  const {labels,lines,panel,update} = diagnostics(t);
  const {plan} = missionState('ship');
  const members = [0,1,2].map(x=>({health:100,position:new Vector3(x,8,2)}));
  const wing = {members,position:members[0].position};
  const targets = ['cover','fallback'].map((role,id)=>({
    id,role,health:100,position:new Vector3(id,6,1.38),partner:1-id,visible:true,
    wing:true,wingIndex:2,goal:new Vector3(1,0,1.38),
  }));
  const drill = {targets,playing:true,elapsed:4,health:86,armor:0};
  const field = {blocked:(_,p)=>p.x>0 || p.z<1.6};
  const state = {drill,field,plan,wing};
  const shot = {type:'shot',wing:true,wingIndex:2,position:wing.position,end:targets[1].position};
  const fire = {type:'hostile',targetId:1,position:targets[1].position,end:wing.position};
  update({...state,events:[shot,fire]});
  for (const value of ['GOLIATH 2','GOLIATH 3','GOLIATH 4','G4','1 FIRED','COVER','01']) {
    assert.ok(labels.includes(value),value);
  }
  assert.equal(panel.dataset.wingShots,'1');
  assert.equal(lines.length,1,'only the player heading should be visible');
  assert.ok(!labels.includes('02') && !labels.includes('FALL BACK'));
  field.blocked = ()=>false;
  update(state);
  assert.ok(labels.includes('02') && labels.includes('FALLING BACK TO LIFT'));
  targets[1].role = 'hold';
  update(state);
  assert.ok(labels.includes('HOLDING THE LIFT'));
});

test('F2 works without a fireteam on the lanes, in CQB and when reopening after a loss',t=>{
  const {labels,panel,update,inspector} = diagnostics(t);
  update({mode:'lanes',drill:createDrill()});
  assert.ok(labels.includes('FIRING LANES') && labels.includes('TARGET TRACKING'));
  const drill = createDrill(createSquad());
  update({mode:'house',drill});
  assert.ok(labels.includes('CQB TRAINING') && !labels.includes('05'));
  inspector.toggle();
  const loss = {...drill,over:true,health:0};
  update({mode:'house',drill:loss});
  inspector.toggle();
  update({mode:'house',drill:loss});
  assert.equal(panel.dataset.phase,'final');
  assert.ok(labels.includes('05') && labels.includes('OPERATOR DOWN'));
  update({mode:'house',drill});
  assert.equal(panel.dataset.phase,'live');
  assert.ok(!labels.includes('05'));
});
