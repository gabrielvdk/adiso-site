// One entry point for every song file the app can import into "Mijn liedjes":
// MusicXML (.musicxml .xml .mxl), MuseScore (.mscz .mscx), MIDI (.mid .midi), ABC (.abc) and MusiCAD (.mc).
// readSongFile() recognises the format (by content first, then by name) and returns the ways to use the file.
import { musicXmlText, partsOf, importMusicXml } from './musicxml.js?v=mxaetbu7';
import { mscxText, msczChoices, importMscx } from './mscz.js?v=mxaetbu7';
import { midiChoices, importMidi } from './midifile.js?v=mxaetbu7';
import { abcChoices, importAbc } from './abc.js?v=mxaetbu7';
import { musicadText, musicadChoices, importMusicad } from './musicad.js?v=mxaetbu7';
import { isZip, openZip, decodeText } from './zip.js?v=mxaetbu7';

/** Short name of each format, shown on the song card. */
export const FORMAT_NAMES = { musicxml: 'MusicXML', mscz: 'MuseScore', midi: 'MIDI', abc: 'ABC', musicad: 'MusiCAD' };

/** Which format a file is: 'musicxml' | 'mscz' | 'midi' | 'abc' | 'musicad'. */
export function detectFormat(name, u8) {
  const ext = (/\.([^.]+)$/.exec(name ?? '')?.[1] ?? '').toLowerCase();
  const head = String.fromCharCode(...u8.subarray(0, 4));
  if (head === 'MThd' || (head === 'RIFF' && ['mid', 'midi', 'rmi', 'kar'].includes(ext))) return 'midi';
  if (isZip(u8)) {
    try { return openZip(u8).names.some((n) => /\.mscx$/i.test(n)) ? 'mscz' : 'musicxml'; } catch { return ext === 'mscz' ? 'mscz' : 'musicxml'; }
  }
  const text = decodeText(u8.subarray(0, 4000)).replace(/^\uFEFF/, '');
  if (/<museScore[\s>]/.test(text)) return 'mscz';
  if (/<score-(partwise|timewise)[\s>]/.test(text)) return 'musicxml';
  if (/^\s*(?:!.*\n\s*)*melodie\s+"/i.test(text)) return 'musicad';
  if (/^\s*(?:%.*\n\s*)*X:\s*\d|^K:/m.test(text) || ext === 'abc') return 'abc';
  const byExt = { mid: 'midi', midi: 'midi', kar: 'midi', mscz: 'mscz', mscx: 'mscz', mxl: 'musicxml', musicxml: 'musicxml', xml: 'musicxml', abc: 'abc', mc: 'musicad' }[ext];
  if (byExt) return byExt;
  throw new Error('Dit bestandstype ken ik niet. Gebruik MusicXML, MuseScore, MIDI, ABC of MusiCAD.');
}

/**
 * Reads a song file: { format, choices:[{value, label}], build(choice, id?) -> song }.
 * The first choice is the best guess; with more than one, the app lets you pick.
 */
export async function readSongFile(name, bytes) {
  const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const format = detectFormat(name, u8);
  const fileName = name ?? '';
  if (format === 'musicxml') {
    const xml = await musicXmlText(u8);
    const parts = partsOf(xml).filter((p) => p.notes > 0);
    const choices = parts.map((p) => ({ value: String(p.index), label: `${p.name} (${p.staves > 1 ? 'twee handen' : 'één notenbalk'}, ${p.notes} noten)` }));
    if (!choices.length) choices.push({ value: '0', label: 'Partij 1' });
    return { format, choices, build: (choice, id) => importMusicXml(xml, { part: Number(choice), id, fileName }) };
  }
  if (format === 'mscz') {
    const xml = await mscxText(u8);
    return { format, choices: msczChoices(xml), build: (choice, id) => importMscx(xml, { choice, id, fileName }) };
  }
  if (format === 'midi') {
    return { format, choices: midiChoices(u8), build: (choice, id) => importMidi(u8, { choice, id, fileName }) };
  }
  if (format === 'abc') {
    const text = decodeText(u8);
    return { format, choices: abcChoices(text), build: (choice, id) => importAbc(text, { choice, id, fileName }) };
  }
  const text = musicadText(u8);
  return { format, choices: musicadChoices(text), build: (choice, id) => importMusicad(text, { choice, id, fileName }) };
}
