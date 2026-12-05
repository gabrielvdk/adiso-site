// The 25 built-in songs, all public domain, from easy to harder. Notation: see notation.js.
// Fingers are filled in automatically (fingering.js) unless a note gives one.
import { buildSong } from './notation.js?v=mxaehmsh';

export const LEVELS = [
  { n: 1, title: 'Eerste stappen', text: 'Rechterhand, vijf vingers op vijf toetsen: C D E F G.' },
  { n: 2, title: 'Iets verder reiken', text: 'De hand blijft niet meer op zijn plek, en er komen achtste noten bij.' },
  { n: 3, title: 'Nieuwe plekken en maatsoorten', text: 'Andere handposities, driekwartsmaat en 6/8.' },
  { n: 4, title: 'Kruisen, mollen en de linkerhand', text: 'Voortekens en de bassleutel: de linkerhand doet mee.' },
  { n: 5, title: 'Klassiek', text: 'Bekende klassieke stukken met twee handen.' },
];

const rep = (s, n) => Array(n).fill(s).join(' | ');

const DEFS = [
  // ---------- Niveau 1 ----------
  {
    id: 'mary', level: 1, title: 'Mary Had a Little Lamb', composer: 'Traditioneel (Amerika)', tempo: 90, time: [4, 4],
    tip: 'Je hebt maar drie vingers nodig: 1, 2 en 3, plus vinger 5 voor de G.',
    rh: 'E4q D4q C4q D4q | E4q E4q E4h | D4q D4q D4h | E4q G4q G4h | E4q D4q C4q D4q | E4q E4q E4q E4q | D4q D4q E4q D4q | C4w',
  },
  {
    id: 'haenschen-klein', level: 1, title: 'Hänschen klein', composer: 'Duits kinderliedje', tempo: 90, time: [4, 4],
    tip: 'Duim op C, pink op G. De hand blijft het hele liedje op dezelfde plek.',
    rh: 'G4q E4q E4h | F4q D4q D4h | C4q D4q E4q F4q | G4q G4q G4h | G4q E4q E4h | F4q D4q D4h | C4q E4q G4q G4q | C4w',
  },
  {
    id: 'maneschijn', level: 1, title: 'In de maneschijn', composer: 'Frans volksliedje (Au clair de la lune)', tempo: 90, time: [4, 4],
    tip: 'Let op de halve noten: die duren twee tellen.',
    rh: rep('C4q C4q C4q D4q | E4h D4h | C4q E4q D4q D4q | C4w', 2),
  },
  {
    id: 'largo', level: 1, title: 'Largo uit de Nieuwe Wereld', composer: 'Antonín Dvořák', tempo: 66, time: [4, 4],
    tip: 'Een gestippelde kwartnoot duurt anderhalve tel. Tel rustig mee: 1-en-2-en.',
    rh: rep('E4q. G4e G4h | E4q. D4e C4h', 1) + ' | D4q E4q G4q E4q | D4w | E4q. G4e G4h | E4q. D4e C4h | D4q E4q D4q C4q | C4w',
  },
  {
    id: 'ode-an-die-freude', level: 1, title: 'Ode an die Freude', composer: 'Ludwig van Beethoven', tempo: 80, time: [4, 4],
    tip: 'Bijna alles gaat stapje voor stapje: de volgende noot is meestal de buurtoets.',
    rh: 'E4q E4q F4q G4q | G4q F4q E4q D4q | C4q C4q D4q E4q | E4q. D4e D4h | E4q E4q F4q G4q | G4q F4q E4q D4q | C4q C4q D4q E4q | D4q. C4e C4h',
  },
  // ---------- Niveau 2 ----------
  {
    id: 'kortjakje', level: 2, title: 'Altijd is Kortjakje ziek', composer: 'Frans volksliedje', tempo: 90, time: [4, 4],
    tip: 'De sprong van C naar G is groot: die doe je met vinger 1 en 5.',
    rh: 'C4q C4q G4q G4q | A4q A4q G4h | F4q F4q E4q E4q | D4q D4q C4h | G4q G4q F4q F4q | E4q E4q D4h | G4q G4q F4q F4q | E4q E4q D4h | C4q C4q G4q G4q | A4q A4q G4h | F4q F4q E4q E4q | D4q D4q C4h',
  },
  {
    id: 'alle-meine-entchen', level: 2, title: 'Alle meine Entchen', composer: 'Duits kinderliedje', tempo: 100, time: [4, 4],
    tip: 'De A ligt net buiten de vijf toetsen: rek je pink een beetje.',
    rh: 'C4q D4q E4q F4q | G4h G4h | A4q A4q A4q A4q | G4w | A4q A4q A4q A4q | G4w | F4q F4q F4q F4q | E4h E4h | D4q D4q D4q D4q | C4w',
  },
  {
    id: 'vader-jacob', level: 2, title: 'Vader Jacob', composer: 'Frans volksliedje (Frère Jacques)', tempo: 100, time: [4, 4],
    tip: 'Achtste noten zijn twee keer zo snel als kwartnoten: tel 1-en-2-en.',
    rh: 'C4q D4q E4q C4q | C4q D4q E4q C4q | E4q F4q G4h | E4q F4q G4h | G4e A4e G4e F4e E4q C4q | G4e A4e G4e F4e E4q C4q | C4q G3q C4h | C4q G3q C4h',
  },
  {
    id: 'jingle-bells', level: 2, title: 'Jingle Bells', composer: 'James Lord Pierpont', tempo: 110, time: [4, 4],
    tip: 'Drie keer E, drie keer E: tel goed hoe vaak je dezelfde toets speelt.',
    rh: 'E4q E4q E4h | E4q E4q E4h | E4q G4q C4q. D4e | E4w | F4q F4q F4q. F4e | F4q E4q E4q E4e E4e | E4q D4q D4q E4q | D4h G4h | '
      + 'E4q E4q E4h | E4q E4q E4h | E4q G4q C4q. D4e | E4w | F4q F4q F4q. F4e | F4q E4q E4q E4e E4e | G4q G4q F4q D4q | C4w',
  },
  {
    id: 'london-bridge', level: 2, title: 'London Bridge', composer: 'Engels kinderliedje', tempo: 100, time: [4, 4],
    tip: 'Gestippelde kwart en dan een achtste: lang-kort, als een paardje.',
    rh: 'G4q. A4e G4q F4q | E4q F4q G4h | D4q E4q F4h | E4q F4q G4h | G4q. A4e G4q F4q | E4q F4q G4h | D4h G4h | E4q C4h.',
  },
  // ---------- Niveau 3 ----------
  {
    id: 'yankee-doodle', level: 3, title: 'Yankee Doodle', composer: 'Traditioneel (Amerika)', tempo: 110, time: [4, 4],
    tip: 'De B en G onder de C: je hand moet even naar links.',
    rh: 'C4q C4q D4q E4q | C4q E4q D4q G3q | C4q C4q D4q E4q | C4h B3h | C4q C4q D4q E4q | F4q E4q D4q C4q | B3q G3q A3q B3q | C4h C4h',
  },
  {
    id: 'old-macdonald', level: 3, title: 'Old MacDonald Had a Farm', composer: 'Traditioneel', tempo: 110, time: [4, 4], key: 1,
    tip: 'Nieuwe plek: de duim ligt nu op G. Kijk naar de vingernummers.',
    rh: 'G4q G4q G4q D4q | E4q E4q D4h | B4q B4q A4q A4q | G4h. D4q | G4q G4q G4q D4q | E4q E4q D4h | B4q B4q A4q A4q | G4h. D4e D4e | '
      + 'G4q G4q G4q D4e D4e | G4q G4q G4h | G4e G4e G4q G4e G4e G4q | G4e G4e G4e G4e G4q G4q | G4q G4q G4q D4q | E4q E4q D4h | B4q B4q A4q A4q | G4w',
  },
  {
    id: 'row-your-boat', level: 3, title: 'Row, Row, Row Your Boat', composer: 'Traditioneel', tempo: 70, time: [6, 8],
    tip: '6/8: tel twee keer drie (1-2-3 4-5-6). Een gestippelde kwart is precies een halve maat.',
    rh: 'C4q. C4q. | C4q D4e E4q. | E4q D4e E4q F4e | G4h. | C5e C5e C5e G4e G4e G4e | E4e E4e E4e C4e C4e C4e | G4q F4e E4q D4e | C4h.',
  },
  {
    id: 'happy-birthday', level: 3, title: 'Happy Birthday', composer: 'Mildred en Patty Hill', tempo: 90, time: [3, 4], pickup: 1,
    tip: 'Driekwartsmaat: tel 1-2-3. Het liedje begint met een opmaat, nog voor de eerste tel.',
    rh: 'G4e G4e | A4q G4q C5q | B4h G4e G4e | A4q G4q D5q | C5h G4e G4e | G5q E5q C5q | B4q A4q F5e F5e | E5q C5q D5q | C5h',
  },
  {
    id: 'auld-lang-syne', level: 3, title: 'Auld Lang Syne', composer: 'Schotse melodie', tempo: 80, time: [4, 4], pickup: 1,
    tip: 'Elke maat begint met lang-kort (gestippelde kwart, achtste).',
    rh: 'G3q | C4q. C4e C4q E4q | D4q. C4e D4q E4q | C4q. C4e E4q G4q | A4h. A4q | G4q. E4e E4q C4q | D4q. C4e D4q E4q | C4q. A3e A3q G3q | C4h.',
  },
  // ---------- Niveau 4 ----------
  {
    id: 'amazing-grace', level: 4, title: 'Amazing Grace', composer: 'Traditioneel', tempo: 80, time: [3, 4], key: 1, pickup: 1,
    tip: 'Een boogje tussen twee dezelfde noten (overbinding): houd de toets vast en speel niet opnieuw.',
    rh: 'D4q | G4h B4e G4e | B4h A4q | G4h E4q | D4h D4q | G4h B4e G4e | B4h A4q | D5h.~ | D5h B4q | D5h B4e G4e | B4h A4q | G4h E4q | D4h D4q | G4h B4e G4e | B4h A4q | G4h.',
  },
  {
    id: 'we-wish', level: 4, title: 'We Wish You a Merry Christmas', composer: 'Engels kerstlied', tempo: 110, time: [3, 4], key: 1, pickup: 1,
    tip: 'G-majeur: elke F wordt een Fis, de zwarte toets rechts naast de F. Dat zie je aan het kruis aan het begin.',
    rh: 'D4q | G4q G4e A4e G4e F#4e | E4q E4q E4q | A4q A4e B4e A4e G4e | F#4q D4q D4q | B4q B4e C5e B4e A4e | G4q E4q D4e D4e | E4q A4q F#4q | G4h',
  },
  {
    id: 'stille-nacht', level: 4, title: 'Stille nacht', composer: 'Franz Xaver Gruber', tempo: 60, time: [6, 8],
    tip: 'De linkerhand speelt maar één lange noot per maat. Lees die in de bassleutel.',
    rh: 'G4q. A4e G4q | E4h. | G4q. A4e G4q | E4h. | D5h D5q | B4h. | C5h C5q | G4h. | A4h A4q | C5q. B4e A4q | G4q. A4e G4q | E4h. | '
      + 'A4h A4q | C5q. B4e A4q | G4q. A4e G4q | E4h. | D5h D5q | F5q. D5e B4q | C5h. | E5h. | C5q G4q E4q | G4q. F4e D4q | C4h. | C4h.',
    lh: ['C3', 'C3', 'C3', 'C3', 'G2', 'G2', 'C3', 'C3', 'F2', 'F2', 'C3', 'C3', 'F2', 'F2', 'C3', 'C3', 'G2', 'G2', 'C3', 'C3', 'C3', 'G2', 'C3', 'C3'].map((p) => `${p}h.`).join(' | '),
  },
  {
    id: 'canon', level: 4, title: 'Canon in D (in C)', composer: 'Johann Pachelbel', tempo: 70, time: [4, 4],
    tip: 'Twee handen tegelijk: beide handen spelen steeds samen een halve noot.',
    rh: 'E5h D5h | C5h B4h | A4h G4h | A4h B4h | C5h B4h | A4h G4h | F4h E4h | F4h D4h | C5w',
    lh: rep('C4h G3h | A3h E3h | F3h C3h | F3h G3h', 2) + ' | C3w',
  },
  {
    id: 'greensleeves', level: 4, title: 'Greensleeves', composer: 'Engelse melodie', tempo: 80, time: [3, 4], pickup: 1,
    tip: 'A-mineur klinkt een beetje droevig. Pas op voor de Gis: de zwarte toets rechts naast de G.',
    rh: 'A4q | C5h D5q | E5q. F5e E5q | D5h B4q | G4q. A4e B4q | C5h A4q | A4q. G#4e A4q | B4h G#4q | E4h A4q | '
      + 'C5h D5q | E5q. F5e E5q | D5h B4q | G4q. A4e B4q | C5q. B4e A4q | G#4q. F#4e G#4q | A4h',
  },
  // ---------- Niveau 5 ----------
  {
    id: 'bergkoning', level: 5, title: 'In de hal van de bergkoning', composer: 'Edvard Grieg', tempo: 100, time: [4, 4],
    tip: 'Dis en Bes: een kruis maakt de noot een toets hoger, een mol een toets lager.',
    rh: rep('A3e B3e C4e D4e E4e C4e E4q | D#4e B3e D#4q D4e Bb3e D4q | A3e B3e C4e D4e E4e C4e E4e A4e | G4e E4e C4e E4e G4h', 2),
  },
  {
    id: 'kleine-nachtmusik', level: 5, title: 'Eine kleine Nachtmusik (begin)', composer: 'Wolfgang Amadeus Mozart', tempo: 100, time: [4, 4], key: 1,
    tip: 'Beide handen spelen dezelfde noten, een octaaf uit elkaar. Kijk naar de rusten: even stil!',
    rh: 'G4q re D4e G4q re D4e | G4e D4e G4e B4e D5h | C5q re A4e C5q re A4e | C5e A4e F#4e A4e D4h',
    lh: 'G3q re D3e G3q re D3e | G3e D3e G3e B3e D4h | C4q re A3e C4q re A3e | C4e A3e F#3e A3e D3h',
  },
  {
    id: 'menuet-g', level: 5, title: 'Menuet in G', composer: 'Christian Petzold (Notenboekje voor Anna Magdalena Bach)', tempo: 100, time: [3, 4], key: 1,
    tip: 'De linkerhand houdt elke maat één noot vast (vereenvoudigd). De rechterhand verhuist vaak: kijk naar de vingers.',
    rh: 'D5q G4e A4e B4e C5e | D5q G4q G4q | E5q C5e D5e E5e F#5e | G5q G4q G4q | C5q D5e C5e B4e A4e | B4q C5e B4e A4e G4e | F#4q G4e A4e B4e G4e | A4h. | '
      + 'D5q G4e A4e B4e C5e | D5q G4q G4q | E5q C5e D5e E5e F#5e | G5q G4q G4q | C5q D5e C5e B4e A4e | B4q C5e B4e A4e G4e | A4q B4e A4e G4e F#4e | G4h.',
    lh: ['G3', 'B3', 'C4', 'B3', 'A3', 'G3', 'D3', 'D3', 'G3', 'B3', 'C4', 'B3', 'A3', 'G3', 'D3', 'G2'].map((p) => `${p}h.`).join(' | '),
  },
  {
    id: 'fur-elise', level: 5, title: 'Für Elise (begin)', composer: 'Ludwig van Beethoven', tempo: 50, time: [3, 8], pickup: 0.5,
    tip: 'Het beroemde begin: E en Dis wisselen elkaar af. Daarna nemen de handen het om de beurt van elkaar over.',
    rh: 'E5s D#5s | E5s D#5s E5s B4s D5s C5s | A4e rs C4s E4s A4s | B4e rs E4s G#4s B4s | C5e rs E4s E5s D#5s | '
      + 'E5s D#5s E5s B4s D5s C5s | A4e rs C4s E4s A4s | B4e rs E4s C5s B4s | A4q.',
    lh: 're | rq. | A2s E3s A3s rs re | E2s E3s G#3s rs re | A2s E3s A3s rs re | rq. | A2s E3s A3s rs re | E2s E3s G#3s rs re | A2s E3s A3s rs re',
  },
  {
    id: 'prelude-c', level: 5, title: 'Prelude in C (begin)', composer: 'Johann Sebastian Bach', tempo: 60, time: [4, 4],
    tip: 'Steeds hetzelfde patroon: links twee noten, rechts drie noten die je twee keer speelt.',
    rh: ['G4s C5s E5s', 'A4s D5s F5s', 'G4s D5s F5s', 'G4s C5s E5s'].map((x) => `re ${x} ${x.replace(/s/g, 's')} re ${x} ${x}`).join(' | ') + ' | (E4G4C5)w',
    lh: ['C4s E4e.', 'C4s D4e.', 'B3s D4e.', 'C4s E4e.'].map((x) => `${x} rq ${x} rq`).join(' | ') + ' | (C3C4)w',
  },
];

let cache = null;
/** All built-in songs, parsed and fingered. */
export function builtinSongs() {
  if (!cache) cache = DEFS.map(buildSong);
  return cache;
}
export const DEFINITIONS = DEFS;
