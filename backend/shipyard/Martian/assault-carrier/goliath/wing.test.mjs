import assert from 'node:assert/strict';
import test from 'node:test';
import { Box3, Group, Object3D, PerspectiveCamera, Raycaster, Vector3 } from 'three';
import { frame } from './pack.mjs';
import { hipZ } from './step.mjs';
import { breach as createBreach } from './breach.mjs';
import { createDrill } from './drill.mjs';
import { skiffFloor } from './earthPlan.mjs';
import { missionObstacles, missionState } from './missionState.mjs';
import { createGoliath } from './rig.mjs';
import { createWing } from './wing.mjs';
import { createFireteam } from './fireteam.mjs';
import { followCamera } from './rangeMotion.mjs';
import { bodyCamera } from './bodyCamera.mjs';

const dt = .05;
const forward = new Vector3(0,-1,0);
const eye = ({x,y}) => new Vector3(x,y,2.048);
const distance = (a,b) => Math.hypot(a.x-b.x,a.y-b.y);

// Drive the field rig directly for the firing test. For long navigation
// runs only the transforms read by the companion need to be present.
function testSuit(physical) {
  const rig = physical && createGoliath({field:true});
  return wearRig(rig);
}

function wearRig(rig) {
  const root = rig ? rig.root : new Group();
  if (!rig) {
    const barrel = new Object3D();
    barrel.name = 'Rifle muzzle';
    barrel.position.set(-.26,-.75,1.8);
    root.add(barrel);
  }
  const shadow = new Group();
  root.add(shadow);
  return {
    rig,shadow,wearRig:rig && wearRig,
    root,face() {},
    update(crew,deck,time,dt,yaw,pitch,weapon,kick,reload,rifleSpares,rifleSlot,crouch) {
      root.position.copy(crew.position).z -= crew.eyeHeight;
      root.rotation.z = yaw+Math.PI/2;
      this.state = {time,headPitch:pitch,weapon,kick,reload,rifleSpares,rifleSlot,crouch};
      if (rig) rig.pose(this.state);
    },
    dispose() {
      root.removeFromParent();
      if (rig) rig.dispose();
    },
  };
}

function setup(kind,deck,{health,healths,physical,floor,targets=[],step=()=>{}}={}) {
  const {field,plan,open} = missionState(kind,deck);
  const scene = new Group(), suit = testSuit(physical);
  const player = eye(plan.insertion ?? plan.spawn);
  const squad = {
    targets:targets.map(([x,y],id) => ({id,yaw:Math.PI/2,position:new Vector3(x,y,1.38)})),
    step,reset() { for (const t of this.targets) t.health = 100; },
  };
  const drill = createDrill(squad,field);
  const options = {scene,suit,plan,field,drill,health,floor};
  const wing = healths
    ? createFireteam({...options,healths,makeSuit:()=>testSuit(physical)})
    : createWing(options);
  const tick = () => {
    drill.step(dt,false,player,forward,player);
    return wing.update(dt,player,true);
  };
  drill.begin();
  return {player,wing,field,plan,scene,suit,drill,tick,breach:() => open(missionObstacles(plan))};
}

test('the initial visor frames Goliath 2 beside the centre ray in portrait and landscape', () => {
  for (const kind of ['earth','ship']) {
    const floor = kind==='earth' ? skiffFloor : () => 0;
    const {player,wing,field} = setup(kind,1,{floor});
    const crew = {position:player.clone().setZ(2.08),grounded:true,ceiling:4.65};
    for (const aspect of [9/20,4/3,16/9]) {
      const camera = new PerspectiveCamera(55,aspect,.035,185);
      camera.up.set(0,0,1);
      const motion = {camera,cameraMotion:bodyCamera(),house:true,mission:true,
        forward,right:new Vector3(-1,0,0),eye:new Vector3(),point:new Vector3(),
        direction:new Vector3(),projection:new Vector3()};
      followCamera(motion,0,{},{
        crew,field,leanController:field.lean,pitch:-.037,crouch:0,landing:0,kick:0,visor:true,
        focus:0,floor:floor(player.x,player.y),
      });
      const point = wing.position.clone().project(camera);
      assert.ok(point.x<-.15 && point.x>-.93 && Math.abs(point.y)<.1);
      assert.ok(!field.blocked(camera.position,wing.position));
    }
    wing.dispose();
  }
});

