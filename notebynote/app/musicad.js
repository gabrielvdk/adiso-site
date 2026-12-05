// MusiCAD import (.mc), the text format of the Dutch MusiCAD notation program (musicad.eu).
// Built from the published syntax (wiki.musicad.com/wiki/Syntax and /Musicad_file), without a real
// file to test against yet, so it is lenient: what it doesn't recognise it skips.
//
//   melodie "Titel";            the first line
//   stem "1e stem";             starts a voice (each voice starts at the beginning)
//   0 =v; 0 =G; 0 =4/4;         clef (=v treble, =b bass), key (=G, =F#m, =Bb), meter (=3/4, =04/4 = C)
//   G5 1/8 ~; F# 1/8; G; A;     pitch (middle C = C4, accidentals written out), duration in whole notes;
//                               pitch octave and duration carry over to the next note when left out
//   R 1/4;                      rest
//   E4 &;                       & = a chord note on the previous note's stem
//   F5 1/12 {;                  { = grace note (skipped)
//   C5 1/2 (; C5 1/4 );         ( and ) = tie start and end
//   v3                          finger 3
//   ! comment   !# NAME=VALUE;  settings (read: tempo and composer when present)
import { LETTERS, pitchOf } from './music.js?v=mxaetbu7';
import { parseKey } from './abc.js?v=mxaetbu7';
import { finishSong } from './songtools.js?v=mxaetbu7';

/** Text from bytes: UTF-8 when valid, otherwise Windows-1252 (older Windows programs). */
export function musicadText(bytes) {
  const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  try { return new TextDecoder('utf-8', { fatal: true }).decode(u8); } catch { return new TextDecoder('windows-1252').decode(u8); }
}

/** Splits on `sep` outside double quotes. */
function splitOutside(s, sep) {
  const out = [];
  let cur = '', q = false;
  for (const c of s) {
    if (c === '"') q = !q;
    if (!q && (sep === ' ' ? /\s/.test(c) : c === sep)) { out.push(cur); cur = ''; } else cur += c;
  }
  out.push(cur);
  return out;
}

