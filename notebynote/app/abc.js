// ABC notation import (.abc), the text format of folk tunes (abcnotation.com, standard 2.1).
// Supports: header fields (T C M L Q K V), notes with accidentals and octave marks, lengths, rests,
// chords [CEG], ties, broken rhythm (> <), tuplets, bar lines and repeats (played once), voices,
// inline fields [K:...]. Skipped: grace notes, decorations, chord symbols, lyrics, voice overlay (&).
// Voices with a bass clef are the left hand. A file with several tunes (X:) offers each tune.
import { LETTERS, pitchOf, keyAlters } from './music.js?v=mxaetbu7';
import { finishSong } from './songtools.js?v=mxaetbu7';

const TONIC_FIFTHS = { F: -1, C: 0, G: 1, D: 2, A: 3, E: 4, B: 5 };
const MODES = { maj: 0, ion: 0, mix: -1, dor: -2, aeo: -3, min: -3, m: -3, phr: -4, loc: -5, lyd: 1 };

/** Key field → { fifths, alters (per letter), bass }. */
export function parseKey(text) {
  const t = text.trim();
  const bass = /clef\s*=\s*(bass|F)/i.test(t) || /\bbass\b/i.test(t.replace(/clef\s*=\s*\w+/i, ''));
  const m = /^([A-G])([#b]?)\s*([A-Za-z]*)/.exec(t);
  let fifths = 0;
  if (m && !/^none/i.test(t)) {
    fifths = TONIC_FIFTHS[m[1]] + (m[2] === '#' ? 7 : m[2] === 'b' ? -7 : 0);
    const mode = m[3].toLowerCase();
    const key = mode === 'm' ? 'm' : mode.slice(0, 3);
    if (key && !key.startsWith('cle') && !key.startsWith('exp') && MODES[key] !== undefined) fifths += MODES[key];
    fifths = Math.max(-7, Math.min(7, fifths));
  } else if (/^hp/i.test(t)) fifths = 2;
  const alters = /\bexp\b/i.test(t) ? [0, 0, 0, 0, 0, 0, 0] : keyAlters(fifths);
  // Extra accidentals such as "K:D =c ^g".
  for (const a of (m ? t.slice(m[0].length) : t).matchAll(/(?:^|\s)(\^{1,2}|_{1,2}|=)([a-gA-G])(?=\s|$)/g)) {
    const v = a[1] === '=' ? 0 : a[1][0] === '^' ? a[1].length : -a[1].length;
    alters[LETTERS.indexOf(a[2].toUpperCase())] = v;
  }
  return { fifths, alters, bass };
}

function parseMeter(text) {
  const t = text.trim();
  if (/^C\|/.test(t)) return [2, 2];
  if (/^C/.test(t) || /^none/i.test(t) || !t) return [4, 4];
  const m = /^\(?([\d+ ]+)\)?\s*\/\s*(\d+)/.exec(t);
  if (!m) return [4, 4];
  return [m[1].split('+').reduce((s, x) => s + (Number(x) || 0), 0) || 4, Number(m[2]) || 4];
}

const fraction = (s) => {
  const m = /^\s*(\d+)\s*\/\s*(\d+)\s*$/.exec(s);
  return m ? Number(m[1]) / Number(m[2]) : null;
};

/** Tempo in quarter notes per minute. unit = L (in whole notes) for a bare number. */
function parseTempo(text, unit) {
  const t = text.replace(/"[^"]*"/g, ' ');
  const m = /((?:\d+\/\d+\s*)+)=\s*(\d+)/.exec(t);
  if (m) return Number(m[2]) * 4 * m[1].trim().split(/\s+/).reduce((s, f) => s + (fraction(f) ?? 0), 0);
  const c = /C\s*=\s*(\d+)/.exec(t) ?? /^\s*(\d+)\s*$/.exec(t);
  return c ? Number(c[1]) * 4 * unit : null;
}

/** Splits a file into tunes: [{ header:[lines], body:[lines] }]. */
function splitTunes(text) {
  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  const tunes = [];
  let cur = null, inHeader = false;
  for (const raw of lines) {
    const line = raw.replace(/(^|[^\\])%.*$/, '$1').replace(/\s+$/, '');
    if (/^X:/.test(line)) { cur = { header: [line], body: [] }; tunes.push(cur); inHeader = true; continue; }
    if (!cur) {
      // A fragment without X: is one tune; file-header fields before the first X: are kept as defaults.
      if (!line.trim()) continue;
      cur = { header: [], body: [] }; tunes.push(cur); inHeader = true;
    }
    if (!line.trim()) { if (!inHeader && cur.body.length) { cur = null; } continue; }
    if (inHeader) {
      cur.header.push(line);
      if (/^K:/.test(line)) inHeader = false;
    } else cur.body.push(line);
  }
  return tunes.filter((t) => t.body.length || t.header.some((l) => /^K:/.test(l)));
}

const field = (lines, f) => lines.find((l) => l.startsWith(`${f}:`))?.slice(2).trim() ?? null;

/** Reads the voices of one tune into raw note events. */
function readTune(tune) {
  const meter = parseMeter(field(tune.header, 'M') ?? '4/4');
  let unit = fraction(field(tune.header, 'L') ?? '') ?? (meter[0] / meter[1] < 0.75 ? 1 / 16 : 1 / 8);
  const tempo = field(tune.header, 'Q') ? parseTempo(field(tune.header, 'Q'), unit) : null;
  const headerKey = parseKey(field(tune.header, 'K') ?? 'C');
  const voices = new Map();
  const voiceDefs = new Map();
  const defineVoice = (text) => {
    const id = text.trim().split(/\s+/)[0] || '1';
    const name = /(?:name|nm)\s*=\s*"([^"]*)"/.exec(text)?.[1] ?? /(?:name|nm)\s*=\s*(\S+)/.exec(text)?.[1] ?? null;
    const bass = /clef\s*=\s*(bass|F)/i.test(text) || /\bbass\b/i.test(text.replace(/clef\s*=\s*\w+/i, ''));
    const prev = voiceDefs.get(id) ?? {};
    voiceDefs.set(id, { name: name ?? prev.name ?? null, bass: bass || prev.bass || false });
    return id;
  };
  for (const l of tune.header) if (l.startsWith('V:')) defineVoice(l.slice(2));

  const voice = (id) => {
    if (!voices.has(id)) {
      const def = voiceDefs.get(id) ?? {};
      voices.set(id, {
        id, name: def.name, bass: def.bass || headerKey.bass, unit, meter, key: headerKey,
        pos: 0, barStart: 0, bars: [], notes: [], barAcc: new Map(), ties: new Map(),
        tuplet: null, broken: null, last: null, overlay: false,
      });
    }
    return voices.get(id);
  };
  let v = voice(voiceDefs.size ? [...voiceDefs.keys()][0] : '1');

  const applyField = (f, value) => {
    if (f === 'V') { const id = defineVoice(value); v = voice(id); if (voiceDefs.get(id).bass) v.bass = true; }
    else if (f === 'K') { const k = parseKey(value); v.key = k; if (k.bass) v.bass = true; }
    else if (f === 'L') v.unit = fraction(value) ?? v.unit;
    else if (f === 'M') v.meter = parseMeter(value);
  };

  const bar = () => {
    if (v.pos > v.barStart + 1e-6) { v.bars.push(v.barStart); v.barStart = v.pos; }
    v.barAcc.clear();
    v.overlay = false;
  };

  /** Places a note or chord; len in units. pitches: [{step, alter}] or [] for a rest. */
  const place = (pitches, len, tie, visible = true) => {
    let mult = 1;
    if (v.broken) { mult = v.broken; v.broken = null; }
    if (v.tuplet) {
      mult *= v.tuplet.q / v.tuplet.p;
      if (--v.tuplet.r <= 0) v.tuplet = null;
    }
    const duration = len * v.unit * 4 * mult;
    if (v.overlay) return;
    const ev = { beat: v.pos, duration, notes: [] };
    const tiedNow = new Map();
    for (const p of pitches) {
      const pitch = pitchOf(p.step, p.alter);
      const n = { pitch, beat: v.pos, duration, step: p.step, alter: p.alter };
      if (v.ties.has(pitch)) n.tied = true;
      if (tie) tiedNow.set(pitch, true);
      v.notes.push(n);
      ev.notes.push(n);
    }
    if (!pitches.length && visible) ev.rest = true;
    v.ties = tiedNow;
    v.last = ev;
    v.pos += duration;
  };

  /** Broken rhythm: lengthens the previous event and shortens the next (or the reverse). */
  const breakRhythm = (dir, count) => {
    const short = 1 / 2 ** count, long = 2 - short;
    const [prevMul, nextMul] = dir === '>' ? [long, short] : [short, long];
    const ev = v.last;
    if (!ev) return;
    const extra = ev.duration * (prevMul - 1);
    ev.duration *= prevMul;
    for (const n of ev.notes) n.duration = ev.duration;
    v.pos += extra;
    v.broken = nextMul;
  };

  const NOTE = /^(\^{1,2}|_{1,2}|=)?([A-Ga-g])([',]*)/;
  const LEN = /^(\d*)(\/*)(\d*)/;
  const readLen = (s, i) => {
    const m = LEN.exec(s.slice(i));
    if (!m[0]) return [1, i];
    const num = m[1] ? Number(m[1]) : 1;
    const den = m[3] ? Number(m[3]) * (m[2].length > 1 ? 2 ** (m[2].length - 1) : 1) : m[2] ? 2 ** m[2].length : 1;
    return [num / den, i + m[0].length];
  };
  const readNote = (s, i) => {
    const m = NOTE.exec(s.slice(i));
    if (!m) return null;
    const letter = LETTERS.indexOf(m[2].toUpperCase());
    let octave = m[2] === m[2].toLowerCase() ? 5 : 4;
    for (const c of m[3]) octave += c === "'" ? 1 : -1;
    const step = (octave - 4) * 7 + letter;
    let alter;
    if (m[1]) {
      alter = m[1] === '=' ? 0 : m[1][0] === '^' ? m[1].length : -m[1].length;
      v.barAcc.set(step, alter);
    } else alter = v.barAcc.has(step) ? v.barAcc.get(step) : v.key.alters[letter];
    let [len, j] = readLen(s, i + m[0].length);
    return { step, alter, len, end: j };
  };

  for (const line of tune.body) {
    const fm = /^([A-Za-z]):(.*)$/.exec(line);
    if (fm) { if ('VKLMQ'.includes(fm[1])) applyField(fm[1], fm[2]); continue; }
    const s = line.replace(/\\\s*$/, '');
    let i = 0;
    while (i < s.length) {
      const c = s[i];
      if (c === ' ' || c === '\t' || c === '`' || c === ')') { i++; continue; }
      if (c === '"') { const e = s.indexOf('"', i + 1); i = e < 0 ? s.length : e + 1; continue; }
      if (c === '!' || (c === '+' && /^\+[^+\s]*\+/.test(s.slice(i)))) { const e = s.indexOf(c, i + 1); i = e < 0 ? s.length : e + 1; continue; }
      if (c === '{') { const e = s.indexOf('}', i + 1); i = e < 0 ? s.length : e + 1; continue; }
      if (c === '[' && /^\[[A-Za-z]:/.test(s.slice(i))) {
        const e = s.indexOf(']', i);
        applyField(s[i + 1], s.slice(i + 3, e < 0 ? s.length : e));
        i = e < 0 ? s.length : e + 1;
        continue;
      }
      if (c === '|' || c === ':' || (c === '[' && /^\[\d/.test(s.slice(i)))) {
        const m = /^(?::*\|[\]|:]*|::+|\[\|?|:)[\d,\-]*/.exec(s.slice(i));
        bar();
        i += Math.max(1, m ? m[0].length : 1);
        continue;
      }
      if (c === '(' && /^\(\d/.test(s.slice(i))) {
        const m = /^\((\d+)(?::(\d*))?(?::(\d*))?/.exec(s.slice(i));
        const p = Number(m[1]);
        const compound = v.meter[1] === 8 && v.meter[0] % 3 === 0;
        const q = m[2] ? Number(m[2]) : ({ 2: 3, 3: 2, 4: 3, 6: 2, 8: 3 }[p] ?? (compound ? 3 : 2));
        v.tuplet = { p, q, r: m[3] ? Number(m[3]) : p };
        i += m[0].length;
        continue;
      }
      if (c === '(') { i++; continue; }
      if (c === '>' || c === '<') {
        let n = 0;
        while (s[i] === c) { n++; i++; }
        breakRhythm(c, n);
        continue;
      }
      if (c === '&') { v.overlay = true; i++; continue; }
      if (c === '[') {
        const close = s.indexOf(']', i);
        const inner = s.slice(i + 1, close < 0 ? s.length : close);
        const pitches = [];
        let len = null, tie = false, k = 0;
        while (k < inner.length) {
          const n = readNote(inner, k);
          if (!n) { if (inner[k] === '-') tie = true; k++; continue; }
          pitches.push(n);
          len ??= n.len;
          k = n.end;
          if (inner[k] === '-') { tie = true; k++; }
        }
        i = close < 0 ? s.length : close + 1;
        let outer;
        [outer, i] = readLen(s, i);
        if (s[i] === '-') { tie = true; i++; }
        if (pitches.length) place(pitches, (len ?? 1) * outer, tie);
        continue;
      }
      if ('zx'.includes(c)) {
        const [len, j] = readLen(s, i + 1);
        place([], len, false, c === 'z');
        i = j;
        continue;
      }
      if ('ZX'.includes(c)) {
        const [n, j] = readLen(s, i + 1);
        const measure = (v.meter[0] * 4) / v.meter[1];
        for (let k = 0; k < Math.round(n); k++) { place([], measure / (v.unit * 4), false); if (k < Math.round(n) - 1) bar(); }
        i = j;
        continue;
      }
      const n = readNote(s, i);
      if (n) {
        i = n.end;
        let tie = false;
        if (s[i] === '-') { tie = true; i++; }
        place([n], n.len, tie);
        continue;
      }
      i++; // decorations (. ~ H L M O P S T u v), spacers (y) and anything unknown
    }
  }
  for (const vo of voices.values()) if (vo.pos > vo.barStart + 1e-6) vo.bars.push(vo.barStart);
  return { meter, tempo, key: headerKey.fifths, voices: [...voices.values()].filter((x) => x.notes.length) };
}

/** Choices for an ABC file: per tune, each voice, and "both hands" when there is a bass voice. */
export function abcChoices(text) {
  const tunes = splitTunes(text);
  if (!tunes.length) throw new Error('Dit is geen ABC-bestand (geen K:-regel of noten gevonden)');
  const out = [];
  tunes.forEach((tune, t) => {
    const { voices } = readTune(tune);
    const title = field(tune.header, 'T') ?? `Liedje ${t + 1}`;
    const pre = tunes.length > 1 ? `${title}: ` : '';
    if (voices.length > 1 && voices.some((x) => x.bass) && voices.some((x) => !x.bass)) {
      out.push({ value: `${t}:all`, label: `${pre}alle stemmen (twee handen)` });
    }
    voices.forEach((vo, i) => {
      const name = vo.name ?? (voices.length > 1 ? `stem ${vo.id}` : 'melodie');
      out.push({ value: `${t}:${i}`, label: `${pre}${name} (${vo.bass ? 'linkerhand' : 'rechterhand'}, ${vo.notes.length} noten)` });
    });
  });
  if (!out.length) throw new Error('Geen noten gevonden in dit ABC-bestand');
  return out;
}

/** Converts one choice of an ABC file into a song. */
export function importAbc(text, { choice = null, id = null, fileName = '' } = {}) {
  const tunes = splitTunes(text);
  const pick = choice ?? abcChoices(text)[0].value;
  const [t, which] = pick.split(':');
  const tune = tunes[Number(t)];
  if (!tune) throw new Error('Dit liedje staat niet in het bestand');
  const { meter, tempo, key, voices } = readTune(tune);
  const chosen = which === 'all' ? voices : [voices[Number(which)]];
  if (!chosen[0]) throw new Error('Geen noten gevonden in dit ABC-bestand');
  const notes = [];
  for (const vo of chosen) {
    const hand = vo.bass ? 'L' : 'R';
    for (const n of vo.notes) notes.push({ ...n, hand });
  }
  const main = chosen.find((x) => !x.bass) ?? chosen[0];
  const title = field(tune.header, 'T') ?? fileName.replace(/\.[^.]+$/, '') ?? 'Geïmporteerd liedje';
  return finishSong({
    id: id ?? `abc-${Date.now().toString(36)}`,
    title: title || 'Geïmporteerd liedje',
    composer: field(tune.header, 'C') ?? '',
    tempo, time: meter, key, bars: main.bars, notes, source: 'abc',
  });
}
