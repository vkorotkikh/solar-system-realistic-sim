import assert from 'node:assert/strict';
import test from 'node:test';
import { Vector3 } from 'three';
import { createDrill } from './drill.mjs';
import { createField } from './houseView.mjs';
import { createLean } from './lean.mjs';
import { createRoutes } from './route.mjs';
import { createSquad } from './squad.mjs';

const player = new Vector3(3,6,2.048), forward = new Vector3(0,-1,0);
const bounds = {minX:-12,maxX:12,minY:-12,maxY:12,ceiling:5.6};
const aim = (origin,point) => point.clone().sub(origin).normalize();

function setup({panels=[],step=()=>{},health=100}={}) {
  const field = createField({kind:'ship',bounds,panels});
  field.lean = createLean(field);
  const targets = [0,3].map((x,id) => ({id,position:new Vector3(x,-5,1.38),yaw:Math.PI/2}));
  const reset = () => { for (const t of targets) t.health = 100; };
  const drill = createDrill({targets,step,reset},field);
  const eye = new Vector3(0,6,2.048), muzzle = new Vector3(0,5,1.7);
  const head = targets[0].position.clone().setZ(1.82);
  const advance = dt => drill.step(dt,false,player,forward,player);
  const shoot = (point=targets[0].position,operator=player) =>
    drill.fireWing(muzzle,aim(muzzle,point),operator);
  drill.setWing(eye,health);
  return {drill,field,eye,muzzle,head,targets,shoot,advance};
}

test('wing rifle uses the same plates, impact and kill rules without spending operator ammunition', () => {
  const {drill,eye,muzzle,targets,shoot,advance} = setup();
  const [first,last] = targets;
  drill.select('missile');
  const load = drill.supplies();
  assert.deepEqual(shoot(),[]);
  drill.begin();
  const [shot,impact] = shoot();
  assert.equal(shot.type,'shot');
  assert.equal(impact.type,'impact');
  assert.ok(shot.wing && impact.wing);
  assert.deepEqual(shot.position,muzzle);
  assert.deepEqual(shot.end,impact.position);
  assert.deepEqual([impact.damage,first.health,first.armor],[50,80,0]);
  assert.equal(first.impact.weapon,'rifle');
  assert.deepEqual(first.impact.point,impact.position);
  assert.deepEqual(shoot(),[]);
  advance(11/120);
  assert.deepEqual(shoot(),[]);
  advance(1/120);
  assert.equal(shoot()[1].damage,50);
  advance(.1);
  const kill = shoot().at(-1);
  assert.ok(kill.wing && kill.type==='kill');
  assert.deepEqual([drill.kills,drill.playerKills,drill.wingKills],[1,0,1]);
  assert.deepEqual(drill.supplies(),load);
  assert.equal(drill.weapon,'missile');
  eye.x = muzzle.x = 1;
  assert.equal(shot.position.x,0);
  drill.select('rifle');
  const head = last.position.clone().setZ(1.82);
  drill.step(.1,true,player,aim(player,head),player,true);
  assert.deepEqual([drill.kills,drill.playerKills,drill.wingKills],[2,1,1]);
  assert.equal(drill.over,true);
  assert.deepEqual(shoot(),[]);
  drill.reset();
  assert.deepEqual([drill.kills,drill.playerKills,drill.wingKills],[0,0,0]);
  drill.begin();
  assert.equal(shoot()[0].type,'shot');
});

test('the wing can finish the mission and clears a seeker lock on its victim', () => {
  const {drill,targets,shoot,head} = setup();
  drill.begin();
  drill.select('missile');
  drill.step(.5,false,player,aim(player,head),player);
  assert.equal(drill.seeker.progress,1);
  assert.equal(shoot(head)[2].type,'kill');
  assert.equal(drill.seeker.progress,0);
  drill.step(.1,false,player,forward,player);
  assert.equal(shoot(targets[1].position.clone().setZ(1.82))[2].type,'kill');
  assert.equal(drill.over,true);
  assert.equal(drill.playing,false);
  assert.deepEqual([drill.kills,drill.playerKills,drill.wingKills],[2,0,2]);
});

