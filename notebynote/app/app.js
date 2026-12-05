// Note by Note (web version of Mijn Eerste Piano): songs, practice modes, MusicXML import and the trainers.
import { WaitMode, TempoMode, steps, barRange, songLength, dutchName, dutchNameWithOctave, isBlack, noteName, spell, measureBeats } from './music.js?v=mxadm6fy';
import { Midi, RIGHT_NAV, LEFT_NAV } from './midi.js?v=mxadm6fy';
import { StaffView } from './staff.js?v=mxadm6fy';
import { builtinSongs, LEVELS } from './songs.js?v=mxadm6fy';
import { startPosition as handStartPosition, positionAt } from './fingering.js?v=mxadm6fy';
import { musicXmlText, partsOf, importMusicXml } from './musicxml.js?v=mxadm6fy';
import * as store from './store.js?v=mxadm6fy';
import { tone, click, audioTimeOf, ownSound } from './audio.js?v=mxadm6fy';
import { Microphone, keyOffset } from './pitch.js?v=mxadm6fy';
import { readingTrainer, fingerTrainer } from './trainers.js?v=mxadm6fy';
import { drawHand, tipFor } from './hand.js?v=mxadm6fy';
import { createTour } from './tour.js?v=mxadm6fy';
import { lessonCourse } from './lessons.js?v=mxadm6fy';
import { createConnectGuide } from './connect.js?v=mxadm6fy';

const $ = (id) => document.getElementById(id);
const midi = new Midi();
const mic = new Microphone();
let micError = ''; // why the microphone does not work, shown in the status pill
const settings = store.settings;

// =====================================================================
// Sound, lights and the on-screen keyboard (shared by every screen)
// =====================================================================
const soundViaKeyboard = () => settings.sound !== 'tablet' && midi.canSend;

/** Plays a note for the listener: on the keyboard's own speaker when connected, else on the tablet. */
function playNote(pitch, seconds = 0.45, atPerfMs = null) {
  if (soundViaKeyboard()) {
    midi.playNote(pitch, seconds * 1000, 0, atPerfMs ? Math.max(0, atPerfMs - performance.now()) : 0);
    heardOwn(pitch, atPerfMs ?? performance.now(), (atPerfMs ?? performance.now()) + seconds * 1000 + 500);
  } else tone(pitch, seconds, atPerfMs ? audioTimeOf(atPerfMs) : null);
}

// The microphone also hears the app itself (example notes, the other hand, the metronome, the chimes).
// Every sound the app makes is noted here, and the microphone ignores that pitch while it sounds.
let ownSounds = [];
function heardOwn(pitch, from, until) {
  const now = performance.now();
  ownSounds = ownSounds.filter((s) => s.until > now);
  if (mic.started) ownSounds.push({ pitch, from: from - 30, until: until + 150 });
}
ownSound.listener = heardOwn;
/** True when a detected pitch is (probably) our own sound: the same pitch or an octave above it, while it sounds. */
const isOwnSound = (pitch, at) => ownSounds.some((s) => at >= s.from && at <= s.until && (pitch === s.pitch || pitch === s.pitch + 12));

