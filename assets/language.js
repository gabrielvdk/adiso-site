// Balkje op de Nederlandse pagina's voor bezoekers zonder Nederlands in hun browsertalen.
// Er wordt niet doorgestuurd. Wegklikken, of zelf op NL klikken, wordt onthouden.
(function () {
  const link = document.querySelector('a.lang[hreflang="en"]');
  const langs = navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language || ''];
  if (!link || langs.some((l) => /^nl\b/i.test(l))) return;

  const KEY = 'adiso-language-bar';
  const remember = () => { try { localStorage.setItem(KEY, 'hidden'); } catch (e) { /* opslag geblokkeerd */ } };
  try { if (localStorage.getItem(KEY)) return; } catch (e) { /* opslag geblokkeerd */ }

  // Vanaf een Engelse pagina op NL geklikt: dan is Nederlands een bewuste keuze
  if (document.referrer.startsWith(location.origin + '/en/')) return remember();

  const bar = document.createElement('div');
  bar.className = 'language-bar';
  bar.lang = 'en';
  bar.setAttribute('role', 'region');
  bar.setAttribute('aria-label', 'Language');

  const go = document.createElement('a');
  go.href = link.href;
  go.hreflang = 'en';
  go.textContent = 'View this page in English →';

  const close = document.createElement('button');
  close.type = 'button';
  close.setAttribute('aria-label', 'Close');
  close.textContent = '✕';
  close.addEventListener('click', () => { remember(); bar.remove(); });

  bar.append(go, close);
  document.body.prepend(bar);
})();
