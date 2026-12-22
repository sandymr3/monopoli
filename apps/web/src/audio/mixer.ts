/** One AudioContext, started by the first click, tap or key; volume and mute kept on the device. */
import { load, save } from '../lib/storage.ts';

export interface AudioSettings {
  muted: boolean;
  volume: number;
}
const vol = (v: unknown, d: number) => (typeof v === 'number' && v >= 0 && v <= 1 ? v : d);

class Mixer {
  ctx: AudioContext | null = null;
  out: GainNode | null = null;
  settings: AudioSettings;
  private readonly listeners = new Set<() => void>();
  constructor() {
    const s = load<Partial<AudioSettings>>('audio');
    this.settings = { muted: s?.muted === true, volume: vol(s?.volume, 0.7) };
  }
  start(): void {
    if (typeof AudioContext === 'undefined') return;
    if (!this.ctx) {
      this.ctx = new AudioContext();
      this.out = this.ctx.createGain();
      const limit = this.ctx.createDynamicsCompressor();
      this.out.connect(limit).connect(this.ctx.destination);
      this.apply();
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
  }
  get live(): boolean {
    return this.ctx?.state === 'running' && !this.settings.muted && !document.hidden;
  }
  set(p: Partial<AudioSettings>): void {
    this.settings = { ...this.settings, ...p };
    save('audio', this.settings);
    this.apply();
    for (const l of this.listeners) l();
  }
  readonly subscribe = (l: () => void): (() => void) => {
    this.listeners.add(l);
    return () => this.listeners.delete(l);
  };
  private apply(): void {
    if (this.ctx && this.out) this.out.gain.setTargetAtTime(this.settings.muted ? 0 : this.settings.volume, this.ctx.currentTime, 0.02);
  }
}
export const mixer = new Mixer();
for (const ev of ['pointerdown', 'keydown']) window.addEventListener(ev, () => mixer.start(), { capture: true });
