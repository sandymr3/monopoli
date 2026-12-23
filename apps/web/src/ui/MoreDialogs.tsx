import { Check, Dices, LogOut, Palette, ShieldCheck, Trophy, Volume2, VolumeX } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { combine, type GameState } from '@meridian/game';
import { mixer } from '../audio/mixer.ts';
import { sfx } from '../audio/sfx.ts';
import { TITLE } from '../brand.ts';
import { clockTime, count, cx, money } from '../lib/format.ts';
import { useGame } from '../store/game.ts';
import { setPrefs, usePrefs } from '../store/prefs.ts';
import { levelOf, useProfile } from '../store/profile.ts';
import { forfeit, leave } from '../store/session.ts';
import { closeDialog, openDialog } from '../store/ui.ts';
import { BoardKey } from './BoardKey.tsx';
import { Dialog, Switch, Tabs } from './Dialog.tsx';
import { LOOK_NAMES } from './LookDialog.tsx';
import { RulesList } from './RulesPanel.tsx';
import { useSound } from './hooks.ts';

const Part = ({ title, children }: { title: string; children: ReactNode }) => <section className="mt-5 first:mt-0"><h3 className="mb-1 text-[16px] text-note">{title}</h3><div className="space-y-2 text-[14.5px] text-soft">{children}</div></section>;

export function HelpDialog() {
  const [at, setAt] = useState<'rules' | 'board'>('rules');
  return (
    <Dialog id="help" title="How to play" width="42rem" onClose={closeDialog}>
      <Tabs label="How to play" className="mb-4" at={at} onPick={setAt} tabs={[{ id: 'rules', name: 'The rules' }, { id: 'board', name: 'What is on the board' }]} />
      {at === 'rules' ? <Rulebook /> : <BoardKey />}
    </Dialog>
  );
}
function Rulebook() {
  return (
    <>
      <Part title="The goal"><p>Buy properties, collect rent and stay in business. The last player with money wins, unless the host set another goal.</p></Part>
      <Part title="Your turn">
        <p>Roll both dice and move clockwise. Doubles give another roll, but three in a row send you to Jail. Pass GO and the Bank pays you a salary.</p>
        <p>Land on something nobody owns and you can buy it at the listed price. If you don’t, it is auctioned to everyone, you included.</p>
        <p>Land on someone else’s property and you pay rent. This happens by itself, and nobody can miss it.</p>
        <p>Chance and Community Chest each hold a Rent Pardon card. If you draw one, keep it: the next time you owe rent, the game asks whether to use it and pay nothing, or to pay and save it for a higher rent.</p>
      </Part>
      <Part title="Sets and buildings">
        <p>Own every street of a colour and its bare rent doubles. You can then build houses on it, evenly, up to four on each street, and after that a hotel. Rents rise steeply from the third house.</p>
        <p>Railroads or stations earn more the more of them you own: 25, 50, 100, then 200. Utilities charge 4 times the dice, or 10 times if you own both.</p>
      </Part>
      <Part title="Trading"><p>Offer cash, properties, Rent Pardons and jail cards to anyone, at almost any time. The other player can accept, reject or make a counteroffer. Most matches are won with a good trade.</p></Part>
      <Part title="Running short"><p>Sell buildings for half their cost, or mortgage a property for half its price. A mortgaged property earns no rent until you pay it back with interest. If you owe more than you can raise, you are bankrupt.</p></Part>
      <Part title="Jail"><p>You leave by rolling doubles, paying the fee or using a card. After the last failed try you have to pay. You still collect rent while inside, unless the host turned that off.</p></Part>
      <Part title="Fair by design">
        <p>Whoever moves first normally has an edge. With Fair Start, later players begin with a little more cash to make up for it, by amounts measured over thousands of simulated games.</p>
        <p>Dice and cards come from secrets that every player commits to before the match and reveals roll by roll, so nobody can choose or predict them. During a match, “Check the dice” in the menu shows the proof.</p>
      </Part>
    </>
  );
}

