// The two trainers: reading single notes, and knowing your finger numbers.
import { pitchOf, spell, spelledName, dutchName } from './music.js';
import { whitePitch } from './fingering.js';
import { drawSingleNote, el } from './staff.js';
import { chime } from './audio.js';

const ROUND = 20;
const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
const pick = (list) => list[Math.floor(Math.random() * list.length)];

/** Weighted choice: notes you miss or find slowly come back more often. */
function weightedPick(items, weight, avoid) {
  const pool = items.length > 1 ? items.filter((x) => x !== avoid) : items;
  const ws = pool.map(weight);
  let r = Math.random() * ws.reduce((a, b) => a + b, 0);
  for (let i = 0; i < pool.length; i++) { r -= ws[i]; if (r <= 0) return pool[i]; }
  return pool[pool.length - 1];
}

function timerBar(bar, seconds) {
  bar.style.transition = 'none';
  bar.style.width = '0%';
  void bar.offsetWidth;
  bar.style.transition = `width ${seconds}s linear`;
  bar.style.width = '100%';
}

function levelButtons(box, levels, passed, onPick) {
  box.replaceChildren();
  for (const lv of levels) {
    const b = document.createElement('button');
    b.className = passed(lv) ? 'passed' : '';
    b.innerHTML = '<b></b><small></small>';
    b.querySelector('b').textContent = `${lv.n}. ${lv.title}`;
    b.querySelector('small').textContent = lv.sub;
    b.onclick = () => onPick(lv);
    box.appendChild(b);
  }
}

// =====================================================================
// Note reading
// =====================================================================
const NOT_USED = new Set(['2:1', '6:1', '0:-1', '3:-1']); // E#, B#, Cb, Fb (letter:alter)
const withAlters = (clef, steps) => steps.flatMap((s) => [-1, 0, 1]
  .filter((a) => !NOT_USED.has(`${((s % 7) + 7) % 7}:${a}`))
  .map((alter) => ({ clef, step: s, alter })));
const plain = (clef, steps) => steps.map((step) => ({ clef, step, alter: 0 }));

export const READ_LEVELS = [
  { n: 1, title: 'Middelste C tot G', sub: 'G-sleutel, 5 noten', notes: plain('R', range(0, 4)),
    tip: 'De middelste C staat op een eigen lijntje onder de balk. Daarna gaat het om de beurt: vakje, lijn, vakje.' },
  { n: 2, title: 'C tot C', sub: 'G-sleutel, een octaaf', notes: plain('R', range(0, 7)),
    tip: 'De G-sleutel krult om de tweede lijn van onderen: daar staat de G.' },
  { n: 3, title: 'Lijnen en vakjes', sub: 'G-sleutel, de hele balk', notes: plain('R', range(2, 11)),
    tip: 'Op de lijnen (van onder naar boven): E G B D F. In de vakjes: F A C E.' },
  { n: 4, title: 'Bassleutel: C tot G', sub: 'F-sleutel, 5 noten', notes: plain('L', range(-7, -3)),
    tip: 'De twee puntjes van de F-sleutel staan om de lijn van de F. De C staat in het tweede vakje van onderen.' },
  { n: 5, title: 'Bassleutel: G tot C', sub: 'F-sleutel, de hele balk', notes: plain('L', range(-10, 0)),
    tip: 'De onderste lijn is de G. De middelste C staat op een lijntje boven de balk.' },
  { n: 6, title: 'Beide sleutels', sub: 'G- en F-sleutel door elkaar', notes: [...plain('R', range(-2, 12)), ...plain('L', range(-12, 2))],
    tip: 'Kijk eerst naar de sleutel! Dezelfde plek op de balk is in de bassleutel een andere noot.' },
  { n: 7, title: 'Kruisen en mollen', sub: 'Met ♯ en ♭', notes: [...withAlters('R', range(0, 9)), ...withAlters('L', range(-9, 0))],
    tip: 'Een kruis (♯) is de toets rechts ernaast, een mol (♭) de toets links ernaast. Meestal is dat een zwarte toets.' },
];

