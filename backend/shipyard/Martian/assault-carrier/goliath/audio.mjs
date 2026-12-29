// Frequencies in Hz, times in seconds. A short pressure pulse sits under
// the muzzle crack, followed by the action cycling or the motor lighting.
function noise(hz,level,duration,delay=0,attack=.0005) {
  return {hz,level,duration,delay,attack};
}

function sweep(hz,end,level,duration,delay=0) {
  return {hz,end,level,duration,delay,attack:.0008};
}

const sounds = {
  wrist:[
    noise(6700,.95,.049), sweep(260,90,.66,.105),
    noise(1800,.72,.054,.032), sweep(1180,850,.12,.042,.035),
  ],
  rifle:[
    noise(8400,1.1,.078), sweep(220,57,.96,.21),
    noise(870,1.7,.25,.004), noise(3700,.62,.063,.075),
  ],
  // A higher, shorter report distinguishes drone fire from the rifle.
  hostile:[
    noise(4600,.84,.061), sweep(590,165,.81,.13),
    noise(1200,.9,.14,.011), sweep(1600,830,.14,.075,.024),
  ],
  splat:[noise(2400,.71,.067), sweep(320,116,.61,.083)],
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
    noise(7800,.53,.052), sweep(1820,1700,.22,.17),
    sweep(2950,2840,.12,.086,.003),
  ],
  blast:[
    noise(4800,1.2,.17), sweep(139,38,1.1,.47),
    noise(360,3.6,.76,.017,.026), noise(1050,1.1,.48,.103,.012),
  ],
  kill:[
    noise(2200,.82,.21), sweep(730,288,.36,.26),
    sweep(2330,2000,.15,.19,.067), noise(5700,.34,.14,.094),
  ],
};

// Bake the layers and two early wall reflections once per sound. Sustained
// wrist fire then needs just a single short buffer per shot.
function render(context,layers) {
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
  const buffer = context.createBuffer(2,length+.067*rate,rate);
  for (let side=0;side<2;side++) {
    const samples = buffer.getChannelData(side);
    const echo = (side ? .067 : .044)*rate;
    for (let i=0;i<length;i++) {
      const value = Math.tanh(dry[i]);
      samples[i] += value;
      samples[i+echo] += .14*value;
    }
  }
  return buffer;
}

export function rangeAudio(camera) {
  const buffers = new Map();
  let context, disposed = false;

  function unlock() {
    if (disposed || !globalThis.AudioContext || globalThis.navigator?.userActivation?.isActive===false) return;
    try {
      context ??= new AudioContext();
      if (context.state!=='running') context.resume().catch(() => {});
    } catch {
      // The range remains playable if the browser denies audio output.
    }
  }

  function play(key,position,level,shot=false) {
    if (!sounds[key]) return;
    if (!buffers.has(key)) buffers.set(key,render(context,sounds[key]));
    const source = context.createBufferSource();
    source.buffer = buffers.get(key);
    source.playbackRate.value = .945+Math.random()*.11;
    const offset = position && camera?.worldToLocal(position.clone());
    const distance = offset?.length() ?? 0;
    const gain = context.createGain();
    gain.gain.value = shot ? level : level/(1+distance/26);
    source.connect(gain);
    if (offset && context.createStereoPanner) {
      const stereo = context.createStereoPanner();
      stereo.pan.value = .85*offset.x/Math.max(1,distance);
      gain.connect(stereo).connect(context.destination);
    } else {
      gain.connect(context.destination);
    }
    source.start(context.currentTime+(shot ? 0 : distance/343));
  }

  function emit({type,weapon,position,end,damage,stage}) {
    if (context?.state!=='running' || type==='trail') return;
    if (type==='hostile') {
      // Localize the report and the surface separately. A hit on the suit
      // is felt immediately at the listener, even in the chase camera.
      play('hostile',position,.14);
      if (damage) play('armor',undefined,.19);
      else play('splat',end,.085);
      return;
    }
    const shot = type==='shot';
    const key = shot ? weapon : type==='reload' ? stage : type;
    play(key,position,type==='impact' && !damage ? .06 : .15,shot);
  }

  function dispose() {
    disposed = true;
    context?.close().catch(() => {});
    context = undefined;
    buffers.clear();
  }

  return {unlock,emit,dispose};
}
