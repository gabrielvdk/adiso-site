// Listening to a piano through the microphone: pitch detection (YIN) and note starts.
// One note at a time: chords are heard as one (usually the loudest) note.
//
// NoteTracker has no browser dependencies, so it is tested in Node (music.test.mjs).
// Microphone wires it to getUserMedia and a Web Audio AnalyserNode.

/** MIDI pitch (fractional) of a frequency in Hz. */
export const midiOf = (freq) => 69 + 12 * Math.log2(freq / 440);

/**
 * YIN pitch detection (de Cheveigné & Kawahara, 2002) on one frame.
 * Returns { freq, clarity } (clarity 0..1, 1 = perfectly periodic) or null when there is no clear pitch.
 */
export function yin(buf, sampleRate, { minFreq = 60, maxFreq = 2200, threshold = 0.15 } = {}) {
  const c = yinCurve(buf, sampleRate, minFreq);
  const tauMax = c.length - 1;
  const tauMin = Math.max(2, Math.floor(sampleRate / maxFreq));
  // The first dip below the threshold (that avoids picking a lower octave), else the deepest dip.
  let best = -1;
  for (let tau = tauMin; tau <= tauMax; tau++) {
    if (c[tau] < threshold) {
      while (tau + 1 <= tauMax && c[tau + 1] < c[tau]) tau++;
      best = tau;
      break;
    }
  }
  if (best < 0) {
    for (let tau = tauMin; tau <= tauMax; tau++) if (best < 0 || c[tau] < c[best]) best = tau;
    if (best < 0 || c[best] > 0.35) return null;
  }
  return refine(c, best, sampleRate);
}

/** YIN's cumulative mean normalised difference for every lag up to the period of minFreq. */
export function yinCurve(buf, sampleRate, minFreq) {
  const tauMax = Math.min(Math.floor(sampleRate / minFreq), Math.floor(buf.length / 2));
  const W = buf.length - tauMax;
  const c = new Float32Array(tauMax + 1);
  c[0] = 1;
  let sum = 0;
  for (let tau = 1; tau <= tauMax; tau++) {
    let s = 0;
    for (let j = 0; j < W; j++) { const x = buf[j] - buf[j + tau]; s += x * x; }
    sum += s;
    c[tau] = sum > 0 ? (s * tau) / sum : 1;
  }
  return c;
}

/** Parabolic interpolation around the dip at `tau` for a finer period. */
function refine(c, tau, sampleRate) {
  const a = c[tau - 1], b = c[tau], e = c[tau + 1];
  const den = a - 2 * b + e;
  const shift = tau > 1 && tau < c.length - 1 && den > 0 ? (a - e) / (2 * den) : 0;
  return { freq: sampleRate / (tau + shift), clarity: Math.max(0, 1 - b) };
}

const rms = (buf, from, to) => {
  let s = 0;
  for (let i = from; i < to; i++) s += buf[i] * buf[i];
  return Math.sqrt(s / Math.max(1, to - from));
};


/**
 * Turns a stream of microphone frames into note starts (MIDI pitches).
 * Call process(frame, timeMs) every ~15 ms with the latest samples (about 40 ms of audio).
 *
 * A note is reported once, when it starts: after an attack (a quick rise in loudness, also from silence)
 * the pitch must be stable for two frames. A piano note dies away slowly; striking the same key again
 * is recognised by the new rise in loudness, not by a change in pitch.
 */
export class NoteTracker {
  constructor(sampleRate, options = {}) {
    this.factor = Math.max(1, Math.floor(sampleRate / 22050)); // analyse at ~22-24 kHz: plenty for a piano, 4x faster
    this.rate = sampleRate / this.factor;
    this.shortLen = Math.round(sampleRate * 0.021); // loudness window
    this.minLevel = options.minLevel ?? 0.003; // absolute gate (RMS)
    this.riseRatio = options.riseRatio ?? 1.4; // loudness jump that counts as a new attack
    this.minFreq = options.minFreq ?? 60; // B1
    this.maxFreq = options.maxFreq ?? 2200; // C7
    this.reset();
  }

