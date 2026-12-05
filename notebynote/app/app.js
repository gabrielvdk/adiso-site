// Note by Note (web version of Mijn Eerste Piano): songs, practice modes, MusicXML import and the trainers.
import { WaitMode, TempoMode, steps, barRange, songLength, dutchName, dutchNameWithOctave, isBlack, noteName, spell, measureBeats } from './music.js';
import { Midi, RIGHT_NAV, LEFT_NAV } from './midi.js';
import { StaffView } from './staff.js';
import { builtinSongs, LEVELS } from './songs.js';
import { startPosition as handStartPosition } from './fingering.js';
import { musicXmlText, partsOf, importMusicXml } from './musicxml.js';
import * as store from './store.js';
import { tone, click, audioTimeOf } from './audio.js';
import { readingTrainer, fingerTrainer } from './trainers.js';

const $ = (id) => document.getElementById(id);
const midi = new Midi();
const settings = store.settings;

// =====================================================================
// Sound, lights and the on-screen keyboard (shared by every screen)
// =====================================================================
const soundViaKeyboard = () => settings.sound !== 'tablet' && midi.canSend;

/** Plays a note for the listener: on the keyboard's own speaker when connected, else on the tablet. */
function playNote(pitch, seconds = 0.45, atPerfMs = null) {
  if (soundViaKeyboard()) midi.playNote(pitch, seconds * 1000, 0, atPerfMs ? Math.max(0, atPerfMs - performance.now()) : 0);
  else tone(pitch, seconds, atPerfMs ? audioTimeOf(atPerfMs) : null);
}

const keyboard = {
  low: 48, high: 84,
  marks: new Map(),
  build(low, high) {
    // Start on a C or F and end on a B or E, so the edges look like a real keyboard.
    while (low % 12 !== 0 && low % 12 !== 5) low--;
    while (high % 12 !== 11 && high % 12 !== 4) high++;
    if (low === this.low && high === this.high && $('keys').childElementCount) return;
    this.low = low; this.high = high;
    const box = $('keys');
    box.replaceChildren();
    const whites = [];
    for (let p = low; p <= high; p++) if (!isBlack(p)) whites.push(p);
    const w = 100 / whites.length;
    for (let p = low; p <= high; p++) {
      const k = document.createElement('div');
      k.className = `key ${isBlack(p) ? 'black' : 'white'}`;
      k.dataset.pitch = p;
      k.style.left = `${isBlack(p) ? (whites.indexOf(p - 1) + 1) * w - w * 0.3 : whites.indexOf(p) * w}%`;
      k.style.width = `${isBlack(p) ? w * 0.6 : w}%`;
      k.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        playNote(p);
        flash(p);
        handleNote(p, performance.now());
      });
      box.appendChild(k);
    }
    this.paint();
  },
  /** marks: Map pitch -> { cls: 'hint'|'target'|'wrongkey', label } */
  set(marks) { this.marks = marks; this.paint(); },
  paint() {
    for (const k of $('keys').children) {
      const p = Number(k.dataset.pitch);
      const m = this.marks.get(p);
      k.classList.toggle('hint', m?.cls === 'hint');
      k.classList.toggle('target', m?.cls === 'target');
      k.classList.toggle('wrongkey', m?.cls === 'wrongkey');
      const label = m?.label ?? '';
      const c = p % 12 === 0 ? dutchNameWithOctave(p) : '';
      k.innerHTML = `${label !== '' ? `<span class="f">${label}</span>` : ''}${c ? `<span class="c">${c}</span>` : ''}`;
    }
  },
};
function flash(p) {
  const k = document.querySelector(`.key[data-pitch="${p}"]`);
  k?.classList.add('down');
  setTimeout(() => k?.classList.remove('down'), 180);
}

/**
 * Lights keys on the Casio and on screen. `wanted` is Map pitch -> 'R' | 'L'.
 * `screen` (optional) overrides what the on-screen keys show.
 */
function setLights(wanted, screen = null) {
  const channels = new Map();
  for (const [p, hand] of wanted) channels.set(p, hand === 'L' ? LEFT_NAV : RIGHT_NAV);
  midi.setLights(channels);
  keyboard.set(screen ?? new Map([...wanted.keys()].map((p) => [p, { cls: 'hint' }])));
}
const lightsOff = () => setLights(new Map());

// Every key press, from the keyboard or the screen, goes to the active screen.
let noteHandler = null;
function handleNote(pitch, timeMs) { noteHandler?.(pitch, timeMs); }

