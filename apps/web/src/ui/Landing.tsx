import { ArrowRight, BookOpen, ChevronLeft, ChevronRight, Dices, Download, History, Palette, Settings2, Trophy, UserRound, UsersRound, WifiOff } from 'lucide-react';
import { useEffect, useReducer, useState } from 'react';
import { standings } from '@meridian/game';
import { AVATARS, cleanName, formatRoomCode, normaliseRoomCode, TOKENS } from '@meridian/net';
import { Avatar } from '../art/Avatar.tsx';
import { Emblem } from '../art/Emblem.tsx';
import { Token, TOKEN_NAMES } from '../art/Token.tsx';
import { TAGLINE, TITLE } from '../brand.ts';
import { forgetMatch, keptMatches, roomLink, type Kept, type Plan } from '../net/connect.ts';
import { savedMe, saveMe, type Me } from '../net/identity.ts';
import { applyUpdate, canInstall, checkForUpdate, install, needsIosHint, onAppChange, updateAndRejoin, updateReady } from '../net/update.ts';
import { useGame, type Failure } from '../store/game.ts';
import { levelOf, useProfile } from '../store/profile.ts';
import { enter } from '../store/session.ts';
import { openDialog } from '../store/ui.ts';
import { arrowKeys } from './Dialog.tsx';

export const FAILURES: Record<Failure, [string, string]> = {
  version: ['Different versions', 'This room runs another version of the game. Everyone should reload the page, then try again.'],
  locked: ['The room is locked', 'Ask the host to unlock it, then try again.'],
  full: ['The room is full', 'It already has 16 people in it.'],
  kicked: ['You were removed', 'The host removed you from this room.'],
  taken: ['That seat is in use', 'Your seat in this room is already connected, perhaps in another tab.'],
  nobody: ['Nobody answered', 'No one with this code could be reached. Check the code, and that the host still has the game open.'],
  network: ['Couldn\u2019t connect', 'The matchmaking relays couldn\u2019t be reached. Check your connection and try again.'],
};

const invited = (): string => normaliseRoomCode(new URLSearchParams(location.search).get('room') ?? '') ?? '';

