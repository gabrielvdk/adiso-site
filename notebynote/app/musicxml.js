// MusicXML import (.musicxml / .xml, and compressed .mxl) into the song format of music.js.
// Reads one part; on a piano part, staff 1 is the right hand and staff 2 the left hand.
// Repeats are played once, grace notes are skipped, ties become one held note.
import { parseXml, child, childrenOf, textAt } from './xml.js?v=mxaehmsh';
import { LETTERS, pitchOf } from './music.js?v=mxaehmsh';
import { fingerSong } from './fingering.js?v=mxaehmsh';

/** Turns file bytes into MusicXML text, unzipping .mxl files. */
export async function musicXmlText(bytes) {
  const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  if (u8[0] === 0x50 && u8[1] === 0x4b) return unzipMusicXml(u8);
  return decodeText(u8);
}

function decodeText(u8) {
  if (u8[0] === 0xff && u8[1] === 0xfe) return new TextDecoder('utf-16le').decode(u8);
  if (u8[0] === 0xfe && u8[1] === 0xff) return new TextDecoder('utf-16be').decode(u8);
  return new TextDecoder('utf-8').decode(u8);
}

async function unzipMusicXml(u8) {
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  let eocd = -1;
  for (let i = u8.length - 22; i >= Math.max(0, u8.length - 65557); i--) if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error('Dit .mxl-bestand is geen geldig zip-bestand');
  const count = dv.getUint16(eocd + 10, true);
  let p = dv.getUint32(eocd + 16, true);
  const entries = new Map();
  for (let i = 0; i < count; i++) {
    if (dv.getUint32(p, true) !== 0x02014b50) break;
    const method = dv.getUint16(p + 10, true);
    const size = dv.getUint32(p + 20, true);
    const nameLen = dv.getUint16(p + 28, true), extraLen = dv.getUint16(p + 30, true), commentLen = dv.getUint16(p + 32, true);
    const local = dv.getUint32(p + 42, true);
    const name = new TextDecoder().decode(u8.subarray(p + 46, p + 46 + nameLen));
    entries.set(name, { method, size, local });
    p += 46 + nameLen + extraLen + commentLen;
  }
  const read = async (name) => {
    const e = entries.get(name);
    if (!e) throw new Error(`${name} ontbreekt in het .mxl-bestand`);
    const start = e.local + 30 + dv.getUint16(e.local + 26, true) + dv.getUint16(e.local + 28, true);
    const data = u8.subarray(start, start + e.size);
    if (e.method === 0) return data;
    if (e.method !== 8) throw new Error('Onbekende compressie in het .mxl-bestand');
    const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  };
  let path = null;
  if (entries.has('META-INF/container.xml')) {
    const container = parseXml(decodeText(await read('META-INF/container.xml')));
    const find = (n) => (n.name === 'rootfile' ? n : n.children.map(find).find(Boolean));
    path = find(container)?.attrs['full-path'] ?? null;
  }
  path ??= [...entries.keys()].find((n) => !n.startsWith('META-INF') && /\.(xml|musicxml)$/i.test(n));
  if (!path) throw new Error('Geen MusicXML gevonden in het .mxl-bestand');
  return decodeText(await read(path));
}

function scoreOf(xml) {
  const root = typeof xml === 'string' ? parseXml(xml) : xml;
  if (root.name === 'score-timewise') throw new Error('Dit is "timewise" MusicXML. Exporteer als gewone (partwise) MusicXML.');
  if (root.name !== 'score-partwise') throw new Error('Dit is geen MusicXML-bestand');
  return root;
}

/** The parts in a score: [{index, name, staves, notes}]. */
export function partsOf(xml) {
  const score = scoreOf(xml);
  const names = new Map(childrenOf(child(score, 'part-list'), 'score-part').map((sp) => [sp.attrs.id, textAt(sp, 'part-name') ?? sp.attrs.id]));
  return childrenOf(score, 'part').map((part, index) => {
    let staves = 1, notes = 0;
    for (const m of childrenOf(part, 'measure')) {
      for (const c of m.children) {
        if (c.name === 'attributes' && textAt(c, 'staves')) staves = Math.max(staves, Number(textAt(c, 'staves')));
        if (c.name === 'note' && child(c, 'pitch')) notes++;
      }
    }
    return { index, name: names.get(part.attrs.id) || `Partij ${index + 1}`, staves, notes };
  });
}