test('Goliath 2 rides the cabin floor before advancing down the ramp with planted boots', () => {
  let altitude = 6;
  const floor = (x,y) => skiffFloor(x,y)+altitude;
  const {player,wing,plan,field} = setup('earth',1,{floor});
  assert.ok(wing.root.visible);
  for (;altitude>0;altitude-=.5) {
    wing.update(dt,player,false);
    assert.equal(distance(wing.position,plan.wing),0);
    assert.ok(Math.abs(wing.root.position.z-floor(plan.wing.x,plan.wing.y))<1e-9);
  }
  for (let i=0;i<130;i++) {
    const before = wing.position.clone();
    wing.update(dt,player,true);
    assert.ok(field.walkable(before,wing.position));
    assert.ok(distance(before,wing.position)<=2.6*dt+1e-8);
    if (wing.position.y<28.1) assert.ok(wing.position.x>.5);
    assert.ok(Math.abs(wing.root.position.z-floor(wing.position.x,wing.position.y))<1e-9);
  }
  assert.ok(wing.position.y<plan.spawn.y && wing.root.position.z<1e-9);
  wing.dispose();
});

test('Goliath 2 braces at collar contact, recoils at rupture and shoulders up before the doors clear', t => {
  const {player,wing,plan,suit,breach} = setup('ship',1,{physical:true});
  t.after(wing.dispose);
  const hatch = createBreach(new Group(),plan);
  const spawn = wing.position.clone();
  const part = name => wing.root.getObjectByName(name);
  const position = joint => joint.getWorldPosition(new Vector3());
  const helmet = part('Helmet'), barrel = part('Rifle muzzle');
  const boots = ['Left ankle','Right ankle'].map(part);
  const planted = boots.map(position), sole = new Box3();
  const frames = [];
  for (let i=0;i<120 && !hatch.update(dt);i++) {
    assert.ok(hatch.boarding);
    assert.deepEqual(wing.update(dt,player,false,-Math.PI/2,hatch.boarding),[]);
    assert.deepEqual(wing.position,spawn);
    assert.equal(suit.state.kick,0);
    for (const [i,boot] of boots.entries()) {
      assert.ok(position(boot).distanceTo(planted[i])<1e-6,boot.name+' slid');
      assert.ok(Math.abs(sole.setFromObject(boot,true).min.z)<1e-6,boot.name+' lost contact');
    }
    const head = position(helmet), muzzle = position(barrel);
    const tilt = forward.clone().transformDirection(helmet.matrixWorld).z;
    frames.push({...hatch.boarding,head,muzzle,tilt});
  }
  const at = (cue,time) => frames.find(frame => frame[cue]>=time);
  const start = frames[0], brace = at('arrival',-.07), impact = at('arrival',.08);
  const armed = at('arrival',.65), duck = at('blast',-.08), recoil = at('blast',.06);
  const ready = frames.at(-1);
  assert.ok(brace.head.z<start.head.z-.06 && impact.head.z<brace.head.z-.07);
  assert.ok(impact.tilt<brace.tilt-.04 && armed.head.z>impact.head.z+.08);
  assert.ok(duck.head.z<armed.head.z-.1 && duck.tilt<armed.tilt-.04);
  assert.ok(recoil.head.y>duck.head.y+.02 && recoil.muzzle.z>duck.muzzle.z);
  assert.ok(ready.clear>=-dt-1e-8);
  assert.ok(ready.head.z>duck.head.z+.15 && ready.muzzle.z>duck.muzzle.z+.3);
  assert.equal(suit.state.crouch,0);
  breach();
  wing.update(dt,player,true,-Math.PI/2,duck);
  assert.equal(suit.state.crouch,0);
});

test('the skiff and upper decks ignore boarding cues', () => {
  for (const [kind,deck] of [['earth',1],['ship',2],['ship',3]]) {
    const {player,wing,suit,plan} = setup(kind,deck);
    if (plan.gate) plan.gate.opening = true;
    wing.update(dt,player,false,-Math.PI/2,{arrival:.1,blast:-1,clear:-3});
    assert.equal(suit.state.crouch,0);
    wing.dispose();
  }
});

