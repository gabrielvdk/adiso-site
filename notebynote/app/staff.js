// Draws a song on one or two staves (treble for the right hand, bass for the left) as a scrolling SVG.
// The layout is built once per song; playing only toggles classes and moves the scroll position.
import { keyAlters, keySignatureLetters, measureBeats, noteName, songLength } from './music.js?v=mxaehmsh';

const NS = 'http://www.w3.org/2000/svg';
const H = 7;                 // half the distance between two staff lines
const STEM = 7 * H;
const CLEF = { R: '\u{1D11E}', L: '\u{1D122}' };
const MUSIC_FONT = "'Segoe UI Symbol', 'Noto Music', 'Apple Symbols', serif";

export function el(name, attrs = {}, parent) {
  const e = document.createElementNS(NS, name);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  parent?.appendChild(e);
  return e;
}
function text(parent, s, x, y, size, attrs = {}) {
  const t = el('text', { x, y, 'font-size': size, 'text-anchor': 'middle', ...attrs }, parent);
  t.textContent = s;
  return t;
}

/** Geometry of the staves: y of a step, middle line, ledger lines. */
export function staffGeometry(hands) {
  const both = hands.includes('R') && hands.includes('L');
  const top = 64;
  const g = {};
  if (hands.includes('R')) g.R = { top, mid: 6, lines: [2, 4, 6, 8, 10], y: (s) => top + (10 - s) * H };
  const bTop = both ? top + 8 * H + 70 : top;
  if (hands.includes('L')) g.L = { top: bTop, mid: -6, lines: [-10, -8, -6, -4, -2], y: (s) => bTop + (-2 - s) * H };
  g.height = (both ? bTop : top) + 8 * H + 64;
  return g;
}
function ledgerSteps(hand, step) {
  const out = [];
  const [low, high] = hand === 'L' ? [-10, -2] : [2, 10];
  for (let s = low - 2; s >= step; s -= 2) out.push(s);
  for (let s = high + 2; s <= step; s += 2) out.push(s);
  return out;
}

function durationShape(d) {
  const dotted = [6, 3, 1.5, 0.75, 0.375].some((x) => Math.abs(d - x) < 1e-6);
  const base = dotted ? d / 1.5 : d;
  if (base >= 4 - 1e-6) return { head: 'whole', flags: 0, dotted };
  if (base >= 2 - 1e-6) return { head: 'half', flags: 0, dotted };
  if (base >= 1 - 1e-6) return { head: 'black', flags: 0, dotted };
  if (base >= 0.5 - 1e-6) return { head: 'black', flags: 1, dotted };
  return { head: 'black', flags: 2, dotted };
}
const REST_GLYPH = (d) => (d >= 4 ? '\u{1D13B}' : d >= 2 ? '\u{1D13C}' : d >= 1 ? '\u{1D13D}' : d >= 0.5 ? '\u{1D13E}' : '\u{1D13F}');

export class StaffView {
  constructor(svg) {
    this.svg = svg;
    this.noteEls = new Map();
    this.scroll = 0;
  }

  /** Lays out the song. options: { hands:'R'|'L'|'RL' (which hand is practised), names, fingers } */
  setSong(song, options = {}) {
    this.song = song;
    this.options = { hands: 'RL', names: false, fingers: true, ...options };
    this.build();
  }

