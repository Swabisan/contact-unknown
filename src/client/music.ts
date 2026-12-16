/**
 * The music: one recorded loop (src/assets/theme-music.wav), played on repeat from the
 * first key or click. Web Audio loops a decoded buffer with no gap at the seam, which an
 * <audio loop> element does not. Volume and fades are MUSIC in the data file.
 */
import themeUrl from '../assets/theme-music.wav';
import { MUSIC } from '../data/tuning';

export class Music {
  private gain: GainNode | null = null;
  private playing = false;
  private muted = false;

  /** Load the loop and fade it in. Later calls only update the mute. */
  start(ctx: AudioContext, muted: boolean) {
    this.muted = muted;
    if (this.gain) return;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    gain.connect(ctx.destination);
    this.gain = gain;
    void fetch(themeUrl)
      .then((res) => res.arrayBuffer())
      .then((data) => ctx.decodeAudioData(data))
      .then((buffer) => {
        const source = ctx.createBufferSource();
        source.buffer = buffer;
        source.loop = true;
        source.connect(gain);
        source.start();
        this.playing = true;
        this.fadeTo(this.muted ? 0 : MUSIC.volume, MUSIC.fadeInMs);
      })
      .catch((err: unknown) => console.warn('The music did not load:', err));
  }

  setMuted(muted: boolean) {
    this.muted = muted;
    if (this.playing) this.fadeTo(muted ? 0 : MUSIC.volume, MUSIC.muteFadeMs);
  }

  private fadeTo(volume: number, ms: number) {
    const param = this.gain?.gain;
    if (!param || !this.gain) return;
    const now = this.gain.context.currentTime;
    param.cancelScheduledValues(now);
    param.setValueAtTime(param.value, now);
    param.linearRampToValueAtTime(volume, now + ms / 1000);
  }
}
