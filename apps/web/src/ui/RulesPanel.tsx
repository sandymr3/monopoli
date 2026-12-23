/** The host's dashboard of rules. Everyone in the lobby sees it live; only the host can change it. Made from RULE_DEFS. */
import { ChevronDown, Info, Pencil, Plus, SlidersHorizontal, Trash2, Undo2 } from 'lucide-react';
import { useEffect, useId, useState } from 'react';
import {
  BOARD, BOARD_IDS, BOARDS, cardText, CATEGORY_NAMES, CHANCE, CLASSIC, cleanCard, closestPreset, DECK_NAMES, FUND, inPlay, NAME_LENGTH, OWNABLE, PRESETS, presetOf, presetRules, RULE_DEFS, spaceName,
  type BoardId, type Card, type CardEffect, type Category, type Deck, type PresetId, type RuleDef, type Rules,
} from '@meridian/game';
import { Emblem } from '../art/Emblem.tsx';
import { count, cx, money } from '../lib/format.ts';
import { arrowKeys, Dialog, Switch, Tabs } from './Dialog.tsx';
import { Swatch } from './bits.tsx';

type Change = (p: Partial<Rules>) => void;

export function showRule(d: RuleDef, r: Rules): string {
  const v = r[d.key];
  if (d.type === 'toggle') return v ? 'On' : 'Off';
  if (d.type === 'choice') return d.options.find((o) => o.v === v)?.label ?? String(v);
  const n = v as number;
  if (n === 0 && d.zero) return d.zero;
  return d.unit === 'money' ? money(n, r) : d.unit === 'percent' ? `${n}%` : d.unit === 'seconds' ? `${n} s` : d.unit === 'minutes' ? `${n} min` : String(n);
}
const matters = (d: RuleDef, r: Rules): boolean => (!d.needs || r[d.needs[0]] === d.needs[1]) && (!d.needsAny || d.needsAny.some((k) => r[k] === true));

/** The board, then a set of rules, and everything that can be changed about them folded away with a count of what was. */
export function RulesPanel({ rules, edit, onChange }: { rules: Rules; edit: boolean; onChange: (r: Rules) => void }) {
  const change: Change = (p) => onChange({ ...rules, ...p });
  const near = closestPreset(rules);
  const changed = near.changed.filter((d) => matters(d, rules));
  const { board, currency, chanceDeck, fundDeck, names } = rules;
  const pick = (id: PresetId) => onChange({ ...presetRules(id), board, currency, chanceDeck, fundDeck, names });
  return (
    <div>
      <BoardPicker rules={rules} edit={edit} change={change} />
      <h3 className="mt-6 mb-2 text-[16px]" id="rules-name">Rules</h3>
      <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4" role="radiogroup" aria-labelledby="rules-name" onKeyDown={arrowKeys}>
        {(Object.keys(PRESETS) as PresetId[]).map((id) => {
          const on = near.id === id;
          return (
            <button key={id} type="button" role="radio" aria-checked={on} tabIndex={on ? 0 : -1} disabled={!edit && !on} onClick={() => edit && pick(id)} className="choice flex flex-col p-3 text-left">
              <span className="font-display text-[15px] font-semibold">{PRESETS[id].name}</span>
              <span className="mt-0.5 text-[13px] leading-snug text-soft">{PRESETS[id].blurb}</span>
              {on && changed.length > 0 && <span className="mt-1.5 text-[13px] font-medium text-note">With {count(changed.length, 'change')}</span>}
            </button>
          );
        })}
      </div>
      <Advanced rules={rules} edit={edit} change={change} changed={changed} undo={() => pick(near.id)} />
    </div>
  );
}