  reset() {
    this.floor = this.minLevel / 4; // background noise estimate
    this.history = []; // [{ t, e }] recent loudness
    this.current = null; // the pitch that is sounding (already reported)
    this.cand = null; this.candCount = 0;
    this.onsetAt = -Infinity; // last attack that has not produced a note yet
    this.lastAttack = -Infinity;
    this.quiet = 0;
    this.level = 0;
    this.heard = null; // fractional MIDI pitch of the last frame, for display
    this.clarity = 0;
    this.peak = 0;
    this.tuning = 0; // how far this piano is from standard pitch, in semitones (learned)
    this.expect = []; // pitches the app is waiting for: those are accepted a bit more out of tune
    this.keyTuning = {}; // measured per key on the settings page: { pitch: semitones off }
  }

  /** frame: Float32Array at the microphone's sample rate (the newest samples last). Returns a MIDI pitch on a note start, else null. */
  process(frame, t) {
    const n = frame.length;
    const e = rms(frame, Math.max(0, n - this.shortLen), n);
    this.level = e;
    this.peak = Math.max(this.peak, e); // loudest moment since the last reported note
    // Noise floor: follows quiet moments quickly, loud ones very slowly.
    this.floor = e < this.floor ? this.floor * 0.8 + e * 0.2 : Math.min(this.floor * 1.003, this.floor + e * 0.001);
    const gate = Math.max(this.minLevel, this.floor * 4);

    // Attack: louder than everything in the last 100 ms by a clear margin. Only loudness after the
    // previous attack has settled (40 ms) counts, so one attack that takes a few frames is one attack.
    this.history = this.history.filter((h) => t - h.t <= 100);
    const since = this.history.filter((h) => h.t >= this.lastAttack + 40);
    this.history.push({ t, e });
    const minRecent = since.length ? Math.min(...since.map((h) => h.e)) : Infinity;
    if (e > gate && e > minRecent * this.riseRatio) this.onsetAt = this.lastAttack = t;

    if (e < gate) {
      this.cand = null; this.candCount = 0; this.heard = null;
      if (++this.quiet >= 3) this.current = null;
      return null;
    }
    this.quiet = 0;

    // Right after an attack the frame still holds the previous sound: wait until it is mostly new.
    const frameMs = (n / (this.rate * this.factor)) * 1000;
    const sinceOnset = t - this.onsetAt;
    if (sinceOnset >= 0 && sinceOnset < frameMs * 0.6) return null;

    let r = yin(this.factor > 1 ? downsample(frame, this.factor) : frame, this.rate, { minFreq: this.minFreq, maxFreq: this.maxFreq });
    // High notes have only a few samples per period at the lower rate: look again at the full rate.
    if (r && r.freq > 700 && this.factor > 1) {
      const fine = yin(frame.subarray(frame.length - 1024), this.rate * this.factor, { minFreq: 650, maxFreq: this.maxFreq * 1.1 });
      if (fine && fine.clarity >= r.clarity - 0.05) r = fine;
    }
    // A new key while the previous note still rings: two notes repeat together at a lower, common
    // period (C4 + G4 sounds like C3), or the louder old note wins. Look for the other note.
    if (r && this.current != null && sinceOnset <= 350) r = this.besideCurrent(r, frame);
    this.clarity = r?.clarity ?? 0;
    if (!r || r.clarity < 0.75) { this.cand = null; this.candCount = 0; this.heard = null; return null; }
    const m = midiOf(r.freq);
    this.heard = m;
    this.clarity = r.clarity;
    const p = this.snap(m);
    if (p == null) { this.cand = null; this.candCount = 0; return null; }
    if (p === this.cand) this.candCount++;
    else { this.cand = p; this.candCount = 1; }

    // A new attack with a stable pitch: a note (also the same key again).
    if (sinceOnset <= 350 && this.candCount >= 2) {
      // The same key again must come back to near its first loudness: two keys a semitone apart that
      // ring together "beat" (the loudness pulses many times a second), and those pulses are not strikes.
      if (p === this.current && e < 0.65 * this.peak) return null;
      // Without a tuning from the settings page: learn how this piano is tuned as you play
      // (old pianos are often a bit flat).
      const dev = m - p;
      if (!this.tuned && Math.abs(dev) < 0.5) this.tuning = Math.max(-0.5, Math.min(0.5, this.tuning * 0.8 + dev * 0.2));
      return this.emit(p);
    }
    return null;
  }

