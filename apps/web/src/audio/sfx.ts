/** Recorded dice, cards and chips (Kenney, CC0), and a few synthesised chimes. */
import { mixer } from './mixer.ts';

const FILES = ['shake', 'throw1', 'throw2', 'throw3', 'card', 'place', 'fan', 'cash1', 'cash2', 'cash3', 'clink', 'step1', 'step2', 'step3', 'open'] as const;
type File = (typeof FILES)[number];
const buffers = new Map<File, AudioBuffer>();
let loading = false;

function ready(): boolean {
  const { ctx } = mixer;
  if (!ctx) return false;
  if (!loading) {
    loading = true;
    for (const f of FILES)
      void fetch(`${import.meta.env.BASE_URL}sfx/${f}.mp3`).then((r) => r.arrayBuffer()).then((b) => ctx.decodeAudioData(b)).then((b) => buffers.set(f, b)).catch(() => {});
  }
  return mixer.live;
}
function sample(f: File, gain = 1, rate = 1, delay = 0): void {
  const b = buffers.get(f);
  if (!ready() || !b) return;
  const ctx = mixer.ctx!;
  const src = ctx.createBufferSource();
  src.buffer = b;
  src.playbackRate.value = rate;
  const g = ctx.createGain();
  g.gain.value = gain;
  src.connect(g).connect(mixer.out!);
  src.start(ctx.currentTime + delay);
}
/** Soft bell notes: [semitones from A4, start in seconds]. */
function chime(notes: readonly (readonly [number, number])[], gain = 0.12, type: OscillatorType = 'sine', length = 0.5): void {
  if (!ready()) return;
  const ctx = mixer.ctx!;
  for (const [n, at] of notes) {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    const t = ctx.currentTime + at;
    o.type = type;
    o.frequency.value = 440 * 2 ** (n / 12);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gain, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + length);
    o.connect(g).connect(mixer.out!);
    o.start(t);
    o.stop(t + length + 0.05);
  }
}
const pick = <T>(l: readonly T[]): T => l[Math.floor(Math.random() * l.length)]!;

export const sfx = {
  warm: () => void ready(),
  shake: () => sample('shake', 0.7),
  throw: () => sample(pick(['throw1', 'throw2', 'throw3'] as const), 0.9),
  step: () => sample(pick(['step1', 'step2', 'step3'] as const), 0.45, 0.95 + Math.random() * 0.15),
  card: () => sample('card', 0.8),
  flip: () => sample('fan', 0.7),
  pay: () => sample(pick(['cash1', 'cash2'] as const), 0.8),
  gain: () => { sample('cash3', 0.8); chime([[7, 0.02], [12, 0.09]], 0.05); },
  buy: () => { sample('place', 0.9); chime([[3, 0.05], [7, 0.13], [12, 0.21]], 0.07); },
  build: () => { sample('clink', 0.9, 0.8); },
  open: () => sample('open', 0.8),
  bid: () => sample('clink', 0.8, 1.1),
  hammer: () => { sample('place', 1, 0.7); sample('place', 0.8, 0.75, 0.16); },
  set: () => chime([[3, 0], [7, 0.09], [10, 0.18], [15, 0.27]], 0.09, 'triangle', 0.7),
  pardon: () => { sample('card', 0.8); chime([[0, 0.05], [7, 0.16], [12, 0.27], [16, 0.38]], 0.08, 'sine', 0.7); },
  turn: () => chime([[7, 0], [14, 0.12]], 0.1, 'sine', 0.6),
  jail: () => chime([[-9, 0], [-14, 0.18], [-21, 0.36]], 0.14, 'triangle', 0.6),
  out: () => chime([[-5, 0], [-9, 0.22], [-12, 0.44], [-17, 0.66]], 0.13, 'triangle', 0.9),
  event: () => chime([[0, 0], [4, 0.07], [9, 0.14], [16, 0.21]], 0.08, 'sine', 0.6),
  offer: () => { sample('open', 0.7); chime([[10, 0.05], [7, 0.17]], 0.07); },
  chat: () => chime([[19, 0]], 0.05, 'sine', 0.2),
  no: () => chime([[-12, 0], [-13, 0.1]], 0.09, 'triangle', 0.25),
  win: () => chime([[3, 0], [7, 0.14], [10, 0.28], [15, 0.42], [10, 0.6], [15, 0.74], [19, 0.88], [27, 1.05]], 0.12, 'triangle', 1.1),
};
