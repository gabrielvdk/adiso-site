// Compact text notation for the built-in songs, turned into the song format of music.js.
//
//   E4q  = E4, quarter note       F#4e = F sharp, eighth      Bb3h. = B flat, dotted half
//   w h q e s = whole, half, quarter, eighth, sixteenth;  '.' after it = dotted
//   rq   = quarter rest           (C4E4G4)h = chord           E4q~ = tied to the next note
//   E4q/3 = play with finger 3    |  = bar line (checked: every full bar must add up)
import { LETTERS, pitchOf } from './music.js?v=mxadz9xk';
import { fingerSong } from './fingering.js?v=mxadz9xk';

const DUR = { w: 4, h: 2, q: 1, e: 0.5, s: 0.25 };
const NOTE = /([A-G])(#{1,2}|b{1,2})?(-?\d)/g;
const TOKEN = /^(?:r|\(((?:[A-G](?:#{1,2}|b{1,2})?-?\d)+)\)|([A-G](?:#{1,2}|b{1,2})?-?\d))([whqes])(\.?)(~?)(?:\/(\d+))?$/;

function parseNote(s) {
  const m = /^([A-G])(#{1,2}|b{1,2})?(-?\d)$/.exec(s);
  const letter = LETTERS.indexOf(m[1]);
  const alter = !m[2] ? 0 : m[2][0] === '#' ? m[2].length : -m[2].length;
  const step = (Number(m[3]) - 4) * 7 + letter;
  return { step, alter, pitch: pitchOf(step, alter) };
}

/**
 * Parses one hand's line. Returns {notes, rests, bars} where bars are the beats at each '|'.
 * Throws when a full bar doesn't add up to `measure` beats (the first bar may be a pickup).
 */
export function parseLine(text, hand, measure, pickup = 0) {
  const notes = [], rests = [], bars = [];
  let beat = 0, barStart = 0, tieNext = false, barNo = 1, lastPitches = new Set();
  const closeBar = (last) => {
    const len = beat - barStart;
    const expected = barNo === 1 && pickup ? pickup : measure;
    if (Math.abs(len - expected) > 1e-6 && !(last && len < measure + 1e-6)) {
      throw new Error(`${hand === 'L' ? 'Linkerhand' : 'Rechterhand'}, maat ${barNo}: ${len} tellen in plaats van ${expected}`);
    }
    bars.push(barStart);
    barStart = beat;
    barNo++;
  };
  for (const tok of text.trim().split(/\s+/)) {
    if (tok === '|') { closeBar(false); continue; }
    const m = TOKEN.exec(tok);
    if (!m) throw new Error(`Onbekende notatie: "${tok}"`);
    const duration = DUR[m[3]] * (m[4] ? 1.5 : 1);
    const finger = m[6] ? [...m[6]].map(Number) : [];
    if (!m[1] && !m[2]) {
      rests.push({ beat, duration, hand });
    } else {
      const pitches = m[1] ? [...m[1].matchAll(NOTE)].map((x) => x[0]) : [m[2]];
      pitches.forEach((p, i) => {
        const n = { ...parseNote(p), beat, duration, hand };
        if (finger[i]) n.finger = finger[i];
        if (tieNext && lastPitches.has(n.pitch)) n.tied = true;
        notes.push(n);
      });
      lastPitches = new Set(pitches.map((p) => parseNote(p).pitch));
    }
    if (!m[1] && !m[2]) lastPitches = new Set();
    tieNext = !!m[5];
    beat += duration;
  }
  if (beat > barStart + 1e-6) closeBar(true);
  return { notes, rests, bars, length: beat };
}

/**
 * Builds a song from its definition:
 * { id, title, composer, level, tempo, time:[n,d], key, pickup?, rh?, lh?, tip? }
 */
export function buildSong(def) {
  const measure = (def.time[0] * 4) / def.time[1];
  const parts = [];
  if (def.rh) parts.push(parseLine(def.rh, 'R', measure, def.pickup));
  if (def.lh) parts.push(parseLine(def.lh, 'L', measure, def.pickup));
  if (parts.length === 2 && Math.abs(parts[0].length - parts[1].length) > 1e-6) {
    throw new Error(`${def.title}: rechterhand ${parts[0].length} tellen, linkerhand ${parts[1].length}`);
  }
  const bars = parts.reduce((a, p) => (p.bars.length > a.length ? p.bars : a), []);
  const song = {
    id: def.id, title: def.title, composer: def.composer ?? '', level: def.level, tip: def.tip,
    tempo: def.tempo ?? 90, time: def.time, key: def.key ?? 0, bars,
    notes: parts.flatMap((p) => p.notes).sort((a, b) => a.beat - b.beat || a.pitch - b.pitch),
    rests: parts.flatMap((p) => p.rests),
    source: 'builtin',
  };
  return fingerSong(song);
}
