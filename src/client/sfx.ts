/**
 * Sound effects synthesized with Web Audio, so there are no files to load yet: each one is
 * built by synth.ts from SOUNDS in the data file, a tone sliding between two pitches with
 * noise mixed in and the layers the sound adds, scaled by SYNTH.juice. Real jsfxr sounds can
 * replace these later behind the same play(id). It also starts the music (music.ts) on the
 * same audio context, each screen asking for its track (playMusic), so one unlock and one mute cover both, and a sound with `duck` dips it.
 * Every screen shares the one `sfx`, so the title's first key or click unlocks the audio the
 * fights play on.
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

  /** The music the screen wants: the theme, the battle song's bridge or the song itself. `fadeMs`: the crossfade's, if not MUSIC's. */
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
