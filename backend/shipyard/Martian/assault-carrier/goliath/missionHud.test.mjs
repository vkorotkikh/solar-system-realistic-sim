import assert from 'node:assert/strict';
import test from 'node:test';
import { missionHud } from './missionHud.mjs';
import { createHouseHud } from './houseHud.mjs';
import { posture } from './hud.mjs';

// Exercise the real update methods without a renderer or animation loop.
function fixture(t,kind='earth') {
  const nodes = {};
  function element(id) {
    const classList = new Set();
    classList.toggle = (name,show) => show ? classList.add(name) : classList.delete(name);
    classList.remove = name => classList.delete(name);
    return {id,classList,style:{},hidden:false,
      set textContent(value) { this.content = String(value); },
      get textContent() { return this.content; },
      querySelectorAll() {
        for (const [,name] of this.innerHTML.matchAll(/id="([^"]+)"/g)) nodes[name] = element(name);
        return Object.values(nodes);
      },
      append(child) { this.child = child; },
      remove() { this.removed = true; }};
  }
  globalThis.document = {createElement:element};
  t.after(() => { delete globalThis.document; });
  const host = element('hud'), gate = {x:0,y:0,open:false,opening:false};
  const plan = {kind,deck:1,gate,exit:kind==='ship' ? {x:0,y:-41} : null};
  const hud = kind==='house' ? createHouseHud(host) : missionHud(host,plan);
  const update = state => hud.update({health:100,armor:100,ally:100,kills:0,total:5,time:0,
    playing:true,eye:{x:0,y:12},yaw:-Math.PI/2,...state});
  return {gate,host,hud,update,get:id=>nodes['mission-'+id],house:id=>nodes['house-'+id]};
}

test('the Chariot reports altitude until touchdown and unlocks the gate hint after deployment', t => {
  const {gate,update,get} = fixture(t);
  for (const phase of ['Final approach · 6.0 m','Touchdown','Ramp lowering']) {
    update({phase});
    assert.equal(get('objective').textContent,phase.split(' · ')[0]);
    assert.equal(get('range').textContent,phase.startsWith('Final') ? '6.0 m' : '');
    assert.ok(get('arrow').hidden && get('hint').hidden);
  }
  update({});
  assert.equal(get('objective').textContent,'Breach the gate');
  assert.equal(get('range').textContent,'12.0 m');
  assert.ok(!get('arrow').hidden && !get('hint').hidden);
  gate.opening = true;
  update({});
  assert.ok(get('hint').hidden);
  gate.open = true;
  update({});
  assert.equal(get('objective').textContent,'Enter the facility');
});

test('the ship shows no manual hull interaction and guides the squad to the next lift', t => {
  const {gate,update,get} = fixture(t,'ship');
  for (const phase of ['', 'Approaching hull', 'Collar locked', 'Arming charges', 'Hull breach', 'Seal check', 'Opening inner doors']) {
    update({phase});
    assert.equal(get('objective').textContent,phase || 'Breaching');
    assert.ok(get('hint').hidden);
  }
  gate.open = true;
  update({});
  assert.equal(get('objective').textContent,'Board the ship');
  update({entered:true});
  assert.equal(get('objective').textContent,'Clear the deck');
  update({entered:true,kills:5});
  assert.equal(get('objective').textContent,'Take lift to deck 02');
  assert.equal(get('at').textContent,'at lift');
  assert.equal(get('hint').hidden,false);
});

