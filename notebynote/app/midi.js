// Web MIDI connection to the keyboard: input (key presses) and output (sound, Casio key lights).
import { parseMessage } from './music.js?v=mxaehmsh';

/** 0-based channels Casio LK keyboards use for "navigate" key lights (channel 4 right, 3 left). */
export const RIGHT_NAV = 3;
export const LEFT_NAV = 2;
/** How many key lights the keyboard shows at once (the Casio LK drops the oldest beyond about 10). */
export const MAX_LIGHTS = 8;

export class Midi extends EventTarget {
  constructor() {
    super();
    this.access = null;
    this.input = null;
    this.output = null;
    this.lit = new Map(); // pitch -> channel
  }

  get supported() { return 'requestMIDIAccess' in navigator; }
  get name() { return this.input?.name ?? null; }
  get canSend() { return !!this.output; }

  async connect() {
    this.access = await navigator.requestMIDIAccess({ sysex: false });
    this.access.onstatechange = () => this.pick();
    this.pick();
  }

  pick() {
    const ins = [...this.access.inputs.values()];
    const outs = [...this.access.outputs.values()];
    // Skip the software synth Windows offers as an output: it is not the keyboard.
    const usable = (list) => list.filter((p) => p.state === 'connected' && !/wavetable|midi through/i.test(p.name));
    const prefer = (list) => list.find((p) => /casio/i.test(p.name)) ?? list[0] ?? null;
    const input = prefer(usable(ins));
    const outList = usable(outs);
    const base = (name) => name.replace(/\s*\d+$/, '');
    const output = (input && outList.find((p) => base(p.name) === base(input.name))) ?? prefer(outList);
    if (this.input && this.input !== input) this.input.onmidimessage = null;
    this.input = input;
    this.output = output;
    if (input) {
      input.onmidimessage = (e) => {
        const ev = parseMessage(e.data);
        if (!ev) return;
        // Ignore echoes on the navigate channels, if the keyboard ever sends them back.
        if (ev.channel === RIGHT_NAV || ev.channel === LEFT_NAV) return;
        ev.time = e.timeStamp;
        ev.delayMs = performance.now() - e.timeStamp;
        this.dispatchEvent(new CustomEvent('note', { detail: ev }));
      };
    }
    this.lit.clear();
    this.dispatchEvent(new Event('change'));
  }

  send(bytes, at) { try { this.output?.send(bytes, at); } catch { /* port gone */ } }

  playNote(note, ms = 400, channel = 0, delay = 0) {
    const t = performance.now() + delay;
    this.send([0x90 | channel, note, 90], t);
    this.send([0x80 | channel, note, 0], t + ms);
  }

  /**
   * Lights exactly these keys (Map pitch -> channel) and turns off the rest.
   * The Casio keeps only about 10 key lights on: each new one pushes out the oldest. So never ask for
   * more than MAX_LIGHTS; with more, keep the keys nearest the middle (the screen still shows them all).
   */
  setLights(wanted) {
    if (wanted.size > MAX_LIGHTS) {
      wanted = new Map([...wanted].sort((x, y) => Math.abs(x[0] - 64) - Math.abs(y[0] - 64)).slice(0, MAX_LIGHTS));
    }
    for (const [p, ch] of this.lit) if (wanted.get(p) !== ch) this.send([0x80 | ch, p, 0]);
    for (const [p, ch] of wanted) if (this.lit.get(p) !== ch) this.send([0x90 | ch, p, 64]);
    this.lit = new Map(wanted);
  }

  testLights() {
    [60, 62, 64, 65, 67].forEach((n, i) => this.playNote(n, 600, RIGHT_NAV, i * 700));
    [48, 43].forEach((n, i) => this.playNote(n, 600, LEFT_NAV, 3600 + i * 700));
  }
}
