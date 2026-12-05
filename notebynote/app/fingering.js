// Automatic fingering for beginners: a shortest-path search over the notes of each hand.
// Fingers: 1 = thumb ... 5 = little finger, for both hands (the left hand is mirrored).
// The costs prefer the five-finger positions children learn first: one finger per white key,
// thumb-under / finger-over only when the line really needs it, never the same finger twice in a row.
import { diatonicStep, isBlack, steps } from './music.js?v=mxaehmsh';

/** Position on the keyboard in white keys; a black key sits half-way. */
const kp = (p) => diatonicStep(p) + (isBlack(p) ? 0.5 : 0);

/** Cost of going from finger f1 on p1 to finger f2 on p2. `dir` is 1 for the right hand, -1 for the left. */
export function moveCost(f1, p1, f2, p2, dir) {
  const d = (kp(p2) - kp(p1)) * dir;
  const fd = f2 - f1;
  let c;
  if (d === 0) c = f1 === f2 ? 0 : 1.5;
  else if (fd === 0) c = 6 + Math.abs(d);
  else if (Math.sign(fd) === Math.sign(d)) {
    const gap = Math.abs(d) - Math.abs(fd);
    c = gap > 0 ? gap * 1.2 : -gap * 1.6;
  } else if (d > 0 && f2 === 1 && f1 >= 2 && f1 <= 4) c = 3 + Math.abs(Math.abs(d) - 1) * 1.5; // thumb under
  else if (d < 0 && f1 === 1 && f2 >= 2 && f2 <= 4) c = 3 + Math.abs(Math.abs(d) - 1) * 1.5;  // finger over thumb
  else c = 20;
  return c + placeCost(f2, p2);
}
/** Thumb and little finger don't like black keys. */
const placeCost = (f, p) => (isBlack(p) ? (f === 1 ? 3 : f === 5 ? 1.5 : 0) : 0);

function combos(k) {
  const out = [];
  const rec = (start, acc) => {
    if (acc.length === k) { out.push(acc.slice()); return; }
    for (let f = start; f <= 5; f++) { acc.push(f); rec(f + 1, acc); acc.pop(); }
  };
  rec(1, []);
  return out;
}

/** Cost of holding a chord: each pair of neighbouring fingers should span about one white key per finger. */
function chordCost(pitches, fingers) {
  let c = 0;
  for (let i = 1; i < pitches.length; i++) {
    const d = Math.abs(kp(pitches[i]) - kp(pitches[i - 1]));
    const fd = Math.abs(fingers[i] - fingers[i - 1]);
    const max = fd === 1 && (fingers[i] === 1 || fingers[i - 1] === 1) ? 4 : fd * 1.6 + 0.5;
    c += d > max ? (d - max) * 4 : 0;
    c += Math.abs(d - fd) * 0.3;
  }
  return c + pitches.reduce((s, p, i) => s + placeCost(fingers[i], p), 0);
}

/**
 * Fingers every note of one hand that has no finger yet. Keeps given fingers where they fit.
 * Chord notes are fingered together; tied continuations copy the finger of the note they continue.
 */
export function fingerHand(song, hand) {
  const dir = hand === 'L' ? -1 : 1;
  const groups = steps(song, { hands: hand });
  if (!groups.length) return;
  // Per step: pitches sorted so fingers go 1 -> 5 along them (RH low->high, LH high->low).
  const items = groups.map((g) => {
    const notes = [...new Map(g.map((n) => [n.pitch, n])).values()].sort((a, b) => (a.pitch - b.pitch) * dir).slice(0, 5);
    const fixed = notes.map((n) => n.finger ?? null);
    let options = combos(notes.length).filter((fs) => fs.every((f, i) => fixed[i] == null || fixed[i] === f));
    if (!options.length) options = combos(notes.length);
    return { notes, options };
  });
  // DP over steps; transition cost compares the first and the last note of each chord.
  let prev = items[0].options.map((fs) => ({ cost: chordCost(items[0].notes.map((n) => n.pitch), fs), fs, back: null }));
  const table = [prev];
  for (let i = 1; i < items.length; i++) {
    const a = items[i - 1].notes, b = items[i].notes;
    const cur = items[i].options.map((fs) => {
      let best = null;
      for (const p of prev) {
        const t = (moveCost(p.fs[0], a[0].pitch, fs[0], b[0].pitch, dir)
          + moveCost(p.fs[p.fs.length - 1], a[a.length - 1].pitch, fs[fs.length - 1], b[b.length - 1].pitch, dir)) / 2;
        const c = p.cost + t + chordCost(b.map((n) => n.pitch), fs);
        if (!best || c < best.cost) best = { cost: c, fs, back: p };
      }
      return best;
    });
    table.push(cur);
    prev = cur;
  }
  let node = prev.reduce((x, y) => (y.cost < x.cost ? y : x));
  for (let i = items.length - 1; i >= 0; i--) {
    items[i].notes.forEach((n, j) => {
      if (n.finger == null) { n.finger = node.fs[j]; n.autoFinger = true; }
    });
    node = node.back;
  }
  // Chord notes that were dropped (same pitch twice, more than 5 notes) and tied notes.
  const last = new Map();
  for (const n of [...song.notes].filter((x) => (x.hand ?? 'R') === hand).sort((x, y) => x.beat - y.beat)) {
    if (n.finger == null && last.has(n.pitch)) n.finger = last.get(n.pitch);
    if (n.finger != null) last.set(n.pitch, n.finger);
  }
}