for (const [kind,deck] of [['earth',1],['ship',1],['ship',2],['ship',3]]) {
  test(kind+' '+deck+' companion follows through real gates, rooms and lift approaches', () => {
    const {player,wing,plan,field,breach} = setup(kind,deck,{floor:kind==='earth' ? skiffFloor : undefined});
    const before = new Vector3();
    function follow(point) {
      const path = field.route(player,point);
      assert.ok(path.length);
      for (let i=0;i<900;i++) {
        if (path.length) {
          const goal = path[0];
          const d = distance(player,goal);
          if (d<2.35*dt) player.copy(path.shift());
          else player.lerp(goal,2.35*dt/d);
        }
        if (kind==='earth') player.z = skiffFloor(player.x,player.y)+2.048;
        before.copy(wing.position);
        wing.update(dt,player,true);
        assert.ok(field.walkable(before,wing.position));
        if (!path.length && distance(wing.position,player)<3 && i>20) break;
      }
      assert.ok(distance(wing.position,point)<3.1);
    }
    if (plan.gate) {
      follow({x:0,y:plan.gate.y+2});
      assert.ok(wing.position.y>plan.gate.y);
      breach();
      for (let i=0;i<100;i++) wing.update(dt,player,true);
      assert.ok(wing.position.y<plan.gate.y);
      assert.ok(Math.abs(wing.position.x-player.x)>.9);
    }
    follow(plan.starts[1]);
    follow(plan.exit ?? plan.starts.at(-1));
    wing.dispose();
  });
}

test('the boarding wing clears a breach, fires the posed rifle, ducks behind the screen and reacquires', () => {
  const {player,wing,field,plan,drill,breach,tick,suit} = setup('ship',1,{
    physical:true,targets:[[.4,1.2],[12,-41]],
  });
  const [target,reserve] = drill.targets;
  for (let i=0;i<40;i++) assert.deepEqual(tick(),[]);
  assert.equal(target.health,100);
  breach();
  const barrel = wing.root.getObjectByName('Rifle muzzle');
  const enemyRifle = target.position.clone().setZ(1.715);
  let fired = 0, covered = false, kicked = false, resumed = false;
  const before = new Vector3();
  for (let i=0;i<120;i++) {
    before.copy(wing.position);
    const events = tick();
    assert.ok(field.walkable(before,wing.position));
    assert.ok(distance(before,wing.position)<=2.6*dt+1e-8);
    kicked ||= suit.state.kick>0;
    covered ||= fired>0 && wing.position.y<plan.gate.y-plan.gate.hy &&
      suit.state.crouch>.8 && field.blocked(wing.position,enemyRifle);
    for (const event of events) {
      assert.ok(event.wing);
      if (event.type!=='shot') continue;
      fired++;
      resumed ||= covered && suit.state.crouch<.12;
      assert.deepEqual(event.position,barrel.getWorldPosition(new Vector3()));
      assert.ok(!field.blocked(event.position,event.end));
    }
  }
  assert.ok(fired && covered && kicked);
  assert.ok(resumed,'the wing must rise from cover to fire the next burst');
  assert.ok(target.health<100 || target.armor<30);
  assert.deepEqual([drill.ammo,drill.playerKills],[90,0]);
  target.position.set(12,-39,1.38);
  for (let i=0;i<30;i++) assert.deepEqual(tick(),[]);
  reserve.position.set(.4,1.2,1.38);
  assert.ok(Array.from({length:60},tick).flat().some(e => e.type==='shot'));
  assert.ok(distance(player,wing.position)>1);
  wing.dispose();
});

test('the wing pauses after 50 rounds, draws one vest spare and resumes without touching operator stores', () => {
  const {drill,breach,tick,suit,wing} = setup('ship',1,{targets:[[.4,1.2]]});
  // Keep a single armoured training target in view for a full magazine.
  drill.targets[0].health = 10000;
  const supplies = drill.supplies();
  breach();
  const shots = [];
  let change = false;
  for (let i=0;i<1000 && shots.length<51;i++) {
    if (tick().some(event => event.type==='shot')) shots.push(i*dt);
    if (suit.state.reload>.5) {
      change = true;
      assert.equal(suit.state.rifleSlot,0);
      assert.equal(suit.state.rifleSpares,supplies.rifleSpares-1);
    }
  }
  assert.ok(change);
  assert.equal(shots.length,51);
  assert.ok(shots[50]-shots[49]>=2-1e-8);
  assert.equal(suit.state.rifleSlot,1);
  assert.deepEqual(drill.supplies(),supplies);
  wing.dispose();
});