  get tuned() { return Object.keys(this.keyTuning).length > 0; }

  /** How far key `k` sounds from standard pitch, in semitones: measured, else from the nearest measured key, else learned. */
  offsetFor(k) {
    if (!this.tuned) return this.tuning;
    if (this.keyTuning[k] != null) return this.keyTuning[k];
    let best = null;
    for (const key of Object.keys(this.keyTuning)) if (best == null || Math.abs(key - k) < Math.abs(best - k)) best = Number(key);
    return this.keyTuning[best];
  }

  /**
   * The key for a fractional pitch, or null when it is too far between two keys.
   * A key the app is waiting for (`expect`) is accepted a bit further out of tune; a neighbouring
   * key a semitone away is still that other key.
   */
  snap(m) {
    for (const x of this.expect) if (Math.abs(m - x - this.offsetFor(x)) <= 0.65) return x;
    const near = Math.round(m - this.offsetFor(Math.round(m)));
    let p = null;
    for (const k of [near - 1, near, near + 1]) if (p == null || Math.abs(m - k - this.offsetFor(k)) < Math.abs(m - p - this.offsetFor(p))) p = k;
    return Math.abs(m - p - this.offsetFor(p)) <= 0.45 ? p : null;
  }

  /** See process(): picks the new note out of a mix with the note that is still sounding. */
  besideCurrent(r, frame) {
    const curFreq = 440 * 2 ** ((this.current + this.offsetFor(this.current) - 69) / 12);
    const heard = midiOf(r.freq);
    const ratio = curFreq / r.freq;
    const subharmonic = ratio > 1.5 && Math.abs(ratio - Math.round(ratio)) < 0.04;
    const same = Math.abs(heard - this.offsetFor(this.current) - this.current) < 0.5;
    if (!subharmonic && !same) return r;
    const dec = this.factor > 1 ? downsample(frame, this.factor) : frame;
    const c = yinCurve(dec, this.rate, Math.max(this.minFreq, curFreq * 0.45));
    const curTau = this.rate / curFreq;
    // The same key struck again: the old period is still (almost) perfectly periodic.
    if (same && this.dip(c, curTau) < 0.12) return r;
    // Otherwise the deepest dip that is not the old note or a whole multiple of its period.
    const tauMin = Math.max(2, Math.floor(this.rate / this.maxFreq));
    const related = (tau) => [1, 2, 3, 4].some((k) => Math.abs(tau / (curTau * k) - 1) < 0.03) || Math.abs(tau / (curTau / 2) - 1) < 0.03;
    let best = -1;
    for (let tau = tauMin + 1; tau < c.length - 1; tau++) {
      if (c[tau] <= c[tau - 1] && c[tau] <= c[tau + 1] && c[tau] < 0.5 && !related(tau)) {
        if (best < 0 || c[tau] < c[best] - 0.05) best = tau; // prefer the shorter period when about equal
      }
    }
    if (best < 0) return same ? r : null;
    return { ...refine(c, best, this.rate), clarity: 0.8 };
  }

  dip(c, tau) {
    let m = 1;
    for (let t = Math.floor(tau * 0.97); t <= Math.ceil(tau * 1.03) && t < c.length; t++) m = Math.min(m, c[t]);
    return m;
  }

  emit(p) {
    this.current = p;
    this.peak = 0;
    this.onsetAt = -Infinity;
    return p;
  }
}

/**
 * Tuning one key: how far it sounds from standard pitch (semitones), from the fractional pitches heard
 * while it rang. Only pitches near the key count (`guess`: the piano's offset so far), so a neighbouring
 * key played by mistake is not measured as this one. Returns null with fewer than `need` good pitches.
 */
export function keyOffset(heard, key, guess = 0, need = 12) {
  const near = heard.filter((m) => Math.abs(m - key - guess) <= 0.75).sort((a, b) => a - b);
  if (near.length < need) return null;
  return near[Math.floor(near.length / 2)] - key;
}

/** Averages each group of `factor` samples (a simple low-pass and decimation). */
function downsample(buf, factor) {
  const out = new Float32Array(Math.floor(buf.length / factor));
  for (let i = 0; i < out.length; i++) {
    let s = 0;
    for (let k = 0; k < factor; k++) s += buf[i * factor + k];
    out[i] = s / factor;
  }
  return out;
}

