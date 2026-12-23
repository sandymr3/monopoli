import { create } from 'zustand';
import { load, save } from '../lib/storage.ts';

/** The looks in theme.css, in the order they are offered. */
export const LOOKS = ['daylight', 'dusk', 'sand', 'contrast'] as const;
export type Look = (typeof LOOKS)[number];

export interface Prefs {
  /** Follow the device, or always reduce. */
  calm: boolean;
  hideChat: boolean;
  /** `auto` is Daylight or Dusk, whichever the device asks for. */
  look: Look | 'auto';
  /** The street colours: as on the official board, or further apart for people who see some alike. */
  colours: 'classic' | 'friendly';
}
const media = (q: string): MediaQueryList | null => (typeof matchMedia === 'undefined' ? null : matchMedia(q));
const still = media('(prefers-reduced-motion: reduce)');
const dark = media('(prefers-color-scheme: dark)');

const kept = load<Partial<Prefs>>('prefs');
export const usePrefs = create<Prefs>()(() => ({
  calm: false, hideChat: false, ...kept,
  look: LOOKS.find((l) => l === kept?.look) ?? 'auto',
  colours: kept?.colours === 'friendly' ? 'friendly' : 'classic',
}));
export const reducedMotion = (): boolean => usePrefs.getState().calm || still?.matches === true;
/** The look that is worn for a choice. */
export const lookFor = (look: Prefs['look']): Look => (look !== 'auto' ? look : dark?.matches ? 'dusk' : 'daylight');

/** Dresses the page. index.html does the first part by itself, before anything is drawn. */
export function wearPrefs(): void {
  const { calm, look, colours } = usePrefs.getState();
  const root = document.documentElement;
  root.classList.toggle('calm', calm);
  root.dataset.theme = lookFor(look);
  root.dataset.colours = colours;
  // The browser's own bar takes the colour of the table.
  const page = getComputedStyle(root).getPropertyValue('--page').trim();
  if (page) for (const m of document.querySelectorAll('meta[name=theme-color]')) m.setAttribute('content', page);
}
export function setPrefs(p: Partial<Prefs>): void {
  usePrefs.setState(p);
  save('prefs', usePrefs.getState());
  wearPrefs();
}
dark?.addEventListener('change', wearPrefs);
