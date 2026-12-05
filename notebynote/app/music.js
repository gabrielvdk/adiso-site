// Pure music logic, no browser APIs: shared by the app and the tests.
// Mirrors core/ in the Kotlin version.
//
// A song: { id, title, composer, tempo, time:[num, den], key (fifths, -7..7), bars:[start beats],
//           notes:[{ pitch, beat, duration, hand:'R'|'L', finger?, step, alter, tied? }],
//           rests:[{ beat, duration, hand }] }
// Beats are quarter notes. `step` is the diatonic step from C4 as written (0 = C4, 7 = C5),
// `alter` is -1/0/1. A note with `tied` continues the previous note and is not played again.

const SHARP = ['C', 'Cis', 'D', 'Dis', 'E', 'F', 'Fis', 'G', 'Gis', 'A', 'Ais', 'B'];
const FLAT = ['C', 'Des', 'D', 'Es', 'E', 'F', 'Ges', 'G', 'As', 'A', 'Bes', 'B'];
export const LETTERS = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
const LETTER_PC = [0, 2, 4, 5, 7, 9, 11];

export const dutchName = (midi, flats = false) => (flats ? FLAT : SHARP)[midi % 12];
export const octave = (midi) => Math.floor(midi / 12) - 1;
export const dutchNameWithOctave = (midi, flats = false) => dutchName(midi, flats) + octave(midi);
export const isBlack = (midi) => [1, 3, 6, 8, 10].includes(midi % 12);

/** Dutch name of a spelled note: step + alter (F + 1 = Fis, B - 1 = Bes, E - 1 = Es, A - 1 = As). */
export function spelledName(step, alter) {
  const letter = LETTERS[((step % 7) + 7) % 7];
  if (alter === 0) return letter;
  if (alter > 0) return letter + 'is'.repeat(alter);
  const flats = 'es'.repeat(-alter);
  return letter === 'E' || letter === 'A' ? letter + flats.slice(1) : letter + flats;
}

/** Diatonic step relative to C4 with sharp spelling: 0 = C4, 2 = E4 (bottom line of the treble staff), 7 = C5. */
export function diatonicStep(midi) {
  const inOctave = [0, 0, 1, 1, 2, 3, 3, 4, 4, 5, 5, 6][midi % 12];
  return (octave(midi) - 4) * 7 + inOctave;
}

/** MIDI pitch of a written note. */
export const pitchOf = (step, alter = 0) => 60 + Math.floor(step / 7) * 12 + LETTER_PC[((step % 7) + 7) % 7] + alter;

/** Letter index (0 = C) per key-signature accidental. */
const SHARP_ORDER = [3, 0, 4, 1, 5, 2, 6]; // F C G D A E B
const FLAT_ORDER = [6, 2, 5, 1, 4, 0, 3];  // B E A D G C F

/** Alteration the key signature gives each letter (index 0 = C). */
export function keyAlters(fifths) {
  const alters = [0, 0, 0, 0, 0, 0, 0];
  if (fifths > 0) SHARP_ORDER.slice(0, fifths).forEach((l) => { alters[l] = 1; });
  if (fifths < 0) FLAT_ORDER.slice(0, -fifths).forEach((l) => { alters[l] = -1; });
  return alters;
}
export const keySignatureLetters = (fifths) => (fifths >= 0 ? SHARP_ORDER.slice(0, fifths) : FLAT_ORDER.slice(0, -fifths));

/** Spells a MIDI pitch for a key: prefers the key's own notes, then sharps (sharp keys) or flats (flat keys). */
export function spell(midi, fifths = 0) {
  const alters = keyAlters(fifths);
  const oct = octave(midi), pc = midi % 12;
  for (let l = 0; l < 7; l++) {
    if ((LETTER_PC[l] + alters[l] + 12) % 12 === pc) {
      // B# / Cb style spellings cross the octave line.
      const raw = LETTER_PC[l] + alters[l];
      const o = raw < 0 ? oct + 1 : raw > 11 ? oct - 1 : oct;
      return { step: (o - 4) * 7 + l, alter: alters[l] };
    }
  }
  if (fifths < 0) {
    const l = [1, 3, 6, 8, 10].includes(pc) ? LETTER_PC.indexOf(pc + 1) : LETTER_PC.indexOf(pc);
    return { step: (oct - 4) * 7 + l, alter: pc === LETTER_PC[l] ? 0 : -1 };
  }
  const l = LETTER_PC.indexOf(pc) >= 0 ? LETTER_PC.indexOf(pc) : LETTER_PC.indexOf(pc - 1);
  return { step: (oct - 4) * 7 + l, alter: pc - LETTER_PC[l] };
}

