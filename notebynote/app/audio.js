// Sound on the tablet itself (Web Audio): a soft piano-like tone and a metronome click.
// Used when no keyboard is connected, and always for the metronome.

let ctx = null;
let master = null;

function audio() {
  if (!ctx) {
    ctx = new AudioContext();
    master = ctx.createGain();
    master.gain.value = 0.5;
    const comp = ctx.createDynamicsCompressor();
    master.connect(comp).connect(ctx.destination);
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

/** Seconds on the audio clock. */
export const audioNow = () => audio().currentTime;

/** Converts a performance.now() time (ms) into audio-clock seconds. */
export function audioTimeOf(perfMs) {
  const a = audio();
  return a.currentTime + (perfMs - performance.now()) / 1000;
}

const freq = (p) => 440 * 2 ** ((p - 69) / 12);

/**
 * Called with (pitch, fromMs, untilMs) in performance.now() time for every sound the app makes,
 * so the microphone can ignore it.
 */
export const ownSound = { listener: null };
function report(pitch, at, seconds) {
  if (!ownSound.listener) return;
  const from = performance.now() + (at - ctx.currentTime) * 1000;
  ownSound.listener(pitch, from, from + seconds * 1000);
}

/** Plays a note. `at` is audio-clock seconds (default now), `dur` seconds. */
export function tone(pitch, dur = 0.5, at = null, velocity = 0.8) {
  const a = audio();
  // A note scheduled a moment too late (a busy tab) plays right away instead of failing.
  const t = Math.max(a.currentTime, Number.isFinite(at) ? at : a.currentTime);
  const out = a.createGain();
  const peak = 0.35 * velocity;
  const release = Math.min(1.5, dur + 0.6);
  out.gain.setValueAtTime(0.0001, t);
  out.gain.exponentialRampToValueAtTime(peak, t + 0.006);
  out.gain.exponentialRampToValueAtTime(peak * 0.45, t + 0.25);
  out.gain.setTargetAtTime(0.0001, t + dur, 0.12);
  const lp = a.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.setValueAtTime(Math.min(9000, freq(pitch) * 6), t);
  lp.frequency.exponentialRampToValueAtTime(Math.max(400, freq(pitch) * 2), t + 0.8);
  out.connect(lp).connect(master);
  report(pitch, t, dur + 0.5);
  for (const [type, mult, gain] of [['triangle', 1, 1], ['sine', 2, 0.3], ['sine', 3, 0.08]]) {
    const o = a.createOscillator();
    const g = a.createGain();
    o.type = type;
    o.frequency.value = freq(pitch) * mult;
    g.gain.value = gain;
    o.connect(g).connect(out);
    o.start(t);
    o.stop(t + dur + release);
  }
}

/** A metronome tick; the first beat of a bar is higher. */
export function click(at = null, accent = false) {
  const a = audio();
  // A note scheduled a moment too late (a busy tab) plays right away instead of failing.
  const t = Math.max(a.currentTime, Number.isFinite(at) ? at : a.currentTime);
  const o = a.createOscillator();
  const g = a.createGain();
  o.type = 'square';
  o.frequency.value = accent ? 1760 : 1175;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(accent ? 0.25 : 0.15, t + 0.002);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
  o.connect(g).connect(master);
  o.start(t);
  o.stop(t + 0.06);
  report(accent ? 93 : 86, t, 0.15); // the click's pitch: A6 / D6
}

/** Cheerful little sounds for right / wrong in the trainers. */
export function chime(good) {
  const a = audio();
  const t = a.currentTime;
  if (good) { tone(84, 0.08, t, 0.35); tone(91, 0.12, t + 0.07, 0.35); }
  else tone(46, 0.18, t, 0.4);
}
