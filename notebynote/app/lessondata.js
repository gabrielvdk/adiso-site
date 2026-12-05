// Leren noten lezen in 12 lessen: the content of the note-reading course (no DOM here, so it can be tested).
//
// The method, for people who have never read music:
// 1. First find your way on the keys (groups of black keys, the letters C to B), without sheet music.
// 2. Then the staff: lines and spaces, higher on paper = higher on the piano.
// 3. Learn a few "landmark" notes really well (middle C, the G of the G clef, high C, the F of the bass clef,
//    bass C, low G) and read everything else from there by step (line → space) or skip (line → line).
// 4. Each lesson adds only a few notes, lets you meet them one by one, read them yourself, and ends with a
//    melody that uses only notes you already know. Afterwards the app plays your melody back.
// Melodies are traditional or long out of copyright.
import { LETTERS } from './music.js?v=mxadm6fy';

/** 'C4' → diatonic step (0 = middle C). */
export function stepOf(name) {
  const m = /^([A-G])(-?\d)$/.exec(name);
  return (Number(m[2]) - 4) * 7 + LETTERS.indexOf(m[1]);
}
const notes = (s) => s.split(' ');

export const LESSONS = [
  {
    n: 1, title: 'De toetsen', sub: 'Waar ligt de C?', learns: [],
    steps: [
      { type: 'intro', title: 'Zwarte toetsen in groepjes',
        text: 'Kijk naar de zwarte toetsen: ze staan om en om in groepjes van <b>twee</b> en <b>drie</b>. Daarmee vind je elke witte toets terug, zonder te tellen. De <b>C</b> ligt altijd net links van een groepje van twee.',
        keys: { letters: [0] } },
      { type: 'find', pc: 0, text: 'Speel alle C\'s die je op het scherm ziet. Zoek steeds een groepje van twee zwarte toetsen: de C ligt er net links van.' },
      { type: 'intro', title: 'C, D en E',
        text: 'Rond het groepje van twee zwarte toetsen liggen drie witte toetsen: <b>C</b>, <b>D</b> en <b>E</b>. De D ligt er precies middenin, tussen de twee zwarte toetsen.',
        keys: { letters: [0, 2, 4] } },
      { type: 'names', pcs: [0, 2, 4], rounds: 9, text: 'Speel de toets die je ziet. Het mag elke C, D of E zijn.' },
      { type: 'melody', names: true, text: 'Je eerste liedje! De letters staan onder de noten, dus je hoeft nog niets te kunnen lezen. Speel ze één voor één.',
        song: { id: 'les-maneschijn', title: 'In de maneschijn', time: [4, 4], rh: 'C4q C4q C4q D4q | E4h D4h | C4q E4q D4q D4q | C4w' } },
    ],
  },
  {
    n: 2, title: 'F, G, A en B', sub: 'Het hele alfabet', learns: [],
    steps: [
      { type: 'intro', title: 'Rond de drie zwarte toetsen',
        text: 'Rond het groepje van drie zwarte toetsen liggen <b>F</b>, <b>G</b>, <b>A</b> en <b>B</b>. Daarna begint het weer opnieuw met C. Het muziekalfabet heeft maar zeven letters: C D E F G A B, en dan weer C.',
        keys: { letters: [5, 7, 9, 11] } },
      { type: 'find', pc: 5, text: 'Speel alle F\'s. De F ligt net links van een groepje van drie zwarte toetsen.' },
      { type: 'intro', title: 'Alle witte toetsen',
        text: 'Nu ken je ze allemaal. Twee herkenningspunten zijn genoeg: <b>C</b> links van twee zwarte, <b>F</b> links van drie zwarte. De rest vind je door een stapje verder te gaan.',
        keys: { letters: [0, 2, 4, 5, 7, 9, 11] } },
      { type: 'names', pcs: [0, 2, 4, 5, 7, 9, 11], rounds: 12, text: 'Speel de toets die je ziet. Zoek eerst het groepje zwarte toetsen.' },
      { type: 'melody', names: true, text: 'Een liedje met zes verschillende toetsen. De letters staan er nog bij.',
        song: { id: 'les-kortjakje-namen', title: 'Altijd is Kortjakje ziek', time: [4, 4], rh: 'C4q C4q G4q G4q | A4q A4q G4h | F4q F4q E4q E4q | D4q D4q C4h' } },
    ],
  },
  {
    n: 3, title: 'De notenbalk', sub: 'Lijnen, vakjes, hoog en laag', learns: [],
    steps: [
      { type: 'intro', title: 'Vijf lijnen',
        text: 'Muziek schrijf je op vijf lijnen: de <b>notenbalk</b>. Een noot staat óp een lijn (de lijn gaat dwars door het bolletje) of in een <b>vakje</b> tussen twee lijnen.',
        staff: { clef: 'R', notes: [{ n: 'E4', label: 'lijn' }, { n: 'F4', label: 'vakje' }, { n: 'G4', label: 'lijn' }, { n: 'A4', label: 'vakje' }] } },
      { type: 'choice', kind: 'linespace', rounds: 6, text: 'Staat de noot op een lijn of in een vakje?' },
      { type: 'intro', title: 'Hoger op papier is hoger op de piano',
        text: 'Hoe hoger de noot op de balk staat, hoe hoger hij klinkt: op de piano ga je dan naar <b>rechts</b>. Van een lijn naar het vakje erboven is precies één witte toets verder.',
        staff: { clef: 'R', notes: notes('C4 D4 E4 F4 G4 A4 B4 C5').map((n) => ({ n })) } },
      { type: 'choice', kind: 'updown', rounds: 8, text: 'Kijk naar de twee noten. Is de tweede hoger, lager of even hoog?' },
      { type: 'melody', names: true, text: 'Kijk tijdens dit liedje hoe de noten op en neer gaan, net als je hand op de toetsen.',
        song: { id: 'les-broodjes-namen', title: 'Warme broodjes (Hot Cross Buns)', time: [4, 4], rh: 'E4h D4h | C4w | E4h D4h | C4w | C4q C4q C4q C4q | D4q D4q D4q D4q | E4h D4h | C4w' } },
    ],
  },
  {
    n: 4, title: 'De middelste C', sub: 'Je eerste herkenningspunt', learns: [['R', 'C4 D4 E4']],
    steps: [
      { type: 'intro', title: 'De middelste C',
        text: 'Dit is de eerste noot die je echt leert lezen: de <b>middelste C</b>. Hij staat onder de balk, op een eigen kort lijntje (een hulplijn). Op de piano is het de C in het midden, meestal recht voor je.',
        staff: { clef: 'R', notes: [{ n: 'C4', label: 'C', cls: 'cur' }] } },
      { type: 'meet', clef: 'R', notes: [{ n: 'C4', text: 'De middelste C, op de hulplijn.' }] },
      { type: 'intro', title: 'Een stapje hoger: D en E',
        text: 'Eén stapje hoger staat de <b>D</b>: hij hangt onder de balk. Nog een stapje: de <b>E</b>, op de onderste lijn. Lijn, vakje, lijn: steeds één witte toets verder.',
        staff: { clef: 'R', notes: [{ n: 'C4', label: 'C' }, { n: 'D4', label: 'D', cls: 'cur' }, { n: 'E4', label: 'E', cls: 'cur' }] } },
      { type: 'meet', clef: 'R', notes: [{ n: 'D4', text: 'De D, net onder de balk.' }, { n: 'E4', text: 'De E, op de onderste lijn.' }] },
      { type: 'read', clef: 'R', pool: notes('C4 D4 E4'), rounds: 10, text: 'Nu zonder namen. Welke noot is het? Speel hem.' },
      { type: 'melody', text: 'Je eerste liedje van blad, zonder letters! Open bolletjes duren langer, maar daar hoef je nu niet op te letten: de app wacht op je.',
        song: { id: 'les-broodjes', title: 'Warme broodjes (Hot Cross Buns)', time: [4, 4], rh: 'E4h D4h | C4w | E4h D4h | C4w | C4q C4q C4q C4q | D4q D4q D4q D4q | E4h D4h | C4w' } },
    ],
  },
  {
    n: 5, title: 'De G-sleutel', sub: 'F en G', learns: [['R', 'F4 G4']],
    steps: [
      { type: 'intro', title: 'De krul wijst de G aan',
        text: 'Het teken vooraan is de <b>G-sleutel</b>. Zijn krul draait om de tweede lijn van onderen: daar staat de <b>G</b>. Dat is je tweede herkenningspunt. Tussen de E en de G, in het vakje, staat de <b>F</b>.',
        staff: { clef: 'R', notes: [{ n: 'E4', label: 'E' }, { n: 'F4', label: 'F', cls: 'cur' }, { n: 'G4', label: 'G', cls: 'cur' }] } },
      { type: 'meet', clef: 'R', notes: [{ n: 'G4', text: 'De G, op de lijn waar de krul van de sleutel omheen draait.' }, { n: 'F4', text: 'De F, in het vakje onder de G.' }] },
      { type: 'read', clef: 'R', pool: notes('C4 D4 E4 F4 G4'), focus: notes('F4 G4'), rounds: 12, text: 'Vijf noten nu. Zoek eerst je herkenningspunten: de C op de hulplijn en de G van de sleutel.' },
      { type: 'melody', text: 'Een beroemde melodie van Beethoven, met precies de vijf noten die je kent.',
        song: { id: 'les-ode', title: 'Ode an die Freude', time: [4, 4], rh: 'E4q E4q F4q G4q | G4q F4q E4q D4q | C4q C4q D4q E4q | E4q. D4e D4h | E4q E4q F4q G4q | G4q F4q E4q D4q | C4q C4q D4q E4q | D4q. C4e C4h' } },
    ],
  },
  {
    n: 6, title: 'Stap of sprong', sub: 'Lezen zonder te tellen', learns: [],
    steps: [
      { type: 'intro', title: 'Kijk hoe ver de volgende noot is',
        text: 'Je hoeft niet elke noot apart te ontcijferen. Kijk hoe ver hij van de vorige af staat. Van een lijn naar het vakje ernaast is een <b>stap</b>: de buurtoets. Van een lijn naar de volgende lijn is een <b>sprong</b>: je slaat één witte toets over.',
        staff: { clef: 'R', notes: [{ n: 'C4', label: 'C' }, { n: 'D4', label: 'stap', cls: 'cur' }, { n: 'E4', label: 'E' }, { n: 'G4', label: 'sprong', cls: 'cur' }] } },
      { type: 'choice', kind: 'stepskip', rounds: 8, pool: notes('C4 D4 E4 F4 G4'), text: 'Is het een stap of een sprong?' },
      { type: 'read', clef: 'R', pool: notes('C4 D4 E4 F4 G4'), rounds: 10, text: 'Lees ze weer zelf. Probeer het steeds sneller.' },
      { type: 'melody', text: 'In dit liedje zitten stappen én sprongen. Kijk vooral naar de sprongen: E naar G, G naar C.',
        song: { id: 'les-jingle', title: 'Jingle Bells', time: [4, 4], rh: 'E4q E4q E4h | E4q E4q E4h | E4q G4q C4q. D4e | E4w | F4q F4q F4q. F4e | F4q E4q E4q E4e E4e | E4q D4q D4q E4q | D4h G4h' } },
    ],
  },
  {
    n: 7, title: 'A, B en de hoge C', sub: 'Je derde herkenningspunt', learns: [['R', 'A4 B4 C5']],
    steps: [
      { type: 'intro', title: 'Verder omhoog',
        text: 'Boven de G gaat het gewoon verder: de <b>A</b> in het vakje, de <b>B</b> op de middelste lijn, en de <b>hoge C</b> in het derde vakje. Die hoge C is je derde herkenningspunt: acht witte toetsen boven de middelste C.',
        staff: { clef: 'R', notes: [{ n: 'G4', label: 'G' }, { n: 'A4', label: 'A', cls: 'cur' }, { n: 'B4', label: 'B', cls: 'cur' }, { n: 'C5', label: 'C', cls: 'cur' }] } },
      { type: 'meet', clef: 'R', notes: [{ n: 'A4', text: 'De A, in het vakje boven de G.' }, { n: 'B4', text: 'De B, op de middelste lijn.' }, { n: 'C5', text: 'De hoge C, in het derde vakje.' }] },
      { type: 'read', clef: 'R', pool: notes('C4 D4 E4 F4 G4 A4 B4 C5'), focus: notes('A4 B4 C5'), rounds: 12, text: 'Een heel octaaf, van C tot C. Gebruik je drie herkenningspunten.' },
      { type: 'melody', text: 'Dit liedje loopt de hele toonladder af, van de hoge C naar de middelste C.',
        song: { id: 'les-joy', title: 'Joy to the World', time: [4, 4], rh: 'C5h B4q. A4e | G4h. F4q | E4h D4h | C4h. rq' } },
      { type: 'melody', text: 'Nu zonder letters: ken je dit liedje nog uit les 2?',
        song: { id: 'les-kortjakje', title: 'Altijd is Kortjakje ziek', time: [4, 4], rh: 'C4q C4q G4q G4q | A4q A4q G4h | F4q F4q E4q E4q | D4q D4q C4h | G4q G4q F4q F4q | E4q E4q D4h | G4q G4q F4q F4q | E4q E4q D4h | C4q C4q G4q G4q | A4q A4q G4h | F4q F4q E4q E4q | D4q D4q C4h' } },
    ],
  },
  {
    n: 8, title: 'Bovenin de balk', sub: 'D, E, F en G', learns: [['R', 'D5 E5 F5 G5']],
    steps: [
      { type: 'intro', title: 'De bovenkant van de balk',
        text: 'Boven de hoge C: de <b>D</b> op de vierde lijn, de <b>E</b> in het bovenste vakje, de <b>F</b> op de bovenste lijn en de <b>G</b> er net boven. Handig om te onthouden: de vijf lijnen zijn van onder naar boven <b>E G B D F</b>.',
        staff: { clef: 'R', notes: [{ n: 'C5', label: 'C' }, { n: 'D5', label: 'D', cls: 'cur' }, { n: 'E5', label: 'E', cls: 'cur' }, { n: 'F5', label: 'F', cls: 'cur' }, { n: 'G5', label: 'G', cls: 'cur' }] } },
      { type: 'meet', clef: 'R', notes: [{ n: 'D5', text: 'De D, op de vierde lijn.' }, { n: 'E5', text: 'De E, in het bovenste vakje.' }, { n: 'F5', text: 'De F, op de bovenste lijn.' }, { n: 'G5', text: 'De G, net boven de balk.' }] },
      { type: 'read', clef: 'R', pool: notes('E4 F4 G4 A4 B4 C5 D5 E5 F5 G5'), focus: notes('D5 E5 F5 G5'), rounds: 12, text: 'De hele balk. Kijk eerst: staat hij bij de G, bij de hoge C of helemaal bovenaan?' },
      { type: 'melody', text: 'Kortjakje nog een keer, maar nu hoger: het begint op de G. Hetzelfde liedje, een andere plek op de balk.',
        song: { id: 'les-kortjakje-g', title: 'Altijd is Kortjakje ziek (hoog)', time: [4, 4], rh: 'G4q G4q D5q D5q | E5q E5q D5h | C5q C5q B4q B4q | A4q A4q G4h | D5q D5q C5q C5q | B4q B4q A4h | D5q D5q C5q C5q | B4q B4q A4h | G4q G4q D5q D5q | E5q E5q D5h | C5q C5q B4q B4q | A4q A4q G4h' } },
    ],
  },
  {
    n: 9, title: 'De bassleutel', sub: 'Voor de linkerhand', learns: [['L', 'F3 G3 A3 B3 C4']],
    steps: [
      { type: 'intro', title: 'Een nieuwe sleutel',
        text: 'De linkerhand leest meestal uit de <b>bassleutel</b>, of F-sleutel. Zijn twee puntjes staan om de vierde lijn van onderen: daar staat de <b>F</b>, onder de middelste C. Let op: dezelfde plek op de balk betekent hier dus een andere noot!',
        staff: { clef: 'L', notes: [{ n: 'F3', label: 'F', cls: 'cur' }] } },
      { type: 'intro', title: 'De middelste C, nu bovenaan',
        text: 'Van de F ga je met stapjes omhoog: <b>G</b>, <b>A</b> op de bovenste lijn, <b>B</b> erboven, en dan de <b>middelste C</b> op een hulplijn boven de balk. Dezelfde toets als in les 4, alleen een andere plek op papier.',
        staff: { clef: 'L', notes: [{ n: 'F3', label: 'F' }, { n: 'G3', label: 'G' }, { n: 'A3', label: 'A' }, { n: 'B3', label: 'B' }, { n: 'C4', label: 'C', cls: 'cur' }] } },
      { type: 'meet', clef: 'L', notes: [{ n: 'F3', text: 'De F, tussen de twee puntjes van de sleutel.' }, { n: 'G3', text: 'De G, in het vakje boven de F.' }, { n: 'A3', text: 'De A, op de bovenste lijn.' }, { n: 'B3', text: 'De B, net boven de balk.' }, { n: 'C4', text: 'De middelste C, op de hulplijn boven de balk.' }] },
      { type: 'read', clef: 'L', pool: notes('F3 G3 A3 B3 C4'), rounds: 12, text: 'Lees de bassleutel. Je herkenningspunten: de F van de sleutel en de middelste C.' },
      { type: 'melody', text: 'Een liedje dat je kent, nu met de linkerhand in de bassleutel.',
        song: { id: 'les-maneschijn-links', title: 'In de maneschijn (links)', time: [4, 4], lh: 'F3q F3q F3q G3q | A3h G3h | F3q A3q G3q G3q | F3w | F3q F3q F3q G3q | A3h G3h | F3q A3q G3q G3q | F3w' } },
    ],
  },
  {
    n: 10, title: 'Bas: C tot F', sub: 'De bas-C', learns: [['L', 'C3 D3 E3']],
    steps: [
      { type: 'intro', title: 'De bas-C',
        text: 'In het tweede vakje van onderen staat de <b>bas-C</b>: precies een octaaf onder de middelste C. Daarboven de <b>D</b> op de middelste lijn en de <b>E</b> in het vakje, en dan ben je weer bij de F.',
        staff: { clef: 'L', notes: [{ n: 'C3', label: 'C', cls: 'cur' }, { n: 'D3', label: 'D', cls: 'cur' }, { n: 'E3', label: 'E', cls: 'cur' }, { n: 'F3', label: 'F' }] } },
      { type: 'meet', clef: 'L', notes: [{ n: 'C3', text: 'De bas-C, in het tweede vakje.' }, { n: 'D3', text: 'De D, op de middelste lijn.' }, { n: 'E3', text: 'De E, in het vakje onder de F.' }] },
      { type: 'read', clef: 'L', pool: notes('C3 D3 E3 F3 G3 A3 B3 C4'), focus: notes('C3 D3 E3'), rounds: 12, text: 'Een heel octaaf in de bassleutel, van de bas-C tot de middelste C.' },
      { type: 'melody', text: 'Beethoven nog een keer, nu met links en een octaaf lager.',
        song: { id: 'les-ode-links', title: 'Ode an die Freude (links)', time: [4, 4], lh: 'E3q E3q F3q G3q | G3q F3q E3q D3q | C3q C3q D3q E3q | E3q. D3e D3h | E3q E3q F3q G3q | G3q F3q E3q D3q | C3q C3q D3q E3q | D3q. C3e C3h' } },
    ],
  },
  {
    n: 11, title: 'Onderin de bas', sub: 'G, A en B', learns: [['L', 'G2 A2 B2']],
    steps: [
      { type: 'intro', title: 'De onderste lijn',
        text: 'De onderste lijn van de bassleutel is de <b>G</b>. Daarboven de <b>A</b> in het vakje en de <b>B</b> op de tweede lijn. Handig: de lijnen van de bassleutel zijn van onder naar boven <b>G B D F A</b>.',
        staff: { clef: 'L', notes: [{ n: 'G2', label: 'G', cls: 'cur' }, { n: 'A2', label: 'A', cls: 'cur' }, { n: 'B2', label: 'B', cls: 'cur' }, { n: 'C3', label: 'C' }] } },
      { type: 'meet', clef: 'L', notes: [{ n: 'G2', text: 'De G, op de onderste lijn.' }, { n: 'A2', text: 'De A, in het onderste vakje.' }, { n: 'B2', text: 'De B, op de tweede lijn.' }] },
      { type: 'read', clef: 'L', pool: notes('G2 A2 B2 C3 D3 E3 F3 G3 A3 B3 C4'), focus: notes('G2 A2 B2'), rounds: 14, text: 'De hele basbalk. Zoek eerst je herkenningspunt: de lage G, de bas-C, de F of de middelste C.' },
      { type: 'melody', text: 'Joy to the World, maar nu met links: van de middelste C helemaal naar beneden.',
        song: { id: 'les-joy-links', title: 'Joy to the World (links)', time: [4, 4], lh: 'C4h B3q. A3e | G3h. F3q | E3h D3h | C3h. rq' } },
      { type: 'melody', text: 'Kortjakje in de diepte: begin op de lage G.',
        song: { id: 'les-kortjakje-laag', title: 'Altijd is Kortjakje ziek (laag)', time: [4, 4], lh: 'G2q G2q D3q D3q | E3q E3q D3h | C3q C3q B2q B2q | A2q A2q G2h' } },
    ],
  },
  {
    n: 12, title: 'Twee balken samen', sub: 'Lezen als een pianist', learns: [],
    steps: [
      { type: 'intro', title: 'Rechts boven, links onder',
        text: 'Bij piano lees je twee balken tegelijk: boven de G-sleutel voor de rechterhand, onder de bassleutel voor de linkerhand. De middelste C staat precies tussen de twee balken in. Kijk dus altijd eerst: welke balk, welke sleutel?',
        staff: { clef: 'RL', notes: [{ n: 'C3', label: 'bas-C' }, { n: 'F3', label: 'F' }, { n: 'C4', label: 'middelste C', cls: 'cur', hand: 'R' }, { n: 'G4', label: 'G' }, { n: 'C5', label: 'hoge C' }] } },
      { type: 'read', clef: 'RL', pool: notes('C4 D4 E4 F4 G4 A4 B4 C5'), poolL: notes('C3 D3 E3 F3 G3 A3 B3'), rounds: 14, text: 'Noten uit beide balken door elkaar. Kijk eerst naar de sleutel!' },
      { type: 'melody', text: 'Je eerste stuk met twee handen. Links speel je lange noten, rechts de melodie. Speel ze tegelijk als ze onder elkaar staan.',
        song: { id: 'les-ode-samen', title: 'Ode an die Freude (twee handen)', time: [4, 4], rh: 'E4q E4q F4q G4q | G4q F4q E4q D4q | C4q C4q D4q E4q | E4q. D4e D4h', lh: 'C3w | G2w | C3w | G2h C3h' } },
    ],
  },
];

/** Notes you know after finishing lessons 1..n: { R: Set of names, L: Set of names }. */
export function knownAfter(n) {
  const known = { R: new Set(), L: new Set() };
  for (const l of LESSONS) {
    if (l.n > n) break;
    for (const [clef, list] of l.learns) for (const name of notes(list)) known[clef].add(name);
  }
  return known;
}