export function PrefsDialog() {
  const sound = useSound();
  const prefs = usePrefs();
  return (
    <Dialog id="prefs" title="Options" width="26rem" onClose={closeDialog}>
      <div className="space-y-5">
        <div className="flex items-center justify-between gap-4"><span>Theme<span className="block text-[13px] text-faint">{LOOK_NAMES[prefs.look]}</span></span><button type="button" className="btn btn-line btn-sm" onClick={() => openDialog({ k: 'look' })}><Palette />Change</button></div>
        <div>
          <div className="flex items-center justify-between"><span className="flex items-center gap-2">{sound.muted ? <VolumeX className="size-5" /> : <Volume2 className="size-5" />}Sound</span><Switch label="Sound" on={!sound.muted} onChange={(on) => { mixer.set({ muted: !on }); if (on) sfx.turn(); }} /></div>
          <input type="range" className="mt-2" aria-label="Volume" min={0} max={1} step={0.05} disabled={sound.muted} value={sound.volume} style={{ '--at': `${sound.volume * 100}%` } as React.CSSProperties} onChange={(e) => mixer.set({ volume: Number(e.target.value) })} onPointerUp={() => sfx.gain()} />
        </div>
        <div className="flex items-center justify-between gap-4"><span>Calm motion<span className="block text-[13px] text-faint">Shorter, simpler animations.</span></span><Switch label="Calm motion" on={prefs.calm} onChange={(calm) => setPrefs({ calm })} /></div>
        <div className="flex items-center justify-between gap-4"><span>Mute chat<span className="block text-[13px] text-faint">Hides messages from other players for you.</span></span><Switch label="Mute chat" on={prefs.hideChat} onChange={(hideChat) => setPrefs({ hideChat })} /></div>
      </div>
    </Dialog>
  );
}

