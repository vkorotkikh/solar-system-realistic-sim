import { radioClips } from './radioClips.mjs';

// G.711 mu-law expands directly into Web Audio samples. This avoids a
// network request, a codec dependency or a late async reply after reset.
function decode(context,clip) {
  const bytes = atob(clip);
  const buffer = context.createBuffer(1,bytes.length,8000);
  const samples = buffer.getChannelData(0);
  for (let i=0;i<bytes.length;i++) {
    const code = bytes.charCodeAt(i)^255;
    const magnitude = (((code&15)*8+132) << ((code>>4)&7))-132;
    samples[i] = (code&128 ? -magnitude : magnitude)/32768;
  }
  // Key clicks occupy the recorded silence at each end of a transmission.
  for (let i=0;i<320;i++) {
    const click = (Math.random()-.5)*.22*(1-i/320)**3;
    samples[i] += click;
    samples[samples.length-320+i] += click*.75;
  }
  return buffer;
}

export function radioVoice() {
  const cache = new Map();
  let live, speech;

  function recording(context,voice,message) {
    const key = voice+message;
    if (!cache.has(key)) cache.set(key,decode(context,radioClips[voice][message]));
    return cache.get(key);
  }

  function prepare(context) {
    for (const [voice,bank] of Object.entries(radioClips)) {
      for (const message of Object.keys(bank)) recording(context,voice,message);
    }
  }

  function reset() {
    live?.stop?.();
    live = undefined;
    // SpeechSynthesis has a shared queue. Never flush other page speech.
    if (speech && !globalThis.speechSynthesis?.pending) globalThis.speechSynthesis?.cancel?.();
    speech = undefined;
  }

  function localSpeech(message) {
    const synth = globalThis.speechSynthesis;
    if (!synth || synth.speaking || synth.pending || !globalThis.SpeechSynthesisUtterance) return;
    const local = synth.getVoices().find(v=>v.localService && /^en\b/i.test(v.lang));
    if (!local) return;
    const line = new SpeechSynthesisUtterance(message);
    line.voice = local;
    line.rate = 1.15;
    line.volume = .68;
    line.onerror = line.onend = () => { if (speech===line) speech = undefined; };
    synth.speak(line);
    speech = line;
  }

  function transmit(context,output,offset,{wing,voice=wing ? 'wing' : 'unnA',message}) {
    if (!Object.hasOwn(radioClips,voice)) return;
    const bank = radioClips[voice];
    if (!Object.hasOwn(bank,message)) return;
    try {
      const buffer = recording(context,voice,message);
      const source = context.createBufferSource();
      source.buffer = buffer;
      const gain = context.createGain();
      // Headset reception stays intelligible through bulkheads. Preserve
      // a little sound in the opposite ear even when hard to one side.
      const distance = offset?.length() ?? 0;
      gain.gain.value = wing ? .55 : .48/(1+distance/110);
      source.connect(gain);
      let node = gain;
      if (offset && context.createStereoPanner) {
        const stereo = context.createStereoPanner();
        stereo.pan.value = .72*offset.x/Math.max(.45,distance);
        node = node.connect(stereo);
      }
      node.connect(output);
      source.onended = () => { if (live===source) live = undefined; };
      reset();
      source.start(context.currentTime);
      live = source;
      return source.buffer.duration;
    } catch {
      // Only a local English voice may substitute on devices that cannot
      // play narrowband buffers. Captions stand alone if speech is denied.
      try { localSpeech(message); } catch { speech = undefined; }
    }
  }

  return {prepare,transmit,reset,dispose() { reset(); cache.clear(); }};
}