// =====================================================================
// Routing between screens
// =====================================================================
let leaveView = null;
function show(view) {
  for (const v of document.querySelectorAll('.view')) v.hidden = v.id !== `view-${view}`;
  for (const a of document.querySelectorAll('[data-nav]')) a.classList.toggle('active', a.dataset.nav === view || (view === 'song' && a.dataset.nav === 'home'));
}
function route() {
  leaveView?.();
  leaveView = null;
  noteHandler = null;
  lightsOff();
  const hash = location.hash.replace(/^#\/?/, '');
  const [name, arg] = hash.split('/');
  if (name === 'liedje' && arg) openSong(decodeURIComponent(arg));
  else if (name === 'lezen') { show('lezen'); leaveView = reading.enter(); }
  else if (name === 'vingers') { show('vingers'); leaveView = fingers.enter(); }
  else if (name === 'instellingen') { show('instellingen'); keyboard.build(48, 84); noteHandler = (p) => log(`Toets ${dutchNameWithOctave(p)}`); }
  else { show('home'); renderHome(); keyboard.build(48, 84); }
  window.scrollTo(0, 0);
}
window.addEventListener('hashchange', route);

// =====================================================================
// Home: songs by level, imported songs
// =====================================================================
const allSongs = () => [...builtinSongs(), ...store.importedSongs()];
const findSong = (id) => allSongs().find((s) => s.id === id);

function songCard(song, number, isNext) {
  const b = document.createElement('button');
  b.className = `songcard${isNext ? ' next' : ''}`;
  const stars = store.bestStars(song.id);
  const plan = planFor(song);
  const done = plan.filter((s) => store.songProgress(song.id).plan[s.id]).length;
  b.innerHTML = `<span class="num">${number}</span><span class="t"></span><span class="c"></span>
    <span class="st">${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}</span>
    <div class="bar" title="Oefenplan: ${done} van ${plan.length} stappen"><div style="width:${(done / plan.length) * 100}%"></div></div>`;
  b.querySelector('.t').textContent = song.title;
  b.querySelector('.c').textContent = song.composer;
  b.onclick = () => { location.hash = `#/liedje/${encodeURIComponent(song.id)}`; };
  return b;
}

function nextSong() {
  return builtinSongs().find((s) => store.bestStars(s.id) < 2) ?? builtinSongs()[0];
}

function renderHome() {
  const next = nextSong();
  $('continue').textContent = `Verder met: ${next.title}`;
  $('continue').onclick = () => { location.hash = `#/liedje/${encodeURIComponent(next.id)}`; };
  const box = $('levels');
  box.replaceChildren();
  let number = 1;
  for (const level of LEVELS) {
    const card = document.createElement('div');
    card.className = 'card level';
    card.innerHTML = `<h2>Niveau ${level.n}<span></span></h2><p class="quiet"></p><div class="songs"></div>`;
    card.querySelector('h2 span').textContent = level.title;
    card.querySelector('p').textContent = level.text;
    for (const s of builtinSongs().filter((x) => x.level === level.n)) card.querySelector('.songs').appendChild(songCard(s, number++, s === next));
    box.appendChild(card);
  }
  const imp = $('imported');
  imp.replaceChildren();
  for (const s of store.importedSongs()) {
    const c = songCard(s, 'MusicXML', false);
    const del = document.createElement('button');
    del.className = 'del';
    del.textContent = 'Wis';
    del.title = 'Verwijder dit liedje van deze tablet';
    del.onclick = (e) => {
      e.stopPropagation();
      if (confirm(`"${s.title}" verwijderen van deze tablet?`)) { store.deleteImported(s.id); renderHome(); }
    };
    c.appendChild(del);
    imp.appendChild(c);
  }
  if (!store.importedSongs().length) imp.innerHTML = '<p class="quiet">Nog geen eigen liedjes.</p>';
}

// ---------- MusicXML import ----------
$('importFile').onchange = async (e) => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  const err = $('importError');
  err.hidden = true;
  try {
    const xml = await musicXmlText(await file.arrayBuffer());
    const parts = partsOf(xml).filter((p) => p.notes > 0);
    let part = parts[0]?.index ?? 0;
    if (parts.length > 1) {
      const sel = $('partSelect');
      sel.replaceChildren(...parts.map((p) => new Option(`${p.name} (${p.staves > 1 ? 'twee handen' : 'één notenbalk'}, ${p.notes} noten)`, p.index)));
      const dlg = $('partDialog');
      dlg.showModal();
      const answer = await new Promise((res) => dlg.addEventListener('close', () => res(dlg.returnValue), { once: true }));
      if (answer !== 'ok') return;
      part = Number(sel.value);
    }
    const song = importMusicXml(xml, { part, fileName: file.name });
    if (!store.saveImported(song)) throw new Error('De opslag van de browser is vol. Verwijder eerst een ander liedje.');
    location.hash = `#/liedje/${encodeURIComponent(song.id)}`;
  } catch (ex) {
    err.textContent = `Dit bestand lukt niet: ${ex.message}`;
    err.hidden = false;
  }
};