/**
 * The microphone as an input. Events: 'note' (detail { pitch, time }) and 'level' (detail { level, heard })
 * a few times per second, for a meter. start() asks for permission.
 */
export class Microphone extends EventTarget {
  constructor() {
    super();
    this.stream = null;
    this.ctx = null;
    this.timer = 0;
    this.expect = []; // pitches the app is waiting for, or a function that returns them (see NoteTracker.snap)
    this.keyTuning = {}; // see NoteTracker.keyTuning
    this.trace = [];
  }

  /** How far the piano is from standard pitch, in cents (learned while playing). */
  get tuningCents() { return this.tracker?.tuned ? null : Math.round((this.tracker?.tuning ?? 0) * 100); }

  get supported() { return !!navigator.mediaDevices?.getUserMedia && window.isSecureContext; }
  get running() { return !!this.stream && this.ctx?.state === 'running'; }
  get started() { return !!this.stream; }

  async start() {
    if (this.stream) { await this.resume(); return; }
    // Plain sound: echo cancelling and noise suppression treat a held piano note as noise.
    this.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
    this.ctx = new AudioContext({ latencyHint: 'interactive' });
    const src = this.ctx.createMediaStreamSource(this.stream);
    const factor = Math.max(1, Math.floor(this.ctx.sampleRate / 22050));
    this.analyser = this.ctx.createAnalyser();
    this.analyser.fftSize = 1024 * factor; // ~43 ms
    this.analyser.smoothingTimeConstant = 0;
    const mute = this.ctx.createGain();
    mute.gain.value = 0;
    src.connect(this.analyser).connect(mute).connect(this.ctx.destination); // keeps the graph running; silent
    this.buf = new Float32Array(this.analyser.fftSize);
    this.tracker = new NoteTracker(this.ctx.sampleRate);
    this.latencyMs = (this.analyser.fftSize / this.ctx.sampleRate) * 500 + (this.ctx.baseLatency ?? 0) * 1000;
    this.stream.getAudioTracks()[0]?.addEventListener('ended', () => { this.stop(); this.dispatchEvent(new Event('change')); });
    this.ctx.onstatechange = () => this.dispatchEvent(new Event('change'));
    let lastLevel = 0;
    this.timer = setInterval(() => {
      if (this.ctx?.state !== 'running') return;
      this.analyser.getFloatTimeDomainData(this.buf);
      const now = performance.now();
      this.tracker.expect = typeof this.expect === 'function' ? this.expect() : this.expect;
      this.tracker.keyTuning = this.keyTuning;
      const pitch = this.tracker.process(this.buf, now);
      // The last ~minute of what was heard, to look into a missed note (console: noteByNote.mic.trace).
      const tr = this.tracker;
      this.trace.push([Math.round(now), +tr.level.toFixed(4), tr.heard == null ? null : +tr.heard.toFixed(2), +tr.clarity.toFixed(2), tr.lastAttack === now ? 'A' : '', pitch]);
      if (this.trace.length > 4500) this.trace.splice(0, 500);
      // Every frame, for tuning the piano on the settings page.
      this.dispatchEvent(new CustomEvent('frame', { detail: { heard: tr.heard, clarity: tr.clarity, level: tr.level, sinceAttack: now - tr.lastAttack } }));
      if (pitch != null) this.dispatchEvent(new CustomEvent('note', { detail: { pitch, time: now - this.latencyMs } }));
      if (now - lastLevel > 100) {
        lastLevel = now;
        this.dispatchEvent(new CustomEvent('level', { detail: { level: this.tracker.level, heard: this.tracker.heard } }));
      }
    }, 15);
    await this.resume();
    this.dispatchEvent(new Event('change'));
  }

  /** Browsers only start sound after a click or key press; call this from one. */
  async resume() {
    if (this.ctx?.state === 'suspended') await this.ctx.resume().catch(() => {});
  }

  stop() {
    clearInterval(this.timer);
    this.stream?.getTracks().forEach((tr) => tr.stop());
    this.ctx?.close().catch(() => {});
    this.stream = null;
    this.ctx = null;
    this.dispatchEvent(new Event('change'));
  }
}
