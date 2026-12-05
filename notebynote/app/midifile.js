// MIDI file import (.mid / .midi, Standard MIDI File format 0 and 1).
// A MIDI file has tracks and channels but no hands, no spelling and played (not written) timing. So:
// every track+channel is a "part"; timing snaps to sixteenths; drums (channel 10) are left out; and
// the app offers ways to use the parts: one part as the melody (top note only), one part split over
// two hands at middle C, or two parts as right and left hand (as in most piano MIDI files).
import { finishSong } from './songtools.js?v=mxaetbu7';

const GM_FAMILIES = ['Piano', 'Klokjes', 'Orgel', 'Gitaar', 'Basgitaar', 'Strijkers', 'Ensemble', 'Koper', 'Riet', 'Fluit',
  'Synth-melodie', 'Synth-klank', 'Synth-effect', 'Volksinstrument', 'Slagwerk', 'Geluidseffect'];

/** Parses a Standard MIDI File: { ppq, format, tempo, time, key, parts:[{ track, channel, name, program, notes }] }. */
export function parseMidiFile(bytes) {
  const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const str = (i, n) => String.fromCharCode(...u8.subarray(i, i + n));
  const u32 = (i) => (u8[i] << 24 | u8[i + 1] << 16 | u8[i + 2] << 8 | u8[i + 3]) >>> 0;
  const u16 = (i) => u8[i] << 8 | u8[i + 1];
  let p = 0;
  // Some files start with a RIFF (.rmi) wrapper.
  if (str(0, 4) === 'RIFF') { const i = findChunk(u8, 'MThd'); if (i < 0) throw new Error('Geen MIDI-gegevens in dit bestand'); p = i; }
  if (str(p, 4) !== 'MThd') throw new Error('Dit is geen MIDI-bestand');
  const hlen = u32(p + 4);
  const format = u16(p + 8), ntrks = u16(p + 10), division = u16(p + 12);
  if (division & 0x8000) throw new Error('Dit MIDI-bestand telt in tijdcode in plaats van tellen; dat wordt niet ondersteund');
  const ppq = division || 480;
  p += 8 + hlen;
  let tempo = null, time = null, key = null, title = null;
  const parts = new Map();
  const decoder = new TextDecoder('latin1');
  for (let t = 0; t < ntrks && p + 8 <= u8.length; t++) {
    if (str(p, 4) !== 'MTrk') { p += 8 + u32(p + 4); t--; if (p >= u8.length) break; continue; }
    const end = Math.min(u8.length, p + 8 + u32(p + 4));
    let i = p + 8, tick = 0, status = 0, trackName = null;
    const programs = new Array(16).fill(null);
    const open = new Map();
    const partOf = (ch) => {
      const k = `${t}:${ch}`;
      if (!parts.has(k)) parts.set(k, { track: t, channel: ch, name: null, program: null, notes: [] });
      return parts.get(k);
    };
    const vlq = () => { let v = 0, b; do { b = u8[i++]; v = (v << 7) | (b & 0x7f); } while (b & 0x80 && i < end); return v; };
    const noteOff = (ch, pitch) => {
      const k = ch * 128 + pitch;
      const list = open.get(k);
      if (!list?.length) return;
      const n = list.shift();
      n.end = tick;
    };
    while (i < end) {
      tick += vlq();
      let s = u8[i];
      if (s & 0x80) { i++; if (s < 0xf0) status = s; } else s = status;
      if (s === 0xff) {
        const type = u8[i++];
        const len = vlq();
        const d = u8.subarray(i, i + len);
        if (type === 0x03 && trackName === null) trackName = decoder.decode(d).trim();
        else if (type === 0x51 && tempo === null && len >= 3) tempo = 60e6 / ((d[0] << 16) | (d[1] << 8) | d[2]);
        else if (type === 0x58 && time === null && len >= 2) time = [d[0], 2 ** d[1]];
        else if (type === 0x59 && key === null && len >= 1) key = d[0] > 127 ? d[0] - 256 : d[0];
        else if (type === 0x2f) { i += len; break; }
        i += len;
        continue;
      }
      if (s === 0xf0 || s === 0xf7) { const len = vlq(); i += len; continue; }
      const type = s & 0xf0, ch = s & 0x0f;
      if (type === 0x90 || type === 0x80) {
        const pitch = u8[i], vel = u8[i + 1];
        i += 2;
        if (type === 0x90 && vel > 0) {
          const n = { pitch, start: tick, end: null, vel };
          partOf(ch).notes.push(n);
          const k = ch * 128 + pitch;
          if (!open.has(k)) open.set(k, []);
          open.get(k).push(n);
        } else noteOff(ch, pitch);
      } else if (type === 0xc0) { programs[ch] ??= u8[i]; i += 1; }
      else if (type === 0xd0) i += 1;
      else i += 2; // 0xa0 0xb0 0xe0
    }
    for (const list of open.values()) for (const n of list) n.end = Math.max(n.start + ppq / 4, tick);
    if (t === 0 && format === 1 && ![...parts.values()].some((x) => x.track === 0)) title = trackName;
    for (const part of parts.values()) {
      if (part.track !== t) continue;
      part.name = trackName || null;
      part.program = programs[part.channel];
    }
    p = end;
  }
  const list = [...parts.values()].filter((x) => x.notes.length && x.channel !== 9);
  if (!list.length) throw new Error('Geen noten gevonden in dit MIDI-bestand (alleen drums of leeg)');
  // Name each part: track name, otherwise the instrument family.
  for (const part of list) {
    const family = part.program != null ? GM_FAMILIES[part.program >> 3] : 'Piano';
    const sameTrack = list.filter((x) => x.track === part.track).length > 1;
    part.label = part.name ? (sameTrack ? `${part.name} (kanaal ${part.channel + 1})` : part.name) : `${family} (spoor ${part.track + 1}, kanaal ${part.channel + 1})`;
    part.label = part.label.replace(/[\u0000-\u001f]/g, '');
    const ps = part.notes.map((n) => n.pitch);
    part.mean = ps.reduce((a, b) => a + b, 0) / ps.length;
    part.low = Math.min(...ps);
    part.high = Math.max(...ps);
    const starts = new Map();
    for (const n of part.notes) starts.set(Math.round(n.start / (ppq / 8)), (starts.get(Math.round(n.start / (ppq / 8))) ?? 0) + 1);
    part.chordy = [...starts.values()].filter((c) => c > 1).length / starts.size;
    part.piano = part.program == null || part.program < 8;
  }
  const dup = new Set(list.filter((x) => list.filter((y) => y.label === x.label).length > 1));
  for (const part of dup) part.label += ` (spoor ${part.track + 1})`;
  return { ppq, format, tempo, time, key, title, parts: list };
}