test('injury persists into the next lift and a downed wing stays behind on departure', () => {
  let hits = 0;
  const step = (dt,eye,events,wingEye) => {
    if (wingEye && !hits++) events.push({type:'hostile',wing:true,damage:12});
  };
  const {wing,drill,tick,scene,player} = setup('ship',2,{health:12,step,targets:[[0,-4]]});
  assert.equal(wing.health,12);
  for (let i=0;i<40;i++) assert.deepEqual(tick(),[]);
  assert.equal(hits,1);
  assert.equal(wing.health,0);
  assert.equal(drill.health,100);
  assert.ok(wing.root.rotation.x<-1.5);
  const next = setup('ship',3,{health:wing.health});
  assert.ok(!next.wing.root.visible);
  wing.dispose();
  wing.dispose();
  assert.deepEqual(wing.update(dt,player,true),[]);
  assert.equal(scene.children.length,0);
  next.wing.dispose();
});

test('invalid input cannot corrupt the position or issue a round and a fresh stage resets the wing', () => {
  const {wing,player,scene} = setup('ship',1,{health:64});
  const spawn = wing.position.clone();
  for (const seconds of [-1,0,NaN,Infinity,Number.MAX_VALUE]) {
    assert.deepEqual(wing.update(seconds,player,true),[]);
  }
  for (const eye of [undefined,{},new Vector3(NaN,0,1),new Vector3(0,0,10)]) {
    assert.deepEqual(wing.update(dt,eye,true),[]);
  }
  assert.deepEqual(wing.position,spawn);
  wing.dispose();
  assert.equal(scene.children.length,0);
  const next = setup('ship',1);
  assert.equal(next.wing.health,100);
  assert.deepEqual(next.wing.position,spawn);
  next.wing.dispose();
});

test('the same three suits ride the pod, split at the collar, shoulder independent rifles and unload once', () => {
  const {player,scene,suit,plan,field,wing,drill,breach,tick} = setup('ship',1,{
    physical:true,healths:[],targets:[[-1.6,1.2],[1.6,1.2],[-8.8,4],[8.8,4]],
  });
  const {members} = wing;
  const actors = members.map(m=>m.root);
  assert.deepEqual(scene.children,actors);
  assert.deepEqual(actors.map(o=>o.name),['Goliath 2','Goliath 3','Goliath 4']);
  assert.equal(wing.position,members[0].position);
  assert.equal(wing.root,actors[0]);
  assert.deepEqual(members.slice(1).map(m=>m.position.x),[-2.035,2.035]);

  // One set of buffers, but independent magazine positions and glove poses.
  const buffers = new Map();
  function track(part) {
    if (!part.isMesh) return;
    for (const item of [part.geometry,part.material]) {
      if (buffers.has(item)) continue;
      buffers.set(item,0);
      item.addEventListener('dispose',()=>buffers.set(item,buffers.get(item)+1));
    }
  }
  suit.root.traverse(track);
  for (const [index,actor] of actors.entries()) {
    const label = 'Unit plate G'+(2+index);
    actor.traverse(part=>{
      if (part.name===label) track(part);
      else if (part.isMesh) assert.ok(buffers.has(part.geometry) && buffers.has(part.material));
    });
    // Both exposed surfaces should show the unit ID over the operator's
    // engraving. Probe in the local frame of each moving joint.
    actor.updateMatrixWorld(true);
    for (const x of [-30,-11,0,11,30]) for (const name of ['Helmet','Torso']) {
      const joint = actor.getObjectByName(name), front = name==='Helmet';
      const origin = front ? new Vector3(x/1000,-.4,.241) :
        frame(-1.3*x,1815).p.multiplyScalar(.001).add(new Vector3(0,.1,-hipZ));
      const direction = new Vector3(0,front ? 1 : -1,0).transformDirection(joint.matrixWorld);
      const ray = new Raycaster(origin.applyMatrix4(joint.matrixWorld),direction);
      assert.equal(ray.intersectObject(joint)[0].object.name,label);
    }
  }
  const weights = actors.map(actor=>actor.getObjectsByProperty('isMesh',true)
    .find(part=>part.morphTargetInfluences)?.morphTargetInfluences);
  assert.equal(new Set(weights).size,3);

  const hatch = createBreach(new Group(),plan);
  for (let i=1;i<100 && !hatch.update(dt);i++) {
    const before = members.map(m=>m.position.clone());
    assert.deepEqual(wing.update(dt,player,false,-Math.PI/2,hatch.boarding,i*dt),[]);
    members.forEach(({position,root},j)=>{
      assert.ok(distance(position,before[j])<.14);
      assert.ok(distance(position,root.position)<1e-8);
      assert.ok(position.y>plan.gate.y);
    });
  }
  assert.ok(members.every(m=>field.walkable(m.position)));
  breach();
  const firing = new Set();
  for (let i=0;i<130;i++) {
    const before = members.map(m=>m.position.clone());
    for (const event of tick()) {
      if (event.type!=='shot') continue;
      const barrel = actors[event.wingIndex].getObjectByName('Rifle muzzle');
      assert.deepEqual(event.position,barrel.getWorldPosition(new Vector3()));
      assert.ok(!field.blocked(event.position,event.end));
      firing.add(event.wingIndex);
    }
    members.forEach(({position,root},j)=>{
      assert.equal(root,actors[j]);
      assert.ok(field.walkable(before[j],position));
      assert.ok(distance(before[j],position)<=4.2*dt+1e-8);
      for (let i=0;i<j;i++) assert.ok(distance(position,members[i].position)>1);
    });
  }
  assert.deepEqual(firing,new Set([0,1,2]));
  assert.ok(members.every(m=>m.position.y<plan.gate.y-plan.gate.hy && Math.abs(m.position.x)>1));
  assert.ok(members.some(m=>m.position.x<0) && members.some(m=>m.position.x>0));
  for (const {root,position} of members.slice(0,2)) {
    const facing = forward.clone().applyQuaternion(root.quaternion);
    assert.ok(Math.sign(position.x)*facing.x>.95);
  }
  assert.equal(drill.playerKills,0);
  assert.equal(drill.wingKills,2);
  assert.equal(drill.ammo,90);
  wing.dispose();
  wing.dispose();
  assert.equal(scene.children.length,0);
  assert.ok([...buffers.values()].every(n=>n===1));
  assert.deepEqual(tick(),[]);
});

