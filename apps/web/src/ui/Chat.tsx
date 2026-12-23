import { Eye, EyeOff, Send, Smile } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Avatar } from '../art/Avatar.tsx';
import { cx, timeOfDay } from '../lib/format.ts';
import { REACTION_EMOJI, REACTION_NAMES } from '../present/presenter.ts';
import { useGame } from '../store/game.ts';
import { setPrefs, usePrefs } from '../store/prefs.ts';

const EMOJI = ['😀', '😂', '😅', '😎', '🤔', '😏', '😬', '😭', '😡', '🥳', '👍', '👎', '👏', '🙏', '🤝', '💸', '💰', '🏠', '🏨', '🎲', '🚂', '🔥', '🍀', '👀', '💀', '❤️'];

export function ChatPanel({ className = '', untitled }: { className?: string; untitled?: boolean }) {
  const chat = useGame((g) => g.chat);
  const room = useGame((g) => g.room);
  const table = useGame((g) => g.table)!;
  const typing = useGame((g) => g.typing);
  const hidden = usePrefs((p) => p.hideChat);
  const list = useRef<HTMLOListElement>(null);
  const [text, setText] = useState('');
  const [emoji, setEmoji] = useState(false);
  const told = useRef(0);
  useEffect(() => {
    useGame.setState({ chatOpen: true, unread: 0 });
    return () => useGame.setState({ chatOpen: false });
  }, []);
  useEffect(() => {
    if (list.current) list.current.scrollTop = list.current.scrollHeight;
  }, [chat.length, hidden]);
  const member = (pid: string | null) => room?.members.find((m) => m.pid === pid);
  const shown = hidden ? chat.filter((l) => l.pid === null) : chat;
  const writers = Object.entries(typing).filter(([pid, until]) => until > Date.now() && pid).map(([pid]) => member(pid)?.name).filter(Boolean);
  const change = (v: string) => {
    setText(v);
    const now = Date.now();
    if (v && now - told.current > 2500) {
      told.current = now;
      table.typing(true);
    }
  };
  const send = () => {
    if (!text.trim()) return;
    table.say(text);
    table.typing(false);
    told.current = 0;
    setText('');
    setEmoji(false);
  };
  return (
    <section className={cx('flex min-h-0 flex-col', className)} aria-label="Chat">
      <header className="flex items-center justify-between px-3 pt-2">
        {untitled ? <span /> : <h2 className="text-[15px]">Chat</h2>}
        <button type="button" className="btn btn-quiet btn-sm" onClick={() => setPrefs({ hideChat: !hidden })}>{hidden ? <Eye /> : <EyeOff />}{hidden ? 'Show messages' : 'Mute chat'}</button>
      </header>
      <ol ref={list} className="min-h-0 flex-1 space-y-2.5 overflow-y-auto px-3 py-2" tabIndex={0} aria-label="Messages" aria-live="polite">
        {shown.length === 0 && <li className="grid h-full place-items-center text-center text-faint">{hidden ? 'Messages are muted for you.' : 'No messages yet. Say hello.'}</li>}
        {shown.map((l) => l.pid === null ? (
          <li key={l.id} className="text-center text-[13px] text-faint">{l.text} <time>{timeOfDay(l.at)}</time></li>
        ) : (
          <li key={l.id} className={cx('flex gap-2', l.pid === table.pid && 'flex-row-reverse text-right')}>
            <Avatar n={l.avatar} size="1.75rem" />
            <div className="min-w-0 max-w-[82%]">
              <p className="text-[13px] text-faint"><span className="font-semibold text-soft">{l.name}</span> <time>{timeOfDay(l.at)}</time></p>
              <p className={cx('mt-0.5 inline-block rounded-xl px-3 py-1.5 text-left break-words', l.pid === table.pid ? 'rounded-tr-sm bg-accent/20' : 'rounded-tl-sm bg-raised')}>{l.text}</p>
            </div>
          </li>
        ))}
      </ol>
      <p className="h-5 px-3 text-[13px] text-faint" aria-live="polite">{writers.length > 0 && !hidden && <>{writers.slice(0, 2).join(' and ')} {writers.length === 1 ? 'is' : 'are'} typing<Dots /></>}</p>
      {emoji && (
        <div className="hairline flex flex-wrap gap-0.5 border-t px-2 pt-1.5">
          {EMOJI.map((e) => <button key={e} type="button" className="grid size-8 place-items-center rounded-lg text-lg hover:bg-lift pointer-coarse:size-11" aria-label={`Add ${e}`} onClick={() => change([...text, ...e].slice(0, 240).join(''))}>{e}</button>)}
        </div>
      )}
      <form className="flex items-center gap-1.5 p-2 pt-1.5" onSubmit={(e) => { e.preventDefault(); send(); }}>
        <button type="button" className="icon-btn" aria-label="Emoji" aria-expanded={emoji} onClick={() => setEmoji(!emoji)}><Smile /></button>
        <input className="field" aria-label="Message" placeholder="Message" value={text} maxLength={240} autoComplete="off" onChange={(e) => change(e.target.value)} />
        <button type="submit" className="icon-btn text-good" aria-label="Send" disabled={!text.trim()}><Send /></button>
      </form>
    </section>
  );
}
const Dots = () => <span aria-hidden>{[0, 1, 2].map((k) => <span key={k} style={{ animation: `blip 1.2s ${k * 0.18}s infinite` }}>.</span>)}</span>;

/** The ten reactions, and at the right moments a suggestion. Nothing is sent until it is pressed. */
export function ReactionBar({ className = '' }: { className?: string }) {
  const table = useGame((g) => g.table);
  const suggest = useGame((g) => g.suggest);
  const last = useRef(0);
  const send = (r: number) => {
    if (Date.now() - last.current < 350) return;
    last.current = Date.now();
    table?.react(r);
    useGame.setState({ suggest: null });
  };
  const hot = new Set(suggest?.options);
  return (
    <div className={cx('@container', className)} role="group" aria-label="Reactions">
      <div className="flex justify-center gap-1 pointer-coarse:@max-[30rem]:grid pointer-coarse:@max-[30rem]:grid-cols-5 pointer-coarse:@max-[30rem]:justify-items-center pointer-coarse:@max-[30rem]:gap-0">
        {suggest?.options.includes(10) && <Reaction r={10} hot onSend={send} />}
        {REACTION_EMOJI.slice(0, 10).map((_, r) => <Reaction key={r} r={r} hot={hot.has(r)} onSend={send} />)}
      </div>
      {suggest && <span className="sr-only" role="status">{suggest.text}. Suggested reactions: {suggest.options.map((r) => REACTION_NAMES[r]).join(', ')}.</span>}
    </div>
  );
}
function Reaction({ r, hot, onSend }: { r: number; hot: boolean; onSend: (r: number) => void }) {
  return (
    <button type="button" className={cx('grid h-9 w-9 min-w-0 shrink place-items-center rounded-lg text-[19px] pointer-coarse:size-11 pointer-coarse:shrink-0 pointer-coarse:text-[22px] transition hover:-translate-y-0.5 hover:bg-lift active:scale-90', hot && 'bg-highlight/20 ring-1 ring-highlight')} style={hot ? { animation: 'glow 1.2s ease-in-out 3' } : undefined} aria-label={REACTION_NAMES[r]} title={REACTION_NAMES[r]} onClick={() => onSend(r)}>
      {REACTION_EMOJI[r]}
    </button>
  );
}
