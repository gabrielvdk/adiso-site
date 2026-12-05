// A hand seen from above, lying on the keys: used on top of the on-screen keyboard (hand position)
// and in the finger trainer. Fingertips sit exactly where they press; the rest of the hand follows.
// The hand is one smooth outline (fingers, the webs between them, thumb, palm), with soft shading,
// nails and knuckles drawn on top. Finger numbers sit in small bubbles just above the fingertips.
import { el } from './staff.js?v=mxadv3ac';

let uid = 0;
const P = (x, y) => ({ x, y });
const add = (a, b, k = 1) => P(a.x + b.x * k, a.y + b.y * k);
const mid = (a, b) => P((a.x + b.x) / 2, (a.y + b.y) / 2);
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const f1 = (v) => v.toFixed(1);

/** Smooth closed path through the points (Catmull-Rom turned into cubic Béziers). */
function smoothClosed(pts, tension = 6) {
  const n = pts.length;
  let d = `M${f1(pts[0].x)},${f1(pts[0].y)}`;
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n];
    const c1 = P(p1.x + (p2.x - p0.x) / tension, p1.y + (p2.y - p0.y) / tension);
    const c2 = P(p2.x - (p3.x - p1.x) / tension, p2.y - (p3.y - p1.y) / tension);
    d += ` C${f1(c1.x)},${f1(c1.y)} ${f1(c2.x)},${f1(c2.y)} ${f1(p2.x)},${f1(p2.y)}`;
  }
  return `${d} Z`;
}

/** Direction from base to tip, and the normal that points to the thumb side (x sign = -dir). */
function axes(b, t, dir) {
  const len = Math.hypot(t.x - b.x, t.y - b.y) || 1;
  const u = P((t.x - b.x) / len, (t.y - b.y) / len);
  let n = P(-u.y, u.x);
  if (n.x * -dir < 0) n = P(-n.x, -n.y);
  return { u, n, len };
}

function ensureDefs(svg) {
  let defs = svg.querySelector('defs.hand-defs');
  if (!defs) {
    defs = el('defs', { class: 'hand-defs' }, svg);
    svg.dataset.hid = String(++uid);
    const id = svg.dataset.hid;
    const skin = el('radialGradient', { id: `skin${id}`, cx: 0.5, cy: 0.42, r: 0.62 }, defs);
    [[0, '#F8DBC6'], [0.55, '#F1CBB0'], [0.85, '#E7B494'], [1, '#DCA481']].forEach(([o, c]) => el('stop', { offset: o, 'stop-color': c }, skin));
    const nail = el('linearGradient', { id: `nail${id}`, x1: 0, x2: 0, y1: 0, y2: 1 }, defs);
    [[0, '#FFF6F1'], [0.25, '#FBE3DA'], [1, '#F2CDBF']].forEach(([o, c]) => el('stop', { offset: o, 'stop-color': c }, nail));
    const shadow = el('filter', { id: `shadow${id}`, x: '-20%', y: '-20%', width: '140%', height: '140%' }, defs);
    el('feDropShadow', { dx: 0, dy: 3, stdDeviation: 3.5, 'flood-color': '#3A2418', 'flood-opacity': 0.28 }, shadow);
    const fade = el('linearGradient', { id: `fadeg${id}`, x1: 0, x2: 0, y1: 0, y2: 1, gradientUnits: 'userSpaceOnUse' }, defs);
    el('stop', { offset: 0, 'stop-color': '#fff' }, fade);
    el('stop', { offset: 1, 'stop-color': '#000' }, fade);
    const mask = el('mask', { id: `fade${id}`, maskUnits: 'userSpaceOnUse' }, defs);
    el('rect', { x: -10000, y: -10000, width: 20000, height: 20000, fill: `url(#fadeg${id})` }, mask);
  }
  return svg.dataset.hid;
}

/**
 * Draws one hand into `svg`.
 * - hand: 'R' or 'L'
 * - tips: five points {x, y} for fingers 1..5: where each fingertip presses
 * - w: size unit of the hand (about the width of a white key)
 * - on: the finger to highlight (0 for none); labels: draw the finger numbers
 * Returns the y where the hand has faded out.
 */
