/** One space as it is printed on the board. The key in the help draws the same ones, so it can never show something else. */
import { memo, type CSSProperties } from 'react';
import { ArrowDownLeft } from 'lucide-react';
import { BOARD, spaceName, type BoardId, type Rules } from '@meridian/game';
import { inkOf } from '../art/colors.ts';
import { SpaceIcon } from '../art/SpaceIcon.tsx';
import { Token } from '../art/Token.tsx';
import { money } from '../lib/format.ts';
import { sideOf } from '../lib/spots.ts';
import { Hotel, House } from './bits.tsx';

/** Where the long words of the built-in names may break. The printed board breaks Mediterranean, too. */
const BREAKS: Record<string, string> = {
  Mediterranean: 'Mediter\u00adranean', Connecticut: 'Connec\u00adticut', Pennsylvania: 'Pennsyl\u00advania', Northumberland: 'Northum\u00adber\u00adland',
  Whitechapel: 'White\u00adchapel', Pentonville: 'Penton\u00adville', Marlborough: 'Marl\u00adborough', Marylebone: 'Maryle\u00adbone', Community: 'Commu\u00adnity',
};
const breakable = (name: string): string => name.replace(/\p{L}{9,}/gu, (w) => BREAKS[w] ?? w).replace('B. & O.', 'B.\u00a0&\u00a0O.');

/** Owners are given by their token. */
export interface Space { i: number; board: BoardId; name: string; price: string; owner: number | null; houses: number; mortgaged: boolean; lit: string }

/** What a space says when nobody has touched it. */
export function blank(rules: Rules, i: number): Space {
  const price = BOARD[i]!.price;
  const tax = i === 4 ? rules.incomeTax : i === 38 ? rules.luxuryTax : 0;
  return {
    i, board: rules.board, name: spaceName(rules, i), owner: null, houses: 0, mortgaged: false, lit: '',
    price: price ? money(price, rules) : tax ? `Pay ${money(tax, rules)}` : i === 0 && rules.goSalary ? `Collect ${money(rules.goSalary, rules)}` : '',
  };
}
/** What board.css goes by, for the element round it. */
export const look = ({ i, lit, mortgaged }: Space) => ({
  className: 'cell', 'data-kind': BOARD[i]!.kind, 'data-side': i % 10 === 0 ? undefined : sideOf(i), 'data-lit': lit, 'data-mortgaged': mortgaged,
  style: (BOARD[i]!.group ? { '--tone': inkOf(i) } : {}) as CSSProperties,
});

const Houses = memo(({ n }: { n: number }) => <span className="houses">{n === 5 ? <Hotel className="" /> : Array.from({ length: n }, (_, k) => <House key={k} className="" />)}</span>);

export function Print({ i, board, name, price, owner, houses, mortgaged }: Space) {
  if (i % 10 === 0) return <Corner i={i} board={board} name={name} price={price} />;
  return (
    <>
      {BOARD[i]!.group && <span className="band" />}
      <span className="face">
        <span className="name">{breakable(name)}</span>
        <span className="foot">
          <SpaceIcon i={i} board={board} className="icon" />
          {mortgaged ? <span className="price off">Mortgaged</span> : price && <span className="price num">{price}</span>}
        </span>
      </span>
      {houses > 0 && <Houses n={houses} />}
      {owner !== null && <Token token={owner} size="var(--badge)" className="badge" />}
    </>
  );
}

function Corner({ i, board, name, price }: { i: number; board: BoardId; name: string; price: string }) {
  if (i === 0) return <span className="face"><span className="price num">{price}</span><span className="go">{name}</span><svg className="arrow" viewBox="0 0 62 16" fill="currentColor"><path d="M14 0v5h48v6H14v5L0 8z" /></svg></span>;
  if (i === 10) return <><span className="lockup"><span className="name">{name}</span><span className="bars" /></span><span className="name visiting">Just visiting</span></>;
  return (
    <span className="face">
      <span className="name">{name}</span>
      <span className="foot"><SpaceIcon i={i} board={board} className="icon" />{i === 30 && <ArrowDownLeft className="arrow" strokeWidth={3} />}</span>
    </span>
  );
}
