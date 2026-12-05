// Connecting a keyboard, step by step. Opens when someone picks "Keyboard" and none is connected.
// You can't close it with a keyboard missing: you either get it connected or pick another way to play.
import { dutchNameWithOctave } from './music.js?v=mxadm6fy';

/**
 * ctx: { midi, touch: boolean, onConnected(), onFallback(mode) }
 * Returns { open(), close(), isOpen() }.
 */
export function createConnectGuide(ctx) {
  const { midi } = ctx;
  let back = null, card = null, timer = null, state = '';

  const h = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };

  function browserName() {
    const ua = navigator.userAgent;
    if (/iPad|iPhone|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return 'ios';
    if (/Edg\//.test(ua)) return 'edge';
    if (/Firefox\//.test(ua)) return 'firefox';
    if (/Chrome\//.test(ua)) return 'chrome';
    if (/Safari\//.test(ua)) return 'safari';
    return 'other';
  }

  /** The way out: other ways to play that need no cable. */
  function fallbacks() {
    const box = h('div', 'connect-fallback');
    box.appendChild(h('p', 'quiet', 'Lukt het niet? Speel dan zo verder:'));
    const row = h('div', 'row wrap');
    const opts = [
      !ctx.touch && ['keys', 'Op het toetsenbord'],
      ['screen', 'Op het scherm tikken'],
      ['mic', 'Met de microfoon'],
    ].filter(Boolean);
    for (const [mode, label] of opts) {
      const b = h('button', 'ghost small', label);
      b.onclick = () => { close(); ctx.onFallback(mode); };
      row.appendChild(b);
    }
    box.appendChild(row);
    return box;
  }

  function steps(active) {
    const list = [
      ['browser', 'Een browser die keyboards kent'],
      ['cable', 'Keyboard aan, kabel erin'],
      ['allow', 'Toestemming geven'],
      ['found', 'Keyboard gevonden'],
      ['test', 'Toets testen'],
    ];
    const at = list.findIndex(([k]) => k === active);
    const ol = h('ol', 'connect-steps');
    list.forEach(([, label], i) => ol.appendChild(h('li', i < at ? 'done' : i === at ? 'on' : '', label)));
    return ol;
  }

  /** Draws one state of the dialog. */
  function render(next, extra = {}) {
    state = next;
    clearTimeout(timer);
    card.replaceChildren();
    card.appendChild(h('p', 'tour-step', 'Keyboard verbinden'));
    const body = h('div');
    const btns = h('div', 'row');
    const stepKey = { browser: 'browser', cable: 'cable', asking: 'allow', denied: 'allow', searching: 'found', test: 'test', done: 'test' }[next];
    card.append(steps(stepKey), body, btns);
    const b = browserName();

    if (next === 'browser') {
      body.innerHTML = b === 'ios'
        ? '<h3>Dit lukt niet op een iPad of iPhone</h3><p>Apple laat websites geen keyboards gebruiken, ook niet in Chrome. Speel op het scherm of laat de app meeluisteren met de microfoon. Wil je met de kabel spelen? Gebruik dan een computer met Chrome of Edge.</p>'
        : `<h3>Deze browser kent geen keyboards</h3><p>${b === 'safari' ? 'Safari' : 'Deze browser'} kan niet met een keyboard praten. Open deze pagina in <b>Chrome</b> of <b>Edge</b> en kies daar weer Keyboard.</p>`;
      if (b !== 'ios') {
        const copy = h('button', '', 'Kopieer het adres');
        copy.onclick = async () => { try { await navigator.clipboard.writeText(location.href); copy.textContent = 'Gekopieerd!'; } catch { copy.textContent = location.href; } };
        btns.appendChild(copy);
      }
      card.appendChild(fallbacks());
      return;
    }

    if (next === 'cable') {
      body.innerHTML = `<h3>Sluit je keyboard aan</h3>
        <p>Zet je keyboard aan en verbind het met een <b>USB-kabel</b> met deze computer. Op het keyboard zit de aansluiting meestal achterop, vaak een vierkante stekker (USB-B) met <i>USB to Host</i> erbij.</p>
        <p class="quiet">Heeft je keyboard alleen ronde MIDI-aansluitingen? Dan heb je een MIDI-naar-USB-kabel nodig.</p>`;
      const go = h('button', '', 'Hij zit erin, verbinden');
      go.onclick = () => ask();
      btns.appendChild(go);
      card.appendChild(fallbacks());
      return;
    }

    if (next === 'asking') {
      body.innerHTML = '<h3>Geef toestemming</h3><p>Je browser vraagt nu, meestal links bovenin, of deze site je MIDI-apparaten mag gebruiken. Klik op <b>Toestaan</b>.</p>';
      return;
    }

    if (next === 'denied') {
      body.innerHTML = `<h3>De browser geeft geen toegang</h3>
        <p>Klik links van het adres bovenin op het slotje of het instellingen-icoon, zet <b>MIDI-apparaten</b> op <b>Toestaan</b> en probeer het opnieuw.</p>
        ${extra.message ? `<p class="quiet">Melding: ${extra.message}</p>` : ''}`;
      const again = h('button', '', 'Opnieuw proberen');
      again.onclick = () => ask();
      btns.appendChild(again);
      card.appendChild(fallbacks());
      return;
    }

    if (next === 'searching') {
      body.innerHTML = `<h3>Keyboard zoeken…</h3>
        <p class="tour-try">Nog geen keyboard gevonden. Zodra je hem aansluit en aanzet, gaat de app vanzelf verder.</p>
        <div class="connect-tips" hidden>
          <p><b>Zie je nog niets? Probeer dit:</b></p>
          <ul>
            <li>Zet het keyboard uit en weer aan.</li>
            <li>Gebruik een andere kabel: sommige USB-kabels kunnen alleen opladen.</li>
            <li>Probeer een andere USB-poort, liefst direct op de computer.</li>
            <li>Sluit andere programma's die het keyboard gebruiken.</li>
            <li>Herlaad deze pagina nadat het keyboard aan staat.</li>
          </ul>
        </div>`;
      const reload = h('button', 'ghost', 'Pagina herladen');
      reload.onclick = () => location.reload();
      btns.appendChild(reload);
      card.appendChild(fallbacks());
      timer = setTimeout(() => { const t = card.querySelector('.connect-tips'); if (t) t.hidden = false; }, 6000);
      return;
    }

    if (next === 'test') {
      body.innerHTML = `<h3>Gevonden: ${midi.name}</h3><p class="tour-try">Druk nu een toets in op je keyboard.</p>`;
      const skip = h('button', 'ghost', 'Overslaan');
      skip.onclick = () => { close(); ctx.onConnected(); };
      btns.appendChild(skip);
      return;
    }

    if (next === 'done') {
      body.innerHTML = `<h3>Het werkt!</h3><p class="tour-try good">Je speelde een ${dutchNameWithOctave(extra.note)}. Je keyboard <b>${midi.name}</b> is verbonden.</p>
        ${midi.canSend ? '<p class="quiet">Heeft je keyboard lampjes onder de toetsen? Test ze hier: bij de liedjes wijzen die lampjes de toetsen aan.</p>' : ''}`;
      if (midi.canSend) {
        const lights = h('button', 'ghost', 'Test de lampjes');
        lights.onclick = () => midi.testLights();
        btns.appendChild(lights);
      }
      const ok = h('button', '', 'Klaar, spelen!');
      ok.onclick = () => { close(); ctx.onConnected(); };
      btns.appendChild(ok);
    }
  }

  async function ask() {
    render('asking');
    try {
      await midi.connect();
    } catch (err) {
      render('denied', { message: err?.message });
      return;
    }
    if (state !== 'asking') return;
    render(midi.name ? 'test' : 'searching');
  }

  // Follow the keyboard while the dialog is open: plugged in, unplugged, the first key.
  const onChange = () => {
    if (!card) return;
    if (midi.name && (state === 'searching' || state === 'cable')) render('test');
    else if (!midi.name && (state === 'test' || state === 'done')) render('searching');
  };
  const onNote = (e) => {
    if (!card || e.detail.type !== 'on') return;
    if (state === 'test' || state === 'searching') render('done', { note: e.detail.note });
  };
  midi.addEventListener('change', onChange);
  midi.addEventListener('note', onNote);

  function open() {
    if (card) return;
    back = h('div', 'modal-back');
    card = h('div', 'tour-card connect-card');
    card.setAttribute('role', 'dialog');
    card.setAttribute('aria-modal', 'true');
    card.setAttribute('aria-label', 'Keyboard verbinden');
    document.body.append(back, card);
    if (!midi.supported) render('browser');
    else if (midi.name) render('test');
    else if (midi.access) render('searching');
    else render('cable');
  }

  function close() {
    clearTimeout(timer);
    back?.remove();
    card?.remove();
    back = card = null;
    state = '';
  }

  return { open, close, isOpen: () => !!card };
}