test('a hit on Goliath 2 updates ally vitals without a personal damage warning', t => {
  const {host,hud,update,get,house} = fixture(t);
  const event = {type:'hostile',position:{x:1,y:0},damage:12};
  const call = {wing:true,unit:'Goliath 2',message:'Taking fire!'};
  update({events:[{...event,wing:true}],ally:88,call,lean:-.4});
  assert.equal(house('posture').textContent,'Standing · Lean left');
  assert.equal(get('ally').textContent,'88');
  assert.equal(get('partner').style.width,'88%');
  assert.ok(get('hit').hidden && !get('radio').hidden);
  assert.ok(get('radio').classList.has('friendly'));
  update({events:[event],ally:0,time:3});
  assert.ok(!get('hit').hidden && !get('radio').hidden);
  assert.ok(get('wing').classList.has('critical'));
  assert.equal(get('ally').textContent,'0');
  update({time:4,ally:NaN,eye:null,phase:null});
  assert.ok(get('wing').hidden && get('hit').hidden && get('radio').hidden && get('arrow').hidden);
  update({time:5,call});
  update({playing:false});
  update({});
  assert.ok(get('radio').hidden);
  hud.dispose();
  assert.ok(host.child.removed && !host.classList.has('mission-active'));
});

test('ship fireteam vitals preserve call signs through casualties, missing data and reset', t => {
  const {update,get} = fixture(t,'ship');
  update({allies:[91,0,24.5],events:[{type:'hostile',damage:9,wing:true}]});
  assert.ok(get('hit').hidden && get('damage').hidden);
  assert.equal(get('ally').textContent,'91');
  assert.equal(get('ally3').textContent,'0');
  assert.equal(get('partner3').style.width,'0%');
  assert.equal(get('ally4').textContent,'25');
  assert.ok(!get('wing').classList.has('critical'));
  assert.ok(get('wing3').classList.has('critical') && get('wing4').classList.has('critical'));
  update({allies:[91,NaN,25]});
  assert.ok(get('wing3').hidden && !get('wing4').hidden);
  update({allies:[100,100,100]});
  assert.ok(!get('wing3').hidden && !get('wing3').classList.has('critical'));
  assert.equal(get('partner4').style.width,'100%');
});

for (const mode of ['earth','ship','house']) {
  test(mode+' distinguishes armor damage, depletion and marine wounds', t => {
    const {host,update,get,house} = fixture(t,mode);
    const warning = mode==='house' ? house('threat') : get('damage');
    const hit = {type:'hostile',position:{x:2,y:0},damage:10};
    update({armor:20});
    update({armor:10,events:[hit]});
    assert.equal(house('health').textContent,'100');
    assert.equal(get('armor').textContent,'10');
    assert.equal(get('plates').style.width,'10%');
    assert.ok(get('shell').classList.has('critical') && !house('marine').classList.has('critical'));
    assert.ok(!warning.hidden && !host.child.classList.has('wounded'));
    assert.equal(warning.textContent,'Armor hit');
    update({time:1,armor:0,events:[hit]});
    assert.equal(warning.textContent,'Armor depleted');
    update({time:2,armor:0,health:19,events:[{...hit,damage:81},{...hit,damage:0}]});
    assert.equal(warning.textContent,'Marine hit');
    assert.equal(house('gauge').style.width,'19%');
    assert.ok(house('marine').classList.has('critical') && host.child.classList.has('wounded'));
    update({time:3,armor:0,health:19,events:[{...hit,wing:true}]});
    assert.ok(warning.hidden && !host.child.classList.has('wounded'));
    update({time:4,armor:0,health:0,over:true});
    assert.equal(house('outcome').textContent,'Marine down');
    update({playing:false});
    assert.ok(!get('shell').classList.has('critical') && !house('marine').classList.has('critical'));
  });
}

test('CQB and lane posture readouts follow the physical lean and center on release', t => {
  const {update,house} = fixture(t,'house');
  update({lean:1,crouch:.9});
  assert.equal(house('posture').textContent,'Crouched · Lean right');
  update({lean:.05,crouch:.9});
  assert.equal(house('posture').textContent,'Crouched');
  assert.equal(posture(0,-.8),'Standing · Lean left');
  assert.equal(posture(0,0),'Standing');
  update({sprint:.4});
  assert.equal(house('posture').textContent,'Sprinting');
  update({sprint:.1,slide:.9,crouch:.8});
  assert.equal(house('posture').textContent,'Sliding');
  update({sprint:0,slide:0,crouch:1});
  assert.equal(house('posture').textContent,'Crouched');
});