/** Fingers both hands and marks notes where the hand has to move to a new place (`shift`). */
export function fingerSong(song) {
  for (const hand of ['R', 'L']) {
    fingerHand(song, hand);
    let thumb = null;
    for (const g of steps(song, { hands: hand })) {
      const n = g[0];
      if (n.finger == null) continue;
      const t = thumbAt(n.pitch, n.finger, hand);
      if (thumb !== null && Math.abs(t - thumb) >= 1) n.shift = true;
      thumb = t;
    }
  }
  return song;
}

/** White-key position of the thumb when finger f plays pitch p (one finger per white key). */
export const thumbAt = (p, f, hand) => Math.round(kp(p) - (f - 1) * (hand === 'L' ? -1 : 1));

/**
 * The hand position at the start of the song: for each hand, the keys under fingers 1..5.
 * Returns {R:[{finger, pitch}], L:[...]} using white keys, but the song's own pitch where a note uses that finger.
 */
export function startPosition(song) {
  const out = {};
  for (const hand of ['R', 'L']) {
    const g = steps(song, { hands: hand });
    if (!g.length) continue;
    const first = g[0][0];
    const thumb = thumbAt(first.pitch, first.finger ?? 1, hand);
    const keys = [];
    for (let f = 1; f <= 5; f++) {
      const step = thumb + (f - 1) * (hand === 'L' ? -1 : 1);
      keys.push({ finger: f, pitch: whitePitch(step) });
    }
    // Let the opening notes overrule (e.g. a black key under a finger), until the hand moves.
    for (const s of g) {
      if (s.some((n) => n.shift)) break;
      for (const n of s) if (n.finger) keys[n.finger - 1].pitch = n.pitch;
    }
    out[hand] = keys;
  }
  return out;
}

/**
 * Where a hand lies at a given beat: the keys under fingers 1..5 for the stretch of the song
 * between two hand moves (shifts). Returns [{finger, pitch}] or null when the hand doesn't play.
 */
export function positionAt(song, hand, beat) {
  const g = steps(song, { hands: hand });
  if (!g.length) return null;
  let i = 0;
  while (i + 1 < g.length && g[i + 1][0].beat <= beat + 1e-6) i++;
  let j = i;
  while (j > 0 && !g[j].some((n) => n.shift)) j--;
  const first = g[j].find((n) => n.finger) ?? g[j][0];
  const thumb = thumbAt(first.pitch, first.finger ?? 1, hand);
  const keys = [];
  for (let f = 1; f <= 5; f++) keys.push({ finger: f, pitch: whitePitch(thumb + (f - 1) * (hand === 'L' ? -1 : 1)) });
  for (let k = j; k < g.length && (k === j || !g[k].some((n) => n.shift)); k++) {
    for (const n of g[k]) if (n.finger && (n.hand ?? 'R') === hand) keys[n.finger - 1].pitch = n.pitch;
  }
  return keys;
}

const WHITE_PC = [0, 2, 4, 5, 7, 9, 11];
export const whitePitch = (step) => 60 + Math.floor(step / 7) * 12 + WHITE_PC[((step % 7) + 7) % 7];