// =====================================================================
// Practising a song
// =====================================================================
const PLAN_STEPS = {
  listen: { label: 'Luister', mode: 'listen' },
  position: { label: 'Hand op zijn plek', mode: 'position' },
  R: { label: 'Rechterhand, stap voor stap', mode: 'wait', hands: 'R' },
  L: { label: 'Linkerhand, stap voor stap', mode: 'wait', hands: 'L' },
  RL: { label: 'Samen, stap voor stap', mode: 'wait', hands: 'RL' },
  slow: { label: 'Op tempo, langzaam', mode: 'tempo', speed: 75 },
  full: { label: 'Op tempo, echt tempo', mode: 'tempo', speed: 100 },
};
const handsIn = (song) => [...new Set(song.notes.map((n) => n.hand ?? 'R'))].sort().reverse().join('');
function planFor(song) {
  const h = handsIn(song);
  const ids = ['listen', 'position', ...(h === 'RL' ? ['R', 'L', 'RL'] : [h]), 'slow', 'full'];
  return ids.map((id) => ({ id, ...PLAN_STEPS[id], hands: PLAN_STEPS[id].hands ?? h }));
}

const P = {
  song: null, staff: null, mode: 'wait', hands: 'R', speed: 100, from: 0, to: 0, planStep: null,
  running: false, wait: null, tempo: null, raf: 0, timers: [],
  lastWrong: null, mistakeOnStep: null, hintTimer: 0, stepStartedAt: 0,
};

function openSong(id) {
  const song = findSong(id);
  if (!song) { location.hash = '#/'; return; }
  show('song');
  P.song = song;
  P.staff ??= new StaffView($('staff'));
  $('songTitle').textContent = song.title;
  $('songComposer').textContent = song.composer;
  $('songTip').textContent = song.tip ?? (song.source === 'musicxml' ? 'Eigen liedje. De vingernummers heeft de app zelf bedacht: je juf of meester weet misschien een betere vingerzetting.' : '');
  const h = handsIn(song);
  for (const b of $('handSeg').children) b.hidden = !(h === 'RL' || b.dataset.hands === h);
  $('handSeg').hidden = h !== 'RL';
  const lo = Math.min(...song.notes.map((n) => n.pitch)), hi = Math.max(...song.notes.map((n) => n.pitch));
  keyboard.build(Math.min(lo - 2, 60 - 7), Math.max(hi + 2, 60 + 16));
  const bars = song.bars.length;
  for (const sel of [$('barFrom'), $('barTo')]) sel.replaceChildren(...song.bars.map((_, i) => new Option(String(i + 1), i)));
  $('names').checked = settings.names;
  $('fingers').checked = settings.fingers;
  P.from = 0; P.to = bars - 1;
  // Start on the first step of the plan that isn't done yet.
  const plan = planFor(song);
  const next = plan.find((s) => !store.songProgress(song.id).plan[s.id]) ?? plan.find((s) => s.id === 'full');
  applyPlanStep(next, false);
  noteHandler = onSongNote;
  leaveView = () => stopRun();
}

function renderPlan() {
  const prog = store.songProgress(P.song.id);
  const plan = planFor(P.song);
  const next = plan.find((s) => !prog.plan[s.id]);
  const ol = $('plan');
  ol.replaceChildren();
  plan.forEach((s, i) => {
    const li = document.createElement('li');
    li.className = `${prog.plan[s.id] ? 'done' : ''} ${s === next ? 'next' : ''}`;
    const b = document.createElement('button');
    const stars = prog.stars[s.id] ? ` ${'★'.repeat(prog.stars[s.id])}` : '';
    b.innerHTML = `<span class="ck">${prog.plan[s.id] ? '✓' : i + 1}</span>`;
    b.append(s.label + stars);
    b.onclick = () => applyPlanStep(s, true);
    li.appendChild(b);
    ol.appendChild(li);
  });
  const best = store.bestStars(P.song.id);
  $('songStars').textContent = '★'.repeat(best) + '☆'.repeat(3 - best);
}

function applyPlanStep(step, start) {
  P.planStep = step.id;
  P.mode = step.mode;
  P.hands = step.hands;
  if (step.speed) P.speed = step.speed;
  else if (step.mode !== 'tempo') P.speed = Math.min(P.speed, 100);
  $('speed').value = String(P.speed);
  renderPlan();
  setup();
  if (start) startRun();
}