function findChunk(u8, id) {
  for (let i = 0; i + 4 <= u8.length; i++) if (String.fromCharCode(u8[i], u8[i + 1], u8[i + 2], u8[i + 3]) === id) return i;
  return -1;
}

const MELODY_NAME = /melod|vocal|voice|voix|zang|stem|lead|solo|sing|right|rechts|\brh\b|treble|melody/i;
const LEFT_NAME = /left|links|\blh\b|bass|bas\b/i;

/** The ways to use a MIDI file, best guess first: [{ value, label }]. */
export function midiChoices(bytes) {
  const midi = bytes.parts ? bytes : parseMidiFile(bytes);
  const parts = midi.parts;
  const out = [];
  const idx = (part) => parts.indexOf(part);
  // Piano files: two parts, one high and one low, both piano (or named right/left).
  const pairs = [];
  for (const a of parts) for (const b of parts) {
    if (a === b || a.mean < b.mean + 5) continue;
    const named = (MELODY_NAME.test(a.name ?? '') || /piano/i.test(a.name ?? '')) && (LEFT_NAME.test(b.name ?? '') || /piano/i.test(b.name ?? ''));
    if ((a.piano && b.piano && (parts.filter((x) => x.piano).length === 2 || named)) || named) pairs.push([a, b]);
  }
  const pairLabel = (a, b) => `twee handen: rechts ${a.label}, links ${b.label}`;
  for (const [a, b] of pairs.slice(0, 2)) out.push({ value: `pair:${idx(a)}:${idx(b)}`, label: pairLabel(a, b) });
  // One piano part with both hands in it.
  const melody = [...parts].sort((a, b) => melodyScore(b) - melodyScore(a));
  for (const part of parts) {
    if (pairs.some((x) => x.includes(part))) continue;
    if (part.chordy > 0.15 && part.low < 55 && part.high > 64 && part.piano) {
      const c = { value: `split:${idx(part)}`, label: `${part.label}: twee handen, gesplitst bij de middelste C` };
      if (parts.length === 1 && !pairs.length) out.unshift(c); else out.push(c);
    }
  }
  for (const part of melody) {
    const low = part.mean < 55;
    out.push({ value: `${low ? 'low' : 'mel'}:${idx(part)}`, label: `${part.label}: ${low ? 'linkerhand' : 'melodie, rechterhand'} (${part.notes.length} noten)` });
  }
  // Several instruments: the melody in the right hand and the lowest part in the left.
  if (parts.length >= 3) {
    const bass = [...parts].sort((a, b) => a.mean - b.mean)[0];
    if (bass !== melody[0] && melody[0].mean > bass.mean + 5) out.push({ value: `duo:${idx(melody[0])}:${idx(bass)}`, label: pairLabel(melody[0], bass) });
  }
  // With no piano pair, the best melody goes first.
  if (!pairs.length && !(parts.length === 1 && out[0].value.startsWith('split'))) {
    const best = out.findIndex((c) => c.value === `mel:${idx(melody[0])}`);
    if (best > 0) out.unshift(...out.splice(best, 1));
  }
  return out;
}