/** Name for a note as written in a song. */
export const noteName = (n) => spelledName(n.step, n.alter);

/** Length of one measure in quarter-note beats. */
export const measureBeats = (song) => (song.time[0] * 4) / song.time[1];

export const songLength = (song) => Math.max(...song.notes.map((n) => n.beat + n.duration), ...(song.rests ?? []).map((r) => r.beat + r.duration));

/** Index of the bar a beat falls in (0-based). */
export function barAt(song, beat) {
  let i = 0;
  while (i + 1 < song.bars.length && song.bars[i + 1] <= beat + 1e-6) i++;
  return i;
}
/** [start, end) beats of bars a..b (0-based, inclusive). */
export function barRange(song, a, b) {
  const end = b + 1 < song.bars.length ? song.bars[b + 1] : songLength(song);
  return [song.bars[a], end];
}

const key = (b) => Math.round(b * 1e4) / 1e4;

/**
 * Notes grouped by start beat, in playing order; a group with several notes is a chord.
 * Options: hands ('R', 'L' or 'RL'), from/to beats (to exclusive). Tied continuations are left out.
 */
export function steps(song, { hands = 'RL', from = -Infinity, to = Infinity } = {}) {
  const byBeat = new Map();
  for (const n of song.notes) {
    if (n.tied || !hands.includes(n.hand ?? 'R') || n.beat < from - 1e-6 || n.beat >= to - 1e-6) continue;
    const k = key(n.beat);
    if (!byBeat.has(k)) byBeat.set(k, []);
    byBeat.get(k).push(n);
  }
  return [...byBeat.keys()].sort((a, b) => a - b).map((b) => byBeat.get(b));
}

/**
 * Parses raw MIDI bytes as Web MIDI delivers them (one message per event).
 * Returns {type:'on'|'off', note, velocity, channel} or null for anything else.
 */
export function parseMessage(data) {
  const [status, d1, d2] = data;
  const kind = status & 0xf0;
  const channel = status & 0x0f;
  if (kind === 0x90 && d2 > 0) return { type: 'on', note: d1, velocity: d2, channel };
  if (kind === 0x80 || (kind === 0x90 && d2 === 0)) return { type: 'off', note: d1, velocity: 0, channel };
  return null;
}

/** Stars from accuracy: 1 for finishing, 2 at 80%, 3 at 95%. */
export const starsFor = (accuracy, two = 0.8, three = 0.95) => (accuracy >= three ? 3 : accuracy >= two ? 2 : 1);

/**
 * Wait mode: the cursor waits on each note or chord until it is played. Wrong notes count but never block.
 * Keeps per-step mistakes and thinking time, so the app can point at the hard bars afterwards.
 */
export class WaitMode {
  constructor(song, options = {}) {
    this.song = song;
    this.steps = steps(song, options);
    this.restart();
  }
  restart() {
    this.index = 0;
    this.correct = 0;
    this.wrong = 0;
    this.pressed = new Set();
    this.mistakes = new Array(this.steps.length).fill(0);
    this.hinted = new Set();
  }
  /** Records that the app had to show the current note (a light); counts as half a mistake. */
  hint() { if (!this.finished) this.hinted.add(this.index); }
  get hints() { return this.hinted.size; }
  get finished() { return this.index >= this.steps.length; }
  get current() { return this.steps[this.index] ?? []; }
  get remaining() { return this.current.filter((n) => !this.pressed.has(n.pitch)); }