const noteKey = (n) => `${n.clef}:${n.step}:${n.alter}`;

export function readingTrainer(ctx) {
  const { $, keyboard, setLights, lightsOff, settings, store } = ctx;
  let S = null; // session
  let timer = 0;

  function enter() {
    $('readPlay').hidden = true;
    levelButtons($('readLevels'), READ_LEVELS, (lv) => (store.readingStats().levels[lv.n] ?? 0) >= 0.9, start);
    keyboard.build(48, 84);
    ctx.setNoteHandler(onNote);
    return () => { clearTimeout(timer); S = null; };
  }

  function stats(n) { return store.readingStats().notes[noteKey(n)] ?? []; }
  function weight(n) {
    const s = stats(n);
    if (!s.length) return 2;
    const misses = s.filter((x) => !x.ok).length;
    const slow = s.filter((x) => x.ms > 3000).length;
    return 1 + misses * 2 + slow;
  }

  function start(level) {
    const pitches = level.notes.map((n) => pitchOf(n.step, n.alter));
    keyboard.build(Math.min(...pitches) - 2, Math.max(...pitches) + 2);
    S = { level, i: 0, results: [], prev: null };
    $('readPlay').hidden = false;
    $('readResult').hidden = true;
    $('readTitle').textContent = `${level.n}. ${level.title}`;
    $('readTip').textContent = level.tip;
    next();
    $('readPlay').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function next() {
    clearTimeout(timer);
    lightsOff();
    if (S.i >= ROUND) { finish(); return; }
    const n = weightedPick(S.level.notes, weight, S.prev);
    S.prev = n;
    S.cur = { note: n, pitch: pitchOf(n.step, n.alter), t0: performance.now(), wrong: 0, hinted: false };
    $('readCount').textContent = `${S.i + 1} van ${ROUND}`;
    drawSingleNote($('readStaff'), { step: n.step, alter: n.alter, clef: n.clef });
    msg('Welke noot is dit? Speel hem.');
    timerBar($('readTimer').firstElementChild, settings.hintDelay);
    if (settings.lights !== 'off') timer = setTimeout(hint, settings.hintDelay * 1000);
  }

  function hint() {
    if (!S?.cur) return;
    S.cur.hinted = true;
    setLights(new Map([[S.cur.pitch, S.cur.note.clef]]), new Map([[S.cur.pitch, { cls: 'target' }]]));
    const n = S.cur.note;
    if (S.cur.wrong) {
      drawSingleNote($('readStaff'), { step: n.step, alter: n.alter, clef: n.clef, label: spelledName(n.step, n.alter) });
      msg(`Dit is de ${spelledName(n.step, n.alter)}. Het lampje laat zien waar hij zit.`);
    } else msg('Kijk naar het lampje.');
  }

  function msg(t, kind = '') { $('readMsg').textContent = t; $('readMsg').className = `message ${kind}`; }

  function onNote(pitch) {
    if (!S?.cur) return;
    const c = S.cur, n = c.note;
    if (pitch === c.pitch) {
      const ms = performance.now() - c.t0;
      const ok = !c.wrong && !c.hinted;
      store.recordReading(noteKey(n), ok, ms);
      S.results.push({ note: n, ok, ms });
      clearTimeout(timer);
      chime(true);
      drawSingleNote($('readStaff'), { step: n.step, alter: n.alter, clef: n.clef, color: 'good', label: spelledName(n.step, n.alter) });
      msg(ok ? (ms < 1500 ? `Snel! Dat is de ${spelledName(n.step, n.alter)}.` : `Goed! Dat is de ${spelledName(n.step, n.alter)}.`) : `Ja, de ${spelledName(n.step, n.alter)}.`, 'good');
      S.cur = null;
      S.i++;
      setTimeout(() => { if (S) next(); }, 750);
      return;
    }
    c.wrong++;
    chime(false);
    const sp = spell(pitch, n.alter < 0 ? -1 : 0);
    drawSingleNote($('readStaff'), { step: n.step, alter: n.alter, clef: n.clef, ghost: sp });
    const higher = pitch < c.pitch;
    const octaveOff = pitch % 12 === c.pitch % 12;
    msg(octaveOff
      ? `Goede naam, maar verkeerde plek: zoek een octaaf ${higher ? 'hoger' : 'lager'}.`
      : `Dat was een ${dutchName(pitch, n.alter < 0)} (de rode noot). Zoek ${higher ? 'hoger' : 'lager'}.`, 'wrong');
    if (settings.lights === 'mistake') hint();
  }

  function finish() {
    lightsOff();
    const r = S.results;
    const self = r.filter((x) => x.ok).length;
    const avg = r.reduce((a, b) => a + b.ms, 0) / r.length / 1000;
    const acc = self / r.length;
    const passed = acc >= 0.9 && avg < 3;
    if (passed) store.recordReadingLevel(S.level.n, acc);
    const box = $('readResult');
    box.hidden = false;
    box.innerHTML = '<h3></h3><p class="a"></p><p class="b"></p><div class="mastery"></div><div class="row"></div>';
    box.querySelector('h3').textContent = passed ? 'Niveau gehaald!' : acc >= 0.7 ? 'Goed bezig!' : 'Oefenen maakt het makkelijker';
    box.querySelector('.a').textContent = `Zelf gevonden: ${self} van ${r.length}. Gemiddeld ${avg.toFixed(1)} seconden per noot.`;
    box.querySelector('.b').textContent = passed ? 'Je leest deze noten goed en snel.' : 'Haal 18 van de 20 zelf, met gemiddeld minder dan 3 seconden, om dit niveau te halen. Hieronder zie je welke noten nog lastig zijn.';
    const m = box.querySelector('.mastery');
    const seen = new Map();
    for (const n of S.level.notes) seen.set(noteKey(n), n);
    for (const n of seen.values()) {
      const s = store.readingStats().notes[noteKey(n)] ?? [];
      if (!s.length) continue;
      const good = s.filter((x) => x.ok && x.ms < 3000).length / s.length;
      const span = document.createElement('span');
      span.className = good >= 0.8 ? 'good' : good < 0.5 ? 'weak' : '';
      span.textContent = `${spelledName(n.step, n.alter)}${n.clef === 'L' ? ' (bas)' : ''} ${Math.floor(n.step / 7) + 4}`;
      span.title = `${Math.round(good * 100)}% goed en snel`;
      m.appendChild(span);
    }
    const row = box.querySelector('.row');
    const again = document.createElement('button');
    again.textContent = 'Nog een ronde';
    again.onclick = () => start(S.level);
    row.appendChild(again);
    const nextLv = READ_LEVELS.find((l) => l.n === S.level.n + 1);
    if (nextLv) {
      const b = document.createElement('button');
      b.className = passed ? '' : 'ghost';
      b.textContent = `Niveau ${nextLv.n}: ${nextLv.title}`;
      b.onclick = () => start(nextLv);
      row.appendChild(b);
    }
    $('readMsg').textContent = '';
    levelButtons($('readLevels'), READ_LEVELS, (lv) => (store.readingStats().levels[lv.n] ?? 0) >= 0.9, start);
  }

  return { enter };
}

// =====================================================================
// Finger numbers
// =====================================================================
/** The keys under fingers 1..5 of one hand. RH: thumb on `thumb`, going up. LH: thumb on `thumb`, going down. */
function handKeys(hand, thumbStep) {
  return [1, 2, 3, 4, 5].map((f) => ({ hand, finger: f, pitch: whitePitch(thumbStep + (f - 1) * (hand === 'L' ? -1 : 1)) }));
}
export const FINGER_LEVELS = [
  { n: 1, title: 'Rechterhand op C', sub: 'Duim op de middelste C', keys: handKeys('R', 0) },
  { n: 2, title: 'Linkerhand op C', sub: 'Pink op de C, duim op de G', keys: handKeys('L', -3) },
  { n: 3, title: 'Rechterhand op G', sub: 'Duim op de G', keys: handKeys('R', 4) },
  { n: 4, title: 'Linkerhand op G', sub: 'Pink op de G, duim op de D', keys: handKeys('L', -6) },
  { n: 5, title: 'Twee handen', sub: 'Beide handen op C', keys: [...handKeys('R', 0), ...handKeys('L', -3)] },
];
const FINGER_NAMES = ['', 'duim', 'wijsvinger', 'middelvinger', 'ringvinger', 'pink'];

/** Draws a hand seen from above, with numbered fingers; `on` is the finger to highlight. */
function drawHand(svg, hand, on) {
  svg.replaceChildren();
  const X = [66, 92, 120, 148, 175], TOP = [98, 30, 18, 30, 54], W = [32, 29, 29, 29, 26];
  const mx = (x) => (hand === 'L' ? 220 - x : x);
  const palmX = hand === 'L' ? 220 - 70 - 120 : 70;
  el('rect', { class: 'finger-shape', x: palmX, y: 110, width: 120, height: 92, rx: 34 }, svg);
  X.forEach((x, i) => {
    const f = i + 1;
    const cx = mx(x);
    const g = el('g', {}, svg);
    if (f === 1) g.setAttribute('transform', `rotate(${hand === 'L' ? 30 : -30} ${cx} 170)`);
    el('rect', { class: `finger-shape${f === on ? ' on' : ''}`, x: cx - W[i] / 2, y: TOP[i], width: W[i], height: (f === 1 ? 176 : 150) - TOP[i], rx: W[i] / 2 }, g);
    const t = el('text', { x: cx, y: TOP[i] + 26, 'text-anchor': 'middle', class: f === on ? 'on' : '' }, g);
    t.textContent = String(f);
  });
  const label = el('text', { x: 110, y: 216, 'text-anchor': 'middle', 'font-size': 14 }, svg);
  label.textContent = hand === 'L' ? 'linkerhand' : 'rechterhand';
}

export function fingerTrainer(ctx) {
  const { $, keyboard, setLights, lightsOff, settings, store } = ctx;
  let S = null;
  let timer = 0;

  function enter() {
    $('fingerPlay').hidden = true;
    levelButtons($('fingerLevels'), FINGER_LEVELS, (lv) => (store.readingStats().fingers?.[lv.n] ?? 0) >= 0.9, start);
    keyboard.build(48, 84);
    ctx.setNoteHandler(onNote);
    return () => { clearTimeout(timer); S = null; };
  }

  function msg(t, kind = '') { $('fingerMsg').textContent = t; $('fingerMsg').className = `message ${kind}`; }

  function showPosition() {
    setLights(new Map(S.level.keys.map((k) => [k.pitch, k.hand])), new Map(S.level.keys.map((k) => [k.pitch, { cls: 'hint', label: k.finger }])));
  }

  function start(level) {
    const ps = level.keys.map((k) => k.pitch);
    keyboard.build(Math.min(...ps) - 3, Math.max(...ps) + 3);
    S = { level, i: 0, results: [], prev: null, placing: true };
    $('fingerPlay').hidden = false;
    $('fingerResult').hidden = true;
    $('fingerTitle').textContent = `${level.n}. ${level.title}`;
    $('fingerCount').textContent = '';
    $('fingerBig').textContent = '';
    const thumbs = level.keys.filter((k) => k.finger === 1);
    drawHand($('hand'), thumbs[0].hand, 1);
    showPosition();
    msg(`Leg je ${thumbs.length > 1 ? 'handen' : thumbs[0].hand === 'L' ? 'linkerhand' : 'rechterhand'} op de lampjes: de duim op de ${thumbs.map((k) => dutchName(k.pitch)).join(' en de ')}. Speel dan met je duim om te beginnen.`);
    $('fingerPlay').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function next() {
    clearTimeout(timer);
    lightsOff();
    if (S.i >= ROUND) { finish(); return; }
    const k = weightedPick(S.level.keys, () => 1, S.prev);
    S.prev = k;
    S.cur = { key: k, t0: performance.now(), wrong: 0, hinted: false };
    $('fingerCount').textContent = `${S.i + 1} van ${ROUND}`;
    $('fingerBig').textContent = String(k.finger);
    drawHand($('hand'), k.hand, k.finger);
    const two = S.level.keys.some((x) => x.hand !== k.hand);
    msg(`Vinger ${k.finger}: je ${FINGER_NAMES[k.finger]}${two ? (k.hand === 'L' ? ', linkerhand' : ', rechterhand') : ''}.`);
    timerBar($('fingerTimer').firstElementChild, settings.hintDelay);
    if (settings.lights !== 'off') timer = setTimeout(hint, settings.hintDelay * 1000);
  }

  function hint() {
    if (!S?.cur) return;
    S.cur.hinted = true;
    const k = S.cur.key;
    setLights(new Map([[k.pitch, k.hand]]), new Map([[k.pitch, { cls: 'target', label: k.finger }]]));
    msg(`Vinger ${k.finger} ligt op de ${dutchName(k.pitch)}: kijk naar het lampje.`);
  }

  function onNote(pitch) {
    if (!S) return;
    if (S.placing) {
      if (S.level.keys.some((k) => k.finger === 1 && k.pitch === pitch)) { S.placing = false; chime(true); setTimeout(() => { if (S) next(); }, 500); }
      else msg('Speel met je duim, op de toets met de 1.', 'wrong');
      return;
    }
    const c = S.cur;
    if (!c) return;
    if (pitch === c.key.pitch) {
      const ms = performance.now() - c.t0;
      const ok = !c.wrong && !c.hinted;
      S.results.push({ ok, ms });
      clearTimeout(timer);
      chime(true);
      msg(ok && ms < 1200 ? 'Snel!' : 'Goed!', 'good');
      S.cur = null;
      S.i++;
      setTimeout(() => { if (S) next(); }, 450);
      return;
    }
    c.wrong++;
    chime(false);
    const other = S.level.keys.find((k) => k.pitch === pitch);
    if (other) {
      msg(`Dat was vinger ${other.finger}${other.hand !== c.key.hand ? ` van je ${other.hand === 'L' ? 'linker' : 'rechter'}hand` : ''}. Zoek vinger ${c.key.finger}.`, 'wrong');
    } else {
      msg('Die toets hoort niet bij je hand. Leg je hand terug op de lampjes.', 'wrong');
      showPosition();
      setTimeout(() => { if (S?.cur === c && !c.hinted) lightsOff(); }, 1500);
    }
  }

  function finish() {
    lightsOff();
    const r = S.results;
    const self = r.filter((x) => x.ok).length;
    const avg = r.reduce((a, b) => a + b.ms, 0) / r.length / 1000;
    const acc = self / r.length;
    const passed = acc >= 0.9 && avg < 2;
    if (passed) store.recordFingerLevel(S.level.n, acc);
    $('fingerBig').textContent = '';
    const box = $('fingerResult');
    box.hidden = false;
    box.innerHTML = '<h3></h3><p></p><p class="quiet"></p><div class="row"></div>';
    box.querySelector('h3').textContent = passed ? 'Niveau gehaald!' : 'Goed geoefend!';
    box.querySelector('p').textContent = `Zelf gevonden: ${self} van ${r.length}. Gemiddeld ${avg.toFixed(1)} seconden.`;
    box.querySelector('.quiet').textContent = passed ? 'Je vingers weten de weg.' : 'Haal 18 van de 20 zelf, met gemiddeld minder dan 2 seconden, om dit niveau te halen. Probeer niet naar je hand te kijken!';
    const row = box.querySelector('.row');
    const again = document.createElement('button');
    again.textContent = 'Nog een ronde';
    again.onclick = () => start(S.level);
    row.appendChild(again);
    const nextLv = FINGER_LEVELS.find((l) => l.n === S.level.n + 1);
    if (nextLv) {
      const b = document.createElement('button');
      b.className = passed ? '' : 'ghost';
      b.textContent = `Niveau ${nextLv.n}: ${nextLv.title}`;
      b.onclick = () => start(nextLv);
      row.appendChild(b);
    }
    msg('');
    levelButtons($('fingerLevels'), FINGER_LEVELS, (lv) => (store.readingStats().fingers?.[lv.n] ?? 0) >= 0.9, start);
  }

  return { enter };
}