  build() {
    const { song, options } = this;
    const svg = this.svg;
    svg.replaceChildren();
    this.noteEls.clear();
    const present = [...new Set(song.notes.map((n) => n.hand ?? 'R'))].sort().reverse().join('');
    this.geo = staffGeometry(present || 'R');
    const geo = this.geo;
    // maxHeight (optional): grow the music up to 1.8× when the screen has room for it.
    // ... but keep at least ~700px worth of music across, so you can read ahead.
    // On low screens (a phone on its side) it may also shrink, down to 0.65x.
    const zoom = this.maxHeight ? Math.max(0.65, Math.min(1.8, this.maxHeight / geo.height, Math.max(1, (svg.clientWidth || 1000) / 700))) : 1;
    this.width = (svg.clientWidth || 1000) / zoom;
    svg.setAttribute('viewBox', `0 0 ${this.width} ${geo.height}`);
    svg.style.height = `${geo.height * zoom}px`;

    // Horizontal spacing: wide enough that the shortest note still has room.
    const beats = [...new Set(song.notes.map((n) => Math.round(n.beat * 1e4) / 1e4))].sort((a, b) => a - b);
    let minGap = 1;
    for (let i = 1; i < beats.length; i++) minGap = Math.min(minGap, beats[i] - beats[i - 1]);
    this.beatPx = Math.min(150, Math.max(64, 34 / Math.max(minGap, 0.125)));
    const keyCount = keySignatureLetters(song.key).length;
    this.panel = 58 + keyCount * 11 + 34;
    this.x0 = this.panel + 24;
    const xOf = (beat) => this.x0 + beat * this.beatPx;
    this.xOf = xOf;

    this.layer = el('g', { class: 'scroll' }, svg);
    const L = this.layer;
    this.sectionRect = el('rect', { class: 'section', x: 0, y: 8, width: 0, height: geo.height - 16, rx: 8 }, L);
    this.cursor = el('rect', { class: 'cursor', x: 0, y: 14, width: 34, height: geo.height - 28, rx: 10 }, L);

    const end = songLength(song);
    const endX = xOf(end) + 10;
    for (const hand of ['R', 'L']) {
      const g = geo[hand];
      if (!g) continue;
      for (const s of g.lines) el('line', { class: 'staffline', x1: 0, x2: endX, y1: g.y(s), y2: g.y(s) }, L);
    }
    // Bar lines and bar numbers.
    const firstY = (geo.R ?? geo.L).y((geo.R ?? geo.L).lines[4]);
    const lastY = (geo.L ?? geo.R).y((geo.L ?? geo.R).lines[0]);
    const pad = Math.min(this.beatPx * 0.4, 24);
    song.bars.forEach((b, i) => {
      if (i > 0) el('line', { class: 'barline', x1: xOf(b) - pad, x2: xOf(b) - pad, y1: firstY, y2: lastY }, L);
      text(L, String(i + 1), xOf(b) - pad + 3, firstY - 5, 11, { class: 'barno', 'text-anchor': 'start' });
    });
    // A change of time signature mid-song (e.g. one bar of 2/4 in a 3/4 song), under the bar line where it starts.
    for (const m of song.meters ?? []) text(L, `${m.time[0]}/${m.time[1]}`, xOf(m.beat) - pad, lastY + 24, 15, { class: 'meter', 'text-anchor': 'middle' });
    el('line', { class: 'barline', x1: endX - 6, x2: endX - 6, y1: firstY, y2: lastY }, L);
    el('line', { class: 'barline end', x1: endX, x2: endX, y1: firstY, y2: lastY }, L);

    // Rests.
    for (const r of song.rests ?? []) {
      const g = geo[r.hand ?? 'R'];
      if (!g) continue;
      const y = r.duration >= 4 ? g.y(g.mid + 2) + 4 : r.duration >= 2 ? g.y(g.mid) + 2 : g.y(g.mid) + 9;
      text(L, REST_GLYPH(r.duration), xOf(r.beat), y, 30, { class: `rest hand-${r.hand ?? 'R'}`, 'font-family': MUSIC_FONT });
    }

    // Notes, with accidentals per bar (key signature + what happened earlier in the same bar).
    const keyAlt = keyAlters(song.key);
    const barState = new Map();
    const sorted = [...song.notes].sort((a, b) => a.beat - b.beat || a.pitch - b.pitch);
    const fingerRows = new Map();
    for (const n of sorted) {
      const hand = n.hand ?? 'R';
      const g = geo[hand];
      const x = xOf(n.beat), y = g.y(n.step);
      const bar = song.bars.filter((b) => b <= n.beat + 1e-6).length;
      const stateKey = `${hand}:${bar}:${n.step}`;
      const letter = ((n.step % 7) + 7) % 7;
      const expected = barState.has(stateKey) ? barState.get(stateKey) : keyAlt[letter];
      const grp = el('g', { class: `n hand-${hand}` }, L);
      this.noteEls.set(n, grp);
      for (const s of ledgerSteps(hand, n.step)) el('line', { class: 'ledger', x1: x - 13, x2: x + 13, y1: g.y(s), y2: g.y(s) }, grp);
      if (n.alter !== expected && !n.tied) {
        const sign = n.alter === 0 ? '♮' : n.alter > 0 ? '♯' : '♭';
        text(grp, sign, x - 19, y + 7, 22, { class: 'acc', 'font-family': MUSIC_FONT });
        barState.set(stateKey, n.alter);
      }
      const shape = durationShape(n.duration);
      const hollow = shape.head !== 'black';
      el('ellipse', { class: hollow ? 'head hollow' : 'head', cx: x, cy: y, rx: 7.6, ry: 5.6, transform: `rotate(-20 ${x} ${y})` }, grp);
      if (shape.head !== 'whole') {
        const up = n.step < g.mid;
        const sx = up ? x + 6.8 : x - 6.8, ey = up ? y - STEM : y + STEM;
        el('line', { class: 'stem', x1: sx, x2: sx, y1: y + (up ? -2 : 2), y2: ey }, grp);
        for (let f = 0; f < shape.flags; f++) {
          const fy = ey + (up ? 1 : -1) * f * 9;
          el('path', { class: 'flag', d: `M${sx} ${fy} q 13 ${up ? 10 : -10} 8 ${up ? 24 : -24}` }, grp);
        }
      }
      if (shape.dotted) el('circle', { class: 'dot', cx: x + 13, cy: n.step % 2 === 0 ? y - 4 : y, r: 2.4 }, grp);
      if (n.tied) {
        const prev = sorted.find((p) => p !== n && p.pitch === n.pitch && (p.hand ?? 'R') === hand && Math.abs(p.beat + p.duration - n.beat) < 1e-6);
        if (prev) {
          const px = xOf(prev.beat), dir = n.step < g.mid ? 1 : -1;
          el('path', { class: 'tie', d: `M${px + 6} ${y + dir * 8} Q ${(px + x) / 2} ${y + dir * 22} ${x - 6} ${y + dir * 8}` }, grp);
        }
      }
      // Finger number: above the treble staff, below the bass staff; chords stack.
      if (this.options.fingers && n.finger && !n.tied) {
        const rowKey = `${hand}:${n.beat}`;
        const k = fingerRows.get(rowKey) ?? 0;
        fingerRows.set(rowKey, k + 1);
        const fy = hand === 'R' ? Math.min(g.y(10) - 22, y - STEM - 12) - k * 16 : Math.max(g.y(-10) + 30, y + STEM + 22) + k * 16;
        if (n.shift && k === 0) el('circle', { class: 'shift', cx: x, cy: fy - 5, r: 10 }, grp);
        text(grp, String(n.finger), x, fy, 15, { class: 'finger' });
      }
      if (this.options.names && !n.tied) {
        const ny = hand === 'R' ? g.y(-1) + 18 : g.y(-13) + 40;
        text(grp, noteName(n), x, Math.max(ny, y + 22), 14, { class: 'name' });
      }
    }

    this.wrongLayer = el('g', { class: 'wrong' }, L);

    // Fixed panel with clef, key and time signature; notes scroll underneath it.
    const P = el('g', { class: 'panel' }, svg);
    el('rect', { x: 0, y: 0, width: this.panel, height: geo.height, class: 'panel-bg' }, P);
    for (const hand of ['R', 'L']) {
      const g = geo[hand];
      if (!g) continue;
      for (const s of g.lines) el('line', { class: 'staffline', x1: 0, x2: this.panel, y1: g.y(s), y2: g.y(s) }, P);
      if (hand === 'R') text(P, CLEF.R, 28, g.y(2) + 12, 80, { class: 'clef', 'font-family': MUSIC_FONT });
      else text(P, CLEF.L, 26, g.y(-4) + 18, 48, { class: 'clef', 'font-family': MUSIC_FONT });
      // Key signature: treble positions; the bass staff is the same two octaves lower.
      const sharpPos = [10, 7, 11, 8, 5, 9, 6], flatPos = [6, 9, 5, 8, 4, 7, 3];
      const letters = keySignatureLetters(song.key);
      letters.forEach((_, i) => {
        const step = (song.key > 0 ? sharpPos : flatPos)[i] - (hand === 'L' ? 14 : 0);
        text(P, song.key > 0 ? '♯' : '♭', 58 + i * 11, g.y(step) + 7, 22, { class: 'acc', 'font-family': MUSIC_FONT });
      });
      const tx = 58 + letters.length * 11 + 14;
      text(P, String(song.time[0]), tx, g.y(g.mid + 2) + 9, 26, { class: 'timesig' });
      text(P, String(song.time[1]), tx, g.y(g.mid - 2) + 9, 26, { class: 'timesig' });
    }
    if (geo.R && geo.L) {
      el('line', { class: 'barline', x1: 1, x2: 1, y1: geo.R.y(10), y2: geo.L.y(-10) }, P);
    }
    this.playhead = el('line', { class: 'playhead', x1: 0, x2: 0, y1: 10, y2: geo.height - 10 }, svg);
    this.playhead.style.display = 'none';
    this.applyHands();
    this.setScroll(this.scroll);
  }