export function drawHand(svg, { hand, tips, w, on = 0, labels = true }) {
  const id = ensureDefs(svg);
  const dir = hand === 'L' ? -1 : 1; // from thumb towards the little finger

  // Knuckles: a curved row a finger's length behind the fingertips (little finger shortest).
  const kb = Math.max(...tips.slice(1).map((t) => t.y)) + 2.55 * w;
  const spread = Math.abs(tips[4].x - tips[1].x);
  const s = clamp(spread / 3, 0.8 * w, 1.25 * w) * 0.9;
  const cx = (tips[1].x + tips[4].x) / 2;
  const knuckle = (i) => P(cx + dir * s * (i - 2.5), kb + w * [0, 0.16, 0, 0.12, 0.5][i]);
  const thumbRoot = P(knuckle(1).x - dir * 1.45 * w, kb + 1.8 * w);

  const fadeGrad = svg.querySelector(`#fadeg${id}`);
  fadeGrad.setAttribute('y1', kb + 1.9 * w);
  fadeGrad.setAttribute('y2', kb + 3.1 * w);

  // Finger widths at the knuckle and at the tip.
  const WB = [1.06, 0.9, 0.94, 0.88, 0.77].map((k) => k * w);
  const WT = [0.9, 0.76, 0.8, 0.74, 0.65].map((k) => k * w);

  const fingers = tips.map((t, i) => {
    const b = i === 0 ? thumbRoot : knuckle(i);
    return { f: i + 1, b, t, wb: WB[i], wt: WT[i], ...axes(b, t, dir) };
  });

  /** Points up one side of a finger to the tip; `low` adds a point near the base. */
  const sideUp = (F, sign, low) => {
    const n = P(F.n.x * sign, F.n.y * sign);
    const wm = (F.wb + F.wt) / 2;
    const pts = [];
    if (low) pts.push(add(add(F.b, F.u, F.len * 0.3), n, F.wb * 0.5));
    pts.push(add(add(F.b, F.u, F.len * 0.62), n, wm * 0.47)); // middle joint: a little slimmer
    pts.push(add(add(F.b, F.u, F.len * 0.8), n, wm * 0.5)); // pad of the last segment
    pts.push(add(F.t, n, F.wt * 0.5));
    return pts;
  };
  const cap = (F) => [add(add(F.t, F.u, F.wt * 0.36), F.n, F.wt * 0.34), add(F.t, F.u, F.wt * 0.52), add(add(F.t, F.u, F.wt * 0.36), F.n, -F.wt * 0.34)];

  const outline = [];
  const T = fingers[0], I = fingers[1], L5 = fingers[4];
  // Thumb side of the wrist, the ball of the thumb, then up the outside of the thumb.
  outline.push(P(knuckle(1).x - dir * 0.5 * w, kb + 3.8 * w));
  outline.push(add(thumbRoot, P(-dir, 0), 0.62 * w));
  outline.push(add(add(T.b, T.u, T.len * 0.3), T.n, T.wb * 0.62));
  outline.push(...sideUp(T, 1, false));
  outline.push(...cap(T));
  outline.push(...sideUp(T, -1, false).reverse());
  // The web between thumb and index finger.
  outline.push(add(add(T.b, T.u, T.len * 0.52), T.n, -T.wt * 0.5));
  outline.push(add(add(I.b, I.u, I.len * 0.12), I.n, I.wb * 0.62));
  // Index to little finger: up the thumb side, round the tip, down the other side, then the web.
  for (let i = 1; i <= 4; i++) {
    const F = fingers[i];
    outline.push(...sideUp(F, 1, true));
    outline.push(...cap(F));
    outline.push(...sideUp(F, -1, true).reverse());
    if (i < 4) {
      const N = fingers[i + 1];
      const a = add(add(F.b, F.u, F.len * 0.3), F.n, -F.wb * 0.5);
      const b = add(add(N.b, N.u, N.len * 0.3), N.n, N.wb * 0.5);
      outline.push(add(mid(a, b), mid(F.u, N.u), -0.13 * F.len));
    }
  }
  // The little-finger side of the hand, down to the wrist.
  outline.push(P(L5.b.x + dir * (L5.wb * 0.5 + 0.1 * w), L5.b.y + 0.45 * w));
  outline.push(P(L5.b.x + dir * 0.55 * w, L5.b.y + 1.7 * w));
  outline.push(P(L5.b.x + dir * 0.2 * w, kb + 3.7 * w));
  const d = smoothClosed(outline);

  // A soft glow under the fingertip to use.
  const act = fingers.find((F) => F.f === on);
  if (act) el('circle', { cx: f1(act.t.x), cy: f1(act.t.y), r: f1(act.wt * 1.05), class: 'hand-glow' }, svg);

  const shape = el('g', { class: 'hand-shape', mask: `url(#fade${id})` }, svg);
  el('path', { d, fill: `url(#skin${id})`, filter: `url(#shadow${id})` }, shape);

  const detail = el('g', { class: 'hand-detail' }, shape);
  // Tendons on the back of the hand, very faint.
  for (let i = 1; i <= 4; i++) {
    const k = knuckle(i);
    const wr = P(cx - dir * 0.2 * w + (k.x - cx) * 0.35, kb + 3.4 * w);
    el('path', { d: `M${f1(k.x)},${f1(k.y + 0.35 * w)} Q${f1((k.x + wr.x) / 2)},${f1(k.y + 1.6 * w)} ${f1(wr.x)},${f1(wr.y)}`, class: 'hand-tendon' }, detail);
  }
  for (const F of fingers) {
    // Light along the top of each finger, and a faint line where it meets its neighbour.
    const a = add(F.b, F.u, F.len * (F.f === 1 ? 0.35 : 0.22)), z = add(F.t, F.u, -F.wt * 0.45);
    el('line', { x1: f1(a.x), y1: f1(a.y), x2: f1(z.x), y2: f1(z.y), 'stroke-width': f1(F.wb * 0.26), class: 'hand-sheen' }, detail);
    if (F.f > 1 && F.f < 5) {
      const e1 = add(add(F.b, F.u, F.len * 0.34), F.n, -F.wb * 0.44), e2 = add(add(F.b, F.u, F.len * 0.82), F.n, -F.wt * 0.46);
      el('line', { x1: f1(e1.x), y1: f1(e1.y), x2: f1(e2.x), y2: f1(e2.y), class: 'hand-edge' }, detail);
    }
    // Knuckle and the finger joints.
    if (F.f > 1) el('ellipse', { cx: f1(F.b.x), cy: f1(F.b.y + 0.12 * w), rx: f1(F.wb * 0.3), ry: f1(F.wb * 0.2), class: 'hand-knuckle' }, detail);
    for (const j of F.f === 1 ? [0.55] : [0.47, 0.72]) {
      const p = add(F.b, F.u, F.len * j);
      for (const dy of [-0.05, 0.05]) {
        const q = add(p, F.u, F.wt * dy);
        const l = add(q, F.n, F.wt * 0.18), r = add(q, F.n, -F.wt * 0.18), c = add(q, F.u, F.wt * 0.07);
        el('path', { d: `M${f1(l.x)},${f1(l.y)} Q${f1(c.x)},${f1(c.y)} ${f1(r.x)},${f1(r.y)}`, class: 'hand-crease' }, detail);
      }
    }
    // Nail.
    const nc = add(F.t, F.u, F.wt * 0.1);
    const ang = (Math.atan2(F.u.y, F.u.x) * 180) / Math.PI + 90;
    el('rect', { x: f1(nc.x - F.wt * 0.29), y: f1(nc.y - F.wt * 0.34), width: f1(F.wt * 0.58), height: f1(F.wt * 0.66), rx: f1(F.wt * 0.27), transform: `rotate(${f1(ang)} ${f1(nc.x)} ${f1(nc.y)})`, fill: `url(#nail${id})`, class: 'hand-nail' }, detail);
  }
  el('path', { d, class: 'hand-line' }, shape);

  // Finger numbers just beyond the fingertips.
  if (labels) {
    const marks = el('g', {}, svg);
    const r = clamp(w * 0.3, 8, 13);
    for (const F of fingers) {
      const c = add(F.t, F.u, F.wt * 0.52 + r + 3);
      el('circle', { cx: f1(c.x), cy: f1(c.y), r, class: `hand-badge${F.f === on ? ' on' : ''}` }, marks);
      const tx = el('text', { x: f1(c.x), y: f1(c.y), 'font-size': f1(r * 1.2), class: `hand-num${F.f === on ? ' on' : ''}`, 'text-anchor': 'middle', 'dominant-baseline': 'central' }, marks);
      tx.textContent = String(F.f);
    }
  }
  return kb + 3.1 * w;
}

/** Points where the fingers press a key: further up on a black key, the thumb a bit nearer the player. */
export function tipFor(rect, black, finger, keyHeight) {
  return { x: rect.x + rect.width / 2, y: black ? keyHeight * 0.42 : keyHeight * (finger === 1 ? 0.8 : 0.66) };
}

/** A stand-alone hand on a short row of keys (finger trainer). */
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
  const height = drawHand(svg, { hand, tips, w: w * 0.92, on }) + 20;
  svg.setAttribute('viewBox', `0 0 ${W} ${height}`);
  const label = el('text', { x: W / 2, y: height - 6, 'text-anchor': 'middle', class: 'hand-label' }, svg);
  label.textContent = hand === 'L' ? 'linkerhand' : 'rechterhand';
}
