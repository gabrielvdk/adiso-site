// The note-reading course: a path of 12 short lessons (content in lessondata.js), a daily review,
// and the lesson player with its step types: intro, find, names, meet, read, choice and melody.
import { LESSONS, knownAfter, stepOf } from './lessondata.js?v=mxadv3ac';
import { buildSong } from './notation.js?v=mxadv3ac';
import { WaitMode, LETTERS, pitchOf, dutchName, spell } from './music.js?v=mxadv3ac';
import { StaffView, drawNoteRow, drawSingleNote } from './staff.js?v=mxadv3ac';
import { chime } from './audio.js?v=mxadv3ac';
import { builtinSongs } from './songs.js?v=mxadv3ac';

const pick = (list) => list[Math.floor(Math.random() * list.length)];
const nameOf = (step) => `${LETTERS[((step % 7) + 7) % 7]}${Math.floor(step / 7) + 4}`;
const letterOf = (step) => LETTERS[((step % 7) + 7) % 7];
const starText = (n) => '★'.repeat(n) + '☆'.repeat(3 - n);
const starsFor = (acc) => (acc >= 0.9 ? 3 : acc >= 0.7 ? 2 : 1);
const WHERE = {
  0: 'net links van twee zwarte toetsen', 2: 'tussen de twee zwarte toetsen', 4: 'net rechts van twee zwarte toetsen',
  5: 'net links van drie zwarte toetsen', 7: 'tussen de eerste en de tweede van drie zwarte toetsen',
  9: 'tussen de tweede en de derde van drie zwarte toetsen', 11: 'net rechts van drie zwarte toetsen',
};
const STEP_TITLES = { find: 'Zoek de toetsen', names: 'Welke toets?', meet: 'Kennismaken', read: 'Lees zelf', choice: 'Kijk goed', melody: 'Speel het liedje' };

function h(tag, cls = '', html = '') {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html) e.innerHTML = html;
  return e;
}

/** Songs whose right hand uses only notes from `known` (no sharps or flats). */
function readableSongs(known) {
  return builtinSongs().filter((s) => {
    const rh = s.notes.filter((n) => (n.hand ?? 'R') === 'R');
    return rh.length && rh.every((n) => !n.alter && known.R.has(nameOf(n.step)));
  });
}