test('both passage routes and upper decks give a sprinting operator room and bring the whole team along', () => {
  for (const [deck,side] of [[1,1],[1,-1],[2,1],[3,1]]) {
    const {wing,player,field,plan,breach} = setup('ship',deck,{healths:[]});
    if (plan.gate) {
      wing.update(dt,player,false,-Math.PI/2,undefined,4);
      breach();
    }
    const {members} = wing;
    const stops = plan.gate
      ? [plan.spawn,{x:side*10.3,y:3.7},{x:side*8.8,y:-10},plan.exit]
      : [plan.starts[0],plan.starts[1],plan.exit ?? plan.starts.at(-1)];
    for (const stop of stops) {
      const path = field.route(player,stop);
      assert.ok(path.length);
      let heading = -Math.PI/2, waited = 0;
      for (let i=0;i<900 && waited<110;i++) {
        if (path.length) {
          const goal = path[0], d = distance(player,goal);
          heading = Math.atan2(goal.y-player.y,goal.x-player.x);
          if (d<5.36*dt) player.copy(path.shift());
          else player.lerp(goal,5.36*dt/d);
        } else waited++;
        const before = members.map(m=>m.position.clone());
        wing.update(dt,player,true,heading);
        members.forEach(({position},j)=>{
          assert.ok(field.walkable(before[j],position));
          assert.ok(distance(position,player)>.85);
          for (let i=0;i<j;i++) assert.ok(distance(position,members[i].position)>=.95);
        });
      }
      assert.equal(path.length,0);
      if (stop===plan.spawn) assert.ok(members.every(m=>m.position.y<plan.gate.y));
      else assert.ok(members.every(m=>distance(m.position,player)<4.2));
    }
    wing.dispose();
  }
});

test('lift transfer keeps injured members in their own slots, leaving the fallen behind', () => {
  let first = true;
  const step = (dt,eye,events,eyes) => {
    if (!first) return;
    first = false;
    assert.equal(eyes.length,3);
    events.push({type:'hostile',wing:true,wingIndex:1,damage:8},
      {type:'hostile',wing:true,wingIndex:2,damage:14});
  };
  const {wing,tick} = setup('ship',2,{healths:[71,8,95],step,targets:[[0,-4]]});
  for (let i=0;i<24;i++) tick();
  assert.ok(wing.members[1].root.rotation.x<-1.5);
  const healths = wing.members.map(m=>m.health);
  assert.deepEqual(healths,[71,0,81]);
  wing.dispose();
  const next = setup('ship',3,{healths});
  assert.equal(next.wing.health,71);
  assert.deepEqual(next.wing.members.map(m=>m.health),healths);
  assert.deepEqual(next.wing.members.map(m=>m.root.visible),[true,false,true]);
  next.wing.dispose();

  const skiff = setup('earth',1,{healths:[]});
  assert.equal(skiff.wing.members.length,1);
  assert.equal(skiff.wing.health,100);
  skiff.wing.dispose();
});
