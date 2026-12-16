/**
 * Sound effects synthesized with Web Audio, so there are no files to load yet: each one is a
 * tone sliding between two pitches with some noise mixed in (SOUNDS in the data file). Real
 * jsfxr sounds can replace these later behind the same play(id). It also starts the music
 * loop (music.ts) on the same audio context, so one unlock and one mute cover both.
 * Every screen shares the one `sfx`, so the title's first key or click unlocks the audio the
 * fights play on.
 */
import { SOUNDS, type SoundId } from '../data/tuning';
import { Music } from './music';

const MUTE_KEY = 'contact-unknown:muted';

export class Sfx {
  private ctx: AudioContext | null = null;
  private noise: AudioBuffer | null = null;
  private readonly music = new Music();
  muted = localStorage.getItem(MUTE_KEY) === '1';

  toggleMute(): boolean {
    this.muted = !this.muted;
    localStorage.setItem(MUTE_KEY, this.muted ? '1' : '');
    this.music.setMuted(this.muted);
    return this.muted;
  }

  /** Browsers start audio only after the player acts, so call this from a key or click. */
  unlock() {
    if (!this.ctx) {
      const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return;
      this.ctx = new Ctx();
      this.noise = this.ctx.createBuffer(1, this.ctx.sampleRate, this.ctx.sampleRate);
      const data = this.noise.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
    this.music.start(this.ctx, this.muted);
  }

  play(id: SoundId) {
    const ctx = this.ctx;
    if (this.muted || !ctx || ctx.state !== 'running') return;
    const s = SOUNDS[id];
    const t = ctx.currentTime;
    const end = t + s.ms / 1000;
    const out = ctx.createGain();
    out.gain.setValueAtTime(s.volume, t);
    out.gain.exponentialRampToValueAtTime(0.001, end);
    out.connect(ctx.destination);

    const osc = ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.setValueAtTime(s.from, t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(1, s.to), end);
    const tone = ctx.createGain();
    tone.gain.value = 1 - s.noise;
    osc.connect(tone).connect(out);
    osc.start(t);
    osc.stop(end);

    if (s.noise > 0 && this.noise) {
      const src = ctx.createBufferSource();
      src.buffer = this.noise;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(s.from * 4, t);
      filter.frequency.exponentialRampToValueAtTime(Math.max(20, s.to * 4), end);
      const n = ctx.createGain();
      n.gain.value = s.noise;
      src.connect(filter).connect(n).connect(out);
      src.start(t);
      src.stop(end);
    }
  }
}

/** The game's one audio context and mute, shared by every screen. */
export const sfx = new Sfx();