export function Landing() {
  const [me, setMe] = useState<Me>(savedMe);
  const [code, setCode] = useState(() => (invited() ? formatRoomCode(invited()) : ''));
  const [bots, setBots] = useState(3);
  const [kept, setKept] = useState<Kept[]>(keptMatches);
  const failure = useGame((g) => g.failure);
  const good = normaliseRoomCode(code);
  const go = (plan: Plan) => {
    const clean = { ...me, name: cleanName(me.name) };
    // A waiting new version is applied first, so rooms rarely meet across versions.
    if (plan.kind !== 'solo' && updateReady()) return void applyUpdate(plan.kind === 'join' ? roomLink(plan.code) : undefined).then((done) => { if (!done) void enter(plan, clean); });
    void enter(plan, clean);
  };
  const change = (p: Partial<Me>) => setMe((m) => {
    const n = { ...m, ...p };
    saveMe({ ...n, name: cleanName(n.name) });
    return n;
  });
  return (
    <main className="table-top relative min-h-dvh overflow-x-clip">
      <div className="mx-auto grid min-h-dvh max-w-6xl grid-cols-[minmax(0,1fr)] content-center gap-x-16 px-5 pt-5 pb-28 beside:grid-cols-[minmax(0,1fr)_minmax(0,27rem)] max-lg:gap-x-8">
        <header className="text-center beside:self-end beside:text-left">
          <Emblem board="world" className="mx-auto w-40 max-w-full min-[600px]:w-56 beside:mx-0 lg:w-88" />
          <h1 className="mt-3 text-5xl leading-none font-bold tracking-tight lg:mt-6 lg:text-7xl">{TITLE}</h1>
          <p className="mt-2 text-lg text-soft lg:mt-4 lg:text-xl">{TAGLINE}</p>
          <p className="mx-auto mt-3 max-w-md text-[16px] text-soft max-sm:hidden beside:mx-0">
            A property-trading board game for 2 to 8 friends, each on their own screen. No account, no download. Every dice roll is made and checked by all players together.
          </p>
        </header>

        <section className="panel mt-5 p-5 shadow-float sm:p-6 beside:col-start-2 beside:row-span-2 beside:row-start-1 beside:mt-0 beside:max-w-none beside:self-center min-[600px]:mx-auto min-[600px]:w-full min-[600px]:max-w-lg max-sm:-mx-2" aria-label="Play">
          {failure && <FailureNote failure={failure} code={good} />}
          <Profile me={me} change={change} />
          {kept.map((k, n) => (
            <Resume key={k.code + k.pid} kept={k} main={!good && n === 0} onResume={() => go({ kind: 'resume', kept: k })} onForget={() => { forgetMatch(k.code, k.pid); setKept(keptMatches()); }} />
          ))}
          <form
            className="mt-5"
            onSubmit={(e) => {
              e.preventDefault();
              if (good) go({ kind: 'join', code: good });
            }}
          >
            <label htmlFor="code" className="eyebrow">Room code or link</label>
            <div className="mt-1.5 flex gap-2">
              <input
                id="code"
                className="field num font-display text-lg tracking-[0.12em] uppercase placeholder:tracking-normal placeholder:normal-case"
                value={code}
                placeholder="K7Q-X2M"
                autoComplete="off"
                autoCapitalize="characters"
                spellCheck={false}
                onChange={(e) => {
                  const m = /[?&]room=([^&#\s]+)/.exec(e.target.value);
                  setCode(m ? m[1]! : e.target.value.slice(0, 200));
                }}
              />
              <button type="submit" className={`btn ${good ? 'btn-main' : 'btn-line'} min-h-11 px-5`} disabled={!good}>Join</button>
            </div>
            {code.replace(/[\s-]/g, '').length >= 6 && !good && <p className="mt-1.5 text-bad" role="alert">Codes have six letters and numbers, and never use 0, 1, 2, 5, 8, B, I, L, O, S or Z.</p>}
          </form>
          <div className="my-5 flex items-center gap-3 text-faint before:h-px before:flex-1 before:bg-line after:h-px after:flex-1 after:bg-line">or</div>
          <button type="button" className={`btn ${good || kept.length ? 'btn-line' : 'btn-main'} btn-big w-full`} onClick={() => go({ kind: 'create' })}><UsersRound />Create a room</button>
          <div className="mt-3 flex gap-2">
            <button type="button" className="btn btn-line btn-big flex-1" onClick={() => go({ kind: 'solo', bots })}><Dices />Quick play</button>
            <label className="btn btn-line btn-big gap-1 px-3">
              <span className="sr-only">Opponents in quick play</span>
              <select className="min-h-11 bg-transparent text-[16px] outline-none [&>option]:bg-surface" value={bots} onChange={(e) => setBots(Number(e.target.value))}>
                {[1, 2, 3, 4, 5, 6, 7].map((n) => <option key={n} value={n}>{n} {n === 1 ? 'bot' : 'bots'}</option>)}
              </select>
            </label>
          </div>
          <p className="mt-3 text-center text-[13px] text-faint">Quick play starts at once against bots, and works offline.</p>
        </section>

        <nav className="mt-6 flex flex-wrap justify-center gap-2 beside:justify-start beside:self-start lg:mt-7" aria-label="More">
          <button type="button" className="btn btn-line" onClick={() => openDialog({ k: 'help' })}><BookOpen />How to play</button>
          <button type="button" className="btn btn-line" onClick={() => openDialog({ k: 'look' })}><Palette />Theme</button>
          <button type="button" className="btn btn-line" onClick={() => openDialog({ k: 'prefs' })}><Settings2 />Options</button>
          <LevelButton />
          <InstallButton />
        </nav>
      </div>
      <footer className="absolute inset-x-0 bottom-0 flex flex-wrap justify-center gap-x-5 gap-y-1 px-5 py-4 text-[13px] text-faint">
        <span>An original game. Not affiliated with any other board game or its publisher.</span>
        <button type="button" className="underline decoration-edge underline-offset-3 hover:text-ink pointer-coarse:-my-3 pointer-coarse:min-h-11 pointer-coarse:px-3" onClick={() => openDialog({ k: 'credits' })}>Credits</button>
      </footer>
    </main>
  );
}

function Profile({ me, change }: { me: Me; change: (p: Partial<Me>) => void }) {
  const turn = (d: number) => change({ avatar: (me.avatar + d + AVATARS) % AVATARS });
  return (
    <>
    <div className="flex items-center gap-3">
      <button type="button" className="icon-btn -mr-2 -ml-2" aria-label="Previous avatar" onClick={() => turn(-1)}><ChevronLeft /></button>
      <Avatar n={me.avatar} size="4.75rem" className="ring-1 ring-line" />
      <button type="button" className="icon-btn -ml-2" aria-label="Next avatar" onClick={() => turn(1)}><ChevronRight /></button>
      <div className="min-w-0 flex-1">
        <label htmlFor="name" className="eyebrow">Your name</label>
        <input id="name" className="field mt-1.5 font-medium" value={me.name} maxLength={16} autoComplete="nickname" onChange={(e) => change({ name: e.target.value })} />
      </div>
    </div>
    <p className="eyebrow mt-4" id="token">Your token</p>
    <div className="mt-1 grid grid-cols-4 place-items-center gap-y-1 min-[420px]:grid-cols-8" role="radiogroup" aria-labelledby="token" onKeyDown={arrowKeys}>
      {Array.from({ length: TOKENS }, (_, t) => (
        <button key={t} type="button" role="radio" aria-checked={me.token === t} tabIndex={me.token === t ? 0 : -1} aria-label={TOKEN_NAMES[t]} title={TOKEN_NAMES[t]} className={`grid size-11 place-items-center rounded-full transition ${me.token === t ? 'bg-highlight/25 ring-2 ring-highlight ring-inset' : 'hover:bg-lift'}`} onClick={() => change({ token: t })}>
          <Token token={t} size="1.9rem" />
        </button>
      ))}
    </div>
    </>
  );
}

function Resume({ kept, main, onResume, onForget }: { kept: Kept; main: boolean; onResume: () => void; onForget: () => void }) {
  const s = kept.saved.sync.state;
  const others = s.players.filter((p) => p.pid !== kept.pid).map((p) => p.name);
  const place = standings(s).findIndex((p) => s.players[p]!.pid === kept.pid) + 1;
  return (
    <div className="mt-4 rounded-xl border border-highlight bg-highlight/8 p-3">
      <div className="flex items-center gap-3">
        <History className="size-5 flex-none text-note" />
        <div className="min-w-0">
          <p className="truncate font-medium">{kept.solo ? 'Your match against bots' : `Your match in room ${formatRoomCode(kept.code)}`}</p>
          <p className="truncate text-[13px] text-soft">Round {s.round}, place {place} of {s.players.length}, with {others.join(', ')}</p>
        </div>
      </div>
      <div className="mt-2.5 flex gap-2">
        <button type="button" className={`btn ${main ? 'btn-main' : 'btn-line'} flex-1`} onClick={onResume}>Continue</button>
        <button type="button" className="btn btn-quiet" onClick={onForget}>Discard</button>
      </div>
    </div>
  );
}

function FailureNote({ failure, code }: { failure: Failure; code: string | null }) {
  const [title, text] = FAILURES[failure];
  const [busy, setBusy] = useState(false);
  return (
    <div className="mb-5 flex items-start gap-3 rounded-xl border border-bad bg-bad/10 p-3" role="alert">
      <WifiOff className="mt-0.5 size-5 flex-none text-bad" />
      <div>
        <p className="font-medium">{title}</p>
        <p className="text-[13px] text-soft">{text}</p>
        {failure === 'version' && code && (
          <button type="button" className="btn btn-line btn-sm mt-2" disabled={busy} onClick={() => { setBusy(true); void updateAndRejoin(roomLink(code), () => true).then(() => setBusy(false)); }}>
            {busy ? 'Looking for the newest version\u2026' : 'Update and join'}
          </button>
        )}
      </div>
    </div>
  );
}

function LevelButton() {
  const p = useProfile();
  const l = levelOf(p.xp);
  return (
    <button type="button" className="btn btn-line" onClick={() => openDialog({ k: 'profile' })}>
      {p.games ? <Trophy /> : <UserRound />}
      {p.games ? `Level ${l.level}` : 'Your record'}
    </button>
  );
}

function InstallButton() {
  const [, look] = useReducer((n: number) => n + 1, 0);
  useEffect(() => {
    void checkForUpdate().then(look);
    return onAppChange(look);
  }, []);
  if (updateReady()) return <button type="button" className="btn btn-main" onClick={() => void applyUpdate(undefined, () => true)}><ArrowRight />Update the game</button>;
  if (canInstall()) return <button type="button" className="btn btn-line" onClick={() => void install()}><Download />Install</button>;
  if (needsIosHint()) return <p className="self-center text-[13px] text-faint">To install: Share, then Add to Home Screen.</p>;
  return null;
}