function syncControls() {
  for (const b of $('modeSeg').children) b.classList.toggle('on', b.dataset.mode === P.mode);
  for (const b of $('handSeg').children) b.classList.toggle('on', b.dataset.hands === P.hands);
  $('barFrom').value = String(P.from);
  $('barTo').value = String(P.to);
  $('speed').disabled = P.mode === 'wait' || P.mode === 'position';
}

/** Rebuilds the staff and resets the run for the current choices (no run started). */
function setup() {
  stopRun();
  syncControls();
  P.staff.setSong(P.song, { hands: P.hands, names: $('names').checked, fingers: $('fingers').checked });
  const [a, b] = section();
  const whole = P.from === 0 && P.to === P.song.bars.length - 1;
  P.staff.section(whole ? null : a, whole ? null : b);
  P.staff.showPlayhead(false);
  P.staff.showCursor(false);
  P.wait = null; P.tempo = null;
  $('result').hidden = true;
  $('startBtn').hidden = false;
  $('stopBtn').hidden = true;
  $('progress').textContent = '';
  P.staff.paint(() => '');
  P.staff.scrollTo(a);
  const intro = {
    listen: 'Luister eerst hoe het klinkt. De lampjes laten zien welke toetsen het zijn.',
    position: 'Leg je hand op de goede plek voordat je begint.',
    wait: 'De app wacht op elke noot. Neem rustig de tijd om te lezen.',
    tempo: 'Speel mee met de metronoom. Na één maat aftellen begint het.',
  }[P.mode];
  message(intro);
  if (P.mode === 'wait' || P.mode === 'position') startRun();
}

/** [from, to) beats of the chosen bars. */
const section = () => barRange(P.song, P.from, P.to);

function message(text, kind = '') {
  const m = $('message');
  m.textContent = text;
  m.className = `message ${kind}`;
}

function stopRun() {
  P.running = false;
  cancelAnimationFrame(P.raf);
  clearTimeout(P.hintTimer);
  for (const t of P.timers) clearTimeout(t);
  P.timers = [];
  lightsOff();
  if ($('stopBtn')) { $('stopBtn').hidden = true; $('startBtn').hidden = false; }
}

function startRun() {
  stopRun();
  $('result').hidden = true;
  P.running = true;
  if (P.mode !== 'wait' && P.mode !== 'position') { $('startBtn').hidden = true; $('stopBtn').hidden = false; }
  if (P.mode === 'wait') startWait();
  else if (P.mode === 'tempo') startTempo();
  else if (P.mode === 'listen') startListen();
  else if (P.mode === 'position') startHandPosition();
}

// ---------- Step by step (wait mode) ----------
function startWait() {
  const [from, to] = section();
  P.wait = new WaitMode(P.song, { hands: P.hands, from, to });
  P.lastWrong = null;
  P.mistakeOnStep = null;
  P.staff.showCursor(true);
  if (!P.wait.steps.length) { message('In deze maten speelt deze hand niets. Kies andere maten of de andere hand.'); return; }
  onStepChanged();
}

function onStepChanged() {
  const w = P.wait;
  const cur = new Set(w.current);
  const doneBeat = w.current[0]?.beat ?? Infinity;
  const [from, to] = section();
  P.staff.paint((n) => (cur.has(n) ? 'cur' : n.beat >= from - 1e-6 && n.beat < doneBeat - 1e-6 && n.beat < to && P.hands.includes(n.hand ?? 'R') ? 'done' : ''));
  P.staff.scrollTo(w.finished ? section()[1] : w.current[0].beat);
  P.staff.wrong(P.lastWrong, w.current[0]?.beat ?? 0, P.lastWrong != null ? spell(P.lastWrong, P.song.key) : null);
  $('progress').textContent = w.finished ? '' : `Noot ${w.index + 1} van ${w.steps.length}`;
  if (w.finished) { finishWait(); return; }
  if (P.lastWrong == null) coachCurrent();
  P.stepStartedAt = performance.now();
  scheduleHint();
}

/** Tells the child what to do for the current note: finger, hand moves. */
function coachCurrent() {
  const cur = P.wait.current;
  const n = cur[0];
  const hand = (x) => ((x.hand ?? 'R') === 'L' ? 'links' : 'rechts');
  if (cur.length > 1) {
    message(`Akkoord: speel ${cur.length} noten tegelijk${$('fingers').checked ? ` (vingers ${cur.map((x) => `${x.finger ?? '?'} ${hand(x)}`).join(', ')})` : ''}.`);
  } else if (n.shift && n.finger) {
    message(`Let op: je hand verhuist! Speel deze noot met vinger ${n.finger}${P.hands === 'RL' ? ` ${hand(n)}` : ''}.`);
  } else if ($('fingers').checked && n.finger) {
    message(`Speel de blauwe noot met vinger ${n.finger}${P.hands === 'RL' ? ` ${hand(n)}` : ''}.`);
  } else {
    message('Speel de blauwe noot.');
  }
}

