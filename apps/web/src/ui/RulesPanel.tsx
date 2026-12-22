/** The host's dashboard of rules. Everyone in the lobby sees it live; only the host can change it. Made from RULE_DEFS. */
import { Info, Pencil, Plus, RotateCcw, Trash2, Undo2 } from 'lucide-react';
import { useEffect, useId, useState } from 'react';
import {
  BOARD, CATEGORY_NAMES, CHANCE, CLASSIC, cleanCard, DECK_NAMES, DEFAULT_RULES, FUND, OWNABLE, PRESETS, presetOf, presetRules, RULE_DEFS,
  type Card, type CardEffect, type Category, type Deck, type PresetId, type RuleDef, type Rules,
} from '@meridian/game';
import { cx, money } from '../lib/format.ts';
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

export function RulesPanel({ rules, edit, onChange }: { rules: Rules; edit: boolean; onChange: (r: Rules) => void }) {
  const [cat, setCat] = useState<Category>('economy');
  const change: Change = (p) => onChange({ ...rules, ...p });
  const preset = presetOf(rules);
  const extras = rules.customCards || Object.keys(rules.names).length > 0;
  const pick = (id: PresetId) => onChange({ ...presetRules(id), currency: rules.currency, chanceDeck: rules.chanceDeck, fundDeck: rules.fundDeck, names: rules.names });
  return (
    <div>
      <div className="grid grid-cols-2 gap-2 xl:grid-cols-5" role="radiogroup" aria-label="Preset" onKeyDown={arrowKeys}>
        {(Object.keys(PRESETS) as PresetId[]).map((id) => (
          <button key={id} type="button" role="radio" aria-checked={preset === id} tabIndex={preset === id || (!preset && id === 'fair') ? 0 : -1} disabled={!edit && preset !== id} onClick={() => edit && pick(id)}
            className={cx('rounded-xl border p-3 text-left transition-colors disabled:opacity-45', preset === id ? 'border-gold bg-gold/12' : 'border-mist/25 hover:border-mist/60')}>
            <span className="font-display text-[15px] font-semibold">{PRESETS[id].name}</span>
            <span className="mt-0.5 block text-[12.5px] leading-snug text-mist">{PRESETS[id].blurb}</span>
          </button>
        ))}
        <div className={cx('rounded-xl border p-3 max-xl:col-span-2', preset ? 'border-dashed border-mist/20 text-mist' : 'border-gold bg-gold/12')}>
          <span className="font-display text-[15px] font-semibold">Custom</span>
          <span className="mt-0.5 block text-[12.5px] leading-snug text-mist">{preset ? 'Change any rule below.' : 'Your own mix of rules.'}</span>
        </div>
      </div>
      <div className="mt-4 flex items-center gap-2">
        <Tabs label="Rule categories" className="-mx-1 flex-1 overflow-x-auto px-1 py-1" at={cat} onPick={setCat} tabs={(Object.keys(CATEGORY_NAMES) as Category[]).map((id) => ({ id, name: CATEGORY_NAMES[id] }))} />
        {edit && <button type="button" className="btn btn-quiet btn-sm" disabled={preset === 'fair' && !extras} onClick={() => onChange(structuredClone(DEFAULT_RULES))}><RotateCcw /><span className="max-sm:hidden">Restore default rules</span><span className="sm:hidden">Restore</span></button>}
      </div>
      <div className="hairline mt-2 divide-y divide-mist/12 border-t">
        {RULE_DEFS.filter((d) => d.cat === cat).map((d) => <Setting key={d.key} d={d} rules={rules} edit={edit} change={change} />)}
      </div>
      {cat === 'extras' && (
        <div className="mt-5 grid gap-3 sm:grid-cols-2">
          <CardsButton rules={rules} edit={edit} change={change} />
          <NamesButton rules={rules} edit={edit} change={change} />
        </div>
      )}
    </div>
  );
}