/** Converts a MusicXML score (text or parsed) into a song. options: { part (index), id, fileName } */
export function importMusicXml(xml, { part = null, id = null, fileName = '' } = {}) {
  const score = scoreOf(xml);
  const parts = childrenOf(score, 'part');
  if (!parts.length) throw new Error('Geen partijen in dit bestand');
  const partIndex = part ?? Math.max(0, partsOf(score).findIndex((p) => p.notes > 0));
  const P = parts[partIndex];

  const title = textAt(score, 'work/work-title') || textAt(score, 'movement-title') || fileName.replace(/\.[^.]+$/, '') || 'Geïmporteerd liedje';
  const ident = child(score, 'identification');
  const composer = childrenOf(ident, 'creator').find((c) => c.attrs.type === 'composer')?.text.trim() ?? '';

  let divisions = 1, key = null, time = null, tempo = null, staves = 1;
  const clefs = { 1: 'G', 2: 'F' };
  const notes = [], rests = [], bars = [], meters = [];
  let measureStart = 0;
  const handOf = (staff) => (staves >= 2 ? (staff >= 2 ? 'L' : 'R') : clefs[1] === 'F' ? 'L' : 'R');

  for (const m of childrenOf(P, 'measure')) {
    bars.push(measureStart);
    let pos = 0, maxPos = 0, lastStart = 0;
    for (const c of m.children) {
      if (c.name === 'attributes') {
        if (textAt(c, 'divisions')) divisions = Number(textAt(c, 'divisions')) || 1;
        if (key === null && textAt(c, 'key/fifths') != null) key = Number(textAt(c, 'key/fifths'));
        if (textAt(c, 'time/beats')) {
          const t = [parseInt(textAt(c, 'time/beats'), 10) || 4, Number(textAt(c, 'time/beat-type')) || 4];
          if (time === null) time = t;
          else if (String(t) !== String(meters.at(-1)?.time ?? time)) meters.push({ beat: measureStart, time: t }); // e.g. a bar of 2/4 in 3/4
        }
        if (textAt(c, 'staves')) staves = Number(textAt(c, 'staves'));
        for (const cl of childrenOf(c, 'clef')) clefs[cl.attrs.number ?? 1] = textAt(cl, 'sign');
      } else if (c.name === 'sound' || c.name === 'direction') {
        const snd = c.name === 'sound' ? c : child(c, 'sound');
        if (tempo === null && snd?.attrs.tempo) tempo = Math.round(Number(snd.attrs.tempo));
        const perMinute = c.name === 'direction' ? findDeep(c, 'per-minute') : null;
        if (tempo === null && perMinute) tempo = Math.round(Number(perMinute.text)) || null;
      } else if (c.name === 'backup') {
        pos -= Number(textAt(c, 'duration')) || 0;
      } else if (c.name === 'forward') {
        pos += Number(textAt(c, 'duration')) || 0;
        maxPos = Math.max(maxPos, pos);
      } else if (c.name === 'note') {
        if (child(c, 'grace')) continue;
        const dur = Number(textAt(c, 'duration')) || 0;
        const isChord = !!child(c, 'chord');
        const start = isChord ? lastStart : pos;
        if (!isChord) { lastStart = pos; pos += dur; maxPos = Math.max(maxPos, pos); }
        const staff = Number(textAt(c, 'staff')) || 1;
        const hand = handOf(staff);
        const beat = measureStart + start / divisions;
        const duration = dur / divisions;
        const voice = textAt(c, 'voice') ?? '1';
        if (child(c, 'rest')) {
          if (c.attrs['print-object'] !== 'no' && (voice === '1' || voice === '5' || staves === 1)) rests.push({ beat, duration, hand });
          continue;
        }
        if (child(c, 'cue') || !child(c, 'pitch')) continue;
        const letter = LETTERS.indexOf(textAt(c, 'pitch/step'));
        const alter = Math.round(Number(textAt(c, 'pitch/alter') ?? 0));
        const step = (Number(textAt(c, 'pitch/octave')) - 4) * 7 + letter;
        const n = { pitch: pitchOf(step, alter), beat, duration, hand, step, alter };
        if (childrenOf(c, 'tie').some((t) => t.attrs.type === 'stop')) n.tied = true;
        const fing = findDeep(child(c, 'notations'), 'fingering');
        const f = fing ? parseInt(fing.text, 10) : NaN;
        if (f >= 1 && f <= 5) n.finger = f;
        if (duration > 0) notes.push(n);
      }
    }
    time ??= [4, 4];
    const len = maxPos > 0 ? maxPos / divisions : (time[0] * 4) / time[1];
    measureStart += len;
  }
  if (!notes.length) throw new Error('Geen noten gevonden in deze partij');
  // A tie whose first note is missing (e.g. after a repeat) is played as a normal note.
  for (const n of notes) {
    if (n.tied && !notes.some((p) => p !== n && p.pitch === n.pitch && p.hand === n.hand && Math.abs(p.beat + p.duration - n.beat) < 1e-4)) delete n.tied;
  }
  const song = {
    id: id ?? `xml-${Date.now().toString(36)}`, title, composer,
    tempo: tempo && tempo > 20 && tempo < 300 ? tempo : 90,
    time: time ?? [4, 4], key: key ?? 0, bars,
    notes: notes.sort((a, b) => a.beat - b.beat || a.pitch - b.pitch), rests,
    source: 'musicxml', part: partIndex,
  };
  if (meters.length) song.meters = meters;
  return fingerSong(song);
}

function findDeep(node, name) {
  if (!node) return null;
  for (const c of node.children) {
    if (c.name === name) return c;
    const f = findDeep(c, name);
    if (f) return f;
  }
  return null;
}