function hintWanted() {
  const w = P.wait;
  if (!w || w.finished) return false;
  if (settings.lights === 'always') return true;
  if (settings.lights === 'mistake') return P.mistakeOnStep === w.index;
  return false;
}
function showHint(count) {
  const w = P.wait;
  const wanted = new Map(w.remaining.map((n) => [n.pitch, n.hand ?? 'R']));
  const screen = new Map(w.remaining.map((n) => [n.pitch, { cls: 'hint', label: n.finger ?? '' }]));
  setLights(wanted, screen);
  if (count) w.hint();
}
function scheduleHint() {
  clearTimeout(P.hintTimer);
  if (hintWanted()) showHint(settings.lights !== 'always');
  else lightsOff();
  if (settings.lights === 'delay') {
    P.hintTimer = setTimeout(() => {
      if (!P.running || !P.wait || P.wait.finished) return;
      showHint(true);
      const names = P.wait.remaining.map((n) => noteName(n)).join(' en ');
      // After a mistake, say the name as well: reading it again with the name helps to remember.
      if (P.mistakeOnStep === P.wait.index) message(`Het lampje laat het zien: dit is de ${names}.`);
      else message('Kijk naar het lampje op het keyboard.');
    }, settings.hintDelay * 1000);
  }
}

function onWaitNote(pitch) {
  const w = P.wait;
  if (!w || w.finished) return;
  const r = w.play(pitch);
  if (r === 'ignored') return;
  if (r === 'wrong') {
    P.lastWrong = pitch;
    P.mistakeOnStep = w.index;
    const expected = w.current[0];
    const dir = pitch < expected.pitch ? 'hoger' : 'lager';
    message(`Bijna! Dat was een ${dutchName(pitch, P.song.key < 0)}. De blauwe noot zit ${dir}.`, 'wrong');
    P.staff.wrong(pitch, expected.beat, spell(pitch, P.song.key));
    if (settings.lights === 'mistake') showHint(true);
    return;
  }
  if (r === 'partial') { message('Goed, en nu de andere noot van het akkoord erbij.', 'good'); return; }
  P.lastWrong = null;
  onStepChanged();
}

function finishWait() {
  const w = P.wait;
  P.running = false;
  clearTimeout(P.hintTimer);
  lightsOff();
  P.staff.showCursor(false);
  P.staff.wrong(null);
  P.staff.scrollTo(section()[0]);
  const stars = w.stars;
  const whole = P.from === 0 && P.to === P.song.bars.length - 1;
  const planId = P.hands;
  if (whole && stars >= 2) store.markStep(P.song.id, planId, stars);
  const praise = stars === 3 ? 'Super gelezen!' : stars === 2 ? 'Goed gedaan!' : 'Gelukt! Nog een keer, dan gaat het nog beter.';
  const lines = [`${w.correct} goed, ${w.wrong} mis${w.hints ? `, ${w.hints} keer een lampje nodig` : ''}.`];
  if (!whole) lines.push('Je hebt een stukje geoefend. Speel het hele stuk om je oefenplan af te vinken.');
  else if (stars < 2) lines.push('Met twee sterren of meer vink je deze stap af.');
  showResult(praise, stars, lines, w.hardBars());
  message(praise, 'good');
  renderPlan();
}

// ---------- On tempo ----------
function clickUnit(song) {
  const [n, d] = song.time;
  if (d === 8) return n % 3 === 0 ? 1.5 : 0.5;
  return 4 / d;
}

