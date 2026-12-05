// MuseScore import (.mscz, and the uncompressed .mscx), MuseScore 3 and 4.
// .mscz is a zip with a .mscx inside: MuseScore's own XML. One part is read; a piano part's first staff
// is the right hand and its second staff the left hand. Repeats are played once, grace notes are skipped.
import { parseXml, child, childrenOf, textAt } from './xml.js?v=mxaetbu7';
import { LETTERS } from './music.js?v=mxaetbu7';
import { isZip, decodeText, openZip, rootFileOf } from './zip.js?v=mxaetbu7';
import { finishSong } from './songtools.js?v=mxaetbu7';

const DURATIONS = { long: 16, breve: 8, whole: 4, half: 2, quarter: 1, eighth: 0.5, '16th': 0.25, '32nd': 0.125, '64th': 0.0625, '128th': 0.03125 };
const GRACE = /^(acciaccatura|appoggiatura|grace\d+(after)?)$/;

/** Turns file bytes into MuseScore XML text, unzipping .mscz files. */
export async function mscxText(bytes) {
  const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  if (!isZip(u8)) return decodeText(u8);
  const zip = openZip(u8, '.mscz');
  let path = null;
  try { path = await rootFileOf(zip, parseXml); } catch { /* fall back below */ }
  if (!path || !/\.mscx$/i.test(path)) path = zip.names.find((n) => /\.mscx$/i.test(n) && !n.includes('/')) ?? zip.names.find((n) => /\.mscx$/i.test(n));
  if (!path) throw new Error('Geen partituur gevonden in het .mscz-bestand');
  return decodeText(await zip.read(path));
}

const deepText = (n) => (n ? n.text + n.children.map((c) => (c.name === 'br' ? '\n' : deepText(c))).join('') : '');
/** One line: the lines of a title joined with a dash. */
const oneLine = (s) => s.split(/\n+/).map((x) => x.trim()).filter(Boolean).join(' – ');
const frac = (s) => {
  const m = /^\s*(-?\d+)\s*\/\s*(\d+)\s*$/.exec(s ?? '');
  return m ? (Number(m[1]) / Number(m[2])) * 4 : null; // in beats (quarter notes)
};

function scoreOf(xml) {
  const root = typeof xml === 'string' ? parseXml(xml.replace(/<br\s*\/>/g, '\n')) : xml;
  if (root.name === 'Score') return root;
  if (root.name !== 'museScore') throw new Error('Dit is geen MuseScore-bestand');
  const score = child(root, 'Score');
  if (!score) throw new Error('Geen partituur in dit MuseScore-bestand');
  const version = Number(root.attrs.version);
  if (version && version < 3) throw new Error('Dit bestand komt uit een oude MuseScore (2 of ouder). Open het in MuseScore 4 en sla het opnieuw op.');
  return score;
}

/** The parts: [{ index, name, staves: [global staff ids], notes }]. */
function readParts(score) {
  let staffNo = 0;
  const parts = childrenOf(score, 'Part').map((part, index) => {
    const staves = childrenOf(part, 'Staff').map((s) => Number(s.attrs.id) || ++staffNo);
    staffNo = Math.max(staffNo, ...staves);
    const name = textAt(part, 'trackName') || textAt(part, 'Instrument/longName') || `Partij ${index + 1}`;
    const clefs = childrenOf(part, 'Staff').map((s) => textAt(s, 'defaultClef'));
    return { index, name: deepText({ text: name, children: [] }).trim(), staves, clefs };
  });
  const staffEls = new Map(childrenOf(score, 'Staff').map((s) => [Number(s.attrs.id), s]));
  for (const p of parts) {
    p.notes = 0;
    for (const id of p.staves) {
      const walk = (n) => { if (n.name === 'Note') p.notes++; else n.children.forEach(walk); };
      if (staffEls.has(id)) walk(staffEls.get(id));
    }
  }
  return { parts, staffEls };
}

/** Choices: one per part with notes. */
export function msczChoices(xml) {
  const score = scoreOf(xml);
  const { parts } = readParts(score);
  const withNotes = parts.filter((p) => p.notes > 0);
  if (!withNotes.length) throw new Error('Geen noten gevonden in dit MuseScore-bestand');
  const ordered = [...withNotes].sort((a, b) => (b.staves.length >= 2) - (a.staves.length >= 2) || a.index - b.index);
  return ordered.map((p) => ({ value: String(p.index), label: `${p.name} (${p.staves.length >= 2 ? 'twee handen' : 'één notenbalk'}, ${p.notes} noten)` }));
}

