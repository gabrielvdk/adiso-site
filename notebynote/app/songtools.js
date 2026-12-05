// Shared finishing steps for imported songs (ABC, MIDI, MuseScore, MusiCAD): key guess, spelling,
// bar lines, ties over bar lines, readable note values and rests. Produces the song format of music.js.
import { spell } from './music.js?v=mxaetbu7';
import { fingerSong } from './fingering.js?v=mxaetbu7';

const EPS = 1e-6;
/** Note values the staff can draw (in beats), largest first. */
const VALUES = [6, 4, 3, 2, 1.5, 1, 0.75, 0.5, 0.375, 0.25];

/** Guesses a key signature (fifths, -6..6) from the pitches: the major key that fits most notes. */
export function guessKey(pitches) {
  const count = new Array(12).fill(0);
  for (const p of pitches) count[((p % 12) + 12) % 12]++;
  let best = 0, bestScore = -1;
  for (const f of [0, 1, -1, 2, -2, 3, -3, 4, -4, 5, -5, 6]) {
    const tonic = (((f * 7) % 12) + 12) % 12;
    const score = [0, 2, 4, 5, 7, 9, 11].reduce((s, i) => s + count[(tonic + i) % 12], 0);
    if (score > bestScore + EPS) { best = f; bestScore = score; }
  }
  return best;
}

/** Splits a length into drawable values; null when it isn't a multiple of a sixteenth. */
function pieces(len) {
  if (Math.abs(len * 4 - Math.round(len * 4)) > 1e-4) return null;
  const out = [];
  let left = len;
  while (left > EPS) {
    const v = VALUES.find((x) => x <= left + EPS) ?? left;
    out.push(v);
    left -= v;
  }
  return out;
}

/** Bar starts from the time signature, the song length and an optional pickup (in beats). */
export function regularBars(time, length, pickup = 0) {
  const measure = (time[0] * 4) / time[1];
  const bars = [0];
  for (let b = pickup > EPS ? pickup : measure; b < length - EPS; b += measure) bars.push(b);
  return bars;
}

/**
 * Finishes a song. song: { id, title, composer, tempo, time, key?, bars?, notes:[{pitch, beat, duration, hand,
 * step?, alter?, tied?, finger?}], rests?, source }. Notes over a bar line are split and tied; lengths that the
 * staff can't draw (such as 5 sixteenths) become tied notes; missing rests are filled in per hand.
 */
export function finishSong(song) {
  if (!song.notes.length) throw new Error('Geen noten gevonden');
  song.time ??= [4, 4];
  song.key ??= guessKey(song.notes.map((n) => n.pitch));
  song.tempo = song.tempo && song.tempo > 20 && song.tempo < 300 ? Math.round(song.tempo) : 90;
  const snap = (x) => (Math.abs(x * 96 - Math.round(x * 96)) < 1e-4 ? Math.round(x * 96) / 96 : x);
  if (song.bars) song.bars = song.bars.map(snap);
  for (const n of song.notes) {
    n.beat = snap(n.beat);
    n.duration = snap(n.duration);
    n.hand ??= 'R';
    if (n.step == null) Object.assign(n, spell(n.pitch, song.key));
  }
  const end = Math.max(...song.notes.map((n) => n.beat + n.duration));
  song.bars = song.bars?.length ? song.bars : regularBars(song.time, end);
  const bars = [...song.bars, Infinity];
  const nextBar = (beat) => bars.find((b) => b > beat + EPS);

  // Cut at bar lines and into drawable values.
  const notes = [];
  for (const n of song.notes) {
    let beat = n.beat, left = n.duration, first = true;
    while (left > EPS) {
      const len = Math.min(left, nextBar(beat) - beat);
      for (const v of pieces(len) ?? [len]) {
        const part = { ...n, beat, duration: v };
        if (!first) { part.tied = true; delete part.finger; }
        notes.push(part);
        first = false;
        beat += v;
      }
      left -= len;
    }
  }
  song.notes = notes.sort((a, b) => a.beat - b.beat || a.pitch - b.pitch);

  // Rests: where a hand has nothing sounding, within each bar.
  if (!song.rests) {
    song.rests = [];
    for (const hand of ['R', 'L']) {
      const mine = song.notes.filter((n) => n.hand === hand);
      if (!mine.length) continue;
      let t = 0;
      const addGap = (from, to) => {
        let b = from;
        while (b < to - EPS) {
          const stop = Math.min(to, nextBar(b));
          let beat = b;
          for (const v of pieces(stop - b) ?? []) { song.rests.push({ beat, duration: v, hand }); beat += v; }
          b = stop;
        }
      };
      for (const n of mine) {
        if (n.beat > t + EPS) addGap(t, n.beat);
        t = Math.max(t, n.beat + n.duration);
      }
      if (t < end - EPS) addGap(t, end);
    }
  }
  return fingerSong(song);
}
