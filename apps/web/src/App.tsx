import { lazy, Suspense, useEffect } from 'react';
import { formatRoomCode } from '@meridian/net';
import { Globe } from './art/Globe.tsx';
import { useGame } from './store/game.ts';
import { leave } from './store/session.ts';
import { useUi, type DialogState } from './store/ui.ts';
import { Landing } from './ui/Landing.tsx';
import { LookDialog } from './ui/LookDialog.tsx';
import { CreditsDialog, HelpDialog, LeaveDialog, PrefsDialog, ProfileDialog, ProofsDialog, RulesDialog } from './ui/MoreDialogs.tsx';
import { Reactions, Toasts } from './ui/Overlays.tsx';
import { OfferDialog, PortfolioDialog, SpaceDialog, TradeDialog } from './ui/PropertyDialogs.tsx';

// Fetched while people read the start screen.
const loadLobby = () => import('./ui/Lobby.tsx');
const loadMatch = () => import('./ui/Match.tsx');
const loadSummary = () => import('./ui/Summary.tsx');
const Lobby = lazy(() => loadLobby().then((m) => ({ default: m.Lobby })));
const Match = lazy(() => loadMatch().then((m) => ({ default: m.Match })));
const SummaryDialog = lazy(() => loadSummary().then((m) => ({ default: m.SummaryDialog })));

export function App() {
  const screen = useGame((g) => g.screen);
  const playing = useGame((g) => g.shown !== null);
  useEffect(() => {
    const id = setTimeout(() => { void loadLobby(); void loadMatch(); void loadSummary(); }, 800);
    return () => clearTimeout(id);
  }, []);
  return (
    <>
      <Suspense fallback={<div className="table-top min-h-dvh" />}>{screen === 'home' ? <Landing /> : screen === 'connecting' ? <Connecting /> : playing ? <Match /> : <Lobby />}</Suspense>
      <Dialogs />
      <Reactions />
      <Toasts />
    </>
  );
}

function Connecting() {
  const code = useGame((g) => g.code);
  const blocked = useGame((g) => g.blocked);
  return (
    <main className="table-top grid min-h-dvh place-items-center overflow-hidden px-5 text-center">
      <div>
        <Globe className="mx-auto size-64 text-accent [animation:drift_60s_linear_infinite]" />
        <h1 className="mt-6 text-2xl">{code ? `Joining ${formatRoomCode(code)}` : 'Setting the table'}</h1>
        <p className="mx-auto mt-2 max-w-sm text-soft" role="status">{blocked ? 'Someone in the room was found, but your network or theirs blocks a direct connection. Trying to reach you through another player.' : code ? 'Looking for the other players. This usually takes a few seconds.' : 'Connecting to the matchmaking relays.'}</p>
        <button type="button" className="btn btn-line mt-6" onClick={() => leave()}>Cancel</button>
      </div>
    </main>
  );
}

function Dialogs() {
  const dialogs = useUi((u) => u.dialogs);
  return <Suspense fallback={null}>{dialogs.map((d) => <One key={d.k} d={d} />)}</Suspense>;
}
function One({ d }: { d: DialogState }) {
  const s = useGame((g) => g.shown);
  switch (d.k) {
    case 'help': return <HelpDialog />;
    case 'profile': return <ProfileDialog />;
    case 'prefs': return <PrefsDialog />;
    case 'look': return <LookDialog />;
    case 'credits': return <CreditsDialog />;
    case 'leave': return <LeaveDialog />;
  }
  if (!s) return null;
  switch (d.k) {
    case 'space': return <SpaceDialog key={d.space} i={d.space} />;
    case 'portfolio': return <PortfolioDialog key={d.p} p={d.p} />;
    case 'trade': return <TradeDialog d={d} />;
    case 'offer': return <OfferDialog id={d.id} />;
    case 'proofs': return <ProofsDialog />;
    case 'rules': return <RulesDialog s={s} />;
    case 'summary': return s.over ? <SummaryDialog s={s} /> : null;
  }
}