function Advanced({ rules, edit, change, changed, undo }: { rules: Rules; edit: boolean; change: Change; changed: RuleDef[]; undo: () => void }) {
  const [open, setOpen] = useState(false);
  const [cat, setCat] = useState<Category>('economy');
  const id = useId();
  const most = 8;
  return (
    <section className="mt-3 rounded-xl border border-line" aria-label="Advanced rules">
      <button type="button" className="flex w-full items-center gap-3 rounded-xl px-4 py-3 text-left transition-colors hover:bg-lift" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>
        <SlidersHorizontal className="size-5 flex-none text-soft" aria-hidden />
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-x-2.5 gap-y-1 font-display text-[16px] font-semibold">Advanced rules <span className={cx('chip font-sans', changed.length > 0 && 'bg-highlight/18 text-note')}>{changed.length ? count(changed.length, 'change') : 'No changes'}</span></span>
          <span className="mt-0.5 block text-[13px] leading-snug text-soft">{edit ? 'Change' : 'See'} the money, turns, properties, Jail, how to win, and extras.</span>
        </span>
        <ChevronDown className={cx('size-5 flex-none text-soft transition-transform', open && 'rotate-180')} aria-hidden />
      </button>
      {changed.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 px-4 pb-3">
          <ul className="flex flex-wrap gap-1.5" aria-label="Changed rules">
            {changed.slice(0, most).map((d) => <li key={d.key} className="chip num whitespace-normal">{d.label}: {showRule(d, rules)}</li>)}
            {changed.length > most && <li className="px-1 text-[13px] text-soft">and {changed.length - most} more</li>}
          </ul>
          {edit && <button type="button" className="btn btn-quiet btn-sm" onClick={undo}><Undo2 />Undo {changed.length > 1 ? 'all changes' : 'the change'}</button>}
        </div>
      )}
      {open && (
        <div id={id} className="border-t border-line px-4 pt-3 pb-4">
          <Tabs label="Kinds of rules" className="-mx-1 overflow-x-auto px-1 py-1" at={cat} onPick={setCat}
            tabs={(Object.keys(CATEGORY_NAMES) as Category[]).map((id) => {
              const n = changed.filter((d) => d.cat === id).length;
              return { id, name: <>{CATEGORY_NAMES[id]}{n > 0 && <span className="num ml-1.5 text-[13px] font-semibold text-note">{n}</span>}</> };
            })} />
          <div className="mt-2 divide-y divide-line border-t border-line">
            {RULE_DEFS.filter((d) => d.cat === cat && !d.style).map((d) => <Setting key={d.key} d={d} rules={rules} edit={edit} changed={changed.includes(d)} change={change} />)}
          </div>
          {cat === 'extras' && <CardsButton rules={rules} edit={edit} change={change} />}
        </div>
      )}
    </section>
  );
}

/** The names on the spaces. A board brings its usual currency with it. */
function BoardPicker({ rules, edit, change }: { rules: Rules; edit: boolean; change: Change }) {
  // The dearest of the last four colours: the best-known names of every board.
  const about = (b: BoardId) => `${BOARDS[b].region ? `One ${BOARDS[b].region} per colour: ` : ''}${[39, 34, 29, 24].map((i) => BOARD[i]!.names[b]).join(', ')}`;
  const money = RULE_DEFS.find((d) => d.key === 'currency') as RuleDef & { type: 'choice' };
  return (
    <>
      <h3 className="mb-2 text-[16px]" id="board-name">Board</h3>
      <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4" role="radiogroup" aria-labelledby="board-name" onKeyDown={arrowKeys}>
        {BOARD_IDS.map((b) => (
          <button key={b} type="button" role="radio" aria-checked={rules.board === b} tabIndex={rules.board === b ? 0 : -1} disabled={!edit && rules.board !== b} onClick={() => edit && change({ board: b, currency: BOARDS[b].currency })}
            className="choice flex items-center gap-3 p-3 text-left xl:flex-col xl:items-stretch xl:gap-0">
            <Emblem board={b} className="w-26 flex-none xl:mx-auto xl:mb-2.5 xl:w-full xl:max-w-40" />
            <span className="block">
              <span className="font-display text-[15px] font-semibold">{BOARDS[b].name}</span>
              <span className="mt-0.5 block text-[13px] leading-snug text-soft">{about(b)}</span>
            </span>
          </button>
        ))}
      </div>
      <div className="mt-2.5 flex flex-wrap items-center gap-x-5 gap-y-2 text-[14px] text-soft">
        {edit ? (
          <label className="flex items-center gap-2.5">{money.label}
            <select className="field field-sm num !w-auto" value={rules.currency} onChange={(e) => change({ currency: e.target.value as Rules['currency'] })}>{money.options.map((o) => <option key={o.v} value={o.v}>{o.label}</option>)}</select>
          </label>
        ) : <p>{money.label} <b className="ml-1 font-semibold text-ink">{rules.currency}</b></p>}
        <NamesButton rules={rules} edit={edit} change={change} />
      </div>
    </>
  );
}

