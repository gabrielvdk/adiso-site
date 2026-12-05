// The tutorial: a short tour along the screens that shows how the app works.
// It starts by itself on the first visit and can be replayed any time with "? Uitleg" in the header.
import { dutchName } from './music.js';
import { chime } from './audio.js';

/** Steps. `route`: screen to show; `target`: element to point at; `play`: a key to try (MIDI pitch). */
const STEPS = (ctx) => [
  {
    route: '#/',
    title: 'Welkom bij Note by Note!',
    text: 'Hier leer je piano spelen, noot voor noot. In een minuutje laten we zien hoe het werkt. Je kunt deze uitleg altijd opnieuw bekijken met de knop <b>? Uitleg</b> bovenaan.',
  },
  {
    route: '#/',
    target: '.inputpick',
    title: 'Hoe speel je?',
    text: () => `Kies hier waarop je speelt. <b>Keyboard</b>: een keyboard of digitale piano met een USB-kabel (in Chrome of Edge). Heeft het lampjes onder de toetsen, zoals de Casio LK? Dan wijst de app de toetsen daar aan. <b>Toetsenbord</b>: speel op je computer. <b>Scherm</b>: tik op de piano op het scherm, handig op een tablet. <b>Microfoon</b>: een piano of keyboard zonder kabel; de app luistert mee. Hij hoort één noot tegelijk, dus speel akkoorden noot voor noot.${ctx.connected() ? ` Je keyboard is verbonden: <b>${ctx.connected()}</b>.` : ''}`,
  },
  {
    route: '#/',
    target: '#keysWrap',
    title: 'Probeer het maar',
    text: () => ({
      midi: 'Onderaan zie je de toetsen van je keyboard. Wat je speelt, licht hier op. Moet je een toets zoeken, dan licht die op, hier en op je keyboard.',
      keys: 'Op elke toets op het scherm staat de letter van je computertoetsenbord: de onderste rij letters (Z, X, C …) is het lage deel, de bovenste rij (Q, W, E …) het hoge deel. Met ◀ ▶ schuif je een octaaf op.',
      screen: 'Tik op de toetsen van de piano op het scherm. Moet je een toets zoeken, dan licht die hier op.',
      mic: 'Onderaan zie je de toetsen van een piano. Wat de microfoon hoort, licht hier op. Moet je een toets zoeken, dan licht die hier op. Speel rustig, één noot tegelijk.',
    }[ctx.mode()] ?? ''),
    play: 60,
    tryText: () => ({ midi: 'Speel de oranje toets op je keyboard: de C.', keys: 'Speel de oranje toets: de C. Druk op de letter <b>Q</b>.', screen: 'Tik op de oranje toets: de C.', mic: 'Speel de middelste C op je piano: de oranje toets op het scherm.' }[ctx.mode()] ?? 'Speel de oranje toets: de C.'),
  },
  {
    route: '#/',
    target: '#continue',
    title: 'Kies een liedje',
    text: 'Er zijn 25 liedjes, van heel makkelijk naar moeilijk. Begin bovenaan. Met deze knop ga je steeds verder waar je gebleven was. Je eigen bladmuziek (MusicXML) voeg je onderaan toe.',
  },
  {
    route: '#/liedje/mary',
    target: '.plan',
    title: 'Het oefenplan',
    text: 'Elk liedje heeft een oefenplan. Volg de stappen: eerst <b>luisteren</b>, dan je <b>hand op de goede plek</b> leggen, dan stap voor stap spelen dan <b>op tempo</b> en tot slot <b>helemaal zelf</b>, zonder metronoom en lampjes. Een vinkje betekent: gedaan.',
  },
  {
    route: '#/liedje/mary',
    target: '#modeSeg',
    title: 'Zelf kiezen hoe je oefent',
    text: '<b>Luisteren</b>: hoor hoe het klinkt. <b>Handpositie</b>: zie waar je vingers horen, met een hand op de toetsen. <b>Stap voor stap</b>: de app wacht op jou. <b>Op tempo</b>: spelen met de metronoom (die zet je uit met de knop ernaast). Maten, nootnamen en vingers vind je onder <b>Opties</b>.',
  },
  {
    route: '#/liedje/mary',
    target: '.staffbox',
    title: 'Noten lezen tijdens het spelen',
    text: () => `De <b>blauwe</b> noot is de noot die je nu speelt. Het cijfertje is de vinger: <b>1 is je duim</b>, 5 je pink. Weet je het na 2 seconden nog niet? Dan licht de goede toets op${ctx.mode() === 'midi' ? ', op het scherm en op je keyboard' : ' op het scherm'}.`,
  },
  {
    route: '#/lezen',
    target: '#nextLesson',
    title: 'Noten leren lezen',
    text: 'Nog nooit noten gelezen? Volg de 12 korte lessen: van de toetsen tot twee balken tegelijk, en elke les eindigt met een liedje. Daaronder kun je vrij oefenen.',
  },
  {
    route: '#/vingers',
    target: '#fingerLevels',
    title: 'Vingers oefenen',
    text: 'Leer welke vinger welk nummer heeft. De app noemt een nummer, jij speelt met die vinger. Probeer niet naar je hand te kijken!',
  },
  {
    route: '#/instellingen',
    target: '.form',
    title: 'Instellingen',
    text: 'Hier kies je wanneer de app helpt met oplichtende toetsen en hoe lang de app wacht voordat hij helpt. Alles wat je oefent wordt alleen in deze browser bewaard.',
  },
  {
    route: '#/',
    target: '#tourBtn',
    title: 'Klaar om te spelen!',
    text: 'Wil je dit later nog eens zien? Klik dan op <b>? Uitleg</b>. Veel plezier!',
    last: true,
  },
];

