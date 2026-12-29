import { Vector3 } from 'three';
import { createCover } from './houseTrace.mjs';
import { radioVoice } from './radioVoice.mjs';

// Frequencies in Hz, times in seconds. A short pressure pulse sits under
// the muzzle crack, followed by the action cycling or the motor lighting.
function noise(hz,level,duration,delay=0,attack=.0005) {
  return {hz,level,duration,delay,attack};
}

function sweep(hz,end,level,duration,delay=0) {
  return {hz,end,level,duration,delay,attack:.0008};
}

function breach(stop) {
  return [
    noise(8300,1.25,.094), sweep(195,41,1.1,.35),
    noise(390,3.6,.51,.011,.009), noise(4600,.52,stop,.026,.063),
    sweep(215,85,.2,stop,.04), noise(2500,.94,.14,stop),
    sweep(132,51,.89,.2,stop), noise(8500,.21,.22,stop+.059),
  ];
}

const sounds = {
  // Struts compress, the hydraulic ramp descends and the sill hits the plaza.
  touchdown:[
    sweep(123,34,1,.47), noise(520,2.4,.68,.006), noise(3900,.63,.19,.037),
    noise(1440,1.2,.4,.22), sweep(420,285,.18,1.65,.23),
    noise(860,.7,1.46,.23,.11), sweep(174,57,.72,.24,1.65),
    noise(3700,.8,.19,1.65),
  ],
  wrist:[
    noise(6700,.95,.049), sweep(260,90,.66,.105),
    noise(1800,.72,.054,.032), sweep(1180,850,.12,.042,.035),
  ],
  rifle:[
    noise(10500,1.4,.036), sweep(260,62,1.1,.19),
    noise(1740,1.45,.12,.002), noise(440,2.8,.34,.008,.008),
    noise(5200,.67,.038,.057), sweep(920,486,.14,.073,.069),
  ],
  // A shorter, brighter report distinguishes incoming fire from the rifle.
  hostile:[
    noise(8500,1.1,.063), sweep(420,121,.72,.12),
    noise(1950,1.32,.17,.003), noise(630,1.7,.28,.013),
  ],
  flyby:[noise(11400,1.24,.018), noise(3300,.79,.086,.004), sweep(1790,510,.18,.065)],
  armor:[
    noise(1900,.81,.12), sweep(186,49,.97,.19),
    sweep(1130,690,.25,.105,.013), sweep(750,490,.14,.13,.078),
  ],
  // Each contact is cued by the live reload. Switching weapons in the
  // middle of the exchange leaves no scheduled clicks playing behind it.
  remove:[
    noise(6100,.57,.046), sweep(1480,860,.18,.068),
    noise(1560,.58,.23,.03,.025),
  ],
  swap:[noise(890,.63,.16), noise(4400,.28,.05,.04)],
  insert:[noise(2350,.55,.27,0,.028), sweep(690,1070,.08,.13,.012)],
  seat:[
    noise(3400,.88,.089), sweep(285,145,.48,.112),
    noise(6100,.47,.046,.024),
  ],
  aim:[
    noise(4900,.62,.067), sweep(1890,1170,.21,.091),
    noise(1450,.6,.084,.036), sweep(730,420,.23,.11,.038),
  ],
  missile:[
    sweep(168,58,.83,.19), noise(2800,.86,.09),
    noise(760,2.8,.64,.035,.056), noise(4400,.47,.42,.045,.038),
  ],
  impact:[
    noise(7800,.92,.052), noise(1050,1.2,.131,.002),
    sweep(1820,1700,.16,.17), sweep(2950,2840,.12,.086,.003),
    noise(4800,.29,.035,.058), noise(3600,.18,.064,.122),
  ],
  blast:[
    noise(4800,1.2,.17), sweep(139,38,1.1,.47),
    noise(360,3.6,.76,.017,.026), noise(1050,1.1,.48,.103,.012),
  ],
  kill:[
    noise(2200,.82,.21), sweep(235,78,.54,.26),
    noise(2700,.53,.16,.34), sweep(108,62,.58,.23,.35),
    noise(930,.8,.18,.42), noise(5700,.34,.14,.54),
  ],
  breach:breach(.42),
  plug:breach(.32),
  lift:[
    noise(3100,.92,.087), sweep(143,56,.79,.16),
    sweep(740,740,.21,.37,.062), sweep(1109,1109,.16,.33,.217),
    noise(380,1.68,1.26,.075,.25), sweep(44,92,.37,1.24,.08),
    noise(1200,1.2,.21,1.1), sweep(155,60,.95,.28,1.1),
  ],
};