// Computer keyboard as a piano, like in music software: the bottom letter row (Z S X D C …) is one octave,
// the top row (Q 2 W 3 E …) the octave above it. Physical keys (e.code), so it works on any layout.
const LOWER = ['KeyZ', 'KeyS', 'KeyX', 'KeyD', 'KeyC', 'KeyV', 'KeyG', 'KeyB', 'KeyH', 'KeyN', 'KeyJ', 'KeyM', 'Comma', 'KeyL', 'Period', 'Semicolon', 'Slash'];
const UPPER = ['KeyQ', 'Digit2', 'KeyW', 'Digit3', 'KeyE', 'KeyR', 'Digit5', 'KeyT', 'Digit6', 'KeyY', 'Digit7', 'KeyU', 'KeyI', 'Digit9', 'KeyO', 'Digit0', 'KeyP', 'BracketLeft', 'Equal', 'BracketRight'];
const codeLabel = (c) => ({ Comma: ',', Period: '.', Semicolon: ';', Slash: '/', BracketLeft: '[', BracketRight: ']', Equal: '=' }[c] ?? c.replace(/^(Key|Digit)/, ''));
const computer = {
  base: 48, // the pitch under Z
  pitch(code) {
    const u = UPPER.indexOf(code);
    if (u >= 0) return this.base + 12 + u;
    const l = LOWER.indexOf(code);
    return l >= 0 ? this.base + l : null;
  },
  label(p) {
    const i = p - this.base;
    if (i >= 0 && i < 12) return codeLabel(LOWER[i]);
    if (i >= 12 && i - 12 < UPPER.length) return codeLabel(UPPER[i - 12]);
    return '';
  },
  /** Moves the letters by whole octaves so every pitch gets a letter (only when one is missing). */
  reach(pitches) {
    if (inputMode() !== 'keys' || pitches.every((p) => this.label(p))) return;
    const fits = (b) => pitches.every((p) => p >= b && p <= b + 31);
    let best = null;
    for (let b = 24; b <= 72; b += 12) if (fits(b) && (best == null || Math.abs(b - this.base) < Math.abs(best - this.base))) best = b;
    if (best == null) best = Math.max(24, Math.min(72, 12 * Math.floor(Math.min(...pitches) / 12)));
    this.base = best;
    updatePcBar();
    keyboard.paint();
  },
  shift(octaves) {
    this.base = Math.max(24, Math.min(72, this.base + 12 * octaves));
    updatePcBar();
    keyboard.paint();
  },
};
// How you play: 'midi' (keyboard with a cable), 'mic' (a piano heard through the microphone), 'keys' (computer keyboard) or 'screen' (tapping).
// Keys and taps always work; the choice decides what the app shows and says.
// Phones and tablets (touch as the main input) have no computer keyboard to play on.
const touchDevice = matchMedia('(hover: none) and (pointer: coarse)').matches;
document.documentElement.classList.toggle('touch', touchDevice);
// "Draai je scherm" on a phone or tablet held upright. Uses the screen's own orientation (not the window's
// shape), so a tablet lying down never sees it. "Toch zo verder" holds until the browser tab is closed.
function updateRotateHint() {
  const type = screen.orientation?.type ?? (matchMedia('(orientation: portrait)').matches ? 'portrait' : 'landscape');
  const upright = type.startsWith('portrait');
  document.getElementById('rotateHint').hidden = !(touchDevice && upright && !sessionStorage.getItem('rotateOk'));
}
document.getElementById('rotateDismiss').addEventListener('click', () => { sessionStorage.setItem('rotateOk', '1'); updateRotateHint(); });
screen.orientation?.addEventListener('change', updateRotateHint);
window.addEventListener('resize', updateRotateHint);
updateRotateHint();
function inputMode() {
  const s = settings.input;
  if (s && s !== 'auto' && !(s === 'keys' && touchDevice)) return s;
  if (midi.name) return 'midi';
  return touchDevice ? 'screen' : 'keys';
}
/** True when hints light up on the keyboard itself. */
const lamps = () => inputMode() === 'midi' && !!midi.name;
/** Where to look for a hint, e.g. "de toets die oplicht op het scherm (letter Q)". */
function lookAt(pitches) {
  const many = pitches.length > 1;
  if (lamps()) return many ? 'de lampjes op het keyboard' : 'het lampje op het keyboard';
  const letters = inputMode() === 'keys' ? pitches.map((p) => computer.label(p)).filter(Boolean) : [];
  const where = many ? 'de toetsen die oplichten op het scherm' : 'de toets die oplicht op het scherm';
  return letters.length ? `${where} (letter${letters.length > 1 ? 's' : ''} ${letters.join(' en ')})` : where;
}
const marksWord = () => (lamps() ? 'de lampjes' : 'de gekleurde toetsen');
/** Letters on the keys and the hint bar, only when playing on the computer keyboard. */
const showLetters = () => inputMode() === 'keys';
function renderInput() {
  const mode = inputMode();
  for (const b of $('inputSeg').children) b.classList.toggle('on', b.dataset.input === mode);
  const st = $('status');
  st.hidden = mode !== 'midi' && mode !== 'mic';
  $('tuneCard').hidden = mode !== 'mic';
  $('keyboardCard').hidden = mode === 'mic'; // key lights and MIDI sound: only with a cable
  if (mode !== 'mic') stopTuning();
  if (mode === 'mic') {
    st.textContent = micError || (mic.running ? 'Luistert…' : mic.started ? 'Tik om te luisteren' : 'Klik om te luisteren');
    st.title = micError ? 'Klik om het opnieuw te proberen' : mic.running ? 'De app luistert naar je piano: speel één noot tegelijk' : 'Klik om de microfoon aan te zetten';
    st.classList.toggle('on', mic.running && !micError);
    st.classList.toggle('off', !mic.running || !!micError);
  } else {
    st.textContent = midi.name ? midi.name : 'Niet verbonden';
    st.title = midi.name ? 'Verbonden' : 'Klik om te verbinden';
    st.classList.toggle('on', !!midi.name);
    st.classList.toggle('off', !midi.name);
  }
  updatePcBar();
  keyboard.paint();
}
function updatePcBar() {
  $('pcbar').hidden = !showLetters();
  $('octLabel').textContent = `Z = ${dutchNameWithOctave(computer.base)} · Q = ${dutchNameWithOctave(computer.base + 12)}`;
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
    // Put the letters where the music is: the top row (Q = C) around the middle, the bottom row an octave lower.
    computer.base = Math.max(24, Math.min(72, 12 * Math.round((low + high) / 24) - 12));
    updatePcBar();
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
    drawHandLayer();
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
      const letter = showLetters() ? computer.label(p) : '';
      k.innerHTML = `${label !== '' ? `<span class="f">${label}</span>` : ''}${letter ? `<span class="k">${letter}</span>` : ''}${c ? `<span class="c">${c}</span>` : ''}`;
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
  computer.reach([...wanted.keys()]);
  const channels = new Map();
  for (const [p, hand] of wanted) channels.set(p, hand === 'L' ? LEFT_NAV : RIGHT_NAV);
  midi.setLights(channels);
  keyboard.set(screen ?? new Map([...wanted.keys()].map((p) => [p, { cls: 'hint' }])));
}
const lightsOff = () => setLights(new Map());

// A hand lying on the on-screen keys (hand position). hands: [{ hand, keys: [{ finger, pitch }], on }]
let handHands = null;
function showHandLayer(hands) { handHands = hands; drawHandLayer(); }
function hideHandLayer() {
  handHands = null;
  $('handLayer').setAttribute('hidden', '');
  $('handLayer').replaceChildren();
  $('keysWrap').style.paddingBottom = '';
}
function drawHandLayer() {
  if (!handHands) return;
  const svg = $('handLayer');
  const box = $('keys');
  const kr = box.getBoundingClientRect();
  const white = box.querySelector('.key.white')?.getBoundingClientRect().width;
  if (!kr.width || !white) return;
  const H = kr.height, unit = Math.min(white, 40);
  svg.replaceChildren();
  svg.removeAttribute('hidden');
  let bottom = H;
  for (const h of handHands) {
    const tips = [...h.keys].sort((x, y) => x.finger - y.finger).map((k) => {
      const r = box.querySelector(`.key[data-pitch="${k.pitch}"]`)?.getBoundingClientRect();
      return r ? tipFor({ x: r.left - kr.left, width: r.width }, isBlack(k.pitch), k.finger, H) : null;
    });
    if (tips.every(Boolean)) bottom = Math.max(bottom, drawHand(svg, { hand: h.hand, tips, w: unit, on: h.on }));
  }
  svg.style.top = `${box.offsetTop}px`;
  svg.style.height = `${bottom}px`;
  svg.setAttribute('viewBox', `0 0 ${kr.width} ${bottom}`);
  $('keysWrap').style.paddingBottom = `${bottom - H}px`;
}
let resizeFrame = 0;
window.addEventListener('resize', () => { cancelAnimationFrame(resizeFrame); resizeFrame = requestAnimationFrame(drawHandLayer); });

