/** Match events in words, sorted into the kinds the activity feed can filter by. */
import { DECK_NAMES, GROUP_NAMES, JAIL, spaceName, type EventKind, type GameEvent, type GameState, type OverReason, type PayReason, type Side } from '@meridian/game';
import { count, money } from './format.ts';

export type FeedKind = 'move' | 'property' | 'money' | 'trade' | 'jail' | 'special' | 'out';
export const FEED_KINDS: Record<FeedKind, string> = {
  move: 'Dice and movement', property: 'Property', money: 'Money', trade: 'Trades', jail: 'Jail', special: 'Special', out: 'Eliminations',
};
export interface Line {
  kind: FeedKind;
  text: string;
  /** The player it's about, for their colour. */
  p: number | null;
  amount?: number;
}

export const EVENT_TEXT: Record<EventKind, { title: string; text: string }> = {
  doubleRent: { title: 'Double Rent', text: 'All rent is doubled this round.' },
  discount: { title: 'Property Discount', text: 'Properties cost 25% less this round.' },
  taxRefund: { title: 'Tax Refund', text: 'Everyone gets back half the tax they paid.' },
  bonusRound: { title: 'Bonus Round', text: 'Every player collects a bonus of 100.' },
  luckyRoll: { title: 'Lucky Roll', text: 'Any double pays 100 this round.' },
};
export const OVER_TEXT: Record<OverReason, string> = {
  last: 'The last player standing', networth: 'First to the net worth target', sets: 'First to complete enough sets', firstout: 'Richest at the first bankruptcy', turns: 'Richest when the turns ran out', time: 'Richest when time ran out',
};
export const WHY: Record<PayReason, string> = {
  salary: 'GO salary', buy: 'Purchase', auction: 'Auction', rent: 'Rent', tax: 'Tax', card: 'Card', jail: 'Jail fee', build: 'Building', sell: 'Sold building', mortgage: 'Mortgage', unmortgage: 'Mortgage repaid', interest: 'Mortgage interest',
  trade: 'Trade', estate: 'Bankrupt estate', parking: 'Free Parking jackpot', bonus: 'Event bonus', refund: 'Tax refund', doubles: 'Doubles bonus', seat: 'Fair Start bonus', deal: 'Deal balance', reward: 'Reward card', pot: 'Jackpot',
};

/** The reason inside a sentence. */
const reason = (w: PayReason): string => (w === 'seat' || w === 'parking' ? WHY[w] : WHY[w].replace(/^[A-Z](?=[a-z])/, (c) => c.toLowerCase()));

export function sideText(s: GameState, x: Side): string {
  const parts = [...(x.cash ? [money(x.cash, s.rules)] : []), ...x.spaces.map((i) => spaceName(s.rules, i)), ...(x.pardons ? [count(x.pardons, 'Rent Pardon')] : []), ...(x.cards ? [count(x.cards, 'jail card')] : [])];
  return parts.length ? parts.join(', ') : 'nothing';
}

