// Everything the app remembers, in the browser's localStorage: settings, progress,
// imported MusicXML songs and note-reading statistics. Nothing leaves the device.

const PREFIX = 'mijn-eerste-piano.';

function load(key, fallback) {
  try {
    const raw = localStorage.getItem(PREFIX + key);
    return raw ? { ...fallback, ...JSON.parse(raw) } : structuredClone(fallback);
  } catch { return structuredClone(fallback); }
}
function save(key, value) {
  try { localStorage.setItem(PREFIX + key, JSON.stringify(value)); return true; }
  catch { return false; }
}

// ---------- Settings ----------
export const DEFAULT_SETTINGS = {
  lights: 'delay',     // 'delay' (after hintDelay seconds), 'mistake', 'always', 'off'
  hintDelay: 2,        // seconds before the key lights up
  names: false,        // Dutch note names under the notes
  fingers: true,       // finger numbers above/below the notes
  metronome: true,
  sound: 'auto',       // 'auto' (keyboard when connected, else tablet), 'tablet', 'keyboard'
  input: 'auto',       // how you play: 'auto', 'midi', 'mic' (microphone), 'keys' (computer keyboard), 'screen'
  micTuning: {},       // the piano as heard by the microphone, per key: { pitch: semitones off } (Instellingen > Stemmen)
  showHand: true,      // step by step: a hand on the keys that follows the song (and finger numbers on the notes)
  tourSeen: false,     // the tutorial has been shown once
};
export const settings = load('settings', DEFAULT_SETTINGS);
export const saveSettings = () => save('settings', settings);

// ---------- Progress per song ----------
// { [songId]: { plan: { [stepId]: true }, stars: { [stepId]: 1..3 }, last: timestamp } }
const progress = load('progress', {});
export function songProgress(id) {
  progress[id] ??= { plan: {}, stars: {} };
  return progress[id];
}
export function markStep(id, step, stars = 0) {
  const p = songProgress(id);
  p.plan[step] = true;
  if (stars) p.stars[step] = Math.max(p.stars[step] ?? 0, stars);
  p.last = Date.now();
  save('progress', progress);
}
/** Best stars for a song: the best "op tempo" result, else the best step-by-step result. */
export function bestStars(id) {
  const s = progress[id]?.stars ?? {};
  return Math.max(0, ...Object.values(s));
}
export function resetProgress(id) { delete progress[id]; save('progress', progress); }

// ---------- Imported songs ----------
const library = load('library', { songs: [] });
export const importedSongs = () => library.songs;
/** Adds or replaces an imported song. Returns false when the browser storage is full. */
export function saveImported(song) {
  const i = library.songs.findIndex((s) => s.id === song.id);
  if (i >= 0) library.songs[i] = song; else library.songs.push(song);
  if (save('library', library)) return true;
  if (i >= 0) return false;
  library.songs.pop();
  return false;
}
/** The example song is added once; after that, deleting it is for good. */
export const exampleSeeded = () => !!library.seeded;
export function markExampleSeeded() { library.seeded = true; save('library', library); }
export function deleteImported(id) {
  library.songs = library.songs.filter((s) => s.id !== id);
  save('library', library);
  resetProgress(id);
}

// ---------- Note reading ----------
// { levels: { [n]: bestAccuracy }, notes: { [clef:step:alter]: [{ok, ms}] (last 6) } }
const reading = load('reading', { levels: {}, notes: {}, fingers: {} });
export const readingStats = () => reading;
export function recordReading(noteKey, ok, ms) {
  const list = (reading.notes[noteKey] ??= []);
  list.push({ ok, ms: Math.round(ms) });
  if (list.length > 6) list.shift();
  save('reading', reading);
}
export function recordReadingLevel(level, accuracy) {
  reading.levels[level] = Math.max(reading.levels[level] ?? 0, accuracy);
  save('reading', reading);
}
export function recordFingerLevel(level, accuracy) {
  reading.fingers[level] = Math.max(reading.fingers[level] ?? 0, accuracy);
  save('reading', reading);
}

// ---------- Note-reading lessons ----------
// { done: { [lessonNumber]: stars }, streak: { last: 'YYYY-MM-DD', days } }
const lessons = load('lessons', { done: {}, streak: { last: '', days: 0 } });
export const lessonProgress = () => lessons;
const dayKey = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
/** Counts today as a practice day: practising on consecutive days makes a streak. */
export function practisedToday() {
  const today = dayKey(new Date());
  const s = lessons.streak;
  if (s.last === today) return s.days;
  const y = new Date(); y.setDate(y.getDate() - 1);
  s.days = s.last === dayKey(y) ? s.days + 1 : 1;
  s.last = today;
  save('lessons', lessons);
  return s.days;
}
/** The streak as it stands today (0 when the last practice day was before yesterday). */
export function currentStreak() {
  const s = lessons.streak;
  const y = new Date(); y.setDate(y.getDate() - 1);
  return s.last === dayKey(new Date()) || s.last === dayKey(y) ? s.days : 0;
}
export function recordLesson(n, stars) {
  lessons.done[n] = Math.max(lessons.done[n] ?? 0, stars);
  save('lessons', lessons);
  return practisedToday();
}
