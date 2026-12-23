/** One button for everything that is not on the screen, and a list that says what each thing is for. */
import { BookOpen, LogOut, Menu as Lines, Palette, Settings2 } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { cx } from '../lib/format.ts';
import { openDialog, type DialogState } from '../store/ui.ts';
import { Dialog } from './Dialog.tsx';

export interface MenuItem { d: DialogState; name: string; about: string; icon: ReactNode }
export const HELP: MenuItem = { d: { k: 'help' }, name: 'How to play', about: 'The rules, and what everything on the board means', icon: <BookOpen /> };
export const THEME: MenuItem = { d: { k: 'look' }, name: 'Theme', about: 'Light, dark, and the colours of the streets', icon: <Palette /> };
export const OPTIONS: MenuItem = { d: { k: 'prefs' }, name: 'Options', about: 'Sound, motion and chat', icon: <Settings2 /> };
export const leaveItem = (what: string, about: string): MenuItem => ({ d: { k: 'leave' }, name: `Leave the ${what}`, about, icon: <LogOut /> });

export function MenuButton({ items, className = '', children }: { items: readonly MenuItem[]; className?: string; children?: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className={cx('btn btn-line btn-sm', className)} aria-haspopup="dialog" onClick={() => setOpen(true)}><Lines />Menu</button>
      {open && (
        <Dialog id="menu" title="Menu" width="25rem" onClose={() => setOpen(false)}>
          {children}
          <ul className="grid gap-1.5">
            {items.map((m) => (
              <li key={m.name}>
                <button type="button" className="choice flex w-full items-center gap-3.5 px-3.5 py-2 text-left" onClick={() => { setOpen(false); openDialog(m.d); }}>
                  <span className="flex-none text-soft [&_svg]:size-5" aria-hidden>{m.icon}</span>
                  <span className="min-w-0"><span className="block font-display font-semibold">{m.name}</span><span className="block text-[13px] leading-snug text-soft">{m.about}</span></span>
                </button>
              </li>
            ))}
          </ul>
        </Dialog>
      )}
    </>
  );
}
/** The same thing in the open, where there is room for it. */
export function ItemButton({ item, className = '' }: { item: MenuItem; className?: string }) {
  return <button type="button" className={cx('btn btn-quiet btn-sm', className)} onClick={() => openDialog(item.d)}>{item.icon}{item.name}</button>;
}
