/** Which panel or dialog is open. */
import { create } from 'zustand';
import type { Side } from '@meridian/game';

export type DialogState =
  | { k: 'space'; space: number }
  | { k: 'portfolio'; p: number }
  | { k: 'trade'; to?: number; want?: number[]; give?: number[]; counter?: { id: number; give: Side; want: Side } }
  | { k: 'offer'; id: number }
  | { k: 'help' }
  | { k: 'profile' }
  | { k: 'prefs' }
  | { k: 'look' }
  | { k: 'credits' }
  | { k: 'proofs' }
  | { k: 'rules' }
  | { k: 'leave' }
  | { k: 'summary' };
interface Ui {
  dialogs: DialogState[];
  /** The side panel's tab on wide screens, and the open sheet on small ones. */
  tab: 'activity' | 'assets' | 'trades';
  sheet: 'players' | 'activity' | 'assets' | 'trades' | 'chat' | null;
}
export const useUi = create<Ui>()(() => ({ dialogs: [], tab: 'activity', sheet: null }));
/** Opens over whatever is there; closing it goes back. */
export const openDialog = (d: DialogState): void => useUi.setState((u) => ({ dialogs: [...u.dialogs.filter((x) => x.k !== d.k), d] }));
export const closeDialog = (): void => useUi.setState((u) => ({ dialogs: u.dialogs.slice(0, -1) }));
export const clearDialogs = (): void => useUi.setState({ dialogs: [], sheet: null, tab: 'activity' });
