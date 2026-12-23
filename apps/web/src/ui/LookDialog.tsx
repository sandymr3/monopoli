/** How the game looks on this device: the look, and the colours of the streets. Changes show at once. */
import { Check } from 'lucide-react';
import type { ReactNode } from 'react';
import { GROUPS } from '@meridian/game';
import { inkOfGroup } from '../art/colors.ts';
import { LOOKS, lookFor, setPrefs, usePrefs, type Look, type Prefs } from '../store/prefs.ts';
import { closeDialog } from '../store/ui.ts';
import { arrowKeys, Dialog } from './Dialog.tsx';

export const LOOK_NAMES: Record<Prefs['look'], string> = { auto: 'Match my device', daylight: 'Daylight', dusk: 'Dusk', sand: 'Sand', contrast: 'High contrast' };
const ABOUT: Record<Look, string> = { daylight: 'Light and calm', dusk: 'Dark and soft', sand: 'Warm paper', contrast: 'The strongest text' };
const COLOURS: Record<Prefs['colours'], [string, string]> = { classic: ['Classic', 'As on the official board'], friendly: ['Colour-blind friendly', 'Easier to tell apart'] };

/** A corner of the board with a button on it, wearing `look` whatever the page wears. */
function Sample({ look, colours }: { look: Look; colours: Prefs['colours'] }) {
  return (
    <span data-theme={look} data-colours={colours} className="flex h-20 min-w-0 flex-1 flex-col justify-between gap-1.5 bg-page p-2 text-ink" aria-hidden>
      <span className="flex h-9 gap-px overflow-hidden rounded-sm border border-keyline bg-keyline">
        {(['brown', 'sky', 'orange', 'red'] as const).map((g) => (
          <span key={g} className="flex flex-1 flex-col bg-board"><span className="h-3 border-b border-keyline" style={{ background: inkOfGroup(g) }} /><span className="mx-auto mt-1.5 h-0.5 w-2/3 bg-ink" /><span className="mx-auto mt-1 h-0.5 w-1/3 bg-faint" /></span>
        ))}
      </span>
      <span className="flex items-center justify-between rounded-sm border border-line bg-surface px-1.5 py-0.5"><b className="font-display text-[14px] leading-tight font-semibold">Aa</b><span className="h-2.5 w-7 rounded-full bg-accent" /></span>
    </span>
  );
}

function Choice({ on, name, about, onPick, children }: { on: boolean; name: string; about: string; onPick: () => void; children: ReactNode }) {
  return (
    <button type="button" role="radio" aria-checked={on} tabIndex={on ? 0 : -1} className="choice flex flex-col overflow-hidden text-left" onClick={onPick}>
      {children}
      <span className="flex w-full flex-1 items-start gap-1 border-t border-line px-2.5 py-2">
        <span className="min-w-0 flex-1"><span className="block leading-tight font-semibold">{name}</span><span className="block text-[13px] leading-snug text-soft">{about}</span></span>
        {on && <Check className="mt-0.5 size-4 flex-none text-note" aria-hidden />}
      </span>
    </button>
  );
}

export function LookDialog() {
  const { look, colours } = usePrefs();
  return (
    <Dialog id="look" title="Theme" width="46rem" onClose={closeDialog}>
      <p className="text-soft">Only you see this. Everyone else at the table keeps their own.</p>
      <h3 className="mt-4 mb-2 text-[16px]" id="look-name">Look</h3>
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5" role="radiogroup" aria-labelledby="look-name" onKeyDown={arrowKeys}>
        <Choice on={look === 'auto'} name={LOOK_NAMES.auto} about={`${LOOK_NAMES[lookFor('auto')]} right now`} onPick={() => setPrefs({ look: 'auto' })}>
          <span className="flex w-full"><Sample look="daylight" colours={colours} /><Sample look="dusk" colours={colours} /></span>
        </Choice>
        {LOOKS.map((l) => <Choice key={l} on={look === l} name={LOOK_NAMES[l]} about={ABOUT[l]} onPick={() => setPrefs({ look: l })}><span className="flex w-full"><Sample look={l} colours={colours} /></span></Choice>)}
      </div>
      <h3 className="mt-5 mb-2 text-[16px]" id="colours-name">Street colours</h3>
      <div className="grid gap-2.5 sm:grid-cols-2" role="radiogroup" aria-labelledby="colours-name" onKeyDown={arrowKeys}>
        {(Object.keys(COLOURS) as Prefs['colours'][]).map((c) => (
          <Choice key={c} on={colours === c} name={COLOURS[c][0]} about={COLOURS[c][1]} onPick={() => setPrefs({ colours: c })}>
            <span className="flex w-full gap-1 p-2.5" data-theme={lookFor(look)} data-colours={c} aria-hidden>{GROUPS.map((g) => <span key={g} className="swatch h-7 flex-1" style={{ '--tone': inkOfGroup(g) } as React.CSSProperties} />)}</span>
          </Choice>
        ))}
      </div>
    </Dialog>
  );
}