function Setting({ d, rules, edit, changed, change }: { d: RuleDef; rules: Rules; edit: boolean; changed: boolean; change: Change }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const on = matters(d, rules);
  const below = !!(d.needs || d.needsAny);
  const set = (v: Rules[keyof Rules]) => change({ [d.key]: v });
  return (
    <div className={cx('py-2', !on && 'text-faint')} data-rule={d.key}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <div className={cx('flex min-w-36 flex-1 flex-wrap items-center gap-x-2', below && 'pl-4')}>
          <button type="button" className="flex min-h-9 items-center gap-1.5 rounded-md text-left pointer-coarse:min-h-11" aria-label={`About ${d.label}`} aria-expanded={open} onClick={() => setOpen(!open)}>
            <span id={id}>{d.label}</span><Info className="size-4 flex-none text-faint" aria-hidden />
          </button>
          {changed && <span className="chip bg-highlight/18 text-note">Changed</span>}
        </div>
        {!edit ? (
          <span className="num font-medium">{showRule(d, rules)}</span>
        ) : d.type === 'toggle' ? (
          <Switch label={d.label} on={rules[d.key] as boolean} disabled={!on} onChange={set} />
        ) : d.type === 'choice' ? (
          <select aria-labelledby={id} className="field field-sm ml-auto !w-auto max-w-56" disabled={!on} value={String(rules[d.key])} onChange={(e) => set(d.options.find((o) => String(o.v) === e.target.value)!.v)}>
            {d.options.map((o) => <option key={o.v} value={String(o.v)}>{o.label}</option>)}
          </select>
        ) : (
          <NumberInput d={d} rules={rules} disabled={!on} onSet={set} />
        )}
      </div>
      {open && <p className={cx('max-w-prose pt-0.5 pb-1 text-[14px] text-soft', below && 'pl-4')}>{d.help} In the classic rules: {showRule(d, CLASSIC)}.</p>}
    </div>
  );
}