const PITCH = /^([A-G])(##|#|bb|b)?(\d)?(?:[+-]\d+)*$/;
const DURATION = /^(\d+)(?:\/(\d+))?(?:[+-]\d+)*$/;

function readFile(text) {
  const src = text.replace(/\r\n?/g, '\n');
  if (!/^\s*(?:!.*\n\s*)*melodie\b/i.test(src)) throw new Error('Dit is geen MusiCAD-bestand (het begint niet met "melodie")');
  const settings = new Map();
  const body = [];
  for (const line of src.split('\n')) {
    const t = line.trim();
    if (t.startsWith('!#')) {
      for (const kv of t.slice(2).split(';')) {
        const m = /^\s*(\w+)\s*=(.*)$/.exec(kv);
        if (m && !settings.has(m[1])) settings.set(m[1], m[2].trim());
      }
      continue;
    }
    if (t.startsWith('!')) continue;
    body.push(line.replace(/!(?![%#]).*$/, ''));
  }
  let title = '';
  const voices = [];
  let v = null;
  const newVoice = (name) => {
    v = { name, hand: 'R', pos: 0, notes: [], bars: [], octave: 4, dur: 0.25, last: null, tie: new Set(), main: null, clefSet: false };
    voices.push(v);
  };
  let key = null, time = null;
  for (const raw of splitOutside(body.join('\n'), ';')) {
    const obj = raw.trim();
    if (!obj) continue;
    const head = /^(melodie|stem)\s+"([^"]*)"/i.exec(obj);
    if (head) {
      if (head[1].toLowerCase() === 'melodie') title = head[2].trim();
      else newVoice(head[2].trim());
      continue;
    }
    if (!v) newVoice('');
    const tokens = splitOutside(obj, ' ').filter(Boolean);
    if (tokens.some((t) => t.includes('"'))) continue; // lyrics, texts, chord symbols
    let dur = null, pitch = null, rest = false;
    const flags = new Set();
    let finger = null;
    for (const tok of tokens) {
      let m;
      if ((m = DURATION.exec(tok))) { dur = m[2] ? Number(m[1]) / Number(m[2]) : Number(m[1]); continue; }
      if (tok[0] === '=' ) { attribute(tok.slice(1)); continue; }
      if (/^R(?:[+-]\d+)*$/.test(tok)) { rest = true; continue; }
      if ((m = PITCH.exec(tok))) { pitch = m; continue; }
      if ((m = /^v([1-5])$/.exec(tok))) { finger = Number(m[1]); continue; }
      if (['&', '{', '(', ')', ':|', '|:', 'l', '|'].includes(tok)) flags.add(tok);
    }
    if (dur === 0 && (flags.has('l') || flags.has('|') || flags.has(':|') || flags.has('|:'))) { v.bars.push(v.pos); continue; }
    if (!pitch && !rest) continue;
    if (flags.has('{')) continue; // grace note
    const beats = dur != null && dur > 0 ? dur * 4 : v.dur;
    if (rest) {
      v.dur = beats;
      v.pos += beats;
      v.main = null;
      continue;
    }
    if (pitch[3] != null) v.octave = Number(pitch[3]);
    const letter = LETTERS.indexOf(pitch[1]);
    const alter = !pitch[2] ? 0 : pitch[2][0] === '#' ? pitch[2].length : -pitch[2].length;
    const step = (v.octave - 4) * 7 + letter;
    const p = pitchOf(step, alter);
    const chordNote = flags.has('&') && v.main;
    const note = { pitch: p, beat: chordNote ? v.main.beat : v.pos, duration: chordNote && dur == null ? v.main.duration : beats, hand: v.hand, step, alter };
    if (finger) note.finger = finger;
    if (v.tie.has(p) || flags.has(')')) note.tied = true;
    v.tie.delete(p);
    if (flags.has('(')) v.tie.add(p);
    v.notes.push(note);
    if (!chordNote) {
      v.dur = beats;
      v.pos += beats;
      v.main = note;
    }
  }

  function attribute(a) {
    if (a === 'b') { v.hand = 'L'; return; }
    if (/^[vnase+\-.*_]$/.test(a)) return; // other clefs and octave signs
    const meter = /^0*(?:\(?([\d+]+)\)?)\/(\d+)$/.exec(a);
    if (meter) {
      const t = [meter[1].split('+').reduce((s, x) => s + Number(x), 0), Number(meter[2])];
      time ??= t;
      return;
    }
    if (/^[A-G](#|b)?m?$/.test(a)) {
      const k = parseKey(a.replace(/m$/, 'm'));
      key ??= k.fifths;
    }
  }

  return { title, settings, key, time, voices: voices.filter((x) => x.notes.length) };
}

/** Choices: all voices together (two hands) when there are several, and each voice alone. */
export function musicadChoices(text) {
  const { voices } = readFile(text);
  if (!voices.length) throw new Error('Geen noten gevonden in dit MusiCAD-bestand');
  const out = [];
  if (voices.length > 1) out.push({ value: 'all', label: `alle stemmen samen (${voices.some((x) => x.hand === 'L') ? 'twee handen' : 'rechterhand'})` });
  voices.forEach((x, i) => out.push({ value: String(i), label: `${x.name || `stem ${i + 1}`} (${x.hand === 'L' ? 'linkerhand' : 'rechterhand'}, ${x.notes.length} noten)` }));
  return out;
}

/** Converts a MusiCAD file into a song. */
export function importMusicad(text, { choice = null, id = null, fileName = '' } = {}) {
  const f = readFile(text);
  if (!f.voices.length) throw new Error('Geen noten gevonden in dit MusiCAD-bestand');
  const pick = choice ?? musicadChoices(text)[0].value;
  const chosen = pick === 'all' ? f.voices : [f.voices[Number(pick)]];
  const time = f.time ?? [4, 4];
  const measure = (time[0] * 4) / time[1];
  // An explicit bar line before the first full bar means a pickup.
  const firstBar = chosen[0].bars.find((b) => b > 1e-6);
  const pickup = firstBar !== undefined && firstBar < measure - 1e-6 ? firstBar : 0;
  const end = Math.max(...chosen.flatMap((x) => x.notes.map((n) => n.beat + n.duration)));
  const bars = [0];
  for (let b = pickup || measure; b < end - 1e-6; b += measure) bars.push(b);
  const tempo = Number(f.settings.get('iTempo') ?? f.settings.get('iBaseTempo') ?? f.settings.get('iStartTempo')) || null;
  return finishSong({
    id: id ?? `mc-${Date.now().toString(36)}`,
    title: f.title || fileName.replace(/\.[^.]+$/, '') || 'Geïmporteerd liedje',
    composer: f.settings.get('sComposer') ?? f.settings.get('sComposerName') ?? '',
    tempo, time, key: f.key ?? undefined, bars, notes: chosen.flatMap((x) => x.notes), source: 'musicad',
  });
}
