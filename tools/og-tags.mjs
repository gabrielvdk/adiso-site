// Zet Open Graph- en Twitter-tags (voor mooie previews bij delen) op elke pagina.
// Gebruik: node tools/og-tags.mjs
// Titel en omschrijving komen uit de pagina zelf; de afbeelding is assets/og/<app>-<taal>.png
// (maak die met tools/og-images.mjs). Draai opnieuw na het toevoegen of hernoemen van pagina's:
// het blok tussen <!-- og:start --> en <!-- og:end --> wordt elke keer vervangen.
// De webapps zelf worden ook in hun bron bijgewerkt, anders verdwijnen de tags bij de volgende publicatie.
import { readFileSync, writeFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, dirname, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const site = join(dirname(fileURLToPath(import.meta.url)), '..');
const BASE = 'https://adiso.nl/';
const APPS = ['notetoself', 'plantoshop', 'notebynote', 'throwtozero', 'rolltogoal', 'drivetolog'];
const NAMES = { notetoself: 'Note to Self', plantoshop: 'Plan to Shop', notebynote: 'Note by Note', throwtozero: 'Throw to Zero', rolltogoal: 'Roll to Goal', drivetolog: 'Drive to Log', adiso: 'Adiso' };

// web-app sources outside this repo: <source file> -> <path on the site>
const SOURCES = {
  '../ThrowToZero/index.html': 'throwtozero/app/',
  '../my-first-piano/web/index.html': 'notebynote/app/',
  '../marble-run/index.html': 'rolltogoal/app/',
};

const attr = (s) => s.replace(/&(?!(amp|lt|gt|quot|#\d+);)/g, '&amp;').replace(/"/g, '&quot;');

function pages(dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    if (name.startsWith('.') || name === 'tools' || name === 'node_modules') continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...pages(p));
    else if (name === 'index.html') out.push(p);
  }
  return out;
}

/** The Open Graph block for a page living at `path` (e.g. "en/throwtozero/"). */
function block(html, path) {
  const segs = path.split('/').filter(Boolean);
  const en = segs[0] === 'en';
  const lang = en ? 'en' : 'nl';
  const app = APPS.find((a) => segs.includes(a)) || 'adiso';
  const isApp = segs[segs.length - 1] === 'app';
  let title = (html.match(/<title>([^<]*)<\/title>/) || [])[1] || NAMES[app];
  let desc = (html.match(/<meta name="description" content="([^"]*)"/) || [])[1];
  if (!desc) {
    // a web app without its own description: borrow the product page's
    const product = join(site, en ? 'en' : '', app, 'index.html');
    desc = existsSync(product) ? (readFileSync(product, 'utf8').match(/<meta name="description" content="([^"]*)"/) || [])[1] : '';
  }
  if (isApp && !title.includes('–')) title = `${title} – ${lang === 'nl' ? 'speel in je browser' : 'play in your browser'}`;
  const img = `${BASE}assets/og/${app}-${lang}.png`;
  const alt = app === 'adiso' ? 'Adiso: kleine apps die één ding heel goed doen' : `${NAMES[app]}`;
  return [
    '<!-- og:start -->',
    `<meta property="og:type" content="website">`,
    `<meta property="og:site_name" content="Adiso">`,
    `<meta property="og:title" content="${attr(title)}">`,
    desc ? `<meta property="og:description" content="${attr(desc)}">` : '',
    `<meta property="og:url" content="${BASE}${path}">`,
    `<meta property="og:image" content="${img}">`,
    `<meta property="og:image:width" content="1200">`,
    `<meta property="og:image:height" content="630">`,
    `<meta property="og:image:alt" content="${attr(alt)}">`,
    `<meta property="og:locale" content="${lang === 'nl' ? 'nl_NL' : 'en_GB'}">`,
    `<meta name="twitter:card" content="summary_large_image">`,
    '<!-- og:end -->',
  ].filter(Boolean).map((l) => '  ' + l).join('\n');
}

function apply(file, path) {
  let html = readFileSync(file, 'utf8');
  const tags = block(html, path);
  if (html.includes('<!-- og:start -->')) {
    html = html.replace(/[ \t]*<!-- og:start -->[\s\S]*?<!-- og:end -->/, tags.trimStart().replace(/^/, '  '));
  } else {
    html = html.replace(/(\s*)<\/head>/, `\n${tags}$1</head>`);
  }
  writeFileSync(file, html);
  console.log(`${path || '/'}  <-  ${relative(site, file)}`);
}

for (const file of pages(site)) {
  const rel = relative(site, dirname(file)).split('\\').join('/');
  apply(file, rel ? rel + '/' : '');
}
for (const [src, path] of Object.entries(SOURCES)) {
  const file = resolve(site, src);
  if (existsSync(file)) apply(file, path);
  else console.log(`(overgeslagen, niet gevonden: ${src})`);
}
