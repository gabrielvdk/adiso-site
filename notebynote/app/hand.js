// A hand seen from above, lying on the keys: used on top of the on-screen keyboard (hand position)
// and in the finger trainer. Fingertips sit exactly where they press; the rest of the hand follows.
import { el } from './staff.js';

let uid = 0;
const add = (a, b, k = 1) => ({ x: a.x + b.x * k, y: a.y + b.y * k });
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

/** Smooth closed path through the points (Catmull-Rom turned into cubic Béziers). */
function smoothClosed(pts) {
  const n = pts.length;
  let d = `M${pts[0].x.toFixed(1)},${pts[0].y.toFixed(1)}`;
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n];
    const c1 = { x: p1.x + (p2.x - p0.x) / 6, y: p1.y + (p2.y - p0.y) / 6 };
    const c2 = { x: p2.x - (p3.x - p1.x) / 6, y: p2.y - (p3.y - p1.y) / 6 };
    d += ` C${c1.x.toFixed(1)},${c1.y.toFixed(1)} ${c2.x.toFixed(1)},${c2.y.toFixed(1)} ${p2.x.toFixed(1)},${p2.y.toFixed(1)}`;
  }
  return `${d} Z`;
}

/** A tapered finger from `b` (inside the palm) to the fingertip `t`, with a round tip centred on `t`. */
function fingerPath(b, t, wb, wt) {
  const len = Math.hypot(t.x - b.x, t.y - b.y) || 1;
  const u = { x: (t.x - b.x) / len, y: (t.y - b.y) / len };
  const n = { x: -u.y, y: u.x };
  const p = [add(b, n, wb / 2), add(t, n, wt / 2), add(t, n, -wt / 2), add(b, n, -wb / 2)];
  const f = (q) => `${q.x.toFixed(1)},${q.y.toFixed(1)}`;
  const r = (wt / 2).toFixed(1);
  // Slightly bulging sides, a round tip and a flat base hidden in the palm.
  const s1 = add(add(b, u, len * 0.55), n, wb / 2 + wt * 0.06);
  const s2 = add(add(b, u, len * 0.55), n, -(wb / 2 + wt * 0.06));
  return { d: `M${f(p[0])} Q${f(s1)} ${f(p[1])} A${r},${r} 0 0 0 ${f(p[2])} Q${f(s2)} ${f(p[3])} Z`, u, n, len };
}

/** Gradients and the fade at the wrist, once per svg. */
function ensureDefs(svg, fadeFrom, fadeTo) {
  let defs = svg.querySelector('defs.hand-defs');
  if (!defs) {
    defs = el('defs', { class: 'hand-defs' }, svg);
    svg.dataset.hid = String(++uid);
    const id = svg.dataset.hid;
    const skin = el('linearGradient', { id: `skin${id}`, x1: 0, x2: 1, y1: 0, y2: 0 }, defs);
    [[0, '#E2A988'], [0.22, '#F3CDB3'], [0.5, '#F9DFCB'], [0.78, '#F1C8AC'], [1, '#DDA27F']].forEach(([o, c]) => el('stop', { offset: o, 'stop-color': c }, skin));
    const nail = el('linearGradient', { id: `nail${id}`, x1: 0, x2: 0, y1: 0, y2: 1 }, defs);
    [[0, '#FFF8F4'], [1, '#F6D9CC']].forEach(([o, c]) => el('stop', { offset: o, 'stop-color': c }, nail));
    const fade = el('linearGradient', { id: `fadeg${id}`, x1: 0, x2: 0, y1: 0, y2: 1, gradientUnits: 'userSpaceOnUse' }, defs);
    el('stop', { offset: 0, 'stop-color': '#fff' }, fade);
    el('stop', { offset: 1, 'stop-color': '#000' }, fade);
    const mask = el('mask', { id: `fade${id}`, maskUnits: 'userSpaceOnUse' }, defs);
    el('rect', { x: -10000, y: -10000, width: 20000, height: 20000, fill: `url(#fadeg${id})` }, mask);
  }
  const id = svg.dataset.hid;
  const g = svg.querySelector(`#fadeg${id}`);
  g.setAttribute('y1', fadeFrom); g.setAttribute('y2', fadeTo);
  return id;
}

