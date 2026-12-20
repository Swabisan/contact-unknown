/**
 * Sound effects synthesized with Web Audio from SOUNDS, and the music on the same audio context, so one
 * unlock and one mute cover both. Every screen shares the one `sfx`.
 */
import { SOUNDS, SYNTH, type SoundId } from '../data/tuning';
import { Music, type Track } from './music';
import { voice } from './synth';

const MUTE_KEY = 'contact-unknown:muted';

export class Sfx {
  private ctx: AudioContext | null = null;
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
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
    this.music.start(this.ctx, this.muted);
  }

  /** Plays the screen's track, crossfading over `fadeMs` if given. */
  playMusic(track: Track, fadeMs?: number) {
    this.music.play(track, fadeMs);
  }

  /** Play a sound now. `damage`: a hit's, which moves a sound with `weight`. */
  play(id: SoundId, damage?: number) {
    const ctx = this.ctx;
    if (this.muted || !ctx || ctx.state !== 'running') return;
    voice(ctx, ctx.destination, SOUNDS[id], ctx.currentTime, { juice: SYNTH.juice, damage, duck: this.music.duck });
  }
}

/** The game's one audio context and mute, shared by every screen. */
export const sfx = new Sfx();
