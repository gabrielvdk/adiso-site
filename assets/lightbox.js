// Schermafbeeldingen vergroten: tik op een afbeelding met data-zoom.
// Pijltjes/vegen voor de volgende, Escape of tik ernaast om te sluiten.
(function () {
  const imgs = Array.from(document.querySelectorAll('img[data-zoom]'));
  if (!imgs.length || typeof HTMLDialogElement === 'undefined') return;

  const en = document.documentElement.lang === 'en';
  const t = en
    ? { close: 'Close', prev: 'Previous', next: 'Next', open: 'Enlarge' }
    : { close: 'Sluiten', prev: 'Vorige', next: 'Volgende', open: 'Vergroten' };

  const dlg = document.createElement('dialog');
  dlg.className = 'lightbox';
  dlg.innerHTML = `
    <figure>
      <img alt="">
      <figcaption></figcaption>
    </figure>
    <button class="lb-btn lb-close" type="button" aria-label="${t.close}">✕</button>
    ${imgs.length > 1 ? `
      <button class="lb-btn lb-prev" type="button" aria-label="${t.prev}">‹</button>
      <button class="lb-btn lb-next" type="button" aria-label="${t.next}">›</button>` : ''}
  `;
  document.body.appendChild(dlg);

  const big = dlg.querySelector('img');
  const cap = dlg.querySelector('figcaption');
  let index = 0;

  function show(i) {
    index = (i + imgs.length) % imgs.length;
    const src = imgs[index];
    big.src = src.currentSrc || src.src;
    big.alt = src.alt;
    cap.textContent = src.alt;
  }

  imgs.forEach((img, i) => {
    img.tabIndex = 0;
    img.setAttribute('role', 'button');
    img.setAttribute('aria-label', `${t.open}: ${img.alt}`);
    const open = () => { show(i); dlg.showModal(); };
    img.addEventListener('click', open);
    img.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); }
    });
  });

  dlg.addEventListener('click', (e) => {
    if (e.target.closest('.lb-prev')) return show(index - 1);
    if (e.target.closest('.lb-next')) return show(index + 1);
    if (e.target === big) return; // tik op de afbeelding zelf laat hem open
    dlg.close();
  });

  dlg.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowLeft') show(index - 1);
    if (e.key === 'ArrowRight') show(index + 1);
  });

  // Vegen op een telefoon of tablet
  let startX = null;
  dlg.addEventListener('touchstart', (e) => { startX = e.touches[0].clientX; }, { passive: true });
  dlg.addEventListener('touchend', (e) => {
    if (startX === null) return;
    const dx = e.changedTouches[0].clientX - startX;
    if (Math.abs(dx) > 50 && imgs.length > 1) show(index + (dx < 0 ? 1 : -1));
    startX = null;
  });
})();