/**
 * Draws one hand into `svg`.
 * - hand: 'R' or 'L'
 * - tips: five points {x, y} for fingers 1..5: where each fingertip presses
 * - w: size unit of the hand (about the width of a white key)
 * Returns the y where the hand has faded out.
 * - on: the finger to highlight (0 for none); labels: draw the finger numbers
 */
export function drawHand(svg, { hand, tips, w, on = 0, labels = true }) {
  // Knuckles a finger's length behind the fingertips; the hand fades out towards the wrist.
  const kb = Math.max(...tips.slice(1).map((t) => t.y)) + 2.2 * w;
  const id = ensureDefs(svg, kb + 1.6 * w, kb + 2.5 * w);
  const dir = hand === 'L' ? -1 : 1; // from thumb towards the little finger
  const spread = Math.abs(tips[4].x - tips[1].x);
  const s = clamp(spread / 3, 0.78 * w, 1.3 * w) * 0.94;
  const cx = (tips[1].x + tips[4].x) / 2;
  const kx = (i) => cx + dir * s * (i - 2.5); // knuckles of fingers 2..5 (i = 1..4)
  const ky = (i) => kb + w * [0, 0.12, 0, 0.1, 0.42][i];
  const knuckle = (i) => ({ x: kx(i), y: ky(i) });
  const thumbBase = { x: kx(1) - dir * 1.55 * w, y: kb + 1.75 * w };

  const widths = [0.92, 0.76, 0.79, 0.73, 0.63].map((k) => k * w);
  const fingers = tips.map((t, i) => {
    const b = i === 0 ? thumbBase : add(knuckle(i), { x: 0, y: 0.45 * w });
    return { f: i + 1, t, ...fingerPath(b, t, widths[i], widths[i] * (i === 0 ? 0.88 : 0.84)), wt: widths[i] * 0.84 };
  });

  const palm = smoothClosed([
    { x: kx(1) - dir * 0.4 * w, y: ky(1) + 0.05 * w },
    { x: kx(2), y: ky(2) - 0.12 * w },
    { x: kx(3), y: ky(3) - 0.12 * w },
    { x: kx(4) + dir * 0.34 * w, y: ky(4) + 0.12 * w },
    { x: kx(4) + dir * 0.42 * w, y: ky(4) + 1.4 * w },
    { x: kx(4) + dir * 0.1 * w, y: kb + 3.6 * w },
    { x: kx(1) - dir * 0.5 * w, y: kb + 3.9 * w },
    { x: thumbBase.x - dir * 0.52 * w, y: thumbBase.y + 0.9 * w },
    { x: thumbBase.x - dir * 0.18 * w, y: thumbBase.y - 0.35 * w },
    { x: kx(1) - dir * 0.55 * w, y: ky(1) + 0.75 * w },
  ]);

  const g = el('g', { class: 'hand-shape', mask: `url(#fade${id})` }, svg);
  // Outline first (all parts, thick stroke), then the fills on top: one clean silhouette without seams.
  const outline = el('g', { class: 'hand-outline' }, g);
  el('path', { d: palm }, outline);
  for (const f of fingers) el('path', { d: f.d }, outline);
  const fill = el('g', { fill: `url(#skin${id})` }, g);
  el('path', { d: palm }, fill);
  // The thumb lies under the index finger: draw it first, then 5 → 2 so the middle fingers sit on top.
  for (const f of [fingers[0], fingers[4], fingers[3], fingers[2], fingers[1]]) el('path', { d: f.d, class: f.f === on ? 'hand-on' : '' }, fill);

  // Knuckles on the back of the hand, creases, and nails.
  const detail = el('g', { class: 'hand-detail' }, g);
  for (let i = 1; i <= 4; i++) {
    const k = knuckle(i);
    el('ellipse', { cx: k.x, cy: k.y + 0.32 * w, rx: widths[i] * 0.26, ry: widths[i] * 0.16, class: 'hand-knuckle' }, detail);
  }
  for (const f of fingers) {
    const joints = f.f === 1 ? [0.42] : [0.3, 0.6];
    for (const j of joints) {
      const p = add(f.t, f.u, -f.len * j);
      const half = f.wt * 0.28;
      const a = add(p, f.n, half), b = add(p, f.n, -half), c = add(p, f.u, f.wt * 0.1);
      el('path', { d: `M${a.x.toFixed(1)},${a.y.toFixed(1)} Q${c.x.toFixed(1)},${c.y.toFixed(1)} ${b.x.toFixed(1)},${b.y.toFixed(1)}`, class: 'hand-crease' }, detail);
    }
    const nc = add(f.t, f.u, -f.wt * 0.12);
    const ang = (Math.atan2(f.u.y, f.u.x) * 180) / Math.PI + 90;
    el('ellipse', { cx: nc.x, cy: nc.y, rx: f.wt * 0.3, ry: f.wt * 0.38, transform: `rotate(${ang.toFixed(1)} ${nc.x.toFixed(1)} ${nc.y.toFixed(1)})`, fill: `url(#nail${id})`, class: 'hand-nail' }, detail);
  }

  // The finger to use: a ring around the fingertip. Numbers sit on the last finger segment.
  const marks = el('g', {}, svg);
  for (const f of fingers) {
    if (f.f === on) el('circle', { cx: f.t.x, cy: f.t.y, r: f.wt * 0.85, class: 'hand-ring' }, marks);
    if (!labels) continue;
    const c = add(f.t, f.u, -f.wt * 1.05);
    const r = clamp(w * 0.27, 8, 16);
    el('circle', { cx: c.x, cy: c.y, r, class: `hand-badge${f.f === on ? ' on' : ''}` }, marks);
    const tx = el('text', { x: c.x, y: c.y, 'font-size': (r * 1.25).toFixed(1), class: `hand-num${f.f === on ? ' on' : ''}`, 'text-anchor': 'middle', 'dominant-baseline': 'central' }, marks);
    tx.textContent = String(f.f);
  }
  return kb + 2.5 * w;
}