function startTempo() {
  const [from, to] = section();
  const song = P.song;
  P.tempo = new TempoMode(song, { hands: P.hands, from, to });
  const secPerBeat = 60 / (song.tempo * (P.speed / 100));
  const measure = measureBeats(song);
  const unit = clickUnit(song);
  const countIn = Math.ceil(measure / unit) * unit;
  const t0 = performance.now() + 300 + countIn * secPerBeat * 1000; // perf ms of `from`
  P.beatAt = (ms) => from + (ms - t0) / 1000 / secPerBeat;
  const msAt = (beat) => t0 + (beat - from) * secPerBeat * 1000;
  P.staff.showCursor(false);
  P.staff.showPlayhead(true);
  P.staff.paint(() => '');
  // Count-in and metronome.
  if (settings.metronome) {
    for (let b = -countIn; b < to - from - 1e-6; b += unit) {
      const isBarStart = b < 0 ? Math.abs(b + countIn) < 1e-6 : song.bars.some((x) => Math.abs(x - (from + b)) < 1e-6);
      schedule(msAt(from + b), () => click(null, isBarStart));
    }
  } else {
    for (let b = -countIn; b < 0; b += unit) schedule(msAt(from + b), () => click(null, b === -countIn));
  }
  // The hand you don't practise is played by the app, so you hear the whole song.
  const accomp = song.notes.filter((n) => !n.tied && !P.hands.includes(n.hand ?? 'R') && n.beat >= from - 1e-6 && n.beat < to - 1e-6);
  for (const n of accomp) schedule(msAt(n.beat) - 30, () => playNote(n.pitch, n.duration * secPerBeat * 0.95, msAt(n.beat)));
  // Lights a moment before each note, when lights are set to "always".
  if (settings.lights === 'always') {
    for (const g of steps(song, { hands: P.hands, from, to })) {
      schedule(msAt(g[0].beat) - secPerBeat * 500, () => setLights(new Map(g.map((n) => [n.pitch, n.hand ?? 'R'])), new Map(g.map((n) => [n.pitch, { cls: 'hint', label: n.finger ?? '' }]))));
    }
  }
  let count = Math.round(countIn / unit);
  for (let b = -countIn; b < 0; b += unit) {
    const c = count--;
    schedule(msAt(from + b), () => message(`Aftellen… ${c}`));
  }
  schedule(msAt(from), () => message('Spelen!', 'good'));
  const tick = () => {
    if (!P.running) return;
    const beat = P.beatAt(performance.now());
    P.staff.scrollTo(Math.max(from, beat));
    for (const n of P.tempo.advance(beat)) paintTempoNote(n);
    if (beat > to + 0.5 && beat > P.tempo.finishedAt) { finishTempo(); return; }
    P.raf = requestAnimationFrame(tick);
  };
  P.raf = requestAnimationFrame(tick);
}

function schedule(ms, fn) {
  P.timers.push(setTimeout(() => { if (P.running) fn(); }, Math.max(0, ms - performance.now())));
}

function paintTempoNote() {
  const results = P.tempo.results;
  P.staff.paint((n) => results.get(n) ?? '');
}

function onTempoNote(pitch, timeMs) {
  if (!P.tempo || !P.running) return;
  const beat = P.beatAt(timeMs);
  const { result } = P.tempo.play(pitch, beat);
  paintTempoNote();
  if (result === 'wrong') message(`Oei, ${dutchName(pitch, P.song.key < 0)} hoort hier niet.`, 'wrong');
  else message(result === 'good' ? 'Precies op tijd!' : 'Goed, net niet precies op tijd.', 'good');
}

function finishTempo() {
  const t = P.tempo;
  P.running = false;
  P.staff.showPlayhead(false);
  P.staff.scrollTo(section()[0]);
  lightsOff();
  $('stopBtn').hidden = true;
  $('startBtn').hidden = false;
  const c = t.counts;
  const stars = t.stars;
  const whole = P.from === 0 && P.to === P.song.bars.length - 1;
  const bothHands = P.hands === handsIn(P.song);
  if (whole && bothHands && stars >= 2) {
    if (P.speed >= 100) { store.markStep(P.song.id, 'full', stars); store.markStep(P.song.id, 'slow'); }
    else if (P.speed >= 75 || P.speed >= 50) store.markStep(P.song.id, 'slow', stars);
  }
  const lines = [`${Math.round(t.score * 100)} punten van de 100: ${c.good} precies, ${c.ok} bijna, ${c.miss} gemist, ${c.wrong} verkeerd.`];
  const off = t.meanOffset;
  if (c.good + c.ok >= 4 && Math.abs(off) > 0.08) lines.push(off < 0 ? 'Je speelt vaak iets te vroeg. Wacht rustig op de tel.' : 'Je speelt vaak iets te laat. Kijk een noot vooruit, dan ben je op tijd.');
  if (!bothHands && P.hands !== handsIn(P.song)) lines.push('Probeer het daarna met twee handen samen.');
  if (stars < 2) lines.push(P.speed > 50 ? 'Tip: zet het tempo lager en probeer het nog eens.' : 'Tip: oefen de lastige maten eerst stap voor stap.');
  showResult(stars === 3 ? 'Wat een ritme!' : stars === 2 ? 'Goed meegespeeld!' : 'Klaar! Oefenen maakt het makkelijker.', stars, lines, t.hardBars());
  renderPlan();
}