export function lessonCourse(ctx, reading) {
  const { $, keyboard, setLights, lightsOff, playNote, settings, store } = ctx;
  let L = null; // the running lesson
  let timers = [];
  const later = (fn, ms) => { const t = setTimeout(fn, ms); timers.push(t); return t; };
  const clearTimers = () => { timers.forEach(clearTimeout); timers = []; };

  const doneMap = () => store.lessonProgress().done;
  const lastDone = () => Math.max(0, ...Object.keys(doneMap()).map(Number));
  const nextLesson = () => LESSONS.find((l) => !doneMap()[l.n]);

  // =====================================================================
  // The path
  // =====================================================================
  function enterMap() {
    stop();
    $('lessonMap').hidden = false;
    $('lessonPlay').hidden = true;
    renderMap();
    return reading.enter();
  }

  function renderMap() {
    const done = doneMap();
    const next = nextLesson();
    const known = knownAfter(lastDone());
    const total = knownAfter(LESSONS.length);
    const count = known.R.size + known.L.size, all = total.R.size + total.L.size;

    const go = $('nextLesson');
    go.textContent = next ? (next.n === 1 ? 'Begin met les 1' : `Verder met les ${next.n}: ${next.title}`) : 'Herhaling van vandaag';
    go.onclick = () => { location.hash = next ? `#/les/${next.n}` : '#/les/herhaling'; };

    const streak = store.currentStreak();
    $('streak').innerHTML = streak
      ? `<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M12 2c1 4 5 5.5 5 11a5 5 0 0 1-10 0c0-2.5 1.2-4 2.5-5 0 2 1 3 2 3.5C11 9 10.5 5 12 2Z" fill="#FF6A1F"/></svg><b>${streak}</b> ${streak === 1 ? 'dag' : 'dagen'} op rij`
      : 'Oefen vandaag en begin een reeks!';

    $('knownCount').textContent = count ? `Jouw noten: ${count} van ${all}` : 'Jouw noten: nog geen. Na les 4 komen ze hier.';
    const chips = $('knownNotes');
    chips.replaceChildren();
    for (const clef of ['R', 'L']) {
      for (const name of [...total[clef]].sort((a, b) => stepOf(a) - stepOf(b))) {
        const c = h('span', `chip ${clef === 'L' ? 'bass' : ''} ${known[clef].has(name) ? 'on' : ''}`, name.replace(/\d/, '<sub>$&</sub>'));
        c.title = `${name[0]} in de ${clef === 'L' ? 'bassleutel' : 'G-sleutel'}${known[clef].has(name) ? '' : ' (nog te leren)'}`;
        chips.appendChild(c);
      }
    }
    $('reviewBtn').hidden = count < 3;
    $('reviewBtn').onclick = () => { location.hash = '#/les/herhaling'; };

    const path = $('lessonPath');
    path.replaceChildren();
    for (const l of LESSONS) {
      const stars = done[l.n] ?? 0;
      const open = l.n <= lastDone() + 1;
      const b = h('button', `lesson-stop${stars ? ' done' : ''}${next?.n === l.n ? ' next' : ''}`);
      b.disabled = !open;
      b.title = open ? '' : `Doe eerst les ${l.n - 1}`;
      b.innerHTML = `<span class="num">${l.n}</span><span class="t"></span><span class="s"></span><span class="st">${stars ? starText(stars) : open ? 'Nieuw' : ''}</span>`;
      b.querySelector('.t').textContent = l.title;
      b.querySelector('.s').textContent = l.sub;
      b.onclick = () => { location.hash = `#/les/${l.n}`; };
      path.appendChild(b);
    }
  }

  // =====================================================================
  // Playing a lesson
  // =====================================================================
  function reviewLesson() {
    const known = knownAfter(lastDone());
    const R = [...known.R], Lh = [...known.L];
    return {
      n: 0, title: 'Herhaling', sub: 'Alle noten die je kent', learns: [],
      steps: [{ type: 'read', clef: R.length && Lh.length ? 'RL' : Lh.length ? 'L' : 'R', pool: R.length ? R : Lh, poolL: R.length && Lh.length ? Lh : null, rounds: 15, weighted: true, title: 'Herhaling',
        text: 'Alle noten die je kent, door elkaar. Noten die je lastig vindt, komen vaker terug.' }],
    };
  }

  function open(arg) {
    const lesson = arg === 'herhaling' ? reviewLesson() : LESSONS.find((l) => l.n === Number(arg));
    if (!lesson || (lesson.n > lastDone() + 1)) { location.hash = '#/lezen'; return () => {}; }
    $('lessonMap').hidden = true;
    $('readPlay').hidden = true;
    $('lessonPlay').hidden = false;
    $('lessonBack').onclick = () => { location.hash = '#/lezen'; };
    L = { lesson, si: 0, scores: [] };
    ctx.setNoteHandler(onNote);
    runStep();
    return stop;
  }

  function stop() {
    clearTimers();
    L = null;
    lightsOff();
  }

  function onNote(pitch) { L?.onNote?.(pitch); }

  function runStep() {
    clearTimers();
    lightsOff();
    const { lesson } = L;
    const step = lesson.steps[L.si];
    if (!step) { finish(); return; }
    L.onNote = null;
    $('lessonKicker').textContent = lesson.n ? `Les ${lesson.n} · ${lesson.title}` : lesson.title;
    $('lessonDots').innerHTML = lesson.steps.map((_, i) => `<i class="${i < L.si ? 'done' : i === L.si ? 'on' : ''}"></i>`).join('');
    $('lessonTitle').textContent = step.title ?? STEP_TITLES[step.type] ?? '';
    const body = $('lessonBody');
    body.replaceChildren();
    ({ intro, find, names, meet, read, choice, melody })[step.type](step, body);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function nextStep(score = null) {
    if (score != null) L.scores.push(score);
    L.si++;
    runStep();
  }

  /** The row at the bottom of a step: a message on the left, buttons on the right. */
  function footer(body) {
    const f = h('div', 'lesson-foot');
    const msg = h('p', 'message');
    const btns = h('div', 'row');
    f.append(msg, btns);
    body.appendChild(f);
    return {
      msg: (t, kind = '') => { msg.innerHTML = t; msg.className = `message ${kind}`; },
      button: (label, fn, cls = '') => { const b = h('button', cls, label); b.onclick = fn; btns.appendChild(b); return b; },
      clear: () => btns.replaceChildren(),
    };
  }

  const buildAround = (pitches) => keyboard.build(Math.min(53, Math.min(...pitches) - 3), Math.max(76, Math.max(...pitches) + 3));

  function progressBar(body) {
    const bar = h('div', 'lesson-progress', '<div></div>');
    body.appendChild(bar);
    return (i, n) => { bar.firstChild.style.width = `${(100 * i) / n}%`; };
  }
  function timerBar(body) {
    const t = h('div', 'timer', '<div></div>');
    body.appendChild(t);
    return () => {
      const bar = t.firstChild;
      bar.style.transition = 'none'; bar.style.width = '0%'; void bar.offsetWidth;
      bar.style.transition = `width ${settings.hintDelay}s linear`; bar.style.width = '100%';
    };
  }

  // ---------- intro: text with a picture ----------
  function intro(step, body) {
    body.appendChild(h('p', 'lesson-text', step.text));
    const f = () => footer(body);
    if (step.staff) {
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.classList.add('lesson-staff');
      body.appendChild(svg);
      const notes = step.staff.notes.map((n) => ({ step: stepOf(n.n), label: n.label, cls: n.cls, hand: n.hand ?? (step.staff.clef === 'RL' ? undefined : step.staff.clef) }));
      drawNoteRow(svg, { clef: step.staff.clef, notes, width: Math.max(380, 90 + notes.length * 64) });
      const pitches = notes.map((n) => pitchOf(n.step));
      buildAround(pitches);
      const ft = f();
      ft.button('▶ Laat horen', () => pitches.forEach((p, i) => later(() => { playNote(p, 0.5); keyboard.set(new Map([[p, { cls: 'target' }]])); }, i * 520)), 'ghost');
      ft.button('Volgende', () => nextStep());
      return;
    }
    if (step.keys) {
      keyboard.build(48, 84);
      const marks = new Map(), lights = new Map();
      for (let p = keyboard.low; p <= keyboard.high; p++) {
        if (step.keys.letters.includes(p % 12)) { marks.set(p, { cls: 'hint', label: dutchName(p) }); lights.set(p, 'R'); }
      }
      setLights(lights, marks);
      body.appendChild(h('p', 'quiet', 'Kijk naar de piano hieronder: de toetsen met een letter lichten op.'));
    }
    f().button('Volgende', () => nextStep());
  }

  // ---------- find: play every key with this letter ----------
  function find(step, body) {
    keyboard.build(48, 84);
    body.appendChild(h('p', 'lesson-text', step.text));
    const big = h('div', 'lesson-big', dutchName(step.pc));
    body.appendChild(big);
    const ft = footer(body);
    const targets = [];
    for (let p = keyboard.low; p <= keyboard.high; p++) if (p % 12 === step.pc) targets.push(p);
    const found = new Set();
    let wrong = 0;
    const show = () => keyboard.set(new Map([...found].map((p) => [p, { cls: 'target', label: '✓' }])));
    ft.msg(`0 van ${targets.length} gevonden.`);
    const hintLater = () => later(() => {
      const left = targets.filter((p) => !found.has(p));
      if (!left.length) return;
      setLights(new Map([[left[0], 'R']]), new Map([...[...found].map((p) => [p, { cls: 'target', label: '✓' }]), [left[0], { cls: 'hint' }]]));
      ft.msg(`Kijk naar ${ctx.lookAt([left[0]])}.`);
    }, 8000);
    hintLater();
    L.onNote = (p) => {
      if (p % 12 === step.pc) {
        if (found.has(p)) return;
        found.add(p);
        chime(true);
        clearTimers();
        lightsOff();
        show();
        if (found.size === targets.length) {
          ft.msg(`Alle ${targets.length} gevonden! Zie je dat ze er allemaal hetzelfde uitzien?`, 'good');
          L.onNote = null;
          ft.button('Verder', () => nextStep(starsFor(targets.length / (targets.length + wrong * 0.5))));
        } else { ft.msg(`${found.size} van ${targets.length} gevonden. Zoek de volgende.`, 'good'); hintLater(); }
        return;
      }
      wrong++;
      ft.msg(`Dat is een ${dutchName(p)}. De ${dutchName(step.pc)} ligt ${WHERE[step.pc]}.`, 'wrong');
    };
  }

  // ---------- names: play the letter you see ----------
  function names(step, body) {
    keyboard.build(48, 84);
    body.appendChild(h('p', 'lesson-text', step.text));
    const big = h('div', 'lesson-big');
    body.appendChild(big);
    const bar = progressBar(body);
    const ft = footer(body);
    let i = 0, ok = 0, prev = null, cur = null;
    const next = () => {
      clearTimers();
      lightsOff();
      if (i >= step.rounds) {
        L.onNote = null;
        ft.msg(`${ok} van ${step.rounds} meteen goed.`, 'good');
        ft.button('Verder', () => nextStep(starsFor(ok / step.rounds)));
        return;
      }
      bar(i, step.rounds);
      do cur = { pc: pick(step.pcs), wrong: 0, hinted: false }; while (cur.pc === prev && step.pcs.length > 1);
      prev = cur.pc;
      big.textContent = dutchName(cur.pc);
      ft.msg('');
      later(() => {
        cur.hinted = true;
        const ps = [];
        for (let p = keyboard.low; p <= keyboard.high; p++) if (p % 12 === cur.pc) ps.push(p);
        setLights(new Map(ps.map((p) => [p, 'R'])));
        ft.msg(`De ${dutchName(cur.pc)} ligt ${WHERE[cur.pc]}. Kijk naar ${ctx.lookAt(ps.slice(0, 1))}.`);
      }, settings.hintDelay * 1000 + 1500);
    };
    L.onNote = (p) => {
      if (!cur) return;
      if (p % 12 === cur.pc) {
        if (!cur.wrong && !cur.hinted) ok++;
        chime(true);
        i++;
        cur = null;
        ft.msg('Goed!', 'good');
        later(next, 450);
        return;
      }
      cur.wrong++;
      ft.msg(`Dat is een ${dutchName(p)}. De ${dutchName(cur.pc)} ligt ${WHERE[cur.pc]}.`, 'wrong');
    };
    next();
  }

  // ---------- meet: each new note, with its name and a lit key ----------
  function meet(step, body) {
    const grid = h('div', 'trainer-grid');
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.classList.add('single');
    const side = h('div');
    grid.append(svg, side);
    body.appendChild(grid);
    const ft = footer(body);
    const list = step.notes.map((n) => ({ ...n, step: stepOf(n.n), pitch: pitchOf(stepOf(n.n)) }));
    buildAround(list.map((n) => n.pitch));
    let i = 0;
    const show = () => {
      const n = list[i];
      if (!n) return;
      drawSingleNote(svg, { step: n.step, clef: step.clef, label: letterOf(n.step), color: 'cur' });
      side.innerHTML = `<div class="lesson-big">${letterOf(n.step)}</div><p class="lesson-text">${n.text}</p>`;
      setLights(new Map([[n.pitch, step.clef]]), new Map([[n.pitch, { cls: 'target', label: letterOf(n.step) }]]));
      ft.msg(`Speel hem: kijk naar ${ctx.lookAt([n.pitch])}.`);
    };
    let waiting = false; // between a right note and showing the next one
    L.onNote = (p) => {
      const n = list[i];
      if (!n || waiting) return;
      if (p === n.pitch) {
        chime(true);
        i++;
        waiting = true;
        later(() => { waiting = false; }, 480);
        if (i >= list.length) {
          L.onNote = null;
          lightsOff();
          ft.msg(list.length > 1 ? 'Nu ken je ze! Even oefenen…' : 'Goed zo! Die vergeet je niet meer.', 'good');
          later(() => nextStep(), 1100);
        } else later(show, 500);
        return;
      }
      ft.msg(p % 12 === n.pitch % 12 ? `Goede letter, maar een andere ${dutchName(p)}: neem de toets die oplicht.` : `Dat is een ${dutchName(p)}. Zoek de ${letterOf(n.step)}: de toets die oplicht.`, 'wrong');
    };
    show();
  }

  // ---------- read: flash notes without names ----------
  function read(step, body) {
    body.appendChild(h('p', 'lesson-text', step.text));
    const grid = h('div', 'trainer-grid');
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.classList.add('single');
    const side = h('div');
    grid.append(svg, side);
    body.appendChild(grid);
    const count = h('p', 'quiet');
    side.appendChild(count);
    const restartTimer = timerBar(side);
    const bar = progressBar(body);
    const ft = footer(body);
    const items = [...step.pool.map((n) => ({ clef: step.clef === 'RL' ? 'R' : step.clef, step: stepOf(n) })),
      ...(step.poolL ?? []).map((n) => ({ clef: 'L', step: stepOf(n) }))];
    const focus = new Set(step.focus ?? []);
    buildAround(items.map((n) => pitchOf(n.step)));
    const stats = store.readingStats().notes;
    const weight = (n) => {
      if (!step.weighted) return focus.has(nameOf(n.step)) ? 3 : 1;
      const s = stats[`${n.clef}:${n.step}:0`] ?? [];
      return 1 + s.filter((x) => !x.ok).length * 2 + s.filter((x) => x.ms > 3000).length;
    };
    let i = 0, ok = 0, prev = null, cur = null;
    const next = () => {
      clearTimers();
      lightsOff();
      if (i >= step.rounds) {
        L.onNote = null;
        drawSingleNote(svg, { step: 4, clef: 'R' });
        svg.querySelector('.n')?.remove();
        ft.msg(`${ok} van ${step.rounds} zelf gelezen. ${ok / step.rounds >= 0.9 ? 'Knap!' : ok / step.rounds >= 0.7 ? 'Goed bezig!' : 'Dat komt met oefenen.'}`, 'good');
        ft.button('Verder', () => nextStep(starsFor(ok / step.rounds)));
        return;
      }
      bar(i, step.rounds);
      count.textContent = `Noot ${i + 1} van ${step.rounds}`;
      const pool = items.filter((n) => !prev || n.step !== prev.step || n.clef !== prev.clef);
      const ws = pool.map(weight);
      let r = Math.random() * ws.reduce((a, b) => a + b, 0);
      let n = pool[pool.length - 1];
      for (let k = 0; k < pool.length; k++) { r -= ws[k]; if (r <= 0) { n = pool[k]; break; } }
      prev = n;
      cur = { ...n, pitch: pitchOf(n.step), t0: performance.now(), wrong: 0, hinted: false };
      drawSingleNote(svg, { step: n.step, clef: n.clef });
      ctx.reach([cur.pitch]);
      ft.msg(step.clef === 'RL' ? `Welke noot is het? Let op de ${n.clef === 'L' ? 'bassleutel' : 'G-sleutel'}.` : 'Welke noot is het? Speel hem.');
      restartTimer();
      if (settings.lights !== 'off') later(() => {
        cur.hinted = true;
        drawSingleNote(svg, { step: n.step, clef: n.clef, label: letterOf(n.step) });
        setLights(new Map([[cur.pitch, n.clef]]), new Map([[cur.pitch, { cls: 'target' }]]));
        ft.msg(`Dit is de ${letterOf(n.step)}. Kijk naar ${ctx.lookAt([cur.pitch])}.`);
      }, settings.hintDelay * 1000);
    };
    L.onNote = (p) => {
      if (!cur) return;
      if (p === cur.pitch) {
        const ms = performance.now() - cur.t0;
        const good = !cur.wrong && !cur.hinted;
        if (good) ok++;
        store.recordReading(`${cur.clef}:${cur.step}:0`, good, ms);
        chime(true);
        ft.msg(good && ms < 1500 ? 'Snel!' : 'Goed!', 'good');
        i++;
        cur = null;
        later(next, 420);
        return;
      }
      cur.wrong++;
      chime(false);
      drawSingleNote(svg, { step: cur.step, clef: cur.clef, ghost: spell(p) });
      ft.msg(p % 12 === cur.pitch % 12 ? `Goede letter! Maar het is een andere ${dutchName(p)}: kijk waar hij op de balk staat.` : `Dat was een ${dutchName(p)} (rood). Kijk nog eens: lijn of vakje, hoger of lager?`, 'wrong');
    };
    next();
  }

  // ---------- choice: higher/lower, line/space, step/skip ----------
  function choice(step, body) {
    body.appendChild(h('p', 'lesson-text', step.text));
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.classList.add('lesson-staff');
    body.appendChild(svg);
    const answers = h('div', 'row lesson-answers');
    body.appendChild(answers);
    const bar = progressBar(body);
    const ft = footer(body);
    const pool = (step.pool ?? []).map(stepOf);
    const opts = { linespace: ['Lijn', 'Vakje'], updown: ['Hoger', 'Lager', 'Even hoog'], stepskip: ['Stap', 'Sprong'] }[step.kind];
    let i = 0, ok = 0, q = null;
    const make = () => {
      if (step.kind === 'linespace') {
        const s = 2 + Math.floor(Math.random() * 9);
        return { notes: [{ step: s }], answer: s % 2 === 0 ? 'Lijn' : 'Vakje', why: s % 2 === 0 ? 'De lijn gaat dwars door het bolletje.' : 'Het bolletje zit tussen twee lijnen.' };
      }
      if (step.kind === 'updown') {
        const a = Math.floor(Math.random() * 10);
        let b = Math.random() < 0.15 ? a : Math.floor(Math.random() * 10);
        const ans = b > a ? 'Hoger' : b < a ? 'Lager' : 'Even hoog';
        return { notes: [{ step: a }, { step: b }], answer: ans, why: ans === 'Even hoog' ? 'Ze staan op precies dezelfde plek.' : `De tweede staat ${ans === 'Hoger' ? 'hoger' : 'lager'} op de balk.` };
      }
      let a, b;
      do { a = pick(pool); b = pick(pool); } while (Math.abs(a - b) < 1 || Math.abs(a - b) > 2);
      const ans = Math.abs(a - b) === 1 ? 'Stap' : 'Sprong';
      return { notes: [{ step: a }, { step: b }], answer: ans, why: ans === 'Stap' ? 'Van lijn naar vakje (of andersom): de buurtoets.' : 'Van lijn naar lijn of vakje naar vakje: je slaat een toets over.' };
    };
    const next = () => {
      if (i >= step.rounds) {
        answers.replaceChildren();
        ft.msg(`${ok} van ${step.rounds} goed!`, 'good');
        ft.button('Verder', () => nextStep(starsFor(ok / step.rounds)));
        return;
      }
      bar(i, step.rounds);
      q = make();
      drawNoteRow(svg, { clef: 'R', notes: q.notes.map((n) => ({ ...n, cls: '' })), width: 380 });
      buildAround(q.notes.map((n) => pitchOf(n.step)));
      ft.msg('');
      let first = true;
      answers.replaceChildren(...opts.map((o) => {
        const b = h('button', 'ghost big', o);
        b.onclick = () => {
          if (!q) return;
          if (o === q.answer) {
            if (first) ok++;
            chime(true);
            b.classList.add('right');
            ft.msg(`${o}! ${q.why}`, 'good');
            q.notes.forEach((n, k) => later(() => playNote(pitchOf(n.step), 0.4), k * 380));
            q = null;
            i++;
            later(next, 1300);
          } else {
            first = false;
            chime(false);
            b.classList.add('wrongans');
            ft.msg('Kijk nog eens goed.', 'wrong');
          }
        };
        return b;
      }));
    };
    next();
  }

  // ---------- melody: a little song in wait mode, then played back ----------
  function melody(step, body) {
    const song = buildSong({ ...step.song, level: 0, tempo: 96 });
    const hands = step.song.rh && step.song.lh ? 'RL' : step.song.lh ? 'L' : 'R';
    body.appendChild(h('p', 'lesson-text', `<b>${song.title}</b>. ${step.text}`));
    const opts = h('div', 'row');
    const lbl = h('label', 'check', '<input type="checkbox"> Letters tonen');
    const box = lbl.querySelector('input');
    box.checked = !!step.names;
    opts.appendChild(lbl);
    body.appendChild(opts);
    const wrap = h('div', 'staffbox');
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    wrap.appendChild(svg);
    body.appendChild(wrap);
    const ft = footer(body);
    buildAround(song.notes.map((n) => n.pitch));
    const staff = new StaffView(svg);
    let w = null, wrong = null;
    const paint = () => {
      const cur = new Set(w.current);
      if (!w.finished) ctx.reach(w.current.map((n) => n.pitch));
      const doneBeat = w.finished ? Infinity : w.current[0].beat;
      staff.paint((n) => (cur.has(n) ? 'cur' : n.beat < doneBeat - 1e-6 ? 'done' : ''));
      staff.scrollTo(w.finished ? 0 : w.current[0].beat);
      staff.wrong(wrong, w.current[0]?.beat ?? 0, wrong != null ? spell(wrong) : null);
    };
    const hintLater = () => {
      clearTimers();
      later(() => {
        if (!w || w.finished) return;
        w.hint();
        const ps = w.remaining.map((n) => n.pitch);
        setLights(new Map(w.remaining.map((n) => [n.pitch, n.hand ?? 'R'])));
        ft.msg(`Dit is de ${w.remaining.map((n) => letterOf(n.step)).join(' en de ')}: kijk naar ${ctx.lookAt(ps)}.`);
      }, settings.hintDelay * 1000);
    };
    const start = () => {
      staff.setSong(song, { hands, names: box.checked, fingers: false });
      w = new WaitMode(song, { hands });
      wrong = null;
      ft.clear();
      staff.showCursor(true);
      ft.msg(hands === 'RL' ? 'Speel noten die onder elkaar staan tegelijk.' : 'Speel de blauwe noot. De app wacht op je.');
      paint();
      hintLater();
    };
    box.onchange = () => { if (!w) return; staff.setSong(song, { hands, names: box.checked, fingers: false }); staff.showCursor(!w.finished); paint(); };
    const playBack = () => {
      const spb = 60 / 100;
      ft.msg('Zo klinkt jouw liedje!', 'good');
      for (const n of song.notes) later(() => { playNote(n.pitch, n.duration * spb * 0.9); staff.paint((m) => (m.beat === n.beat ? 'cur' : 'done')); staff.scrollTo(n.beat); }, n.beat * spb * 1000 + 300);
      const end = Math.max(...song.notes.map((n) => n.beat + n.duration));
      later(() => { staff.paint(() => 'done'); staff.scrollTo(0); }, end * spb * 1000 + 600);
    };
    L.onNote = (p) => {
      if (!w || w.finished) return;
      const r = w.play(p);
      if (r === 'ignored') return;
      if (r === 'wrong') { wrong = p; chime(false); paint(); ft.msg(`Dat was een ${dutchName(p)}. Kijk nog eens naar de blauwe noot.`, 'wrong'); return; }
      wrong = null;
      lightsOff();
      paint();
      if (r === 'partial') return;
      if (r === 'done') {
        clearTimers();
        staff.showCursor(false);
        const stars = starsFor(w.accuracy);
        chime(true);
        ft.msg(`${starText(stars)} Je hebt het hele liedje gespeeld!`, 'good');
        later(playBack, 700);
        ft.button('Nog een keer', start, 'ghost');
        ft.button('▶ Nog eens horen', playBack, 'ghost');
        ft.button('Verder', () => nextStep(stars));
        return;
      }
      ft.msg('');
      hintLater();
    };
    requestAnimationFrame(start);
  }

  // ---------- the end of a lesson ----------
  function finish() {
    clearTimers();
    lightsOff();
    const { lesson } = L;
    const stars = L.scores.length ? Math.round(L.scores.reduce((a, b) => a + b, 0) / L.scores.length) : 3;
    const before = knownAfter(lastDone());
    const days = lesson.n ? store.recordLesson(lesson.n, stars) : store.practisedToday();
    const after = knownAfter(lastDone());
    $('lessonKicker').textContent = lesson.n ? `Les ${lesson.n} · ${lesson.title}` : lesson.title;
    $('lessonDots').innerHTML = lesson.steps.map(() => '<i class="done"></i>').join('');
    $('lessonTitle').textContent = lesson.n === LESSONS.length ? 'Je kunt noten lezen!' : lesson.n ? 'Les klaar!' : 'Herhaling klaar!';
    const body = $('lessonBody');
    body.replaceChildren();
    const party = h('div', 'lesson-done');
    party.innerHTML = `<div class="confetti">${Array.from({ length: 24 }, (_, i) => `<i style="--i:${i}"></i>`).join('')}</div><div class="stars big">${starText(stars)}</div>`;
    body.appendChild(party);
    const newNotes = ['R', 'L'].flatMap((c) => [...after[c]].filter((n) => !before[c].has(n)).map((n) => ({ c, n })));
    if (newNotes.length) {
      body.appendChild(h('p', 'lesson-text', `Nieuwe noten: ${newNotes.map(({ c, n }) => `<span class="chip on ${c === 'L' ? 'bass' : ''}">${n.replace(/\d/, '<sub>$&</sub>')}</span>`).join(' ')}`));
    }
    if (lesson.n === LESSONS.length) body.appendChild(h('p', 'lesson-text', 'Je hebt alle 12 lessen gedaan: je kent de noten in beide sleutels. Lees nu zelf de liedjes, en houd het bij met de herhaling.'));
    body.appendChild(h('p', 'quiet', `${days} ${days === 1 ? 'dag' : 'dagen'} op rij geoefend.${days > 1 ? ' Ga zo door!' : ' Kom morgen terug voor dag 2!'}`));
    const was = new Set(readableSongs(before).map((s) => s.id));
    const unlocked = readableSongs(after).filter((s) => !was.has(s.id));
    if (unlocked.length) {
      body.appendChild(h('h3', '', 'Dit kun je nu zelf lezen:'));
      const row = h('div', 'row wrap');
      for (const s of unlocked) {
        const a = h('a', 'button ghost small', s.title + (s.notes.some((n) => n.hand === 'L') ? ' (rechterhand)' : ''));
        a.href = `#/liedje/${s.id}`;
        row.appendChild(a);
      }
      body.appendChild(row);
    }
    const ft = footer(body);
    ft.button('Nog een keer', () => { L.si = 0; L.scores = []; runStep(); }, 'ghost');
    const next = LESSONS.find((l) => l.n === lesson.n + 1);
    if (lesson.n && next) ft.button(`Les ${next.n}: ${next.title}`, () => { location.hash = `#/les/${next.n}`; });
    else ft.button('Naar de lessen', () => { location.hash = '#/lezen'; });
    chime(true);
  }

  return { enter: enterMap, open };
}
