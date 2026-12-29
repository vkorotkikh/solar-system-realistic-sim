import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PerspectiveCamera, Vector3 } from 'three';
import { rangeAudio } from './audio.mjs';
import { earthPlan } from './earthPlan.mjs';
import { shipPlan } from './shipPlan.mjs';

// Capture the scheduled voices without opening a sound device in Node.
function record(t,plan) {
  const voices = [], contexts = [];
  const camera = new PerspectiveCamera();
  camera.position.set(0,3,2);
  camera.up.set(0,0,1);
  camera.lookAt(0,0,2);
  let voice;
  const original = globalThis.AudioContext;
  globalThis.AudioContext = class {
    constructor() {
      contexts.push(this);
      this.state = 'running';
      this.currentTime = 0;
    }
    createBuffer(count,size,rate) {
      const channels = Array.from({length:count},() => new Float32Array(size));
      return {getChannelData:i => channels[i], duration:size/rate};
    }
    createBufferSource() {
      voice = {connect:other => other, playbackRate:{value:1}, start(time) {
        this.time = time;
        voices.push(this);
      }};
      return voice;
    }
    node(param) {
      voice[param] = {};
      return {connect:voice.connect,[param]:voice[param]};
    }
    createGain() { return this.node('gain'); }
    createStereoPanner() { return this.node('pan'); }
    createBiquadFilter() { return this.node('frequency'); }
    async close() { this.state = 'closed'; }
  };
  const audio = rangeAudio(camera,plan);
  t.after(() => {
    audio.dispose();
    if (original) globalThis.AudioContext = original;
    else delete globalThis.AudioContext;
  });
  return {audio,camera,voices,contexts};
}

test('legacy audio stays silent before unlock, after dispose and if output is denied',t => {
  const {audio,contexts,voices} = record(t);
  const shot = {type:'shot',weapon:'wrist'};
  audio.emit(shot);
  assert.equal(contexts.length,0);
  audio.unlock();
  audio.unlock();
  audio.emit(shot);
  audio.dispose();
  audio.unlock();
  audio.emit(shot);
  assert.equal(voices.length,1);
  assert.equal(contexts.length,1);
  assert.equal(contexts[0].state,'closed');
  globalThis.AudioContext = class { constructor() { throw new Error('denied'); } };
  const silent = rangeAudio();
  silent.unlock();
  silent.emit(shot);
  silent.dispose();
});

test('a closed gate muffles gunfire and changing decks preserves the audio context',t => {
  const earth = earthPlan();
  const {audio,camera,voices,contexts} = record(t,earth);
  audio.unlock();
  const blast = {type:'blast',position:new Vector3(0,-2,2)};
  audio.emit(blast);
  earth.gate.open = true;
  audio.emit(blast);
  camera.position.y = -1;
  audio.emit(blast);
  audio.setPlan(shipPlan(2));
  audio.emit(blast);
  const [closed,open,lobby,ship] = voices;
  assert.ok(closed.gain.value<open.gain.value && closed.frequency.value<open.frequency.value);
  assert.equal(closed.buffer,open.buffer);
  assert.notEqual(open.buffer.duration,lobby.buffer.duration);
  assert.notEqual(lobby.buffer.duration,ship.buffer.duration);
  audio.emit({type:'lift',position:camera.position});
  assert.ok(voices.at(-1).buffer.duration<1.6);
  audio.setPlan(shipPlan());
  camera.position.y = 10;
  audio.emit({type:'breach',position:new Vector3(0,7,2)});
  assert.ok(voices.at(-1).buffer.getChannelData(0).some(v => v>.1));
  audio.setPlan(earthPlan());
  camera.position.y = 3;
  audio.emit(blast);
  assert.equal(voices.at(-1).frequency.value,closed.frequency.value);
  assert.equal(voices.at(-1).buffer,closed.buffer);
  assert.equal(contexts.length,1);
});

test('a near miss snaps on the passing side before the distant muzzle report',t => {
  const {audio,voices} = record(t,earthPlan());
  audio.unlock();
  const position = new Vector3(.6,1,2);
  const end = new Vector3(.6,6,2);
  audio.emit({type:'hostile',position,end});
  assert.equal(voices.length,3);
  const [gun,snap,impact] = voices;
  assert.ok(snap.time<gun.time && gun.time<impact.time);
  assert.ok(snap.pan.value<-.7);
  audio.emit({type:'hostile',position,end:position});
  assert.equal(voices.length,5);
  audio.emit({type:'hostile',position,end,damage:5});
  assert.equal(voices.length,7);
  assert.equal(voices.at(-1).time,0);
  audio.emit({type:'impact',position:new Vector3(0,9,12)});
  audio.emit({type:'blast',position:new Vector3(0,NaN,0)});
  audio.emit({type:'hostile',position,end:new Vector3(Infinity,0,0)});
  audio.emit({type:'trail',position,end});
  assert.equal(voices.length,7);
});