// ---------- Listen ----------
function startListen() {
  const [from, to] = section();
  const song = P.song;
  const secPerBeat = 60 / (song.tempo * (P.speed / 100));
  const t0 = performance.now() + 400;
  const msAt = (beat) => t0 + (beat - from) * secPerBeat * 1000;
  P.staff.showPlayhead(true);
  const groups = steps(song, { hands: 'RL', from, to });
  for (const g of groups) {
    schedule(msAt(g[0].beat) - 25, () => {
      for (const n of g) playNote(n.pitch, n.duration * secPerBeat * 0.95, msAt(n.beat));
    });
    schedule(msAt(g[0].beat), () => {
      setLights(new Map(g.map((n) => [n.pitch, n.hand ?? 'R'])), new Map(g.map((n) => [n.pitch, { cls: 'hint', label: n.finger ?? '' }])));
      const set = new Set(g);
      P.staff.paint((n) => (set.has(n) ? 'cur' : ''));
    });
  }
  const tick = () => {
    if (!P.running) return;
    const beat = from + (performance.now() - t0) / 1000 / secPerBeat;
    P.staff.scrollTo(Math.max(from, beat));
    if (beat > to + 0.3) {
      P.running = false;
      lightsOff();
      P.staff.showPlayhead(false);
      P.staff.paint(() => '');
      P.staff.scrollTo(from);
      $('stopBtn').hidden = true;
      $('startBtn').hidden = false;
      store.markStep(P.song.id, 'listen');
      renderPlan();
      message('Zo klinkt het! Kun jij het nu ook?', 'good');
      return;
    }
    P.raf = requestAnimationFrame(tick);
  };
  message(soundViaKeyboard() ? 'Luister naar het keyboard en kijk naar de lampjes.' : 'Luister goed en kijk welke toetsen oplichten.');
  P.raf = requestAnimationFrame(tick);
}

// ---------- Hand position ----------
function startHandPosition() {
  const pos = handStartPosition(P.song);
  P.position = [];
  for (const hand of ['R', 'L']) {
    if (!P.hands.includes(hand) || !pos[hand]) continue;
    for (const k of pos[hand]) P.position.push({ hand, ...k });
  }
  P.posIndex = 0;
  P.staff.paint(() => '');
  showPositionTarget();
}

function showPositionTarget() {
  const all = P.position;
  const t = all[P.posIndex];
  const wanted = new Map(all.map((k) => [k.pitch, k.hand]));
  const screen = new Map(all.map((k) => [k.pitch, { cls: 'hint', label: k.finger }]));
  if (t) screen.set(t.pitch, { cls: 'target', label: t.finger });
  setLights(wanted, screen);
  if (!t) {
    store.markStep(P.song.id, 'position');
    renderPlan();
    message('Je hand staat klaar! Laat hem zo liggen en begin met spelen.', 'good');
    P.running = false;
    return;
  }
  const handName = t.hand === 'L' ? 'linkerhand' : 'rechterhand';
  const fname = ['', 'duim', 'wijsvinger', 'middelvinger', 'ringvinger', 'pink'][t.finger];
  message(`Leg je ${handName} op de lampjes. Speel nu met vinger ${t.finger} (${fname}) de ${dutchName(t.pitch, P.song.key < 0)}.`);
}

function onPositionNote(pitch) {
  const t = P.position?.[P.posIndex];
  if (!t) return;
  if (pitch === t.pitch) { P.posIndex++; showPositionTarget(); return; }
  const other = P.position.find((k) => k.pitch === pitch && k.hand === t.hand);
  message(other ? `Dat was vinger ${other.finger}. Probeer vinger ${t.finger}.` : `Dat was een ${dutchName(pitch)}. Vinger ${t.finger} hoort op de ${dutchName(t.pitch, P.song.key < 0)}.`, 'wrong');
}

// ---------- Results, controls ----------
function showResult(title, stars, lines, hard) {
  const r = $('result');
  r.hidden = false;
  r.innerHTML = '<h3></h3><div class="stars"></div><div class="lines"></div><div class="row"></div>';
  r.querySelector('h3').textContent = title;
  r.querySelector('.stars').textContent = '★'.repeat(stars) + '☆'.repeat(3 - stars);
  for (const l of lines) { const p = document.createElement('p'); p.textContent = l; r.querySelector('.lines').appendChild(p); }
  const row = r.querySelector('.row');
  const again = document.createElement('button');
  again.textContent = 'Nog een keer';
  again.onclick = () => startRun();
  row.appendChild(again);
  for (const h of hard) {
    const b = document.createElement('button');
    b.className = 'ghost';
    const a = Math.max(0, h.bar - 1), z = Math.min(P.song.bars.length - 1, h.bar + 1);
    b.textContent = `Oefen maat ${a + 1}–${z + 1} (${h.mistakes} ${h.mistakes === 1 ? 'fout' : 'fouten'} in maat ${h.bar + 1})`;
    b.onclick = () => { P.from = a; P.to = z; P.mode = 'wait'; setup(); };
    row.appendChild(b);
  }
  const plan = planFor(P.song);
  const next = plan.find((s) => !store.songProgress(P.song.id).plan[s.id]);
  if (next && next.id !== P.planStep) {
    const b = document.createElement('button');
    b.className = 'ghost';
    b.textContent = `Volgende stap: ${next.label}`;
    b.onclick = () => applyPlanStep(next, true);
    row.appendChild(b);
  }
}

