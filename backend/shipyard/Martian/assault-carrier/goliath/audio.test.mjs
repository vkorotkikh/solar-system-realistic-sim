import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PerspectiveCamera, Vector3 } from 'three';
import { rangeAudio } from './audio.mjs';
import { createDrill } from './drill.mjs';
import { radioClips } from './radioClips.mjs';
import { earthPlan } from './earthPlan.mjs';
import { shipPlan } from './shipPlan.mjs';

function buffer(count,size,rate) {
  const channels = Array.from({length:count},() => new Float32Array(size));
  return {getChannelData:i => channels[i], duration:size/rate, sampleRate:rate};
}

function standaloneBuffers(t,constructor) {
  const original = globalThis.AudioBuffer;
  globalThis.AudioBuffer = constructor;
  t.after(() => {
    if (original) globalThis.AudioBuffer = original;
    else delete globalThis.AudioBuffer;
  });
}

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
    createBuffer = buffer;
    createBufferSource() {
      voice = {connect:other => other, playbackRate:{value:1}, stop() { this.stopped = true; }, start(time) {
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

test('load prepares the first breach, volley and radio without unlocking audio',t => {
  const prepared = new Set();
  standaloneBuffers(t,function({numberOfChannels,length,sampleRate}) {
    const result = buffer(numberOfChannels,length,sampleRate);
    prepared.add(result);
    return result;
  });
  const {audio,voices,contexts,camera} = record(t,shipPlan());
  assert.equal(contexts.length,0);
  const shipCount = prepared.size;
  assert.ok(shipCount>0);
  audio.unlock();
  const position = new Vector3(1,1,1);
  const burst = () => {
    const before = voices.length;
    audio.emit({type:'shot',weapon:'rifle'});
    audio.emit({type:'impact',position});
    audio.emit({type:'shot',weapon:'wrist'});
    audio.emit({type:'shot',weapon:'missile'});
    audio.emit({type:'blast',position});
    audio.emit({type:'hostile',position,damage:8});
    assert.equal(voices.length,before+7);
  };
  for (const type of ['touchdown','breach','unseal']) audio.emit({type,position});
  audio.emit({type:'radio',wing:true,message:'Watch the breach.'});
  assert.equal(voices.length,4);
  burst();
  audio.setPlan(shipPlan(2));
  burst();
  assert.equal(prepared.size,shipCount);
  audio.setPlan(earthPlan());
  burst();
  camera.position.y = -1;
  burst();
  audio.setPlan();
  burst();
  assert.ok(voices.every(v => prepared.has(v.buffer)));
  assert.equal(contexts.length,1);
});

test('unsupported standalone buffers fall back to the unlocked context',t => {
  standaloneBuffers(t,function() { throw new Error('context required'); });
  const {audio,voices,contexts} = record(t,shipPlan());
  assert.equal(contexts.length,0);
  audio.unlock();
  audio.emit({type:'breach'});
  audio.emit({type:'radio',wing:true,message:'Watch the breach.'});
  assert.deepEqual(voices.map(v=>v.buffer.sampleRate),[32000,8000]);
});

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

test('headset voices are spatial, synchronous, cached, and cut off on reset and disposal',t => {
  const {audio,voices,camera} = record(t,shipPlan());
  const call = {type:'radio',voice:'unnA',message:'Moving. Cover me!',position:new Vector3(4,3,2)};
  audio.emit(call);
  audio.unlock();
  audio.emit({...call,position:new Vector3(NaN,3,2)});
  audio.emit({...call,message:'unrecorded'});
  audio.emit({...call,voice:'toString'});
  assert.equal(voices.length,0);
  audio.emit(call);
  audio.emit({...call,voice:'unnB',position:new Vector3(-4,3,2)});
  assert.ok(voices[0].pan.value<-.6 && voices[1].pan.value>.6);
  assert.equal(voices[0].time,0);
  assert.ok(voices[0].stopped);
  assert.notEqual(voices[0].buffer,voices[1].buffer);
  audio.setPlan(earthPlan());
  assert.ok(voices[1].stopped);
  audio.emit({...call,position:camera.position});
  assert.equal(voices[2].buffer,voices[0].buffer);
  audio.dispose();
  assert.ok(voices[2].stopped);
  audio.emit(call);
  assert.equal(voices.length,3);
});

test('every caption has intelligible-length audio well beyond the key click',t => {
  const {audio,voices} = record(t);
  audio.unlock();
  for (const [voice,bank] of Object.entries(radioClips)) for (const message of Object.keys(bank)) {
    const before = voices.length;
    audio.emit({type:'radio',voice,message,wing:voice==='wing'});
    assert.equal(voices.length,before+1,message);
    const {buffer} = voices.at(-1);
    assert.ok(buffer.duration>.7 && buffer.duration<1.6,message);
    const middle = buffer.getChannelData(0).subarray(800,-800);
    const rms = Math.sqrt(middle.reduce((sum,x)=>sum+x*x,0)/middle.length);
    assert.ok(rms>.08 && rms<.32,message);
  }
});

test('a browser that rejects 8 kHz buffers may speak a recorded caption with a local voice',t => {
  const {audio,contexts} = record(t);
  const previous = [globalThis.speechSynthesis,globalThis.SpeechSynthesisUtterance];
  t.after(()=>{ [globalThis.speechSynthesis,globalThis.SpeechSynthesisUtterance] = previous; });
  const calls = [];
  const voices = [{lang:'en',localService:false},{lang:'it-IT',localService:true}];
  globalThis.SpeechSynthesisUtterance = class { constructor(text) { this.text=text; } };
  const synth = globalThis.speechSynthesis = {
    getVoices:()=>voices, speak:line=>calls.push(line), cancel:()=>calls.push('cancel'),
  };
  const call = {type:'radio',wing:true,voice:'wing',message:'Taking fire!'};
  audio.unlock();
  contexts[0].createBuffer = () => { throw new Error('unsupported sample rate'); };
  audio.emit(call);
  const local = {lang:'en-US',localService:true};
  voices.push(local);
  audio.emit(call);
  synth.pending = true;
  audio.emit(call);
  audio.setPlan(shipPlan());
  assert.equal(calls.length,1);
  assert.equal(calls[0].voice,local);
  assert.equal(calls[0].text,call.message);
});

test('the wing rifle and armor hit are heard at the wing, with no player hit cue',t => {
  const {audio,voices} = record(t,earthPlan());
  audio.unlock();
  const wing = new Vector3(-3,3,2);
  const player = new Vector3(0,3,2);
  audio.emit({type:'shot',weapon:'rifle',wing:true,position:wing});
  audio.emit({type:'hostile',position:player,end:wing,damage:6,wing:true});
  assert.ok(voices[0].pan.value>.7 && voices[0].time>0);
  assert.equal(voices[2].pan.value,voices[0].pan.value);
  assert.equal(voices[2].time,voices[0].time);
  audio.emit({type:'touchdown'});
  assert.ok(voices[3].buffer.duration>1.65);
  assert.equal(voices[3].playbackRate.value,1);
  audio.setPlan(earthPlan());
  assert.ok(voices[3].stopped);
});

function rms({buffer},start,end) {
  const data = buffer.getChannelData(0).subarray(start*buffer.sampleRate,end*buffer.sampleRate);
  return Math.sqrt(data.reduce((sum,x)=>sum+x*x,0)/data.length);
}

test('reload sounds follow the live exchange through a weapon switch and deck reset',t => {
  const {audio,voices,camera,contexts} = record(t,shipPlan());
  audio.unlock();
  const drill = createDrill();
  const eye = camera.position, up = new Vector3(0,0,1);
  function advance(ticks) {
    for (let i=0;i<ticks;i++) {
      contexts[0].currentTime += 1/120;
      for (const event of drill.step(1/120,false,eye,up,eye)) audio.emit(event);
    }
  }
  drill.select('rifle');
  drill.step(1/120,true,eye,up,eye);
  drill.reload();
  advance(180);
  drill.select('wrist');
  advance(120);
  assert.equal(voices.length,4,'no bolt closure while the rifle is stowed');
  drill.select('rifle');
  advance(60);
  assert.equal(voices.length,5);
  const [release,drop,draw,seat,bolt] = voices;
  assert.ok(voices.every(v=>v.playbackRate.value===1));
  assert.ok(bolt.time-seat.time>1);
  assert.ok(rms(release,0,.02)>rms(drop,0,.02),'the latch is louder than the empty leaving the glove');
  assert.ok(rms(draw,.24,.32)>rms(draw,.16,.22),'the fresh magazine enters the guide rails');
  assert.ok(rms(seat,.092,.11)>rms(seat,.07,.09),'the slide reaches its rear stop');
  assert.ok(rms(bolt,0,.02)>rms(bolt,.04,.06),'the slide snaps closed at chambering');
  audio.setPlan();
  assert.ok(voices.every(v=>v.stopped));
});

test('boarding cues follow the collar, scattering debris and door stops',t => {
  const plan = shipPlan();
  const {audio,contexts,voices,camera} = record(t,plan);
  camera.position.y = plan.spawn.y;
  const position = new Vector3(plan.gate.x,plan.gate.y,2);
  audio.unlock();
  for (const [time,type] of [[.82,'touchdown'],[2.3,'breach'],[3.06,'unseal']]) {
    contexts[0].currentTime = time;
    audio.emit({type,position:type==='breach' ? position : undefined});
  }
  assert.equal(voices.length,3);
  const [contact,blast,doors] = voices;
  assert.equal(contact.time,.82);
  assert.equal(blast.time,2.3+(camera.position.y-plan.gate.y-plan.gate.hy)/343);
  assert.ok(blast.frequency.value>9000,'the closed hull must not muffle its own charge');
  assert.equal(position.y,plan.gate.y);
  assert.equal(doors.time,3.06);
  for (const voice of voices) assert.equal(voice.playbackRate.value,1);

  assert.ok(rms(contact,0,.1)>.3);
  assert.ok(rms(contact,.22,.28)>rms(contact,.16,.2),'clamps catch');
  assert.ok(rms(contact,.56,.61)>rms(contact,.5,.55),'seal seats');
  assert.ok(contact.time+contact.buffer.duration<blast.time);
  assert.ok(rms(blast,1.06,1.1)>rms(blast,.95,1.03),'late metal bounce');
  assert.ok(rms(blast,1.33,1.36)<rms(blast,1.06,1.1),'bounces lose energy');
  assert.ok(rms(doors,.99,1.05)>rms(doors,.89,.97),'open stops');
});

test('reduced boarding preserves timing and reset silences overlapping tails',t => {
  const {audio,voices} = record(t,shipPlan());
  const cues = ['touchdown','breach','unseal'];
  audio.unlock();
  for (const type of cues) audio.emit({type});
  audio.setPlan(shipPlan());
  assert.equal(voices.length,3);
  assert.ok(voices.every(v=>v.stopped));
  for (const [i,type] of cues.entries()) {
    audio.emit({type,reduced:true});
    const reduced = voices.at(-1);
    assert.equal(reduced.buffer,voices[i].buffer);
    assert.equal(reduced.playbackRate.value,1);
    assert.ok(reduced.gain.value>0 && reduced.gain.value<voices[i].gain.value);
  }
  audio.setPlan(earthPlan());
  assert.ok(voices.every(v=>v.stopped));
  audio.emit({type:'unseal'});
  assert.equal(voices.length,6);
  audio.emit({type:'touchdown',reduced:true});
  assert.ok(voices.at(-1).buffer.duration>1.65);
});

test('gunfire recovers as soon as the radio transmission ends',t => {
  const {audio,contexts,voices} = record(t);
  const shot = {type:'shot',weapon:'rifle'};
  audio.unlock();
  audio.emit(shot);
  audio.emit({type:'radio',message:'Moving. Cover me!'});
  audio.emit(shot);
  contexts[0].currentTime += voices[1].buffer.duration;
  audio.emit(shot);
  assert.ok(voices[2].gain.value<voices[0].gain.value);
  assert.equal(voices[3].gain.value,voices[0].gain.value);
});
