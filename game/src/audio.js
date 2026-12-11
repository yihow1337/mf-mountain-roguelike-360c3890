// audio.js -- six short sounds, synthesised, optional, off until you press a key.
//
// No audio file either: each sound is an oscillator and a gain ramp, built on the first keypress
// (browsers will not start a context before a gesture) and skipped in the screenshot modes, which
// must depend on nothing a browser might refuse. Without WebAudio the game plays in silence.

let context = null;
let muted = false;

/** Called on the first keypress: a no-op where WebAudio is missing or turned off. */
export function wakeAudio() {
  if (muted || context !== null) return;
  const Ctor = globalThis.AudioContext ?? globalThis.webkitAudioContext;
  if (Ctor === undefined) return;
  try {
    context = new Ctor();
  } catch {
    context = null;
  }
}

/** Silence it for good: the screenshot modes do this before the first turn. */
export function muteAudio() {
  muted = true;
  context = null;
}

// name: [wave, from Hz, to Hz, seconds, gain]. A step falls, a find rises, death is the long one.
const VOICES = {
  step: ['triangle', 190, 150, 0.045, 0.05],
  gear: ['square', 520, 880, 0.11, 0.05],
  hit: ['sawtooth', 150, 70, 0.13, 0.07],
  wound: ['sawtooth', 110, 48, 0.22, 0.08],
  quest: ['sine', 440, 660, 0.3, 0.07],
  dead: ['sine', 180, 44, 0.8, 0.09],
};

/** Play one of the voices above. Unknown names and a missing context are ignored. */
export function blip(name) {
  const voice = VOICES[name];
  if (muted || context === null || voice === undefined) return;
  const [wave, from, to, length, level] = voice;
  const now = context.currentTime;
  const osc = context.createOscillator();
  const gain = context.createGain();
  osc.type = wave;
  osc.frequency.setValueAtTime(from, now);
  osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), now + length);
  gain.gain.setValueAtTime(level, now);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + length);
  osc.connect(gain).connect(context.destination);
  osc.start(now);
  osc.stop(now + length + 0.02);
}