function onSongNote(pitch, timeMs) {
  if (P.mode === 'wait') onWaitNote(pitch);
  else if (P.mode === 'tempo') onTempoNote(pitch, timeMs);
  else if (P.mode === 'position') onPositionNote(pitch);
}

$('modeSeg').onclick = (e) => { const m = e.target.closest('button')?.dataset.mode; if (m) { P.mode = m; setup(); } };
$('handSeg').onclick = (e) => { const h = e.target.closest('button')?.dataset.hands; if (h) { P.hands = h; setup(); } };
$('speed').onchange = () => { P.speed = Number($('speed').value); setup(); };
$('barFrom').onchange = () => { P.from = Number($('barFrom').value); P.to = Math.max(P.to, P.from); setup(); };
$('barTo').onchange = () => { P.to = Number($('barTo').value); P.from = Math.min(P.from, P.to); setup(); };
$('wholeSong').onclick = () => { P.from = 0; P.to = P.song.bars.length - 1; setup(); };
$('names').onchange = () => { settings.names = $('names').checked; store.saveSettings(); setup(); };
$('fingers').onchange = () => { settings.fingers = $('fingers').checked; store.saveSettings(); setup(); };
$('startBtn').onclick = () => startRun();
$('stopBtn').onclick = () => { stopRun(); setup(); };
window.addEventListener('resize', () => { if (!$('view-song').hidden && P.song && !P.running) setup(); });

// =====================================================================
// Trainers and settings
// =====================================================================
const ctx = { $, keyboard, setLights, lightsOff, playNote, settings, store, setNoteHandler: (fn) => { noteHandler = fn; } };
const reading = readingTrainer(ctx);
const fingers = fingerTrainer(ctx);

function initSettings() {
  $('setLights').value = settings.lights;
  $('setDelay').value = String(settings.hintDelay);
  $('setSound').value = settings.sound === 'tablet' ? 'tablet' : 'auto';
  $('setMetronome').checked = settings.metronome;
  $('setLights').onchange = () => { settings.lights = $('setLights').value; store.saveSettings(); };
  $('setDelay').onchange = () => { settings.hintDelay = Number($('setDelay').value); store.saveSettings(); };
  $('setSound').onchange = () => { settings.sound = $('setSound').value; store.saveSettings(); };
  $('setMetronome').onchange = () => { settings.metronome = $('setMetronome').checked; store.saveSettings(); };
  $('testLights').onclick = () => midi.testLights();
  $('testSound').onclick = () => playNote(60);
}

// =====================================================================
// Keyboard connection
// =====================================================================
function log(line) {
  const li = document.createElement('li');
  li.textContent = line;
  $('log').prepend(li);
  while ($('log').children.length > 40) $('log').lastChild.remove();
}

midi.addEventListener('change', () => {
  $('status').textContent = midi.name ? `Verbonden: ${midi.name}` : 'Geen keyboard';
  $('status').classList.toggle('on', !!midi.name);
  $('connect').hidden = !!midi.name;
});
midi.addEventListener('note', (e) => {
  const ev = e.detail;
  if (ev.type !== 'on') return;
  log(`${dutchNameWithOctave(ev.note)} · kracht ${ev.velocity} · kanaal ${ev.channel + 1} · ${ev.delayMs.toFixed(1)} ms`);
  flash(ev.note);
  handleNote(ev.note, ev.time ?? performance.now());
});

async function connect() {
  if (!midi.supported) { $('status').textContent = 'Deze browser kan geen MIDI. Gebruik Chrome of Edge.'; return; }
  try { await midi.connect(); } catch (err) { $('status').textContent = `Geen toegang tot MIDI: ${err.message}`; }
}
$('connect').onclick = connect;
window.addEventListener('pagehide', () => midi.setLights(new Map()));
// Computer keys for trying things out without a keyboard: a w s e d f t g y h u j k = C4..C5.
const KEYMAP = 'awsedftgyhujk';
window.addEventListener('keydown', (e) => {
  if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || /INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return;
  const i = KEYMAP.indexOf(e.key.toLowerCase());
  if (i < 0) return;
  const p = 60 + i + (e.shiftKey ? -12 : 0);
  playNote(p);
  flash(p);
  handleNote(p, performance.now());
});

initSettings();
route();
// Chrome remembers the MIDI permission; connect straight away when it was granted before.
navigator.permissions?.query({ name: 'midi' }).then((p) => { if (p.state === 'granted') connect(); }).catch(() => {});