function Setting({ d, rules, edit, change }: { d: RuleDef; rules: Rules; edit: boolean; change: Change }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const on = matters(d, rules);
  const changed = rules[d.key] !== CLASSIC[d.key];
  const set = (v: Rules[keyof Rules]) => change({ [d.key]: v });
  return (
    <div className={cx('py-2.5', !on && 'opacity-45')} data-rule={d.key}>
      <div className="flex min-h-9 flex-wrap items-center gap-x-3 gap-y-2">
        <div className="flex min-w-40 flex-1 items-center gap-1">
          <span id={id} className={cx('text-[14.5px]', (d.needs || d.needsAny) && 'pl-4')}>{d.label}</span>
          <button type="button" className="grid size-7 flex-none place-items-center rounded-full text-mist hover:text-paper" aria-label={`About ${d.label}`} aria-expanded={open} title={d.help} onClick={() => setOpen(!open)}><Info className="size-4" /></button>
          {changed && <span className="chip bg-gold/15 text-goldlit" title={`Classic rule: ${showRule(d, CLASSIC)}`}>House rule</span>}
        </div>
        {!edit ? (
          <span className="num font-medium">{showRule(d, rules)}</span>
        ) : d.type === 'toggle' ? (
          <Switch label={d.label} on={rules[d.key] as boolean} disabled={!on} onChange={set} />
        ) : d.type === 'choice' ? (
          <select aria-labelledby={id} className="field !min-h-9 !w-auto max-w-56 !text-[14px]" disabled={!on} value={String(rules[d.key])} onChange={(e) => set(d.options.find((o) => String(o.v) === e.target.value)!.v)}>
            {d.options.map((o) => <option key={o.v} value={String(o.v)}>{o.label}</option>)}
          </select>
        ) : (
          <NumberInput d={d} rules={rules} disabled={!on} onSet={set} />
        )}
      </div>
      {open && <p className={cx('max-w-prose pt-0.5 pb-1 text-[13.5px] text-fog', (d.needs || d.needsAny) && 'pl-4')}>{d.help} <span className="text-mist">Classic: {showRule(d, CLASSIC)}.</span></p>}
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
    <div className="flex items-center gap-3 max-sm:w-full max-sm:justify-end">
      {d.slider && (
        <input type="range" aria-label={d.label} className="!w-40 max-sm:!w-auto max-sm:flex-1" min={d.min} max={d.max} step={d.step} value={at} disabled={disabled} style={{ '--at': `${((at - d.min) / (d.max - d.min)) * 100}%` } as React.CSSProperties}
          onChange={(e) => { setDrag(Number(e.target.value)); setText(e.target.value); }} onPointerUp={() => drag !== null && commit(drag)} onKeyUp={() => drag !== null && commit(drag)} onBlur={() => drag !== null && commit(drag)} />
      )}
      {v === 0 && d.zero && <span className="text-[13px] text-mist">{d.zero}</span>}
      <span className="relative">
        {d.unit === 'money' && <span className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-mist">{unit}</span>}
        <input type="number" inputMode="numeric" aria-label={d.slider ? `${d.label}, exact` : d.label} className={cx('field num !min-h-9 !w-24 !text-[14px]', d.unit === 'money' && '!pl-6', unit && d.unit !== 'money' && '!pr-9')} min={d.min} max={d.max} step={d.step} value={text} disabled={disabled}
          onChange={(e) => setText(e.target.value)} onBlur={() => commit(Number(text || NaN))} onKeyDown={(e) => e.key === 'Enter' && commit(Number(text || NaN))} />
        {unit && d.unit !== 'money' && <span className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-[13px] text-mist">{unit}</span>}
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
      <button type="button" className="rounded-xl border border-mist/25 p-4 text-left hover:border-mist/60" onClick={() => setOpen(true)}>
        <span className="flex items-center gap-2 font-display font-semibold"><Pencil className="size-4 text-goldlit" />Property names</span>
        <span className="mt-1 block text-[13px] text-mist">{n ? `${n} renamed.` : 'Use your own streets, stations and companies.'}</span>
      </button>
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
      <div className="grid gap-x-5 gap-y-2 sm:grid-cols-2">
        {OWNABLE.map((i) => (
          <label key={i} className="flex items-center gap-2.5">
            <Swatch i={i} className="h-8 w-2" />
            <input className="field !min-h-10 !text-[15px]" aria-label={BOARD[i]!.name} maxLength={18} readOnly={!edit} placeholder={BOARD[i]!.name} value={now[i] ?? ''} onChange={(e) => set({ ...names, [i]: e.target.value })} />
          </label>
        ))}
      </div>
    </Dialog>
  );
}

// --- Writing cards ------------------------------------------------------------------------------

const FX: Record<CardEffect['k'], string> = {
  cash: 'Collect from or pay the Bank', each: 'Collect from or pay each player', goto: 'Move to a space', back: 'Go back', station: 'Go to the next station, double rent', utility: 'Go to the next utility, 10\u00d7 dice', jail: 'Go to Jail', free: 'Get Out of Jail Free', repairs: 'Pay for repairs',
};
const FRESH: Record<CardEffect['k'], CardEffect> = {
  cash: { k: 'cash', n: 50 }, each: { k: 'each', n: 10 }, goto: { k: 'goto', to: 0 }, back: { k: 'back', n: 3 }, station: { k: 'station' }, utility: { k: 'utility' }, jail: { k: 'jail' }, free: { k: 'free' }, repairs: { k: 'repairs', house: 25, hotel: 100 },
};
function CardsButton({ rules, edit, change }: { rules: Rules; edit: boolean; change: Change }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="rounded-xl border border-mist/25 p-4 text-left hover:border-mist/60" onClick={() => setOpen(true)}>
        <span className="flex items-center gap-2 font-display font-semibold"><Pencil className="size-4 text-goldlit" />Chance and Community Fund cards</span>
        <span className="mt-1 block text-[13px] text-mist">{rules.customCards ? `${rules.chanceDeck.length || CHANCE.length} Chance and ${rules.fundDeck.length || FUND.length} Community Fund cards of your own.` : 'Read the decks, or write your own cards.'}</span>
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
      <Tabs label="Deck" at={deck} onPick={setDeck} tabs={(['chance', 'fund'] as const).map((id) => ({ id, name: `${DECK_NAMES[id]} (${decks[id].length})` }))} />
      <ol className="mt-3 space-y-2">
        {cards.map((c, i) => (
          <li key={i} className="rounded-xl border border-mist/20 p-3">
            {edit ? (
              <>
                <div className="flex gap-2">
                  <input className="field !min-h-10 !text-[15px]" aria-label={`Card ${i + 1} text`} maxLength={120} value={c.text} onChange={(e) => edited(i, { ...c, text: e.target.value })} />
                  <button type="button" className="icon-btn" aria-label={`Remove card ${i + 1}`} disabled={cards.length === 1} onClick={() => put(cards.filter((_, k) => k !== i))}><Trash2 /></button>
                </div>
                <div className="mt-2 flex flex-wrap gap-2">
                  <select className="field !min-h-9 !w-auto max-w-full !text-[14px]" aria-label={`Card ${i + 1} effect`} value={c.fx.k} onChange={(e) => edited(i, { ...c, fx: FRESH[e.target.value as CardEffect['k']] })}>
                    {Object.entries(FX).map(([k, name]) => <option key={k} value={k}>{name}</option>)}
                  </select>
                  <Effect fx={c.fx} rules={rules} onChange={(fx) => edited(i, { ...c, fx })} />
                </div>
              </>
            ) : (
              <p>{c.text}</p>
            )}
          </li>
        ))}
      </ol>
      {edit && cards.length < 30 && <button type="button" className="btn btn-line mt-3 w-full" onClick={() => put([...cards, { text: 'Something wonderful happens. Collect 50.', fx: FRESH.cash }])}><Plus />Add a card</button>}
    </Dialog>
  );
}
function Effect({ fx, rules, onChange }: { fx: CardEffect; rules: Rules; onChange: (fx: CardEffect) => void }) {
  const num = (label: string, v: number, set: (n: number) => CardEffect, min: number, max: number) => (
    <label className="flex items-center gap-2 text-[13px] text-mist">{label}<input type="number" className="field num !min-h-9 !w-24 !text-[14px]" min={min} max={max} value={v} onChange={(e) => onChange(set(Math.max(min, Math.min(max, Math.round(Number(e.target.value) || 0)))))} /></label>
  );
  switch (fx.k) {
    case 'cash': case 'each': return (
      <>
        <select className="field !min-h-9 !w-auto !text-[14px]" aria-label="Direction" value={fx.n < 0 ? 'pay' : 'get'} onChange={(e) => onChange({ ...fx, n: Math.abs(fx.n) * (e.target.value === 'pay' ? -1 : 1) })}><option value="get">Collect</option><option value="pay">Pay</option></select>
        {num('Amount', Math.abs(fx.n), (n) => ({ ...fx, n: fx.n < 0 ? -n : n }), 0, fx.k === 'cash' ? 1000 : 200)}
      </>
    );
    case 'goto': return <select className="field !min-h-9 !w-auto !text-[14px]" aria-label="Space" value={fx.to} onChange={(e) => onChange({ ...fx, to: Number(e.target.value) })}>{BOARD.map((s) => <option key={s.i} value={s.i}>{rules.names[s.i] ?? s.name}{s.kind === 'chance' || s.kind === 'fund' ? ` (${s.i})` : ''}</option>)}</select>;
    case 'back': return num('Spaces', fx.n, (n) => ({ ...fx, n }), 1, 12);
    case 'repairs': return <>{num('Per house', fx.house, (house) => ({ ...fx, house }), 0, 200)}{num('Per hotel', fx.hotel, (hotel) => ({ ...fx, hotel }), 0, 500)}</>;
    default: return null;
  }
}

/** The rules of a running match, with what differs from the classic ones first. */
export function RulesList({ rules }: { rules: Rules }) {
  const live = RULE_DEFS.filter((d) => matters(d, rules));
  const changed = live.filter((d) => rules[d.key] !== CLASSIC[d.key]);
  const list = (defs: readonly RuleDef[]) => (
    <dl className="divide-y divide-mist/12">
      {defs.map((d) => <div key={d.key} className="flex justify-between gap-4 py-2" title={d.help}><dt className="text-fog">{d.label}</dt><dd className="num text-right font-medium">{showRule(d, rules)}</dd></div>)}
    </dl>
  );
  const preset = presetOf(rules);
  return (
    <>
      <p className="text-fog">{preset ? `${PRESETS[preset].name}. ${PRESETS[preset].blurb}` : 'Custom rules, chosen by the host.'} {'Rules can\u2019t change during a match.'}</p>
      <h3 className="mt-5 mb-1 text-[15px] text-goldlit">Different from classic</h3>
      {changed.length ? list(changed) : <p className="text-mist">Nothing. These are the classic rules.</p>}
      <h3 className="mt-5 mb-1 text-[15px] text-goldlit">Everything else</h3>
      {list(live.filter((d) => !changed.includes(d)))}
    </>
  );
}
