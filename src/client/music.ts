/**
 * The music: two tracks, crossfaded as the screens change. The theme (src/assets/theme-music.wav,
 * one recorded 8-bar loop) plays on the title and ship screens; the battle song's ambient bridge,
 * looped, on the screens between fights (loot, jump, destroyed) and as a fight opens, which turns to
 * the battle song once the fight heats up (MUSIC.heat, EncounterScene). Each screen asks for its
 * track as it opens (Screen.music, EncounterScene). Web Audio loops a decoded buffer
 * with no gap at the seam, which an <audio loop> element does not. Volume, fades and the battle
 * music's level and loop points are MUSIC in the data file. A sound effect with `duck` dips the
 * music through `duck`, a gain of its own after the volume, so the two never fight.
 *
 * The battle music is whatever src/assets/battle-music.* holds, found by a glob rather than an
 * import, so a checkout without the file still builds and fights play the theme.
 */
import themeUrl from '../assets/theme-music.wav';
import { MUSIC } from '../data/tuning';

const battleUrl: string | null =
  Object.values(import.meta.glob<string>('../assets/battle-music.*', { query: '?url', import: 'default', eager: true }))[0] ?? null;

export type Track = 'theme' | 'battle' | 'bridge';

/** The files to load. The bridge plays a part of the battle song, so it has none of its own. */
const URLS: Record<'theme' | 'battle', string | null> = { theme: themeUrl, battle: battleUrl };
/** The part of the battle song each of its tracks plays. */
const PART = { battle: MUSIC.battle, bridge: MUSIC.bridge };

/** One track sounding: its source and the gain it fades through. */
interface Voice {
  track: Track;
  source: AudioBufferSourceNode;
  gain: GainNode;
}

export class Music {
  private ctx: AudioContext | null = null;
  /** The music's volume and mute, before the duck. */
  private master: GainNode | null = null;
  /** The gain a sound effect dips (SoundDef's duck), 1 while nothing has; null until start. */
  duck: GainNode | null = null;
  private muted = false;
  /** The track the screen showing asks for. */
  private wanted: Track = 'theme';
  /** How long the crossfade to it takes. */
  private fadeMs: number = MUSIC.crossfadeMs;
  private readonly buffers: Partial<Record<'theme' | 'battle', AudioBuffer>> = {};
  private voice: Voice | null = null;

  /** Load the tracks and fade the music in. Later calls only update the mute. */
  start(ctx: AudioContext, muted: boolean) {
    this.muted = muted;
    if (this.master) return;
    this.ctx = ctx;
    const master = ctx.createGain();
    master.gain.value = 0;
    const duck = ctx.createGain();
    master.connect(duck).connect(ctx.destination);
    this.master = master;
    this.duck = duck;
    this.fadeMaster(this.muted ? 0 : MUSIC.volume, MUSIC.fadeInMs);
    // The theme first, since the title wants it; the battle music after, ready by the first fight.
    void this.load('theme').then(() => this.load('battle'));
  }

  /** Play `track` from now on, crossfading from the one sounding over `fadeMs`. Called by each screen as it opens. */
  play(track: Track, fadeMs: number = MUSIC.crossfadeMs) {
    this.wanted = track;
    this.fadeMs = fadeMs;
    this.sync();
  }

  setMuted(muted: boolean) {
    this.muted = muted;
    if (this.master) this.fadeMaster(muted ? 0 : MUSIC.volume, MUSIC.muteFadeMs);
  }

  private async load(track: 'theme' | 'battle') {
    const url = URLS[track];
    const ctx = this.ctx;
    if (!url || !ctx) return;
    try {
      const data = await (await fetch(url)).arrayBuffer();
      this.buffers[track] = await ctx.decodeAudioData(data);
      this.sync();
    } catch (err: unknown) {
      console.warn(`The ${track} music did not load:`, err);
    }
  }

  /** The buffer a track plays: the bridge is a part of the battle song. */
  private bufferOf(track: Track): AudioBuffer | undefined {
    return this.buffers[track === 'theme' ? 'theme' : 'battle'];
  }

  /** The track to sound: the one wanted, or the theme while the battle song is missing or loading. */
  private target(): Track | null {
    if (this.bufferOf(this.wanted)) return this.wanted;
    return this.buffers.theme ? 'theme' : null;
  }

  /** Crossfade to the track that should be sounding, if it isn't already. */
  private sync() {
    const ctx = this.ctx;
    const master = this.master;
    const track = this.target();
    if (!ctx || !master || !track || this.voice?.track === track) return;
    const now = ctx.currentTime;
    const fade = this.fadeMs / 1000;
    const old = this.voice;
    if (old) {
      old.gain.gain.cancelScheduledValues(now);
      old.gain.gain.setValueAtTime(old.gain.gain.value, now);
      old.gain.gain.linearRampToValueAtTime(0, now + fade);
      old.source.stop(now + fade);
    }
    const source = ctx.createBufferSource();
    source.buffer = this.bufferOf(track) ?? null;
    source.loop = true;
    const part = track === 'theme' ? null : PART[track];
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(part ? part.level : 1, now + (old ? fade : 0.01));
    if (part) {
      // A loopEnd of 0 plays to the end of the file before looping back.
      source.loopStart = part.loopStart;
      source.loopEnd = part.loopEnd;
    }
    source.connect(gain).connect(master);
    source.start(now, part ? part.startAt : 0);
    this.voice = { track, source, gain };
  }

  private fadeMaster(volume: number, ms: number) {
    const param = this.master?.gain;
    if (!param || !this.ctx) return;
    const now = this.ctx.currentTime;
    param.cancelScheduledValues(now);
    param.setValueAtTime(param.value, now);
    param.linearRampToValueAtTime(volume, now + ms / 1000);
  }
}
