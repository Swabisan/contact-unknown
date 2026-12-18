/**
 * One sound effect built on a Web Audio graph: a tone sliding between two pitches with noise
 * mixed in (SoundDef), and the layers a sound can add on top of it: click, body, hold, drive,
 * echo, pitch variation, damage weight and ducking, each scaled by the juice. What one unit of
 * each layer does is SYNTH in the data file.
 *
 * Plain Web Audio, no Phaser: sfx.ts plays it in the game, and the sound lab
 * (scripts/sound-lab.mjs) bundles this same file, so the lab plays what the game plays. With every
 * layer at 0 it is the tone-and-noise recipe sfx.ts has always played.
 */
import { SYNTH, type SoundDef } from '../data/tuning';

export interface Play {
  /** The juice: what every layer is multiplied by (SYNTH.juice in the game). */
  juice: number;
  /** A hit's damage, for the sound's weight. */
  damage?: number;
  /** The gain the sound's duck dips: the music's. */
  duck?: GainNode | null;
  /** No pitch variation: the lab draws a sound's waveform this way, so it holds still. */
  steady?: boolean;
}

/** Each echo comes back quieter than the one before it, so it dies away. */
const MAX_FEEDBACK = 0.9;
/** Where an exponential fade ends: a ramp cannot reach 0. */
const SILENT = 0.001;

const noises = new WeakMap<BaseAudioContext, AudioBuffer>();
/** Three seconds of white noise, made once for each audio context. */
function noise(c: BaseAudioContext): AudioBuffer {
  let buffer = noises.get(c);
  if (!buffer) {
    buffer = c.createBuffer(1, c.sampleRate * 3, c.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    noises.set(c, buffer);
  }
  return buffer;
}

const curves = new Map<number, Float32Array<ArrayBuffer>>();
/** A soft-clipping curve for `drive`, its peak kept at 1; one per twentieth of a unit. */
function curve(drive: number): Float32Array<ArrayBuffer> {
  const key = Math.round(drive * 20);
  let out = curves.get(key);
  if (!out) {
    const steep = 1 + (SYNTH.drive * key) / 20;
    const peak = Math.tanh(steep);
    out = new Float32Array(1024);
    for (let i = 0; i < out.length; i++) out[i] = Math.tanh(((i / (out.length - 1)) * 2 - 1) * steep) / peak;
    curves.set(key, out);
  }
  return out;
}

/** Plays sound `s` into `dest` at time `t`. Returns how long it sounds, its echoes included, in ms. */
export function voice(c: BaseAudioContext, dest: AudioNode, s: SoundDef, t: number, o: Play): number {
  const layer = (v: number | undefined) => (v ?? 0) * o.juice;
  // Weight: a harder hit than weightDamage goes lower, longer and louder; a softer one the other way.
  const w = s.weight && o.damage !== undefined ? Math.max(-1, layer(s.weight) * ((o.damage - SYNTH.weightDamage) / SYNTH.weightSpan)) : 0;
  const pitch = (o.steady ? 1 : 1 + (Math.random() * 2 - 1) * layer(s.vary)) * 2 ** (-SYNTH.weightOctaves * w);
  const len = (s.ms / 1000) * (1 + SYNTH.weightLength * w);
  const volume = Math.min(1, s.volume * (1 + SYNTH.weightVolume * w));
  const hold = layer(s.hold) / 1000;
  const end = t + hold + len;
  const from = Math.max(20, s.from * pitch);
  const to = Math.max(1, s.to * pitch);
  const bright = s.bright ?? SYNTH.bright;

  // Drive saturates everything after the envelope; the echo taps the envelope's output.
  let sink: AudioNode = dest;
  const drive = layer(s.drive);
  if (drive > 0) {
    const shaper = c.createWaveShaper();
    shaper.curve = curve(drive);
    shaper.oversample = '2x';
    shaper.connect(dest);
    sink = shaper;
  }
  const out = c.createGain();
  out.gain.setValueAtTime(volume, t);
  if (hold > 0) out.gain.setValueAtTime(volume, t + hold);
  out.gain.exponentialRampToValueAtTime(SILENT, end);
  out.connect(sink);

  let tail = 0;
  const echo = layer(s.echo);
  if (echo > 0) {
    const delay = c.createDelay(1);
    const back = c.createGain();
    const wet = c.createGain();
    const dull = c.createBiquadFilter();
    delay.delayTime.value = SYNTH.echoMs / 1000;
    back.gain.value = Math.min(MAX_FEEDBACK, echo * SYNTH.echoFeedback);
    wet.gain.value = echo * SYNTH.echoWet;
    dull.type = 'lowpass';
    dull.frequency.value = SYNTH.echoHz;
    out.connect(delay);
    delay.connect(dull);
    dull.connect(back);
    back.connect(delay);
    dull.connect(wet);
    wet.connect(dest);
    // Until the echoes are 40 dB down.
    tail = (SYNTH.echoMs / 1000) * (Math.log(0.01) / Math.log(Math.max(0.05, back.gain.value)));
    if (typeof AudioContext !== 'undefined' && c instanceof AudioContext) setTimeout(() => wet.disconnect(), (end - c.currentTime + tail) * 1000 + 500);
  }

  const osc = c.createOscillator();
  osc.type = s.wave ?? 'square';
  osc.frequency.setValueAtTime(from, t);
  osc.frequency.exponentialRampToValueAtTime(to, end);
  const tone = c.createGain();
  tone.gain.value = 1 - s.noise;
  osc.connect(tone).connect(out);
  osc.start(t);
  osc.stop(end);

  if (s.noise > 0) {
    const src = c.createBufferSource();
    src.buffer = noise(c);
    const filter = c.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(Math.min(20000, from * bright), t);
    filter.frequency.exponentialRampToValueAtTime(Math.max(20, Math.min(20000, to * bright)), end);
    const n = c.createGain();
    n.gain.value = s.noise;
    src.connect(filter).connect(n).connect(out);
    src.start(t);
    src.stop(end);
  }

  const body = layer(s.body);
  if (body > 0) {
    const sub = c.createOscillator();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(Math.max(20, from / 2), t);
    sub.frequency.exponentialRampToValueAtTime(Math.max(20, to / 2), end);
    const g = c.createGain();
    g.gain.value = body;
    sub.connect(g).connect(out);
    sub.start(t);
    sub.stop(end);
  }

  const click = layer(s.click);
  if (click > 0) {
    const src = c.createBufferSource();
    src.buffer = noise(c);
    const filter = c.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = SYNTH.clickHz;
    const g = c.createGain();
    const clickEnd = t + SYNTH.clickMs / 1000;
    g.gain.setValueAtTime(Math.min(1, click * volume * SYNTH.clickGain), t);
    g.gain.exponentialRampToValueAtTime(SILENT, clickEnd);
    src.connect(filter).connect(g).connect(sink);
    src.start(t, Math.random());
    src.stop(clickEnd);
  }

  // setTargetAtTime gets 95% of the way in three time constants.
  const duck = layer(s.duck);
  if (duck > 0 && o.duck) {
    o.duck.gain.setTargetAtTime(Math.max(0, 1 - duck), t, SYNTH.duckInMs / 3000);
    o.duck.gain.setTargetAtTime(1, t + hold + len / 2, SYNTH.duckOutMs / 3000);
  }
  return (hold + len + tail) * 1000;
}