// Stereo reflection delays in ms and their strengths. The plaza has a
// distant slap off the opposite buildings. Steel returns more treble.
const spaces = {
  range:{cutoff:7400, taps:[[44,67,.14]]},
  plaza:{cutoff:2200, taps:[[59,72,.11],[137,119,.08],[194,215,.045]]},
  lobby:{cutoff:3600, taps:[[20,15,.22],[37,45,.16],[72,63,.11],[115,130,.076]]},
  ship:{cutoff:5700, taps:[[11,14,.26],[26,22,.19],[49,57,.13],[96,85,.09],[153,167,.067]]},
};

// Bake the layers and reflections once per sound and room. Sustained wrist
// fire then needs just a single short buffer per shot.
function render(context,layers,{cutoff:reflectionHz,taps}) {
  const rate = 32000;
  const length = Math.ceil(rate*Math.max(...layers.map(l => l.delay+l.duration)));
  const dry = new Float32Array(length);
  for (const {hz,end,level,duration,delay,attack} of layers) {
    const start = Math.floor(delay*rate);
    const cutoff = 1-Math.exp(-2*Math.PI*hz/rate);
    let phase = 0, sample = 0;
    for (let i=0;i<duration*rate;i++) {
      const tail = 1-i/(duration*rate);
      if (end) {
        phase += 2*Math.PI*(end+(hz-end)*tail**9)/rate;
        sample = Math.sin(phase);
      } else {
        sample += cutoff*(2*Math.random()-1-sample);
      }
      dry[start+i] += level*sample*Math.min(1,i/(attack*rate))*tail**3;
    }
  }
  const samplesPerMs = rate/1000;
  const tail = Math.max(...taps.map(([l,r]) => Math.max(l,r)))*samplesPerMs;
  const buffer = context.createBuffer(2,length+tail,rate);
  const left = buffer.getChannelData(0), right = buffer.getChannelData(1);
  const response = 1-Math.exp(-2*Math.PI*reflectionHz/rate);
  let reflected = 0;
  for (let i=0;i<length;i++) {
    left[i] = right[i] = Math.tanh(dry[i]);
    reflected += response*(left[i]-reflected);
    dry[i] = reflected;
  }
  for (const [l,r,level] of taps) {
    for (let i=0;i<length;i++) {
      left[i+l*samplesPerMs] += level*dry[i];
      right[i+r*samplesPerMs] += level*dry[i];
    }
  }
  return buffer;
}

function finite(point) {
  return Number.isFinite(point?.x) && Number.isFinite(point.y) && Number.isFinite(point.z);
}

// Snap only when a round passes the operator. A shot that ends in cover
// before reaching the operator already has a local impact cue.
function flyby(eye,start,end) {
  if (!finite(eye) || !start || !end) return;
  const segment = new Vector3().subVectors(end,start);
  const lengthSq = segment.lengthSq();
  if (!lengthSq) return;
  const t = new Vector3().subVectors(eye,start).dot(segment)/lengthSq;
  if (!(t>0 && t<1)) return;
  const near = segment.multiplyScalar(t).add(start);
  if (near.distanceToSquared(eye)<1.6**2) return near;
}