/** How much a part looks like the tune: named so, mostly one note at a time, high, many notes. */
function melodyScore(part) {
  return (MELODY_NAME.test(part.name ?? '') ? 30 : 0) - (LEFT_NAME.test(part.name ?? '') ? 30 : 0)
    + (1 - part.chordy) * 20 + Math.min(part.mean - 48, 30) + Math.min(part.notes.length, 200) / 20;
}

/** Converts one choice of a MIDI file into a song. */
export function importMidi(bytes, { choice = null, id = null, fileName = '' } = {}) {
  const midi = parseMidiFile(bytes);
  const pick = choice ?? midiChoices(midi)[0].value;
  const [how, a, b] = pick.split(':');
  const parts = midi.parts;
  const q = (tick) => Math.round((tick / midi.ppq) * 4) / 4;
  const raw = [];
  const add = (part, handOf, top = false) => {
    for (const n of part.notes) raw.push({ pitch: n.pitch, beat: q(n.start), end: q(n.end), hand: handOf(n.pitch), top });
  };
  if (how === 'duo') { add(parts[Number(a)], () => 'R', true); add(parts[Number(b)], () => 'L', true); }
  else if (how === 'pair') { add(parts[Number(a)], () => 'R'); add(parts[Number(b)], () => 'L'); }
  else if (how === 'split') add(parts[Number(a)], (p) => (p >= 60 ? 'R' : 'L'));
  else if (how === 'low') add(parts[Number(a)], () => 'L');
  else add(parts[Number(a)], () => 'R', true);
  if (!raw.length) throw new Error('Geen noten in dit deel');

  // One note per pitch per moment; for a melody, only the top note.
  const seen = new Map();
  for (const n of raw) {
    const k = n.top ? `${n.hand}:${n.beat}` : `${n.hand}:${n.beat}:${n.pitch}`;
    const prev = seen.get(k);
    if (!prev || n.pitch > prev.pitch || (!n.top && n.end > prev.end)) seen.set(k, n);
  }
  let notes = [...seen.values()].sort((x, y) => x.beat - y.beat || x.pitch - y.pitch);
  // Within a hand a note lasts until the next one starts (easier to read), and at least a sixteenth.
  for (const hand of ['R', 'L']) {
    const mine = notes.filter((n) => n.hand === hand);
    const onsets = [...new Set(mine.map((n) => n.beat))];
    for (const n of mine) {
      const next = onsets.find((o) => o > n.beat);
      let end = Math.max(n.end, n.beat + 0.25);
      if (next !== undefined) end = Math.min(end, next);
      n.duration = end - n.beat;
    }
  }
  const time = midi.time && midi.time[0] > 0 ? midi.time : [4, 4];
  const measure = (time[0] * 4) / time[1];
  // Drop empty bars at the start.
  const shift = Math.floor(notes[0].beat / measure) * measure;
  notes = notes.map((n) => ({ pitch: n.pitch, beat: n.beat - shift, duration: n.duration, hand: n.hand }));
  return finishSong({
    id: id ?? `midi-${Date.now().toString(36)}`,
    title: midi.title || fileName.replace(/\.[^.]+$/, '').replace(/[_]+/g, ' ').trim() || 'Geïmporteerd liedje',
    composer: '',
    tempo: midi.tempo, time, key: midi.key ?? undefined, notes, source: 'midi',
  });
}