export function createTour(ctx) {
  const steps = STEPS(ctx);
  let i = -1;
  let spot, card, waiting = null, lit = false;
  const val = (v) => (typeof v === 'function' ? v() : v);

  function build() {
    spot = document.createElement('div');
    spot.className = 'tour-spot';
    card = document.createElement('div');
    card.className = 'tour-card';
    card.setAttribute('role', 'dialog');
    card.setAttribute('aria-live', 'polite');
    card.innerHTML = `<div class="row between"><span class="tour-step"></span><span class="tour-dots"></span></div>
      <h3></h3><p class="tour-text"></p><p class="tour-try" hidden></p>
      <div class="row between"><button class="ghost small" data-a="skip">Overslaan</button>
      <div class="row"><button class="ghost small" data-a="prev">Vorige</button><button class="small" data-a="next">Volgende</button></div></div>`;
    card.addEventListener('click', (e) => {
      const a = e.target.closest('button')?.dataset.a;
      if (a === 'next') go(i + 1);
      else if (a === 'prev') go(i - 1);
      else if (a === 'skip') close();
    });
    document.body.append(spot, card);
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, { passive: true });
  }

  function start() {
    if (!card) build();
    spot.hidden = card.hidden = false;
    go(0);
  }

  function close() {
    if (!card) return;
    i = -1;
    waiting = null;
    spot.hidden = card.hidden = true;
    if (lit) { lit = false; ctx.lightsOff(); }
    ctx.done();
  }

  function go(n) {
    if (n >= steps.length) { close(); location.hash = '#/'; return; }
    if (n < 0) return;
    i = n;
    const s = steps[i];
    waiting = null;
    const show = () => {
      card.querySelector('.tour-step').textContent = `Uitleg ${i + 1} van ${steps.length}`;
      card.querySelector('.tour-dots').innerHTML = steps.map((_, k) => `<i class="${k === i ? 'on' : ''}"></i>`).join('');
      card.querySelector('h3').innerHTML = val(s.title);
      card.querySelector('.tour-text').innerHTML = val(s.text);
      card.querySelector('[data-a="prev"]').hidden = i === 0;
      card.querySelector('[data-a="skip"]').hidden = !!s.last;
      card.querySelector('[data-a="next"]').textContent = s.last ? 'Aan de slag' : i === 0 ? 'Laat zien' : 'Volgende';
      const t = card.querySelector('.tour-try');
      t.hidden = !s.play;
      t.className = 'tour-try';
      if (s.play) {
        t.innerHTML = val(s.tryText);
        waiting = s.play;
        lit = true;
        ctx.lightKey(s.play);
      } else if (lit) { lit = false; ctx.lightsOff(); }
      const target = s.target && document.querySelector(val(s.target));
      target?.scrollIntoView({ block: 'center' });
      place();
      card.querySelector('[data-a="next"]').focus({ preventScroll: true });
    };
    if (s.route && location.hash !== s.route && !(s.route === '#/' && location.hash === '')) {
      location.hash = s.route;
      setTimeout(show, 80); // let the screen draw first
    } else show();
  }

  /** Puts the spotlight on the target and the card next to it, where there is room. */
  function place() {
    if (i < 0 || !card || card.hidden) return;
    const s = steps[i];
    const target = s.target && document.querySelector(val(s.target));
    const cw = card.offsetWidth, ch = card.offsetHeight;
    const vw = window.innerWidth, vh = window.innerHeight;
    if (!target) {
      spot.classList.add('none');
      Object.assign(spot.style, { left: '0px', top: '0px', width: `${vw}px`, height: `${vh}px` });
      Object.assign(card.style, { left: `${(vw - cw) / 2}px`, top: `${Math.max(12, (vh - ch) / 2)}px` });
      return;
    }
    spot.classList.remove('none');
    const r = target.getBoundingClientRect();
    const pad = 8;
    Object.assign(spot.style, { left: `${r.left - pad}px`, top: `${r.top - pad}px`, width: `${r.width + 2 * pad}px`, height: `${r.height + 2 * pad}px` });
    let top = r.bottom + pad + 14;
    if (top + ch > vh - 12) top = r.top - pad - 14 - ch;
    if (top < 12) top = Math.min(vh - ch - 12, Math.max(12, r.top + 12));
    const left = Math.min(vw - cw - 12, Math.max(12, r.left + r.width / 2 - cw / 2));
    Object.assign(card.style, { left: `${left}px`, top: `${top}px` });
  }

  /** A played note: returns true when the tour used it. */
  function note(pitch) {
    if (i < 0 || waiting == null) return false;
    const t = card.querySelector('.tour-try');
    if (pitch === waiting) {
      waiting = null;
      chime(true);
      t.className = 'tour-try good';
      t.textContent = 'Goed zo! Zo werkt het overal in de app.';
      ctx.lightsOff();
      const at = i;
      setTimeout(() => { if (i === at) go(i + 1); }, 1400);
    } else {
      t.className = 'tour-try';
      t.innerHTML = `Dat was een ${dutchName(pitch)}. ${val(steps[i].tryText)}`;
    }
    return false; // the note still sounds and flashes as usual
  }

  function key(e) {
    if (i < 0 || card.hidden) return false;
    if (e.key === 'Escape') { close(); return true; }
    if (e.key === 'Enter' && !/BUTTON|INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) { go(i + 1); return true; }
    return false;
  }

  return { start, close, note, key, get active() { return i >= 0; }, get waiting() { return waiting; } };
}