  applyHands() {
    for (const [n, g] of this.noteEls) g.classList.toggle('other', !this.options.hands.includes(n.hand ?? 'R'));
  }

  /** Marks which notes are current / done etc. `state(note)` returns a class name or ''. */
  paint(state) {
    for (const [n, g] of this.noteEls) {
      const s = state(n);
      g.classList.toggle('cur', s === 'cur');
      g.classList.toggle('done', s === 'done');
      g.classList.toggle('good', s === 'good');
      g.classList.toggle('ok', s === 'ok');
      g.classList.toggle('miss', s === 'miss');
    }
  }

  /** The anchor where the current beat sits, in view pixels. */
  get anchor() { return Math.max(this.panel + 80, Math.min(this.width * 0.3, 360)); }

  /** Scrolls so `beat` sits at the anchor. */
  scrollTo(beat) {
    this.setScroll(Math.max(0, this.xOf(beat) - this.anchor));
    this.cursor.setAttribute('x', this.xOf(beat) - 17);
  }
  setScroll(px) {
    this.scroll = px;
    this.layer?.setAttribute('transform', `translate(${-px} 0)`);
  }
  showCursor(on) { this.cursor.style.display = on ? '' : 'none'; }
  showPlayhead(on) {
    this.playhead.style.display = on ? '' : 'none';
    this.playhead.setAttribute('x1', this.anchor);
    this.playhead.setAttribute('x2', this.anchor);
  }