/** Points where the fingers press a key: further up on a black key, the thumb a bit nearer the player. */
export function tipFor(rect, black, finger, keyHeight) {
  return { x: rect.x + rect.width / 2, y: black ? keyHeight * 0.4 : keyHeight * (finger === 1 ? 0.78 : 0.64) };
}

/** A stand-alone hand on a short row of white keys (finger trainer). */
export function drawHandCard(svg, hand, on) {
  svg.replaceChildren();
  const w = 44, H = 150, keys = 7;
  const W = w * keys;
  const kb = el('g', { class: 'hand-keys' }, svg);
  for (let i = 0; i < keys; i++) el('rect', { x: i * w + 1, y: 0, width: w - 2, height: H, rx: 5 }, kb);
  for (const i of [1, 2, 4, 5, 6]) if (i < keys) el('rect', { x: i * w - w * 0.3, y: 0, width: w * 0.6, height: H * 0.6, rx: 3, class: 'black' }, kb);
  const tips = [1, 2, 3, 4, 5].map((f) => {
    const i = hand === 'L' ? 6 - f : f; // keys 1..5, thumb on the left for the right hand
    return tipFor({ x: i * w, width: w }, false, f, H);
  });
  const height = drawHand(svg, { hand, tips, w, on }) + 22;
  svg.setAttribute('viewBox', `0 0 ${W} ${height}`);
  const label = el('text', { x: W / 2, y: height - 6, 'text-anchor': 'middle', class: 'hand-label' }, svg);
  label.textContent = hand === 'L' ? 'linkerhand' : 'rechterhand';
}