// Every key press, from the keyboard or the screen, goes to the active screen.
let noteHandler = null;
function handleNote(pitch, timeMs) {
  if (tour.active) { tour.note(pitch); return; }
  noteHandler?.(pitch, timeMs);
}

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
  $('logBox').hidden = true;
  hideHandLayer();
  lightsOff();
  const hash = location.hash.replace(/^#\/?/, '');
  const [name, arg, sub, stepId] = hash.split('/');
  if (name === 'liedje' && arg) openSong(decodeURIComponent(arg), sub === 'oefen' ? (stepId || 'next') : null);
  else if (name === 'lezen') { show('lezen'); leaveView = lessons.enter(); }
  else if (name === 'les' && arg) { show('lezen'); leaveView = lessons.open(decodeURIComponent(arg)); }
  else if (name === 'vingers') { show('vingers'); leaveView = fingers.enter(); }
  else if (name === 'instellingen') { show('instellingen'); keyboard.build(48, 84); noteHandler = (p) => log(`Toets ${dutchNameWithOctave(p)}`); leaveView = stopTuning; renderTuning(); $('logBox').hidden = false; }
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

// ---------- The example "own song" ----------
// On the first visit, "Mijn liedjes" gets one example so you see how an imported song works. You can delete it.
async function seedExample() {
  if (store.exampleSeeded()) return;
  try {
    const res = await fetch('piratenlied.musicxml');
    if (!res.ok) return;
    const song = importMusicXml(await res.text(), { id: 'voorbeeld-piratenlied', fileName: 'piratenlied.musicxml' });
    song.title = 'Piratenlied (voorbeeld)';
    if (!store.saveImported(song)) return;
    store.markExampleSeeded();
    if (!location.hash || location.hash === '#/') renderHome();
  } catch (err) { console.warn('Voorbeeldliedje:', err); }
}
seedExample();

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
  solo: { label: 'Helemaal zelf', mode: 'tempo', speed: 100, solo: true },
};
const handsIn = (song) => [...new Set(song.notes.map((n) => n.hand ?? 'R'))].sort().reverse().join('');
function planFor(song) {
  const h = handsIn(song);
  const ids = ['listen', 'position', ...(h === 'RL' ? ['R', 'L', 'RL'] : [h]), 'slow', 'full', 'solo'];
  return ids.map((id) => ({ id, ...PLAN_STEPS[id], hands: PLAN_STEPS[id].hands ?? h }));
}

const P = {
  song: null, staff: null, mode: 'wait', hands: 'R', speed: 100, from: 0, to: 0, planStep: null,
  metro: true, // metronome while playing on tempo
  running: false, wait: null, tempo: null, raf: 0, timers: [],
  lastWrong: null, mistakeOnStep: null, hintTimer: 0, stepStartedAt: 0,
};

/** Practising fills the screen: no header, no plan, just the music and the keys. */
function setFocus(on) {
  document.body.classList.toggle('focus', on);
  $('songCard').hidden = on;
  $('practiceCard').hidden = !on;
  if (on && P.song) {
    $('focusSong').textContent = P.song.title;
    $('focusBack').href = `#/liedje/${encodeURIComponent(P.song.id)}`;
  }
}
const songStepUrl = (song, step) => `#/liedje/${encodeURIComponent(song.id)}/oefen/${step.id}`;
window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && document.body.classList.contains('focus') && !document.querySelector('.tour-card')) location.hash = $('focusBack').getAttribute('href');
});

function openSong(id, focusStep = null) {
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
  // The overview shows the plan; "Begin" (or a step) opens the focus view on that step.
  const plan = planFor(song);
  const prog = store.songProgress(song.id);
  const next = plan.find((s) => !prog.plan[s.id]) ?? plan.find((s) => s.id === 'solo');
  noteHandler = onSongNote;
  leaveView = () => { stopRun(); setFocus(false); };
  if (focusStep) {
    const chosen = plan.find((s) => s.id === focusStep);
    setFocus(true);
    applyPlanStep(chosen ?? next, !!chosen && chosen.mode !== 'position');
    return;
  }
  setFocus(false);
  P.planStep = null;
  renderPlan();
  const started = plan.some((s) => prog.plan[s.id]);
  $('beginBtn').textContent = `${started ? 'Verder' : 'Begin'}: stap ${plan.indexOf(next) + 1}, ${next.label.toLowerCase()}`;
  $('beginBtn').onclick = () => { location.hash = songStepUrl(song, next); };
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
    b.onclick = () => { location.hash = songStepUrl(P.song, s); };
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
  // "Helemaal zelf": no metronome and no lights, just you and the music.
  if (step.mode === 'tempo') P.metro = step.solo ? false : settings.metronome;
  renderPlan();
  setup();
  if (start) startRun();
}

