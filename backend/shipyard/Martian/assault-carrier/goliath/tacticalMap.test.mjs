import assert from 'node:assert/strict';
import test from 'node:test';
import { Vector3 } from 'three';
import { missionState, missionObstacles } from './missionState.mjs';
import { drawRadar } from './radar.mjs';
import { drawTacticalMap } from './tacticalMap.mjs';

const north = -Math.PI/2;
const unit = (x,y) => ({health:100,position:new Vector3(x,y,1.38)});

// Capture the final symbols in the 480 px drawing space without a DOM.
function render(state,draw=drawTacticalMap) {
  const marks = {allies:[],enemies:[],walls:[],rotations:[]};
  const gradient = () => ({addColorStop(){}});
  let depth = 0, path;
  const ctx = {
    save(){ depth++; }, restore(){ depth--; },
    clearRect(){}, translate(){}, scale(){}, clip(){}, closePath(){},
    createRadialGradient:gradient, createLinearGradient:gradient,
    rotate(a){ marks.rotations.push(a); },
    transform(c,s){ if (depth>2) marks.rotations.push(Math.atan2(s,c)); },
    fillRect(...rect){ marks.walls.push(rect); }, strokeRect(){},
    fillText(label,x,y){ if (label==='N') marks.north = [x,y]; },
    beginPath(){ path = []; },
    moveTo(x,y){ path.push([x,y]); }, lineTo(x,y){ path.push([x,y]); },
    arc(x,y,r){ if (r===7.5) marks.enemies.push([x,y]); },
    rect(x,y,w,h){ marks.allies.push([x+w/2,y+h/2]); },
    stroke(){ if (this.strokeStyle==='#ffd365') marks.diamond = path; },
    fill(){ if (path.length===4) marks.pointer = path; },
  };
  draw({width:480,height:480,getContext:()=>ctx},state);
  assert.equal(depth,0);
  return marks;
}

test('only live units out to 18 m appear and the heading rotates bearings around a fixed pointer',()=>{
  const targets = [unit(0,-10),unit(0,-10.01),unit(0,7),unit(3,8)];
  targets[2].health = 0;
  const state = {mode:'lanes',eye:new Vector3(0,8,2.048),yaw:north,drill:{targets}};
  const a = render(state);
  assert.equal(a.enemies.length,2);
  assert.ok(a.enemies[0][1]<0 && a.enemies[1][0]<0 && a.north[1]<0);
  const b = render({...state,yaw:0});
  assert.ok(b.enemies[0][0]>0 && b.enemies[1][1]<0 && b.north[0]>0);
  assert.deepEqual(a.pointer,b.pointer);
  assert.equal(a.pointer[0][0],0);
});

test('fireteam squares follow all live suits in range, even after the lead suit falls',()=>{
  const {plan,field} = missionState('ship');
  const members = [unit(1,8),unit(-2,10),unit(2,11)];
  const state = {mode:'ship',plan,field,wing:{...members[0],members},
    yaw:north,eye:new Vector3(0,12,2.048),drill:{kills:0,targets:[]}};
  const positions = () => render(state).allies.map(point=>point.map(Math.round));
  assert.deepEqual(positions(),[[-11,-44],[22,-22],[-22,-11]]);
  state.wing.health = members[0].health = 0;
  members[1].position.set(-1,9,2);
  members[2].position.set(2,-7,2);
  assert.deepEqual(positions(),[[11,-33]]);
});

test('sight from the operator governs contacts through the airlock and security gate',()=>{
  for (const mode of ['ship','earth']) {
    const {plan,field,open,visit} = missionState(mode);
    const {x,y,hx,hy} = plan.gate;
    const enemy = unit(x,y-2);
    enemy.visible = true; // An AI sighting may concern the ally.
    const state = {mode,plan,field,wing:unit(x+.5,y+1),yaw:north,
      eye:new Vector3(x,y+3,2.048),drill:{kills:0,targets:[enemy]}};
    const hasGate = map=>map.walls.some(([a,b,w,h])=>a===x-hx && b===y-hy && w===2*hx && h===2*hy);
    const sealed = render(state);
    assert.ok(hasGate(sealed) && sealed.diamond && sealed.allies.length===1);
    assert.equal(sealed.enemies.length,0);
    open(missionObstacles(plan));
    enemy.visible = false;
    const clear = render(state);
    assert.ok(!hasGate(clear) && clear.diamond && clear.enemies.length===1);
    visit(enemy.position);
    state.wing.health = 0;
    const entered = render(state);
    assert.ok(!entered.allies.length && !entered.diamond);
    enemy.health = 0;
    state.drill.kills++;
    const secured = render(state);
    assert.equal(!!secured.diamond,!!plan.exit);
    if (plan.exit) assert.ok(secured.diamond[0][1]>=-198);
  }
});

test('the training house screen hides the sentry from a crouching visor',()=>{
  const state = {mode:'house',yaw:north,eye:new Vector3(0,8,2.048),drill:{targets:[unit(0,-4)]}};
  assert.equal(render(state).enemies.length,1);
  state.eye.z = 1.368;
  assert.equal(render(state).enemies.length,0);
});

test('the carrier needs no drill and respects rotated walls and raised fittings',()=>{
  const wall = {x:4,y:3,hx:2,hy:.25};
  const panels = [{...wall,angle:.3},{...wall,c:0,s:1},{...wall,minZ:2.5},{...wall,x:60}];
  const map = render({eye:new Vector3(0,0,2.048),yaw:north,panels},drawRadar);
  assert.equal(map.walls.length,2);
  assert.deepEqual(map.rotations,[.3,Math.PI/2]);
  assert.ok(map.pointer && map.north);
});
