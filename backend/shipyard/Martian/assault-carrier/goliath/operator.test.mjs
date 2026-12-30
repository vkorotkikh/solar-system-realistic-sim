import assert from 'node:assert/strict';
import test from 'node:test';
import { Vector3 } from 'three';
import { createOperator, operatorBindings, operatorMove } from './operator.mjs';

test('carrier walk and range axes turn with the sight while lift remains vertical', () => {
  const op = createOperator();
  const move = new Vector3(), forward = new Vector3(), right = new Vector3();
  op.press('KeyW',true);
  op.press('KeyD',true);
  op.press('Space',true);
  op.turn(Math.PI/.006,-40);
  const intent = op.read(1/60);
  assert.ok(intent.turn<0 && intent.tilt>0);
  assert.equal(operatorMove(move,intent.turn,intent,forward,right),move);
  assert.ok(forward.distanceTo(new Vector3(0,-1,0))<1e-12);
  assert.ok(right.distanceTo(new Vector3(-1,0,0))<1e-12);
  assert.ok(move.distanceTo(new Vector3(-1,-1,1))<1e-12);
  const held = op.read(1/60);
  assert.equal(held.turn,0);
  assert.equal(held.tilt,0);
  assert.ok(operatorMove(move,0,held).equals(new Vector3(1,-1,1)));
});

test('each keyboard or pointer source can release a shared action independently', () => {
  const op = createOperator();
  op.press('KeyE',true);
  op.press('KeyE',true,1);
  op.press('KeyE',true,2);
  op.press(operatorBindings.aim,true,2);
  op.press(operatorBindings.fire,true,2);
  op.press('KeyE',false);
  op.release(2);
  assert.equal(op.read(0).lean,1);
  assert.equal(op.down(operatorBindings.aim),false);
  assert.equal(op.down(operatorBindings.fire),false);
  op.release(1);
  assert.equal(op.read(0).lean,0);
});

test('stick input mixes with held axes without doubling travel or losing partial thrust', () => {
  const op = createOperator();
  op.stick(-.5,.2);
  op.press('KeyD',true);
  op.press('KeyW',true);
  op.press('ShiftRight',true);
  op.press('Space',true);
  op.press('KeyC',true);
  const stance = op.read(0);
  assert.deepEqual([stance.right,stance.forward,stance.jog,stance.lift],[.5,1,true,0]);
  op.press('Space',false);
  op.press('ArrowLeft',true);
  op.press('ArrowDown',true);
  const step = op.read(.1);
  assert.ok(step.lift===-1 && step.turn>0 && step.tilt<0);
  op.turn(12,12);
  op.clear();
  assert.deepEqual(op.read(.1),createOperator().read(.1));
});

test('invalid motion samples do not contaminate this frame or the following frame', () => {
  const op = createOperator();
  op.press('ArrowUp',true);
  for (const bad of [NaN,Infinity,-Infinity]) {
    op.turn(12,bad);
    op.turn(bad,1);
    op.stick(bad,bad);
    const intent = op.read(bad);
    assert.deepEqual(intent,createOperator().read(0));
    assert.ok(operatorMove(new Vector3(),bad,{forward:bad,right:bad,lift:bad}).equals(new Vector3()));
  }
  op.turn(20,-10);
  const valid = op.read(-1);
  assert.deepEqual([valid.turn,valid.tilt],[-.06,.03]);
});

test('a suit jumps on the first press and only boosts for a sustained hold', () => {
  const op = createOperator();
  const sample = dt => {
    const {jump,lift} = op.read(dt,true);
    return [jump,lift];
  };
  op.press('Space',true);
  op.press('Space',false);
  assert.deepEqual(sample(.1),[true,0]);
  assert.deepEqual(sample(.1),[false,0]);
  op.press('Space',true);
  assert.deepEqual(sample(.1),[true,0]);
  op.press('Space',true,2);
  op.press('Space',false);
  assert.deepEqual(sample(.1),[false,0]);
  assert.deepEqual(sample(.02),[false,1]);
  op.release(2);
  op.press('Space',true);
  assert.deepEqual(sample(.02),[true,0]);
  op.clear();
  assert.deepEqual(sample(.3),[false,0]);
  op.press('KeyJ',true);
  assert.deepEqual(sample(.1),[true,0]);
  assert.deepEqual(sample(.3),[false,0]);
  op.press('KeyC',true);
  assert.deepEqual(sample(.1),[false,-1]);
});

test('unarmored movement keeps immediate lift and never queues a jump on suit change', () => {
  const op = createOperator();
  op.press('Space',true);
  const bare = op.read(.1);
  assert.deepEqual([bare.jump,bare.lift],[false,1]);
  assert.equal(op.read(.1,true).jump,false);
});

test('mouse options update raw look and aim while thumb and arrow response stay independent', () => {
  const mouse = {gain:.0015,invertY:true};
  const op = createOperator(mouse);
  const motion = (touch=false) => {
    op.turn(10,20,touch);
    const {turn,tilt} = op.read(.1);
    return [turn,tilt];
  };
  assert.deepEqual(motion(),[-.015,.03]);
  op.press(operatorBindings.aim,true);
  assert.deepEqual(motion(),[-.01,.02]);
  mouse.gain = .003;
  mouse.invertY = false;
  assert.deepEqual(motion(),[-.02,-.04]);
  mouse.invertY = true;
  op.clear();
  assert.deepEqual(motion(true),[-.05,-.1]);
  op.press('ArrowUp',true);
  assert.ok(op.read(.1).tilt>0);
});