export function rangeAudio(camera,initialPlan) {
  const buffers = new Map();
  const radio = radioVoice();
  let context, output, plan, blocked, disposed = false, radioUntil, touchdown;

  function setPlan(next) {
    radio.reset();
    radioUntil = 0;
    touchdown?.stop?.();
    touchdown = undefined;
    plan = next;
    blocked = plan?.panels && createCover(plan).blocked;
  }
  setPlan(initialPlan);

  function unlock() {
    if (disposed || !globalThis.AudioContext || globalThis.navigator?.userActivation?.isActive===false) return;
    try {
      if (!context) {
        context = new AudioContext();
        output = context.destination;
        // Leave headroom for simultaneous suit hits, explosions and rifle fire.
        if (context.createDynamicsCompressor) {
          const limiter = context.createDynamicsCompressor();
          limiter.threshold.value = -9;
          limiter.knee.value = 6;
          limiter.ratio.value = 12;
          limiter.attack.value = .002;
          limiter.release.value = .13;
          limiter.connect(output);
          output = limiter;
        }
      }
      if (context.state!=='running') context.resume().catch(() => {});
    } catch {
      // The range remains playable if the browser denies audio output.
    }
  }

  function play(key,position,level,shot=false) {
    if (!Object.hasOwn(sounds,key)) return;
    const eye = camera?.position;
    const offset = position && camera?.worldToLocal(new Vector3().copy(position));
    const distance = offset?.length() ?? 0;
    if (!Number.isFinite(distance)) return;
    const space = plan?.kind==='ship' ? 'ship' :
      plan?.kind==='earth' ? (eye?.y<0 ? 'lobby' : 'plaza') : 'range';
    const id = space+'/'+key;
    if (!buffers.has(id)) buffers.set(id,render(context,sounds[key],spaces[space]));
    const source = context.createBufferSource();
    source.buffer = buffers.get(id);
    if (!['lift','breach','plug','touchdown'].includes(key)) source.playbackRate.value = .945+Math.random()*.11;
    const muffled = !shot && distance>0 && finite(eye) && blocked?.(eye,position);
    const gain = context.createGain();
    // Give consonants room through sustained rifle fire.
    if (context.currentTime<radioUntil) level *= .65;
    gain.gain.value = shot ? level : level*(muffled ? .38 : 1)/(1+distance/18);
    source.connect(gain);
    let node = gain;
    if (offset && !shot && context.createBiquadFilter) {
      const filter = context.createBiquadFilter();
      filter.type = 'lowpass';
      const behind = Math.max(0,offset.z)/Math.max(1,distance);
      filter.frequency.value = muffled ? 970 : 14500/(1+distance/18+behind*1.9);
      node = node.connect(filter);
    }
    if (offset && context.createStereoPanner) {
      const stereo = context.createStereoPanner();
      stereo.pan.value = .88*offset.x/Math.max(.45,distance);
      node = node.connect(stereo);
    }
    node.connect(output);
    source.start(context.currentTime+(shot ? 0 : distance/343));
    if (key==='touchdown') touchdown = source;
  }

  function impact(position) {
    if (!position) return;
    // The outer edges and top of the plaza only bound the ray.
    if (plan?.kind==='earth' && plan.gate && plan.bounds &&
        position.y>plan.gate.y+plan.gate.hy+.001 && position.z>.001) {
      const {minX,maxX,maxY,ceiling} = plan.bounds;
      if (position.x<=minX+.001 || position.x>=maxX-.001 ||
          position.y>=maxY-.001 || position.z>=ceiling-.001) return;
    }
    play('impact',position,.11);
  }

  function emit(event) {
    if (!event) return;
    const {type,weapon,position,end,damage,stage,wing} = event;
    if (context?.state!=='running' || type==='trail') return;
    if ((position && !finite(position)) || (end && !finite(end))) return;
    if (type==='radio') {
      const offset = position && camera?.worldToLocal(new Vector3().copy(position));
      if (offset && !finite(offset)) return;
      const duration = radio.transmit(context,output,offset,event);
      if (duration) radioUntil = context.currentTime+duration;
      return;
    }
    if (type==='hostile') {
      // Only a hit on the player's own armor belongs at the listener.
      play('hostile',position,.235);
      if (damage) play('armor',wing ? end : undefined,.235);
      else {
        const near = plan && flyby(camera?.position,position,end);
        if (near) play('flyby',near,.16);
        impact(end);
      }
      return;
    }
    if (type==='shot' && wing) return play(weapon,position,.18);
    if (type==='shot') return play(weapon,position,weapon==='wrist' ? .16 : .24,true);
    if (type==='touchdown') return play(type,undefined,.26);
    if (type==='breach') return play(plan?.kind==='ship' ? 'plug' : 'breach',position,.31);
    if (type==='impact') return damage ? play('armor',position,.19) : impact(position);
    if (type==='blast') return play('blast',position,.32);
    play(type==='reload' ? stage : type,position,.15);
  }

  function dispose() {
    disposed = true;
    radio.dispose();
    context?.close().catch(() => {});
    context = output = undefined;
    setPlan();
    buffers.clear();
  }

  return {unlock,emit,setPlan,dispose};
}