function NumberInput({ d, rules, disabled, onSet }: { d: RuleDef & { type: 'number' }; rules: Rules; disabled: boolean; onSet: (n: number) => void }) {
  const v = rules[d.key] as number;
  const [text, setText] = useState(String(v));
  const [drag, setDrag] = useState<number | null>(null);
  useEffect(() => setText(String(v)), [v]);
  const commit = (n: number) => {
    const ok = Number.isFinite(n) ? Math.max(d.min, Math.min(d.max, Math.round(n))) : v;
    setText(String(ok));
    setDrag(null);
    if (ok !== v) onSet(ok);
  };
  const at = drag ?? v;
  const unit = d.unit === 'money' ? rules.currency : d.unit === 'percent' ? '%' : d.unit === 'seconds' ? 's' : d.unit === 'minutes' ? 'min' : '';
  return (
    <div className={cx('ml-auto flex items-center gap-3', d.slider && 'max-sm:w-full')}>
      {d.slider && (
        <input type="range" aria-label={d.label} className="!w-40 max-sm:!w-auto max-sm:flex-1" min={d.min} max={d.max} step={d.step} value={at} disabled={disabled} style={{ '--at': `${((at - d.min) / (d.max - d.min)) * 100}%` } as React.CSSProperties}
          onChange={(e) => { setDrag(Number(e.target.value)); setText(e.target.value); }} onPointerUp={() => drag !== null && commit(drag)} onKeyUp={() => drag !== null && commit(drag)} onBlur={() => drag !== null && commit(drag)} />
      )}
      {v === 0 && d.zero && <span className="text-[13px] text-faint">{d.zero}</span>}
      <span className="relative">
        {d.unit === 'money' && <span className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-faint">{unit}</span>}
        <input type="number" inputMode="numeric" aria-label={d.slider ? `${d.label}, exact` : d.label} className={cx('field field-sm num !w-24', d.unit === 'money' && '!pl-6', unit && d.unit !== 'money' && '!pr-9')} min={d.min} max={d.max} step={d.step} value={text} disabled={disabled}
          onChange={(e) => setText(e.target.value)} onBlur={() => commit(Number(text || NaN))} onKeyDown={(e) => e.key === 'Enter' && commit(Number(text || NaN))} />
        {unit && d.unit !== 'money' && <span className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-[13px] text-faint">{unit}</span>}
      </span>
    </div>
  );
}

// --- Renaming the board -------------------------------------------------------------------------

function NamesButton({ rules, edit, change }: { rules: Rules; edit: boolean; change: Change }) {
  const [open, setOpen] = useState(false);
  const n = Object.keys(rules.names).length;
  return (
    <>
      {(edit || n > 0) && <button type="button" className="btn btn-line btn-sm" onClick={() => setOpen(true)}><Pencil />Property names{n > 0 && ` (${n} changed)`}</button>}
      {open && <NamesDialog rules={rules} edit={edit} change={change} onClose={() => setOpen(false)} />}
    </>
  );
}
function NamesDialog({ rules, edit, change, onClose }: { rules: Rules; edit: boolean; change: Change; onClose: () => void }) {
  const [names, set] = useState(rules.names);
  const now = edit ? names : rules.names;
  return (
    <Dialog id="names" title="Property names" width="46rem" onClose={onClose}
      footer={edit && (
        <>
          <button type="button" className="btn btn-quiet mr-auto" onClick={() => set({})}><Undo2 />Original names</button>
          <button type="button" className="btn btn-main" onClick={() => { change({ names }); onClose(); }}>Save names</button>
        </>
      )}>
      <p className="mb-3 text-soft">{edit ? 'Type a new name for any of them. Everyone in the room sees it.' : 'The names the host has chosen.'}</p>
      <div className="grid gap-x-5 gap-y-2 sm:grid-cols-2">
        {OWNABLE.map((i) => (
          <label key={i} className="flex items-center gap-2.5">
            <Swatch i={i} className="h-8 w-2.5" />
            <input className="field" aria-label={BOARD[i]!.names[rules.board]} maxLength={NAME_LENGTH} readOnly={!edit} placeholder={BOARD[i]!.names[rules.board]} value={now[i] ?? ''} onChange={(e) => set({ ...names, [i]: e.target.value })} />
          </label>
        ))}
      </div>
    </Dialog>
  );
}

// --- Writing cards ------------------------------------------------------------------------------

const FX: Record<CardEffect['k'], string> = {
  cash: 'Collect from or pay the Bank', each: 'Collect from or pay each player', goto: 'Move to a space', back: 'Go back', station: 'Go to the next station, double rent', utility: 'Go to the next utility, 10\u00d7 dice', jail: 'Go to Jail', free: 'Get Out of Jail Free', pardon: 'Rent Pardon', repairs: 'Pay for repairs',
};
const FRESH: Record<CardEffect['k'], CardEffect> = {
  cash: { k: 'cash', n: 50 }, each: { k: 'each', n: 10 }, goto: { k: 'goto', to: 0 }, back: { k: 'back', n: 3 }, station: { k: 'station' }, utility: { k: 'utility' }, jail: { k: 'jail' }, free: { k: 'free' }, pardon: { k: 'pardon' }, repairs: { k: 'repairs', house: 25, hotel: 100 },
};
function CardsButton({ rules, edit, change }: { rules: Rules; edit: boolean; change: Change }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="choice mt-3 w-full p-3.5 text-left" onClick={() => setOpen(true)}>
        <span className="flex items-center gap-2 font-display font-semibold"><Pencil className="size-4 text-note" />Chance and Community Chest cards</span>
        <span className="mt-1 block text-[13px] text-soft">{rules.customCards ? `${rules.chanceDeck.length || CHANCE.length} Chance and ${rules.fundDeck.length || FUND.length} Community Chest cards of your own.` : 'Read the decks, or write your own cards.'}</span>
      </button>
      {open && <CardsDialog rules={rules} edit={edit} change={change} onClose={() => setOpen(false)} />}
    </>
  );
}
function CardsDialog({ rules, edit, change, onClose }: { rules: Rules; edit: boolean; change: Change; onClose: () => void }) {
  const [deck, setDeck] = useState<Deck>('chance');
  const start = (d: 'chanceDeck' | 'fundDeck', base: readonly Card[]) => (rules.customCards && rules[d].length ? rules[d] : [...base]);
  const [decks, set] = useState<Record<Deck, Card[]>>({ chance: start('chanceDeck', CHANCE), fund: start('fundDeck', FUND) });
  const cards = decks[deck];
  const put = (list: Card[]) => set({ ...decks, [deck]: list });
  const edited = (i: number, c: Card) => put(cards.map((x, k) => (k === i ? c : x)));
  return (
    <Dialog id="cards" title="Cards" width="50rem" onClose={onClose}
      footer={edit && (
        <>
          <button type="button" className="btn btn-quiet mr-auto" onClick={() => put([...(deck === 'chance' ? CHANCE : FUND)])}><Undo2 />Original {DECK_NAMES[deck]} cards</button>
          <button type="button" className="btn btn-main" disabled={cards.length === 0} onClick={() => { change({ customCards: true, chanceDeck: decks.chance.map(cleanCard), fundDeck: decks.fund.map(cleanCard) }); onClose(); }}>Play with these cards</button>
        </>
      )}>
      <Tabs label="Deck" at={deck} onPick={setDeck} tabs={(['chance', 'fund'] as const).map((id) => ({ id, name: `${DECK_NAMES[id]} (${decks[id].filter((c) => inPlay(c, rules)).length})` }))} />
      <ol className="mt-3 space-y-2">
        {cards.map((c, i) => (
          <li key={i} className="rounded-xl border border-line p-3">
            {edit ? (
              <>
                <div className="flex gap-2">
                  <textarea className="field" rows={2} aria-label={`Card ${i + 1} text`} maxLength={120} value={cardText(c, rules)} onChange={(e) => edited(i, { ...c, text: e.target.value.replace(/\n/g, ' ') })} />
                  <button type="button" className="icon-btn" aria-label={`Remove card ${i + 1}`} disabled={cards.length === 1} onClick={() => put(cards.filter((_, k) => k !== i))}><Trash2 /></button>
                </div>
                <div className="mt-2 flex flex-wrap gap-2">
                  <select className="field field-sm !w-auto max-w-full" aria-label={`Card ${i + 1} effect`} value={c.fx.k} onChange={(e) => edited(i, { text: cardText(c, rules), fx: FRESH[e.target.value as CardEffect['k']] })}>
                    {Object.entries(FX).map(([k, name]) => <option key={k} value={k}>{name}</option>)}
                  </select>
                  <Effect fx={c.fx} rules={rules} onChange={(fx) => edited(i, { ...c, fx })} />
                </div>
              </>
            ) : (
              <p>{cardText(c, rules)}</p>
            )}
            {!inPlay(c, rules) && <p className="mt-1.5 text-[13px] text-note">Left out of the deck, because {c.fx.k === 'free' ? 'Get Out of Jail Free' : 'Rent Pardon'} cards are switched off.</p>}
          </li>
        ))}
      </ol>
      {edit && cards.length < 30 && <button type="button" className="btn btn-line mt-3 w-full" onClick={() => put([...cards, { text: 'Something wonderful happens. Collect {n}.', fx: FRESH.cash }])}><Plus />Add a card</button>}
    </Dialog>
  );
}
function Effect({ fx, rules, onChange }: { fx: CardEffect; rules: Rules; onChange: (fx: CardEffect) => void }) {
  const num = (label: string, v: number, set: (n: number) => CardEffect, min: number, max: number) => (
    <label className="flex items-center gap-2 text-[13px] text-faint">{label}<input type="number" className="field field-sm num !w-24" min={min} max={max} value={v} onChange={(e) => onChange(set(Math.max(min, Math.min(max, Math.round(Number(e.target.value) || 0)))))} /></label>
  );
  switch (fx.k) {
    case 'cash': case 'each': return (
      <>
        <select className="field field-sm !w-auto" aria-label="Direction" value={fx.n < 0 ? 'pay' : 'get'} onChange={(e) => onChange({ ...fx, n: Math.abs(fx.n) * (e.target.value === 'pay' ? -1 : 1) })}><option value="get">Collect</option><option value="pay">Pay</option></select>
        {num('Amount', Math.abs(fx.n), (n) => ({ ...fx, n: fx.n < 0 ? -n : n }), 0, fx.k === 'cash' ? 1000 : 200)}
      </>
    );
    case 'goto': return <select className="field field-sm !w-auto" aria-label="Space" value={fx.to} onChange={(e) => onChange({ ...fx, to: Number(e.target.value) })}>{BOARD.map((s) => <option key={s.i} value={s.i}>{spaceName(rules, s.i)}{s.kind === 'chance' || s.kind === 'fund' ? ` (${s.i})` : ''}</option>)}</select>;
    case 'back': return num('Spaces', fx.n, (n) => ({ ...fx, n }), 1, 12);
    case 'repairs': return <>{num('Per house', fx.house, (house) => ({ ...fx, house }), 0, 200)}{num('Per hotel', fx.hotel, (hotel) => ({ ...fx, hotel }), 0, 500)}</>;
    default: return null;
  }
}

/** The rules of a running match, with what differs from the classic ones first. */
export function RulesList({ rules }: { rules: Rules }) {
  const live = RULE_DEFS.filter((d) => !d.style && matters(d, rules));
  const changed = live.filter((d) => rules[d.key] !== CLASSIC[d.key]);
  const list = (defs: readonly RuleDef[]) => (
    <dl className="divide-y divide-line">
      {defs.map((d) => <div key={d.key} className="flex justify-between gap-4 py-2" title={d.help}><dt className="text-soft">{d.label}</dt><dd className="num text-right font-medium">{showRule(d, rules)}</dd></div>)}
    </dl>
  );
  const preset = presetOf(rules);
  return (
    <>
      <p className="text-soft">{BOARDS[rules.board].name}. {preset ? `${PRESETS[preset].name}: ${PRESETS[preset].blurb}` : 'Custom rules, chosen by the host.'} {'Rules can\u2019t change during a match.'}</p>
      <h3 className="mt-5 mb-1 text-[15px] text-note">Different from classic</h3>
      {changed.length ? list(changed) : <p className="text-faint">Nothing. These are the classic rules.</p>}
      <h3 className="mt-5 mb-1 text-[15px] text-note">Everything else</h3>
      {list(live.filter((d) => !changed.includes(d)))}
    </>
  );
}