  /** Highlights bars [from, to) in beats, or clears it. */
  section(from, to) {
    if (from == null) { this.sectionRect.setAttribute('width', 0); return; }
    const pad = Math.min(this.beatPx * 0.4, 24);
    this.sectionRect.setAttribute('x', this.xOf(from) - pad);
    this.sectionRect.setAttribute('width', this.xOf(to) - this.xOf(from));
  }

  /** Shows a played wrong note as a red ghost next to the current position (spelled with sharps). */
  wrong(pitch, beat, spelling) {
    this.wrongLayer.replaceChildren();
    if (pitch == null) return;
    const hand = this.geo.R && (!this.geo.L || pitch >= 60) ? 'R' : 'L';
    const g = this.geo[hand];
    const x = this.xOf(beat) + 30, y = g.y(spelling.step);
    for (const s of ledgerSteps(hand, spelling.step)) el('line', { class: 'ledger', x1: x - 13, x2: x + 13, y1: g.y(s), y2: g.y(s) }, this.wrongLayer);
    if (spelling.alter) text(this.wrongLayer, spelling.alter > 0 ? '♯' : '♭', x - 19, y + 7, 22, { 'font-family': MUSIC_FONT });
    el('ellipse', { cx: x, cy: y, rx: 7.6, ry: 5.6, transform: `rotate(-20 ${x} ${y})` }, this.wrongLayer);
  }

  /** Measure length helper for callers. */
  get measure() { return measureBeats(this.song); }
}

/**
 * Draws a single note on a short staff (for the note-reading trainer). `clef` is 'R' (treble) or 'L' (bass).
 */