function syncControls() {
  for (const b of $('modeSeg').children) b.classList.toggle('on', b.dataset.mode === P.mode);
  for (const b of $('handSeg').children) b.classList.toggle('on', b.dataset.hands === P.hands);
  $('barFrom').value = String(P.from);
  $('barTo').value = String(P.to);
  const plan = planFor(P.song);
  const si = plan.findIndex((s) => s.id === P.planStep);
  const st = plan[si];
  const onPlan = st && st.mode === P.mode && st.hands === P.hands;
  const modeName = { listen: 'Luisteren', position: 'Handpositie', wait: 'Stap voor stap', tempo: 'Op tempo' }[P.mode];
  $('focusStep').textContent = onPlan ? `Stap ${si + 1} van ${plan.length}: ${st.label}` : `Vrij oefenen: ${modeName}`;
  const timed = P.mode === 'tempo' || P.mode === 'listen';
  $('speedSeg').hidden = !timed;
  for (const b of $('speedSeg').children) b.classList.toggle('on', Number(b.dataset.speed) === P.speed);
  $('metroBtn').hidden = P.mode !== 'tempo';
  $('metroBtn').setAttribute('aria-pressed', String(P.metro));
  $('metroBtn').classList.toggle('on', P.metro);
  $('viewSeg').hidden = P.mode !== 'position';
  const whole = P.from === 0 && P.to === P.song.bars.length - 1;
  const extra = [!whole && `maat ${P.from + 1}–${P.to + 1}`, $('names').checked && 'namen'].filter(Boolean);
  $('moreInfo').textContent = extra.length ? `· ${extra.join(', ')}` : '';
  $('moreOpts').classList.toggle('active', extra.length > 0);
  for (const b of $('viewSeg').children) b.classList.toggle('on', b.dataset.view === (settings.handView === 'numbers' ? 'numbers' : 'hand'));
}