export function ProfileDialog() {
  const p = useProfile();
  const l = levelOf(p.xp);
  const facts: [string, string][] = [['Matches', String(p.games)], ['Wins', String(p.wins)], ['Win rate', p.games ? `${Math.round((p.wins / p.games) * 100)}%` : 'None yet'], ['Properties', String(p.properties)]];
  return (
    <Dialog id="profile" title="Your record" width="34rem" onClose={closeDialog}>
      <div className="rounded-xl border border-highlight bg-highlight/6 p-4">
        <div className="flex items-baseline justify-between"><p className="font-display text-xl font-semibold">Level {l.level}<span className="ml-2 font-normal text-note">{l.title}</span></p><p className="num text-[13px] text-faint">{l.into} of {l.need} XP</p></div>
        <div className="mt-2 h-2 overflow-hidden rounded-full bg-page" role="progressbar" aria-label="Progress to the next level" aria-valuenow={l.into} aria-valuemin={0} aria-valuemax={l.need}><div className="h-full rounded-full bg-highlight" style={{ width: `${(l.into / l.need) * 100}%` }} /></div>
        <p className="mt-2 text-[13px] text-faint">Finishing, winning, building and trading earn XP. Levels never change how a match plays. Matches against bots only count half.</p>
      </div>
      <dl className="num mt-4 grid grid-cols-4 gap-3">{facts.map(([k, v]) => <div key={k}><dt className="text-[13px] text-faint">{k}</dt><dd className="font-display text-lg font-medium">{v}</dd></div>)}</dl>
      <h3 className="mt-5 mb-1 text-[15px]">Past matches</h3>
      {p.history.length === 0 ? <p className="text-faint">Finished matches appear here. They stay on this device.</p> : (
        <ul className="divide-y divide-line">
          {p.history.map((h) => (
            <li key={h.id} className="flex items-center gap-3 py-2.5">
              <span className={cx('grid size-9 flex-none place-items-center rounded-lg font-display font-semibold', h.won ? 'bg-highlight text-on-accent' : 'bg-raised text-soft')}>{h.won ? <Trophy className="size-4.5" aria-label="Won" /> : h.place}</span>
              <div className="min-w-0 flex-1"><p className="truncate">{h.players.join(', ')}</p><p className="num text-[13px] text-faint">{new Date(h.at).toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' })}, {count(h.turns, 'turn')}, {clockTime(h.ms)}</p></div>
              <p className="num text-right text-[13px]">{money(h.worth, { currency: h.currency })}<span className="block text-faint">net worth</span></p>
            </li>
          ))}
        </ul>
      )}
    </Dialog>
  );
}

export function ProofsDialog() {
  useGame((g) => g.pulse);
  const proofs = useGame((g) => g.table?.proofs ?? []);
  const [checked, setChecked] = useState<Record<number, boolean>>({});
  return (
    <Dialog id="proofs" title="Check the dice" width="40rem" onClose={closeDialog}>
      <p className="text-soft">Before the match, every player locked in a chain of secret numbers. Each roll or card uses the next number from everyone, mixed into one seed. The host has to show theirs first, and no one can change theirs, so nobody controls the result. Your browser has already checked each of these against the locked chains.</p>
      <ul className="mt-4 space-y-2">
        {proofs.length === 0 && <li className="text-faint">Nothing has been rolled yet.</li>}
        {[...proofs].reverse().map((p) => (
          <li key={p.n} className="rounded-xl border border-line">
            <details>
              <summary className="flex cursor-pointer items-center gap-3 px-3.5 py-2.5"><Dices className="size-4 text-faint" /><span className="flex-1">{p.what}</span><span className="num text-[13px] text-faint">Draw {p.n}, {count(p.reveals.length, 'secret')}</span><ShieldCheck className="size-4.5 text-good" aria-label="Verified" /></summary>
              <div className="border-t border-line px-3.5 py-3 text-[13px]">
                <dl className="space-y-1">{p.reveals.map((r) => <div key={r.pid} className="flex gap-3"><dt className="w-32 flex-none truncate text-soft">{p.names[r.pid] ?? 'A player'}</dt><dd className="min-w-0 truncate font-mono text-faint">{r.value}</dd></div>)}<div className="flex gap-3 pt-1"><dt className="w-32 flex-none">Seed</dt><dd className="min-w-0 truncate font-mono">{p.seed}</dd></div></dl>
                {p.missing.length > 0 && <p className="mt-2 text-note">{p.missing.map((x) => p.names[x] ?? 'A player').join(', ')} didn’t answer in time and was left out.</p>}
                <button type="button" className="btn btn-line btn-sm mt-3" onClick={() => setChecked({ ...checked, [p.n]: combine(p.n, p.reveals) === p.seed })}>{checked[p.n] === undefined ? 'Mix them again' : checked[p.n] ? <><Check />The seed matches</> : 'The seed does not match'}</button>
              </div>
            </details>
          </li>
        ))}
      </ul>
    </Dialog>
  );
}

export function RulesDialog({ s }: { s: GameState }) {
  return <Dialog id="rules" title="Rules of this match" width="32rem" onClose={closeDialog}><RulesList rules={s.rules} /></Dialog>;
}

export function LeaveDialog() {
  const live = useGame((g) => g.live);
  const solo = useGame((g) => g.solo);
  const seat = useGame((g) => g.table?.seat ?? null);
  const playing = !!live && !live.over && seat !== null && !live.players[seat]!.out;
  return (
    <Dialog id="leave" title={playing ? 'Leave the match?' : 'Leave the room?'} width="27rem" onClose={closeDialog}>
      <p className="text-soft">{!playing ? 'You can come back with the same code while the room is open.' : solo ? 'The match is saved on this device. Continue it from the start screen.' : 'Your seat is kept. Come back with the same link, or from the start screen. Until then the room’s rules decide who plays for you.'}</p>
      <div className="mt-5 grid gap-2">
        <button type="button" className="btn btn-main" onClick={() => leave()}><LogOut />{playing ? 'Leave and keep my seat' : 'Leave'}</button>
        {playing && <button type="button" className="btn btn-bad" onClick={forfeit}>{solo ? 'Abandon this match' : 'Give up and leave'}</button>}
        <button type="button" className="btn btn-quiet" onClick={closeDialog}>Stay</button>
      </div>
    </Dialog>
  );
}

export function CreditsDialog() {
  const a = 'text-ink underline decoration-edge underline-offset-3 hover:decoration-ink';
  return (
    <Dialog id="credits" title="Credits" width="32rem" onClose={closeDialog}>
      <div className="space-y-3 text-soft">
        <p>{TITLE} is an original game in the long tradition of property-trading board games. It isn’t affiliated with or endorsed by the maker of any of them.</p>
        <p>The board, its drawings, the portraits, tokens and dice were made for this game.</p>
        <p>Dice, card and chip sounds by <a className={a} href="https://kenney.nl" target="_blank" rel="noreferrer">Kenney</a> (public domain, CC0).</p>
        <p>Icons by <a className={a} href="https://lucide.dev" target="_blank" rel="noreferrer">Lucide</a> (ISC licence).</p>
        <p>Type: <a className={a} href="https://www.brailleinstitute.org/freefont/" target="_blank" rel="noreferrer">Atkinson Hyperlegible Next</a> by the Braille Institute, <a className={a} href="https://fonts.google.com/specimen/Bricolage+Grotesque" target="_blank" rel="noreferrer">Bricolage Grotesque</a> and <a className={a} href="https://fonts.google.com/specimen/Sofia+Sans+Condensed" target="_blank" rel="noreferrer">Sofia Sans Condensed</a> (SIL Open Font License).</p>
        <p>Players find each other through public Nostr relays, using <a className={a} href="https://github.com/dmotz/trystero" target="_blank" rel="noreferrer">Trystero</a> (MIT licence). After that, the game runs directly between your browsers.</p>
      </div>
    </Dialog>
  );
}