export function describe(e: GameEvent, s: GameState): Line | null {
  const name = (p: number | null) => (p === null ? 'the Bank' : s.players[p]!.name);
  const at = (i: number) => spaceName(s.rules, i);
  const m = (v: number) => money(v, s.rules);
  /** A house stands on Boardwalk, but in Paris. */
  const on = s.rules.board === 'world' ? 'in' : 'on';
  switch (e.t) {
    case 'begin': return { kind: 'special', p: null, text: `Turn order: ${e.order.map(name).join(', ')}.` };
    case 'deal': return { kind: 'property', p: e.p, text: `${name(e.p)} was dealt ${e.spaces.map(at).join(' and ')}.` };
    case 'roll': return { kind: 'move', p: e.p, text: `${name(e.p)} rolled ${e.dice[0]} + ${e.dice[1]}${e.dice[0] === e.dice[1] ? ', doubles' : ''}${e.why === 'utility' ? ' for the utility' : ''}.` };
    case 'move': return e.how === 'jail' ? null : { kind: 'move', p: e.p, text: `${name(e.p)} ${e.how === 'back' ? 'went back' : 'moved'} to ${at(e.to)}.` };
    case 'pay': {
      if (e.why === 'buy' || e.why === 'auction' || e.why === 'build' || e.why === 'sell' || e.why === 'mortgage' || e.why === 'unmortgage' || e.why === 'trade') return null; // told by their own events
      const amount = e.amount;
      if (e.why === 'rent') return { kind: 'money', p: e.from, amount, text: `${name(e.from)} paid ${name(e.to)} ${m(amount)} rent for ${at(e.space!)}.` };
      if (e.from !== null && e.to !== null) return { kind: 'money', p: e.from, amount, text: `${name(e.from)} paid ${name(e.to)} ${m(amount)}.` };
      if (e.to !== null) return { kind: 'money', p: e.to, amount, text: `${name(e.to)} collected ${m(amount)}: ${reason(e.why)}.` };
      return { kind: e.why === 'jail' ? 'jail' : 'money', p: e.from, amount, text: `${name(e.from)} paid ${m(amount)}: ${reason(e.why)}.` };
    }
    case 'card': return { kind: 'special', p: e.p, text: `${name(e.p)} drew ${DECK_NAMES[e.deck]}: ${e.text}` };
    case 'buy': return { kind: 'property', p: e.p, amount: e.price, text: `${name(e.p)} bought ${at(e.space)} for ${m(e.price)}.` };
    case 'auction': return { kind: 'property', p: e.by, text: `${at(e.space)} went to auction.` };
    case 'bid': return { kind: 'property', p: e.p, text: `${name(e.p)} bid ${m(e.amount)} for ${at(e.space)}.` };
    case 'sold': return { kind: 'property', p: e.p, text: e.p === null ? `Nobody bid for ${at(e.space)}.` : `${name(e.p)} won ${at(e.space)} for ${m(e.price)}.` };
    case 'set': return { kind: 'property', p: e.p, text: `${name(e.p)} completed the ${GROUP_NAMES[e.group]} set.` };
    case 'build': return { kind: 'property', p: e.p, text: `${name(e.p)} built a ${e.houses === 5 ? 'hotel' : 'house'} ${on} ${at(e.space)}.` };
    case 'sell': return { kind: 'property', p: e.p, text: `${name(e.p)} sold buildings ${on} ${at(e.space)}.` };
    case 'mortgage': return { kind: 'property', p: e.p, text: `${name(e.p)} ${e.on ? 'mortgaged' : 'paid off the mortgage on'} ${at(e.space)}.` };
    case 'jail': return { kind: 'jail', p: e.p, text: `${name(e.p)} went to Jail${e.why === 'doubles' ? ' for too many doubles' : ''}.` };
    case 'free': return { kind: 'jail', p: e.p, text: `${name(e.p)} left Jail ${e.how === 'fee' ? 'by paying the fee' : e.how === 'card' ? 'with a card' : 'by rolling doubles'}.` };
    case 'stay': return { kind: 'jail', p: e.p, text: `${name(e.p)} stays in Jail. ${count(e.left, 'try', 'tries')} left.` };
    case 'pardon': return { kind: 'money', p: e.p, amount: e.amount, text: `${name(e.p)} used a Rent Pardon for ${at(e.space)} and saved ${m(e.amount)}.` };
    case 'trade': {
      const t = e.trade;
      if (e.what === 'done') return { kind: 'trade', p: t.to, text: `${name(t.from)} traded ${sideText(s, t.give)} for ${name(t.to)}\u2019s ${sideText(s, t.want)}.` };
      if (e.what === 'reject') return { kind: 'trade', p: t.to, text: `${name(t.to)} rejected ${name(t.from)}\u2019s offer.` };
      if (e.what === 'cancel') return { kind: 'trade', p: t.from, text: `${name(t.from)}\u2019s offer to ${name(t.to)} was withdrawn.` };
      return { kind: 'trade', p: t.from, text: `${name(t.from)} ${e.what === 'counter' ? 'made a counteroffer' : 'proposed a trade'} to ${name(t.to)}.` };
    }
    case 'debt': return { kind: 'money', p: e.p, amount: e.amount, text: `${name(e.p)} owes ${name(e.to)} ${m(e.amount)} and must raise money.` };
    case 'out': return { kind: 'out', p: e.p, text: e.why === 'forfeit' ? `${name(e.p)} left the match.` : `${name(e.p)} went bankrupt${e.by === null ? '' : `. ${name(e.by)} takes everything`}.` };
    case 'event': return { kind: 'special', p: null, text: `${EVENT_TEXT[e.kind].title}! ${EVENT_TEXT[e.kind].text}` };
    case 'away': return { kind: 'special', p: e.p, text: `${name(e.p)} ${e.away ? 'lost connection' : 'is back'}.` };
    case 'timeout': return { kind: 'move', p: e.p, text: `${name(e.p)} ran out of time.` };
    case 'over': return { kind: 'special', p: e.winner, text: `${name(e.winner)} wins! ${OVER_TEXT[e.why]}.` };
    default: return null;
  }
}
/** Where a player is, for their card. */
export const placeOf = (s: GameState, p: number): string => (s.players[p]!.pos === JAIL ? 'Visiting Jail' : spaceName(s.rules, s.players[p]!.pos));
