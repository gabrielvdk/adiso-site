# adiso.nl

Website van Adiso, uitgever van apps. Statisch, gehost op GitHub Pages.

- `/` en `/en/`: Adiso
- `/notetoself/` en `/en/notetoself/`: Note to Self
- `/notetoself/privacy/` en `/en/notetoself/privacy/`: privacybeleid (Play Store en Google OAuth-verificatie)
- `/plantoshop/` en `/en/plantoshop/`: Plan to Shop (Android, Google Play)
- `/plantoshop/privacy/`, `/plantoshop/account-verwijderen/` (en `/en/plantoshop/privacy/`, `/en/plantoshop/delete-account/`): privacybeleid en account verwijderen (Play Store)
- `/drivetolog/` en `/en/drivetolog/`: Drive to Log (Android, testversie; de knop wijst naar de interne test, bij de lancering vervangen door de winkellink)
- `/drivetolog/privacy/` en `/en/drivetolog/privacy/`: privacybeleid (Google OAuth en later Play Store)
- `/notebynote/` en `/en/notebynote/`: Note by Note (pianoapp in de browser)
- `/notebynote/app/`: de app zelf. Niet hier bewerken: de bron staat in [my-first-piano](https://github.com/gabrielvdk/my-first-piano) (`web/`); kopieer met `node web/publish.mjs ../adiso-site`.
- `/throwtozero/` en `/en/throwtozero/`: Throw to Zero (dartscorebord in de browser)
- `/throwtozero/app/`: de app zelf. Niet hier bewerken: de bron staat in [ThrowToZero](https://github.com/gabrielvdk/ThrowToZero); kopieer met `node publish.mjs ../adiso-site`.
- `/rolltogoal/` en `/en/rolltogoal/`: Roll to Goal (knikkerspel in de browser, ook als Android-app)
- `/rolltogoal/app/`: het spel zelf. Niet hier bewerken: de bron staat lokaal in `marble-run`; bouw en kopieer met `npm run build && node publish.mjs ../adiso-site`.

## Delen (Open Graph)
Elke pagina heeft tags voor een mooie preview bij delen, met een eigen afbeelding per app en taal in `assets/og/`.
- `node tools/og-images.mjs` maakt de afbeeldingen (1200x630) opnieuw met Edge zonder venster; nieuwe app: voeg hem toe aan `APPS` in dat script.
- `node tools/og-tags.mjs` zet de tags op alle pagina's en in de bron van de webapps (ThrowToZero, my-first-piano/web, marble-run). Draai het na het toevoegen van een pagina.

Bezoekers zonder Nederlands in hun browsertalen zien op de Nederlandse pagina's een balkje naar de Engelse versie (`assets/language.js`). Nieuwe Nederlandse pagina: neem dat script op, naast de EN-knop.

Het contactadres staat niet als geheel in de HTML; `assets/contact.js` stelt het in de browser samen (simpele spambescherming zonder server).

## DNS voor adiso.nl (GitHub Pages)
- A-records voor `adiso.nl`: 185.199.108.153, 185.199.109.153, 185.199.110.153, 185.199.111.153
- AAAA-records: 2606:50c0:8000::153, 2606:50c0:8001::153, 2606:50c0:8002::153, 2606:50c0:8003::153
- CNAME `www` → `<github-gebruiker>.github.io`
