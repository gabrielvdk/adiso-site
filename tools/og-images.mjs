// Deelafbeeldingen (Open Graph, 1200x630) voor adiso.nl, per app en per taal.
// Gebruik: node tools/og-images.mjs   (maakt assets/og/*.png met Edge zonder venster)
// Nieuwe app? Voeg hem toe aan APPS hieronder en draai het script opnieuw.
import { writeFileSync, mkdirSync, existsSync, statSync, readFileSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';

const site = join(dirname(fileURLToPath(import.meta.url)), '..');
const asset = (f) => pathToFileURL(join(site, 'assets', f)).href;
const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const W = 1200, H = 630;

export const APPS = {
  notetoself: { name: 'Note to Self', icon: 'notetoself-icon.png', shot: { nl: 'nts-phone-nl.png', en: 'nts-phone-en.png' }, phone: true,
    tag: { nl: ['Uit je hoofd.', 'In je inbox.'], en: ['Out of your head.', 'Into your inbox.'] } },
  plantoshop: { name: 'Plan to Shop', icon: 'plantoshop-icon.png', shot: { nl: 'pts-phone-nl.png', en: 'pts-phone-nl.png' }, phone: true,
    tag: { nl: ['Plan je menu.', 'Winkel op volgorde.'], en: ['Plan your menu.', 'Shop in order.'] } },
  notebynote: { name: 'Note by Note', icon: 'notebynote-icon.svg', shot: { nl: 'nbn-play.png', en: 'nbn-play.png' },
    tag: { nl: ['Lees de noot.', 'Speel de toets.'], en: ['Read the note.', 'Play the key.'] } },
  throwtozero: { name: 'Throw to Zero', icon: 'throwtozero-icon.svg', shot: { nl: 'tz-play.png', en: 'tz-play.png' },
    tag: { nl: ['Gooi.', 'Wij tellen.'], en: ['You throw.', 'We count.'] } },
  rolltogoal: { name: 'Roll to Goal', icon: 'rolltogoal-icon.svg', shot: { nl: 'rtg-play.png', en: 'rtg-play.png' },
    tag: { nl: ['Veeg de bal.', 'Haal de finish.'], en: ['Swipe the ball.', 'Reach the goal.'] } },
  drivetolog: { name: 'Drive to Log', icon: 'drivetolog-icon.svg', shot: { nl: 'dtl-phone-nl.png', en: 'dtl-phone-nl.png' }, phone: true, soon: true,
    tag: { nl: ['Jij rijdt.', 'De app noteert.'], en: ['You drive.', 'The app logs.'] } },
};

const FONT = `@font-face{font-family:Figtree;src:url('${asset('fonts/figtree-latin.woff2')}') format('woff2');font-weight:300 900}
@font-face{font-family:Figtree;src:url('${asset('fonts/figtree-latin-ext.woff2')}') format('woff2');font-weight:300 900;unicode-range:U+0100-02BA,U+1E00-1EFF}
html,body{margin:0;width:${W}px;height:${H}px;overflow:hidden;font-family:Figtree,sans-serif}`;

function appPage(app, lang) {
  const shot = app.phone
    ? `<img class="phone" src="${asset(app.shot[lang])}">`
    : `<img class="wide" src="${asset(app.shot[lang])}">`;
  return `<!doctype html><html><head><meta charset="utf-8"><style>${FONT}
body{background:#1E5EFF;color:#fff;position:relative}
.left{position:absolute;left:72px;top:64px;bottom:56px;width:${app.phone ? 640 : 520}px;display:flex;flex-direction:column}
.icon{width:120px;height:120px;border-radius:28px;box-shadow:0 10px 30px rgba(0,0,0,.25)}
.name{margin-top:30px;font-size:34px;font-weight:700;opacity:.92}
h1{margin:10px 0 0;font-size:${app.phone ? 64 : 58}px;line-height:1.05;font-weight:800;letter-spacing:-0.02em}
h1 span{display:block;color:#FF6A1F}
.site{margin-top:auto;font-size:26px;font-weight:700;opacity:.85;display:flex;align-items:center;gap:12px}
.site i{width:14px;height:14px;background:#FF6A1F;display:inline-block}
.wide{position:absolute;left:640px;top:96px;width:720px;border-radius:18px;box-shadow:0 18px 50px rgba(0,0,0,.35)}
.phone{position:absolute;right:80px;top:64px;width:300px;border-radius:36px;box-shadow:0 18px 50px rgba(0,0,0,.35)}
</style></head><body>
<div class="left"><img class="icon" src="${asset(app.icon)}"><div class="name">${app.name}</div>
<h1>${app.tag[lang][0]}<span>${app.tag[lang][1]}</span></h1><div class="site"><i></i>adiso.nl</div></div>${shot}
</body></html>`;
}

function homePage(lang) {
  const h = lang === 'nl' ? 'Kleine apps die één ding<br>heel goed doen' : 'Small apps that do<br>one thing really well';
  const sub = lang === 'nl' ? 'Snel, eerlijk over je privacy en zonder advertenties.' : 'Fast, honest about your privacy and free of ads.';
  const icons = Object.values(APPS).filter((a) => !a.soon).map((a) => `<img src="${asset(a.icon)}">`).join('');
  return `<!doctype html><html><head><meta charset="utf-8"><style>${FONT}
body{background:#fff;color:#1A1B21;padding:64px 72px;box-sizing:border-box}
.logo{height:64px}
h1{margin:36px 0 0;font-size:66px;line-height:1.06;font-weight:800;letter-spacing:-0.02em}
h1 b{color:#FF6A1F}
p{margin:18px 0 0;font-size:28px;color:#4A4F5C}
.icons{position:absolute;left:72px;bottom:56px;display:flex;gap:22px}
.icons img{width:92px;height:92px;border-radius:22px}
</style></head><body><img class="logo" src="${asset('adiso.svg')}">
<h1>${h}<b>.</b></h1><p>${sub}</p><div class="icons">${icons}</div></body></html>`;
}

const tmp = join(tmpdir(), 'adiso-og');
rmSync(tmp, { recursive: true, force: true });
mkdirSync(tmp, { recursive: true });
const outDir = join(site, 'assets', 'og');
mkdirSync(outDir, { recursive: true });
const sleep = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
let n = 0;

function render(name, html) {
  const page = join(tmp, `${name}.html`), out = join(outDir, `${name}.png`);
  writeFileSync(page, html);
  rmSync(out, { force: true });
  // own profile per call, so a running Edge window doesn't swallow the request
  execFileSync(EDGE, ['--headless=new', '--hide-scrollbars', `--user-data-dir=${join(tmp, 'profile' + n++)}`,
    `--window-size=${W},${H}`, '--virtual-time-budget=2000', `--screenshot=${out}`, pathToFileURL(page).href], { stdio: 'ignore' });
  const until = Date.now() + 15000;
  while (!existsSync(out) || statSync(out).size === 0) {
    if (Date.now() > until) throw new Error(`${out}: niet gemaakt`);
    sleep(100);
  }
  sleep(150);
  const b = readFileSync(out);
  if (b.readUInt32BE(16) !== W || b.readUInt32BE(20) !== H) throw new Error(`${out}: verkeerde maat`);
  console.log(`assets/og/${name}.png`);
}

for (const lang of ['nl', 'en']) {
  render(`adiso-${lang}`, homePage(lang));
  for (const [id, app] of Object.entries(APPS)) render(`${id}-${lang}`, appPage(app, lang));
}