  /** Returns 'step' | 'partial' | 'wrong' | 'done' | 'ignored'. */
  play(pitch) {
    if (this.finished) return 'ignored';
    const expected = new Set(this.current.map((n) => n.pitch));
    if (!expected.has(pitch)) { this.wrong++; this.mistakes[this.index]++; return 'wrong'; }
    if (this.pressed.has(pitch)) return 'ignored';
    this.pressed.add(pitch);
    this.correct++;
    if (this.pressed.size < expected.size) return 'partial';
    this.pressed.clear();
    this.index++;
    return this.finished ? 'done' : 'step';
  }
  get accuracy() { const t = this.correct + this.wrong + this.hints * 0.5; return t === 0 ? 1 : this.correct / t; }
  get stars() { return this.finished ? starsFor(this.accuracy) : 0; }

  /** Bars (0-based) with the most mistakes, worst first: [{bar, mistakes}]. */
  hardBars(limit = 3) {
    const perBar = new Map();
    this.steps.forEach((s, i) => {
      if (!this.mistakes[i]) return;
      const b = barAt(this.song, s[0].beat);
      perBar.set(b, (perBar.get(b) ?? 0) + this.mistakes[i]);
    });
    return [...perBar].map(([bar, mistakes]) => ({ bar, mistakes })).sort((a, b) => b.mistakes - a.mistakes || a.bar - b.bar).slice(0, limit);
  }
}

/**
 * Tempo mode: notes must be played on time. Times are in beats from the start of the run.
 * A note counts as 'good' within `good` beats of its start, 'ok' within `window` beats; later it is missed.
 */
export class TempoMode {
  constructor(song, options = {}, { window = 0.45, good = 0.2 } = {}) {
    this.song = song;
    this.notes = steps(song, options).flat();
    this.window = window;
    this.goodWindow = good;
    this.restart();
  }
  restart() {
    this.results = new Map(); // note -> 'good' | 'ok' | 'miss'
    this.wrong = 0;
    this.wrongAt = [];
    this.offsets = [];
  }
  get end() { return this.notes.length ? Math.max(...this.notes.map((n) => n.beat + n.duration)) : 0; }

  /** A key press at time `t` (beats). Returns {result:'good'|'ok'|'wrong', note?}. */
  play(pitch, t) {
    let best = null;
    for (const n of this.notes) {
      if (n.pitch !== pitch || this.results.has(n)) continue;
      const d = Math.abs(n.beat - t);
      if (d <= this.window && (!best || d < Math.abs(best.beat - t))) best = n;
    }
    if (!best) { this.wrong++; this.wrongAt.push(t); return { result: 'wrong' }; }
    const off = t - best.beat;
    this.offsets.push(off);
    const result = Math.abs(off) <= this.goodWindow ? 'good' : 'ok';
    this.results.set(best, result);
    return { result, note: best };
  }
  /** Marks notes whose window has passed at time `t` as missed; returns them. */
  advance(t) {
    const missed = [];
    for (const n of this.notes) if (!this.results.has(n) && t > n.beat + this.window) { this.results.set(n, 'miss'); missed.push(n); }
    return missed;
  }
  get finishedAt() { return this.end + this.window; }
  get score() {
    if (!this.notes.length) return 1;
    let s = 0;
    for (const r of this.results.values()) s += r === 'good' ? 1 : r === 'ok' ? 0.7 : 0;
    return Math.max(0, s - this.wrong * 0.5) / this.notes.length;
  }
  get counts() {
    const c = { good: 0, ok: 0, miss: 0, wrong: this.wrong };
    for (const r of this.results.values()) c[r]++;
    return c;
  }
  get stars() { return starsFor(this.score, 0.7, 0.9); }
  /** Average timing in beats: negative means early, positive late. */
  get meanOffset() { return this.offsets.length ? this.offsets.reduce((a, b) => a + b, 0) / this.offsets.length : 0; }
  hardBars(limit = 3) {
    const perBar = new Map();
    const add = (beat) => { const b = barAt(this.song, beat); perBar.set(b, (perBar.get(b) ?? 0) + 1); };
    for (const [n, r] of this.results) if (r === 'miss') add(n.beat);
    for (const t of this.wrongAt) add(Math.max(0, t));
    return [...perBar].map(([bar, mistakes]) => ({ bar, mistakes })).sort((a, b) => b.mistakes - a.mistakes || a.bar - b.bar).slice(0, limit);
  }
}