/** Rebuilds the staff and resets the run for the current choices (no run started). */
function setup() {
  stopRun();
  syncControls();
  // As big as fits between the bar above and the keys below.
  P.staff.maxHeight = Math.max(100, window.innerHeight - $('keysWrap').offsetHeight - (innerHeight < 500 ? 150 : 210));
  P.staff.setSong(P.song, { hands: P.hands, names: $('names').checked, fingers: $('fingers').checked });
  const [a, b] = section();
  const whole = P.from === 0 && P.to === P.song.bars.length - 1;
  P.staff.section(whole ? null : a, whole ? null : b);
  P.staff.showPlayhead(false);
  P.staff.showCursor(false);
  P.wait = null; P.tempo = null;
  $('result').hidden = true;
  resetStartButtons();
  $('startBtn').hidden = false;
  $('stopBtn').hidden = true;
  $('progress').textContent = '';
  P.staff.paint(() => '');
  P.staff.scrollTo(a);
  const intro = {
    listen: 'Luister eerst hoe het klinkt en kijk welke toetsen oplichten.',
    position: 'Leg je hand op de goede plek. Daarna speel je het liedje stap voor stap, met de hand in beeld. Wil je meteen spelen? Druk op Start.',
    wait: 'De app wacht op elke noot. Neem rustig de tijd om te lezen.',
    tempo: P.planStep === 'solo' && !P.metro ? 'Helemaal zelf: geen metronoom en geen lampjes. Na één maat aftellen begint het.' : P.metro ? 'Speel mee met de metronoom. Na één maat aftellen begint het.' : 'Zonder metronoom: na één maat aftellen speel je op je eigen gevoel.',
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
  hideHandLayer();
  if ($('stopBtn')) { $('stopBtn').hidden = true; $('startBtn').hidden = false; }
}

function startRun() {
  stopRun();
  resetStartButtons();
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
  showPlayingHand();
}

/** Tells the child what to do for the current note: finger, hand moves. */
function coachCurrent() {
  const cur = P.wait.current;
  const n = cur[0];
  const hand = (x) => ((x.hand ?? 'R') === 'L' ? 'links' : 'rechts');
  if (cur.length > 1) {
    const fingers = $('fingers').checked || P.mode === 'position' ? ` (vingers ${cur.map((x) => `${x.finger ?? '?'} ${hand(x)}`).join(', ')})` : '';
    // The microphone hears one note at a time; wait mode also accepts the notes of a chord one after another.
    if (inputMode() === 'mic') message(`Akkoord van ${cur.length} noten. De microfoon hoort één noot tegelijk: speel ze rustig na elkaar${fingers}.`);
    else message(`Akkoord: speel ${cur.length} noten tegelijk${fingers}.`);
  } else if (n.shift && n.finger) {
    message(`Let op: je hand verhuist! Speel deze noot met vinger ${n.finger}${P.hands === 'RL' ? ` ${hand(n)}` : ''}.`);
  } else if (($('fingers').checked || P.mode === 'position') && n.finger) {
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
      const ps = P.wait.remaining.map((n) => n.pitch);
      if (P.mistakeOnStep === P.wait.index) message(`Dit is de ${names}: kijk naar ${lookAt(ps)}.`);
      else message(`Kijk naar ${lookAt(ps)}.`);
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
  const planId = P.mode === 'position' ? 'position' : P.hands;
  if (whole && stars >= 2) store.markStep(P.song.id, planId, P.mode === 'position' ? 0 : stars);
  hideHandLayer();
  const praise = stars === 3 ? 'Super gelezen!' : stars === 2 ? 'Goed gedaan!' : 'Gelukt! Nog een keer, dan gaat het nog beter.';
  const lines = [`${w.correct} goed, ${w.wrong} mis${w.hints ? `, ${w.hints} keer hulp nodig` : ''}.`];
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
  if (P.metro) {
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
  if (settings.lights === 'always' && P.planStep !== 'solo') {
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
    if (P.speed >= 100 && !P.metro) { store.markStep(P.song.id, 'solo', stars); store.markStep(P.song.id, 'full'); store.markStep(P.song.id, 'slow'); }
    else if (P.speed >= 100) { store.markStep(P.song.id, 'full', stars); store.markStep(P.song.id, 'slow'); }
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
      offerNext(true);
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
  // Make sure every finger has its key on screen.
  const ps = P.position.map((k) => k.pitch);
  keyboard.build(Math.min(keyboard.low, ...ps.map((p) => p - 2)), Math.max(keyboard.high, ...ps.map((p) => p + 2)));
  showPositionTarget();
}

function showPositionTarget() {
  const all = P.position;
  const t = all[P.posIndex];
  const wanted = new Map(all.map((k) => [k.pitch, k.hand]));
  const withHand = settings.handView !== 'numbers';
  const screen = new Map(all.map((k) => [k.pitch, { cls: 'hint', label: withHand ? '' : k.finger }]));
  if (t) screen.set(t.pitch, { cls: 'target', label: withHand ? '' : t.finger });
  setLights(wanted, screen);
  if (withHand) {
    showHandLayer(['R', 'L'].filter((h) => all.some((k) => k.hand === h))
      .map((h) => ({ hand: h, keys: all.filter((k) => k.hand === h), on: t?.hand === h ? t.finger : 0 })));
  } else hideHandLayer();
  if (!t) {
    store.markStep(P.song.id, 'position');
    renderPlan();
    message('Je hand staat klaar! Laat hem zo liggen: nu speel je het liedje, stap voor stap.', 'good');
    P.timers.push(setTimeout(() => { if (P.mode === 'position' && !P.wait) startHandPlay(); }, 1400));
    return;
  }
  const handName = t.hand === 'L' ? 'linkerhand' : 'rechterhand';
  const fname = ['', 'duim', 'wijsvinger', 'middelvinger', 'ringvinger', 'pink'][t.finger];
  const letter = inputMode() === 'keys' ? computer.label(t.pitch) : '';
  message(`Leg je ${handName} op ${marksWord()}. Speel nu met vinger ${t.finger} (${fname}) de ${dutchName(t.pitch, P.song.key < 0)}${letter ? ` (letter ${letter})` : ''}.`);
}

/** Hand position, part two: play the song step by step while the hand on screen follows along. */
function startHandPlay() {
  stopRun();
  $('result').hidden = true;
  resetStartButtons();
  P.running = true;
  P.position = null;
  startWait();
}

/** Draws the hand(s) where they lie for the current note, with the finger that plays lit. */
function showPlayingHand() {
  const w = P.wait;
  if (P.mode !== 'position' || !w || w.finished) { hideHandLayer(); return; }
  const beat = w.current[0].beat;
  const hands = [];
  for (const h of ['R', 'L']) {
    if (!P.hands.includes(h)) continue;
    const keys = positionAt(P.song, h, beat);
    if (!keys) continue;
    const now = w.remaining.find((n) => (n.hand ?? 'R') === h);
    hands.push({ hand: h, keys, on: now?.finger ?? 0 });
  }
  if (settings.handView === 'numbers') {
    hideHandLayer();
    const screen = new Map();
    for (const h of hands) for (const k of h.keys) screen.set(k.pitch, { cls: 'hint', label: k.finger });
    keyboard.set(screen);
  } else showHandLayer(hands);
}

function onPositionNote(pitch) {
  if (P.wait) { onWaitNote(pitch); return; }
  const t = P.position?.[P.posIndex];
  if (!t) return;
  if (pitch === t.pitch) { P.posIndex++; showPositionTarget(); return; }
  const other = P.position.find((k) => k.pitch === pitch && k.hand === t.hand);
  message(other ? `Dat was vinger ${other.finger}. Probeer vinger ${t.finger}.` : `Dat was een ${dutchName(pitch)}. Vinger ${t.finger} hoort op de ${dutchName(t.pitch, P.song.key < 0)}.`, 'wrong');
}

// ---------- Finished: again or next, without leaving the focus view ----------
/** passed: the step went well enough to move on (then "Volgende" is the main button). */
function offerNext(passed) {
  const plan = planFor(P.song);
  const i = plan.findIndex((s) => s.id === P.planStep);
  const onPlan = i >= 0 && plan[i].mode === P.mode && plan[i].hands === P.hands;
  const done = store.songProgress(P.song.id).plan;
  // After a plan step: the step after it. In free practice: the first step not done yet.
  const next = onPlan ? plan[i + 1] : plan.find((s) => !done[s.id]);
  const start = $('startBtn'), nb = $('nextBtn');
  start.textContent = 'Nog een keer';
  start.hidden = false;
  nb.hidden = false;
  if (next) {
    nb.textContent = `Volgende: ${next.label.toLowerCase()} →`;
    nb.onclick = () => { location.hash = songStepUrl(P.song, next); };
  } else {
    nb.textContent = 'Klaar! Naar het oefenplan';
    nb.onclick = () => { location.hash = $('focusBack').getAttribute('href'); };
  }
  start.classList.toggle('ghost', passed);
  nb.classList.toggle('ghost', !passed);
}
function resetStartButtons() {
  $('startBtn').textContent = 'Start';
  $('startBtn').classList.remove('ghost');
  $('nextBtn').hidden = true;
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
  for (const h of hard) {
    const b = document.createElement('button');
    b.className = 'ghost';
    const a = Math.max(0, h.bar - 1), z = Math.min(P.song.bars.length - 1, h.bar + 1);
    b.textContent = `Oefen maat ${a + 1}–${z + 1} (${h.mistakes} ${h.mistakes === 1 ? 'fout' : 'fouten'} in maat ${h.bar + 1})`;
    b.onclick = () => { P.from = a; P.to = z; P.mode = 'wait'; setup(); };
    row.appendChild(b);
  }
  row.hidden = !hard.length;
  offerNext(stars >= 2);
}

function onSongNote(pitch, timeMs) {
  if (P.mode === 'wait') onWaitNote(pitch);
  else if (P.mode === 'tempo') onTempoNote(pitch, timeMs);
  else if (P.mode === 'position') onPositionNote(pitch);
}

$('modeSeg').onclick = (e) => { const m = e.target.closest('button')?.dataset.mode; if (m) { P.mode = m; setup(); } };
$('viewSeg').onclick = (e) => {
  const v = e.target.closest('button')?.dataset.view;
  if (!v) return;
  settings.handView = v;
  store.saveSettings();
  syncControls();
  if (P.mode === 'position' && P.position) showPositionTarget();
};
$('handSeg').onclick = (e) => { const h = e.target.closest('button')?.dataset.hands; if (h) { P.hands = h; setup(); } };
$('speedSeg').onclick = (e) => { const s = e.target.closest('button')?.dataset.speed; if (s) { P.speed = Number(s); setup(); } };
$('metroBtn').onclick = () => {
  P.metro = !P.metro;
  settings.metronome = P.metro;
  store.saveSettings();
  setup();
};
// Close the options panel when clicking elsewhere.
document.addEventListener('pointerdown', (e) => { const d = $('moreOpts'); if (d.open && !d.contains(e.target)) d.open = false; });
$('barFrom').onchange = () => { P.from = Number($('barFrom').value); P.to = Math.max(P.to, P.from); setup(); };
$('barTo').onchange = () => { P.to = Number($('barTo').value); P.from = Math.min(P.from, P.to); setup(); };
$('wholeSong').onclick = () => { P.from = 0; P.to = P.song.bars.length - 1; setup(); };
$('names').onchange = () => { settings.names = $('names').checked; store.saveSettings(); setup(); };
$('fingers').onchange = () => { settings.fingers = $('fingers').checked; store.saveSettings(); setup(); };
$('startBtn').onclick = () => (P.mode === 'position' ? startHandPlay() : startRun());
$('stopBtn').onclick = () => { stopRun(); setup(); };
window.addEventListener('resize', () => { if (!$('view-song').hidden && P.song && !P.running) setup(); });

// =====================================================================
// Trainers and settings
// =====================================================================
const ctx = { $, reach: (ps) => computer.reach(ps), lookAt, marksWord, keyboard, setLights, lightsOff, playNote, settings, store, setNoteHandler: (fn) => { noteHandler = fn; } };
const reading = readingTrainer(ctx);
const fingers = fingerTrainer(ctx);
const lessons = lessonCourse(ctx, reading);

// ---------- Tuning the piano for the microphone ----------
// The app lights one key at a time; you play it and let it ring. It measures how far each key sounds
// from standard pitch and stores that, so the microphone knows this piano. Keys in between use the nearest one.
const TUNE_KEYS = [60, 61, 62, 63, 64, 65, 66, 67, 68, 69, 70, 71, 72, 48, 55, 79, 84];
let tuneRun = null;
const median = (xs) => { const a = [...xs].sort((x, y) => x - y); return a.length ? a[Math.floor(a.length / 2)] : 0; };
const cents = (semitones) => `${semitones > 0.005 ? '+' : semitones < -0.005 ? '−' : ''}${Math.abs(Math.round(semitones * 100))}`;

async function startTuning() {
  if (!mic.running) await startMic();
  if (!mic.running) { $('tuneMsg').textContent = 'Zet eerst de microfoon aan: klik bovenaan op de knop naast Microfoon.'; return; }
  tuneRun = { i: 0, result: {}, heard: [], wrong: [], shownAt: 0, pause: false };
  document.body.classList.add('tuning'); // keeps the keyboard in view, right under the instructions
  showTuneKey();
  $('tuneCard').scrollIntoView({ behavior: 'smooth', block: 'start' });
  renderTuning();
}
/** Where to find a key on a real piano, for someone who has never played: black-key groups and the middle. */
function whereIs(p) {
  const spot = [
    'de witte toets links van een groepje van twee zwarte toetsen',
    'de linker zwarte toets van een groepje van twee',
    'de witte toets tussen de twee zwarte toetsen van een groepje van twee',
    'de rechter zwarte toets van een groepje van twee',
    'de witte toets rechts van een groepje van twee zwarte toetsen',
    'de witte toets links van een groepje van drie zwarte toetsen',
    'de linker zwarte toets van een groepje van drie',
    'de witte toets tussen de eerste en de tweede zwarte toets van een groepje van drie',
    'de middelste zwarte toets van een groepje van drie',
    'de witte toets tussen de tweede en de derde zwarte toets van een groepje van drie',
    'de rechter zwarte toets van een groepje van drie',
    'de witte toets rechts van een groepje van drie zwarte toetsen',
  ][p % 12];
  const area = {
    3: 'iets links van het midden van de piano',
    4: 'in het midden van de piano (de C4 is de middelste C, meestal recht voor het merk)',
    5: 'iets rechts van het midden van de piano',
    6: 'rechts op de piano',
  }[Math.floor(p / 12) - 1] ?? '';
  return `Het is ${spot}, ${area}.`;
}

function showTuneKey() {
  const k = TUNE_KEYS[tuneRun.i];
  if (k == null) { finishTuning(); return; }
  Object.assign(tuneRun, { heard: [], wrong: [], shownAt: performance.now(), pause: false });
  setLights(new Map([[k, 'R']]), new Map([[k, { cls: 'hint', label: dutchName(k) }]]));
  const m = $('tuneMsg');
  m.className = 'message';
  m.textContent = `Speel de ${dutchNameWithOctave(k)}: de oranje toets op het toetsenbord hieronder. Laat hem even klinken.`;
  $('tuneWhere').textContent = whereIs(k);
  $('tuneProgress').textContent = `Toets ${tuneRun.i + 1} van ${TUNE_KEYS.length}`;
}
function nextTuneKey() {
  tuneRun.pause = true;
  setTimeout(() => { if (tuneRun) { tuneRun.i++; showTuneKey(); } }, 600);
}
mic.addEventListener('frame', (e) => {
  const run = tuneRun;
  if (!run || run.pause) return;
  const { heard, clarity, sinceAttack } = e.detail;
  if (heard == null || clarity < 0.85) return;
  // Only a strike after the key lit up, from just after the hammer until the sound gets weak.
  if (performance.now() - sinceAttack < run.shownAt || sinceAttack < 60 || sinceAttack > 1500) return;
  const k = TUNE_KEYS[run.i];
  const guess = median(Object.values(run.result));
  if (Math.abs(heard - k - guess) <= 0.75) run.heard.push(heard);
  else if (run.wrong.push(heard) === 10 && run.heard.length < 5) {
    $('tuneMsg').className = 'message wrong';
    $('tuneMsg').textContent = `Dat klinkt als een ${dutchNameWithOctave(Math.round(median(run.wrong) - guess))}. Speel de oranje toets: de ${dutchNameWithOctave(k)}. ${whereIs(k)}`;
    run.wrong = [];
  }
  const off = keyOffset(run.heard, k, guess, 15);
  if (off == null) return;
  run.result[k] = off;
  flash(k);
  $('tuneMsg').className = 'message good';
  $('tuneMsg').textContent = `${dutchNameWithOctave(k)}: ${Math.abs(off) < 0.1 ? 'mooi zuiver' : `${cents(off)} cent`}.`;
  renderTuning();
  nextTuneKey();
});
/** partial: stopped early, so keep the earlier measurements of the keys not played this time. */
/** Keys that sound clearly different from the rest of the piano, e.g. " Let op: de Fis4 klinkt anders dan de rest." */
function odd(result) {
  const typical = median(Object.values(result));
  const keys = Object.entries(result).filter(([, off]) => Math.abs(off - typical) >= 0.2).map(([p]) => dutchNameWithOctave(Number(p)));
  if (!keys.length) return '';
  return ` Let op: de ${keys.join(', de ')} ${keys.length > 1 ? 'klinken' : 'klinkt'} anders dan de rest; misschien moet de piano gestemd worden.`;
}
function finishTuning(partial = false) {
  document.body.classList.remove('tuning');
  $('tuneWhere').textContent = '';
  const result = partial ? { ...settings.micTuning, ...tuneRun.result } : tuneRun.result;
  tuneRun = null;
  lightsOff();
  if (Object.keys(result).length) {
    settings.micTuning = result;
    store.saveSettings();
    mic.keyTuning = result;
    const avg = median(Object.values(result));
    $('tuneMsg').className = 'message good';
    $('tuneMsg').textContent = `Klaar! ${Math.abs(avg) < 0.1 ? 'Je piano is mooi gestemd.' : `Je piano klinkt ongeveer ${Math.abs(Math.round(avg * 100))} cent te ${avg < 0 ? 'laag' : 'hoog'}.`} De app weet nu hoe hij klinkt.${odd(result)}`;
  } else $('tuneMsg').textContent = '';
  $('tuneProgress').textContent = '';
  renderTuning();
}
function stopTuning() {
  if (!tuneRun) return;
  document.body.classList.remove('tuning');
  $('tuneWhere').textContent = '';
  tuneRun = null;
  lightsOff();
  $('tuneMsg').textContent = '';
  $('tuneProgress').textContent = '';
  renderTuning();
}
function renderTuning() {
  const running = !!tuneRun;
  const shown = settings.micTuning ?? {};
  $('tuneStart').hidden = running;
  $('tuneStart').textContent = Object.keys(settings.micTuning ?? {}).length ? 'Opnieuw stemmen' : 'Start stemmen';
  $('tuneSkip').hidden = !running;
  $('tuneStop').hidden = !running;
  $('tuneClear').hidden = running || !Object.keys(settings.micTuning ?? {}).length;
  if (!running && !$('tuneMsg').textContent && Object.keys(shown).length) {
    $('tuneMsg').className = 'message good';
    $('tuneMsg').textContent = 'Je piano is gestemd: de app weet hoe hij klinkt.';
  }
}
$('tuneStart').onclick = () => startTuning();
$('tuneSkip').onclick = () => { if (tuneRun && !tuneRun.pause) nextTuneKey(); };
$('tuneStop').onclick = () => { if (tuneRun && Object.keys(tuneRun.result).length) finishTuning(true); else stopTuning(); };
$('tuneClear').onclick = () => {
  settings.micTuning = {};
  store.saveSettings();
  mic.keyTuning = {};
  $('tuneMsg').textContent = '';
  renderTuning();
};
mic.keyTuning = settings.micTuning ?? {};

function initSettings() {
  $('setLights').value = settings.lights;
  $('setDelay').value = String(settings.hintDelay);
  $('setSound').value = settings.sound === 'tablet' ? 'tablet' : 'auto';
  $('setLights').onchange = () => { settings.lights = $('setLights').value; store.saveSettings(); };
  $('setDelay').onchange = () => { settings.hintDelay = Number($('setDelay').value); store.saveSettings(); };
  $('setSound').onchange = () => { settings.sound = $('setSound').value; store.saveSettings(); };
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
  renderInput();
});
midi.addEventListener('note', (e) => {
  const ev = e.detail;
  if (ev.type !== 'on') return;
  log(`${dutchNameWithOctave(ev.note)} · kracht ${ev.velocity} · kanaal ${ev.channel + 1} · ${ev.delayMs.toFixed(1)} ms`);
  flash(ev.note);
  handleNote(ev.note, ev.time ?? performance.now());
});

async function connect() {
  const st = $('status');
  if (!midi.supported) { st.hidden = false; st.textContent = 'Kan niet in deze browser: gebruik Chrome of Edge'; return; }
  try { await midi.connect(); } catch (err) { st.hidden = false; st.textContent = 'Geen toegang tot MIDI'; st.title = err.message; return; }
  if (!midi.name) { st.textContent = 'Geen keyboard gevonden'; st.title = 'Sluit het keyboard aan met de USB-kabel en klik hier opnieuw'; }
}
// Picking "Keyboard" without one connected opens a step-by-step guide; it only closes once a keyboard
// works or when you choose another way to play.
const connectGuide = createConnectGuide({
  midi,
  touch: touchDevice,
  onConnected: () => renderInput(),
  onFallback: (mode) => chooseInput(mode),
});
function chooseInput(mode) {
  settings.input = mode;
  store.saveSettings();
  if (mode === 'mic') startMic();
  else if (mic.started) mic.stop();
  renderInput();
  if (mode === 'midi' && !midi.name) connectGuide.open();
}
$('status').onclick = () => {
  if (inputMode() === 'mic') { if (!mic.running || micError) startMic(); }
  else if (!midi.name) connectGuide.open();
};
$('inputSeg').onclick = (e) => {
  const b = e.target.closest('button');
  if (!b || b.disabled) return;
  chooseInput(b.dataset.input);
};

// ---------- Microphone ----------
async function startMic() {
  micError = '';
  if (!mic.supported) micError = window.isSecureContext ? 'Microfoon kan niet in deze browser' : 'Microfoon werkt alleen via https';
  else {
    try { await mic.start(); } catch (err) {
      micError = { NotAllowedError: 'Geen toegang tot de microfoon', NotFoundError: 'Geen microfoon gevonden', NotReadableError: 'Microfoon is bezet' }[err.name] ?? 'Microfoon lukt niet';
      console.warn('Microfoon:', err);
    }
  }
  renderInput();
}
mic.addEventListener('change', renderInput);
// The keys the app waits for right now: the microphone accepts those a bit more out of tune.
mic.expect = () => {
  if (tour.active) return tour.waiting != null ? [tour.waiting] : [];
  if ($('view-song').hidden || !P.running) return [];
  if (P.mode === 'wait' && P.wait && !P.wait.finished) return P.wait.remaining.map((n) => n.pitch);
  if (P.mode === 'position') { const t = P.position?.[P.posIndex]; return t ? [t.pitch] : []; }
  return [];
};
window.noteByNote = { mic }; // for looking into the microphone from the console: noteByNote.mic.trace
mic.addEventListener('note', (e) => {
  const { pitch, time } = e.detail;
  if (inputMode() !== 'mic' || isOwnSound(pitch, performance.now())) return;
  log(`${dutchNameWithOctave(pitch)} · microfoon · ${mic.tuningCents == null ? 'piano gestemd' : `stemming ${mic.tuningCents > 0 ? '+' : ''}${mic.tuningCents} cent`}`);
  flash(pitch);
  handleNote(pitch, time);
});
// What the microphone hears right now, in the status pill: you see it works before you play a song.
mic.addEventListener('level', (e) => {
  if (inputMode() !== 'mic' || micError || !mic.running) return;
  const h = e.detail.heard;
  $('status').textContent = h != null ? `Hoort ${dutchNameWithOctave(Math.round(h))}` : 'Luistert…';
});
// Browsers only start sound after a click or key press (e.g. after a reload with the microphone chosen).
for (const ev of ['pointerdown', 'keydown']) window.addEventListener(ev, () => { if (mic.started && !mic.running) mic.resume(); }, true);
window.addEventListener('pagehide', () => midi.setLights(new Map()));
// Computer keys: see LOWER / UPPER above. Arrow left/right move the letters an octave.
window.addEventListener('keydown', (e) => {
  if (tour.key(e)) { e.preventDefault(); return; }
  if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || /INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return;
  if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { computer.shift(e.key === 'ArrowLeft' ? -1 : 1); e.preventDefault(); return; }
  const p = computer.pitch(e.code);
  if (p == null) return;
  e.preventDefault();
  playNote(p);
  flash(p);
  handleNote(p, performance.now());
});
$('octDown').onclick = () => computer.shift(-1);
$('octUp').onclick = () => computer.shift(1);

// Tutorial: once by itself, and again with "? Uitleg".
const tour = createTour({
  connected: () => midi.name,
  mode: inputMode,
  lightKey: (p) => setLights(new Map([[p, 'R']])),
  lightsOff,
  done: () => { if (!settings.tourSeen) { settings.tourSeen = true; store.saveSettings(); } },
});
$('tourBtn').onclick = () => tour.start();

initSettings();
route();
renderInput();
if (!settings.tourSeen) setTimeout(() => tour.start(), 400);
// Chrome remembers the MIDI permission; connect straight away when it was granted before.
navigator.permissions?.query({ name: 'midi' }).then((p) => { if (p.state === 'granted') connect(); }).catch(() => {});
// Chosen to play on a keyboard, but none came up: help connect it (or pick another way to play).
if (settings.input === 'midi') setTimeout(() => { if (!midi.name && inputMode() === 'midi' && !document.querySelector('.tour-card')) connectGuide.open(); }, 1500);
// The same for the microphone, when that is how you play.
if (inputMode() === 'mic') navigator.permissions?.query({ name: 'microphone' }).then((p) => { if (p.state === 'granted') startMic(); }).catch(() => {});

