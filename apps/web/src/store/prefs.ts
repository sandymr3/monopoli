import { create } from 'zustand';
import { load, save } from '../lib/storage.ts';

export interface Prefs {
  /** Follow the device, or always reduce. */
  calm: boolean;
  hideChat: boolean;
}
export const usePrefs = create<Prefs>()(() => ({ calm: false, hideChat: false, ...load<Partial<Prefs>>('prefs') }));
export function setPrefs(p: Partial<Prefs>): void {
  usePrefs.setState(p);
  save('prefs', usePrefs.getState());
  document.documentElement.classList.toggle('calm', usePrefs.getState().calm);
}
const device = typeof matchMedia === 'undefined' ? null : matchMedia('(prefers-reduced-motion: reduce)');
export const reducedMotion = (): boolean => usePrefs.getState().calm || device?.matches === true;