test('the wing cannot point a barrel through a closed gate or shoot through cover', () => {
  const gate = {x:0,y:5.5,hx:2,hy:.1,height:5.6};
  const screen = {x:0,y:0,hx:2,hy:.1,height:1.6};
  const {drill,shoot,head,targets,advance} = setup({panels:[gate,screen]});
  drill.begin();
  assert.deepEqual(shoot(),[]);
  gate.open = true;
  const [shot,impact] = shoot();
  assert.ok(Math.abs(shot.end.y-.1)<1e-9);
  assert.equal(impact.damage,0);
  assert.equal(targets[0].impact,null);
  advance(.1);
  assert.equal(shoot(head)[2].type,'kill');
});

test('a player in front of the muzzle, crossing the barrel or leaning into the line prevents a shot', () => {
  const {drill,field,shoot,head} = setup();
  drill.begin();
  for (const y of [0,5.5]) assert.deepEqual(shoot(head,new Vector3(0,y,2.048)),[]);
  const leaning = new Vector3(.4,0,2.048);
  field.lean.update(leaning,new Vector3(-1,0,0),1,.1);
  assert.deepEqual(shoot(head,leaning),[]);
  assert.equal(shoot(head,player)[2].type,'kill');
});

test('a UNN sentry switches fire between the two suits as they take turns exposing themselves', () => {
  const operator = player.clone().setX(4), wing = player.clone().setX(2.5);
  const wall = {x:3,y:4,hx:1.6,hy:.1,height:5.6};
  const plan = {kind:'ship',bounds,spawn:operator.clone(),starts:[{x:0,y:-5}],panels:[wall]};
  const field = {...createField(plan),...createRoutes(plan)};
  const drill = createDrill(createSquad(field),field);
  const advance = dt => drill.step(dt,false,operator,forward,operator);
  drill.setWing(wing);
  drill.begin();
  assert.deepEqual(advance(2),[]);
  wing.x = 0;
  const volley = advance(5);
  assert.ok(volley.every(e => e.type==='hostile' && e.wing));
  const health = drill.wingHealth;
  assert.ok(health<100);
  assert.equal(drill.armor,100);
  wing.x = 2.5;
  assert.deepEqual(advance(3),[]);
  operator.x = 0;
  assert.ok(advance(5).every(e => !e.wing));
  assert.equal(drill.wingHealth,health);
  assert.ok(drill.armor<100);
});

test('hostile fire follows a live wing, never spilling damage into the operator or reviving a downed ally', () => {
  const sightings = [];
  const {drill,eye,advance,shoot} = setup({health:9,step(dt,operator,events,wingEye) {
    sightings.push(wingEye?.x ?? null);
    events.push({type:'hostile',wing:true,damage:6});
  }});
  drill.begin();
  advance(1/120);
  assert.equal(drill.wingHealth,3);
  eye.x = -1;
  advance(2/120);
  assert.deepEqual(sightings,[0,-1,null]);
  assert.deepEqual([drill.health,drill.armor,drill.wingHealth],[100,100,0]);
  assert.deepEqual(shoot(),[]);
  assert.equal(drill.over,false);
  drill.reset();
  assert.equal(drill.wingHealth,100);
  drill.begin();
  advance(1/120);
  assert.equal(drill.wingHealth,94);
  drill.setWing(undefined);
  advance(1/120);
  assert.equal(sightings.at(-1),null);
  assert.deepEqual(shoot(),[]);
  drill.setWing(eye,0);
  assert.equal(drill.wingHealth,0);
  assert.deepEqual(shoot(),[]);
});

test('invalid or out-of-bounds wing poses and shots are ignored until a valid frame', () => {
  const {drill,eye,muzzle,shoot} = setup();
  const bad = new Vector3(NaN,0,1);
  drill.begin();
  for (const value of [NaN,20,Infinity]) {
    eye.x = value;
    assert.deepEqual(shoot(),[]);
  }
  eye.x = 0;
  for (const invalid of [undefined,bad,new Vector3()]) {
    assert.deepEqual(drill.fireWing(muzzle,invalid,player),[]);
  }
  for (const hp of [-10,10.5,101,NaN]) drill.setWing(eye,hp);
  assert.equal(drill.wingHealth,100);
  assert.deepEqual(drill.fireWing(muzzle,forward,bad),[]);
  assert.deepEqual(drill.fireWing(bad,forward,player),[]);
  assert.equal(shoot()[0].type,'shot');
});

test('lanes and CQB retain solo combat', () => {
  for (const drill of [createDrill(),createDrill(createSquad())]) {
    drill.setWing(player);
    drill.begin();
    assert.deepEqual(drill.fireWing(player,forward,player),[]);
    assert.equal(drill.wingHealth,0);
  }
});