/** Converts a MuseScore score (text or parsed) into a song. options: { choice (part index), id, fileName } */
export function importMscx(xml, { choice = null, id = null, fileName = '' } = {}) {
  const score = scoreOf(xml);
  const { parts, staffEls } = readParts(score);
  const part = parts[Number(choice ?? msczChoices(score)[0].value)];
  if (!part) throw new Error('Deze partij staat niet in het bestand');

  const meta = (name) => childrenOf(score, 'metaTag').find((m) => m.attrs.name === name)?.text.trim() || '';
  let title = meta('workTitle'), composer = meta('composer');
  let time = null, key = null, tempo = null;
  const notes = [], rests = [];
  let bars = null;
  const lengths = []; // measure lengths from the first staff, used by the second

  part.staves.slice(0, 2).forEach((staffId, k) => {
    const staff = staffEls.get(staffId);
    if (!staff) return;
    let clef = part.clefs[k] ?? null;
    let measureStart = 0, current = [4, 4];
    const starts = [];
    for (const el of staff.children) {
      if (el.name === 'VBox') {
        for (const t of childrenOf(el, 'Text')) {
          const style = textAt(t, 'style');
          if (style === 'title' && !title) title = oneLine(deepText(child(t, 'text')));
          if (style === 'composer' && !composer) composer = oneLine(deepText(child(t, 'text')));
        }
      }
      if (el.name !== 'Measure') continue;
      starts.push(measureStart);
      const voices = childrenOf(el, 'voice');
      const lists = voices.length ? voices : [el];
      // Time signature first: it decides the measure's length.
      for (const v of lists) for (const c of v.children) if (c.name === 'TimeSig') {
        current = [Number(textAt(c, 'sigN')) || 4, Number(textAt(c, 'sigD')) || 4];
        time ??= current;
      }
      const m = starts.length - 1;
      const len = k > 0 && lengths[m] != null ? lengths[m] : frac(el.attrs.len) ?? (current[0] * 4) / current[1];
      if (k === 0) lengths[m] = len;
      lists.forEach((v, vi) => {
        let pos = 0;
        const tuplets = [];
        const ratio = () => tuplets.reduce((r, t) => r * t, 1);
        for (const c of v.children) {
          if (c.name === 'KeySig') {
            const f = textAt(c, 'concertKey') ?? textAt(c, 'accidental');
            if (key === null && f != null) key = Number(f) || 0;
          } else if (c.name === 'Tempo') {
            if (tempo === null && textAt(c, 'tempo')) tempo = Number(textAt(c, 'tempo')) * 60;
          } else if (c.name === 'Clef') {
            const t = textAt(c, 'concertClefType') ?? textAt(c, 'subtype');
            if (t && pos === 0 && !starts.slice(0, -1).length) clef = t;
          } else if (c.name === 'Tuplet') {
            tuplets.push((Number(textAt(c, 'normalNotes')) || 2) / (Number(textAt(c, 'actualNotes')) || 3));
          } else if (c.name === 'endTuplet') {
            tuplets.pop();
          } else if (c.name === 'location') {
            pos += frac(textAt(c, 'fractions')) ?? 0;
          } else if (c.name === 'Chord' || c.name === 'Rest') {
            if (c.children.some((x) => GRACE.test(x.name))) continue;
            const type = textAt(c, 'durationType');
            const dots = Number(textAt(c, 'dots')) || 0;
            let dur = type === 'measure' ? frac(textAt(c, 'duration')) ?? len : (DURATIONS[type] ?? 1) * (2 - 1 / 2 ** dots) * ratio();
            const beat = measureStart + pos;
            pos += dur;
            const hand = part.staves.length >= 2 ? (k === 0 ? 'R' : 'L') : /^F/.test(clef ?? '') ? 'L' : 'R';
            if (c.name === 'Rest') {
              if (vi === 0 && textAt(c, 'visible') !== '0') rests.push({ beat, duration: dur, hand });
              continue;
            }
            for (const n of childrenOf(c, 'Note')) {
              const pitch = Number(textAt(n, 'pitch'));
              if (!Number.isFinite(pitch)) continue;
              const note = { pitch, beat, duration: dur, hand, ...spellTpc(pitch, textAt(n, 'tpc')) };
              const tie = childrenOf(n, 'Spanner').find((s) => s.attrs.type === 'Tie');
              if ((tie && child(tie, 'prev')) || child(n, 'endSpanner')) note.tied = true;
              const f = parseInt(textAt(n, 'Fingering/text') ?? '', 10);
              if (f >= 1 && f <= 5) note.finger = f;
              notes.push(note);
            }
          }
        }
      });
      measureStart += len;
    }
    bars ??= starts;
  });
  if (!notes.length) throw new Error('Geen noten gevonden in deze partij');
  // A tie whose first note is missing (a grace note, or after a repeat) is played as a normal note.
  for (const n of notes) {
    if (n.tied && !notes.some((p) => p !== n && p.pitch === n.pitch && p.hand === n.hand && Math.abs(p.beat + p.duration - n.beat) < 1e-4)) delete n.tied;
  }
  return finishSong({
    id: id ?? `mscz-${Date.now().toString(36)}`,
    title: title || fileName.replace(/\.[^.]+$/, '') || 'Geïmporteerd liedje',
    composer, tempo, time: time ?? [4, 4], key: key ?? 0, bars, notes, rests, source: 'mscz', part: part.index,
  });
}

/** Spelling from MuseScore's "tonal pitch class" (14 = C, 15 = G, 13 = F, 20 = F sharp …). */
function spellTpc(pitch, tpcText) {
  const tpc = Number(tpcText);
  if (!Number.isFinite(tpc) || tpcText == null) return {};
  const letter = 'FCGDAEB'[(((tpc + 1) % 7) + 7) % 7];
  const alter = Math.floor((tpc + 1) / 7) - 2;
  const natural = pitch - alter;
  const step = (Math.floor(natural / 12) - 5) * 7 + LETTERS.indexOf(letter);
  return { step, alter };
}