export function drawSingleNote(svg, { step, alter = 0, clef = 'R', color = '', ghost = null, label = '' }) {
  svg.replaceChildren();
  const geo = staffGeometry(clef);
  const g = geo[clef];
  const width = 300;
  svg.setAttribute('viewBox', `0 0 ${width} ${geo.height}`);
  for (const s of g.lines) el('line', { class: 'staffline', x1: 10, x2: width - 10, y1: g.y(s), y2: g.y(s) }, svg);
  if (clef === 'R') text(svg, CLEF.R, 46, g.y(2) + 12, 80, { class: 'clef', 'font-family': MUSIC_FONT });
  else text(svg, CLEF.L, 44, g.y(-4) + 18, 48, { class: 'clef', 'font-family': MUSIC_FONT });
  const put = (st, alt, x, cls) => {
    const grp = el('g', { class: cls }, svg);
    const y = g.y(st);
    for (const s of ledgerSteps(clef, st)) el('line', { class: 'ledger', x1: x - 15, x2: x + 15, y1: g.y(s), y2: g.y(s) }, grp);
    if (alt) text(grp, alt > 0 ? '♯' : '♭', x - 22, y + 8, 26, { class: 'acc', 'font-family': MUSIC_FONT });
    el('ellipse', { class: 'head', cx: x, cy: y, rx: 8.5, ry: 6.2, transform: `rotate(-20 ${x} ${y})` }, grp);
    return grp;
  };
  put(step, alter, 170, `n ${color}`);
  if (ghost) put(ghost.step, ghost.alter, 220, 'n miss');
  if (label) text(svg, label, 170, geo.height - 14, 18, { class: 'name big' });
}

/**
 * Draws a few loose notes on a staff, for explanations in the lessons.
 * clef: 'R' (treble), 'L' (bass) or 'RL' (both). notes: [{ step, alter?, hand?, label?, cls? }]
 */
export function drawNoteRow(svg, { clef = 'R', notes = [], width = 440 }) {
  svg.replaceChildren();
  const geo = staffGeometry(clef);
  svg.setAttribute('viewBox', `0 0 ${width} ${geo.height}`);
  for (const h of ['R', 'L']) {
    const g = geo[h];
    if (!g) continue;
    for (const s of g.lines) el('line', { class: 'staffline', x1: 10, x2: width - 10, y1: g.y(s), y2: g.y(s) }, svg);
    if (h === 'R') text(svg, CLEF.R, 46, g.y(2) + 12, 80, { class: 'clef', 'font-family': MUSIC_FONT });
    else text(svg, CLEF.L, 44, g.y(-4) + 18, 48, { class: 'clef', 'font-family': MUSIC_FONT });
  }
  if (geo.R && geo.L) el('line', { class: 'barline', x1: 10, x2: 10, y1: geo.R.y(10), y2: geo.L.y(-10) }, svg);
  const x0 = 120, room = width - x0 - 36;
  const gap = notes.length > 1 ? Math.min(64, room / (notes.length - 1)) : 0;
  const start = notes.length > 1 ? x0 + (room - gap * (notes.length - 1)) / 2 : x0 + room / 2;
  notes.forEach((n, i) => {
    const hand = n.hand ?? (clef === 'RL' ? (n.step >= 0 ? 'R' : 'L') : clef);
    const g = geo[hand];
    const x = start + i * gap, y = g.y(n.step);
    const grp = el('g', { class: `n ${n.cls ?? ''}` }, svg);
    for (const s of ledgerSteps(hand, n.step)) el('line', { class: 'ledger', x1: x - 15, x2: x + 15, y1: g.y(s), y2: g.y(s) }, grp);
    if (n.alter) text(grp, n.alter > 0 ? '♯' : '♭', x - 22, y + 8, 26, { class: 'acc', 'font-family': MUSIC_FONT });
    el('ellipse', { class: 'head', cx: x, cy: y, rx: 8.5, ry: 6.2, transform: `rotate(-20 ${x} ${y})` }, grp);
    if (n.label) {
      const ly = clef === 'RL' ? y + 5 : geo.height - 14;
      text(grp, n.label, clef === 'RL' ? x + 26 : x, ly, n.label.length > 2 ? 13 : 17, { class: 'name big' });
    }
  });
}
