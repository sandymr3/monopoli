import { BOARD, BOARDS, buildCost, groupName, ownsGroup, rentFor, siblings, spaceName, type GameState } from '@meridian/game';
import type { CSSProperties } from 'react';
import { inkOf } from '../art/colors.ts';
import { photoOf } from '../art/photos.ts';
import { SpaceIcon } from '../art/SpaceIcon.tsx';
import { cx, money } from '../lib/format.ts';

/** A postcard of a property: its colour, its name and where it is, and the sight it is known for, under the sky of the board. */
export function Place({ i, s }: { i: number; s: GameState }) {
  const sp = BOARD[i]!;
  const name = spaceName(s.rules, i);
  const photo = photoOf(name);
  return (
    <div className="place" data-photo={!!photo} style={(sp.group ? { '--tone': inkOf(i) } : {}) as CSSProperties}>
      {photo ? <img src={photo.large} alt="" /> : <SpaceIcon i={i} board={s.rules.board} className="place-icon" />}
      <p className="text-[14px] leading-tight">{sp.group ? groupName(s.rules, sp.group) : sp.kind === 'station' ? BOARDS[s.rules.board].station : 'Utility'}</p>
      <h2 className="place-name">{name}</h2>
      {photo?.sight && <p className="mt-auto pt-2 text-[13px] leading-tight">{photo.sight}</p>}
    </div>
  );
}

/** A property's title deed, with the rent that applies now picked out. */
export function Deed({ i, s, small }: { i: number; s: GameState; small?: boolean }) {
  const sp = BOARD[i]!;
  const o = s.own[i];
  const m = (n: number) => money(n, s.rules);
  const set = !!o && !!sp.group && ownsGroup(s, o.owner, sp.group);
  const have = o ? siblings(i).filter((j) => s.own[j]?.owner === o.owner).length : 0;
  const rows: [string, string, boolean][] =
    sp.kind === 'street'
      ? [
          ['Rent', m(sp.rents[0]!), !!o && o.houses === 0 && !(set && s.rules.setDoubles)],
          ...(s.rules.setDoubles ? [['With the full set', m(sp.rents[0]! * 2), !!o && o.houses === 0 && set] as [string, string, boolean]] : []),
          ...[1, 2, 3, 4].map((h): [string, string, boolean] => [`${h} house${h > 1 ? 's' : ''}`, m(sp.rents[h]!), o?.houses === h]),
          ['Hotel', m(sp.rents[5]!), o?.houses === 5],
        ]
      : sp.kind === 'station'
        ? [1, 2, 3, 4].map((n): [string, string, boolean] => [`${n} ${n > 1 ? BOARDS[s.rules.board].stations.toLowerCase() : BOARDS[s.rules.board].station.toLowerCase()} owned`, m(25 * 2 ** (n - 1)), have === n])
        : [['1 utility owned', '4× dice', have === 1], ['Both owned', '10× dice', have === 2]];
  return (
    <div className={cx('deed py-2', small ? 'text-[13px]' : 'text-[15px]')} data-testid="deed">
      <dl className="num px-2">
        {rows.map(([k, v, now]) => (
          <div key={k} className={cx('flex justify-between rounded px-1.5 leading-[1.55]', now && !o?.mortgaged && 'bg-highlight/22 font-semibold')}>
            <dt>{k}</dt><dd>{v}</dd>
          </div>
        ))}
      </dl>
      <div className="mx-3 mt-2 flex justify-between border-t border-line pt-1.5 text-soft">
        {sp.kind === 'street' ? <span>House <b className="num font-semibold text-ink">{m(buildCost(s, i))}</b></span> : <span />}
        <span>Mortgage <b className="num font-semibold text-ink">{m(sp.mortgage)}</b></span>
      </div>
    </div>
  );
}
export const rentNow = (s: GameState, i: number): string => (BOARD[i]!.kind === 'utility' ? `${rentFor(s, i, { dice: 1 })}× dice` : money(rentFor(s, i, { dice: 0 }), s.rules));
/** And with one more house. */
export const rentNext = (s: GameState, i: number): string => rentNow({ ...s, own: s.own.map((o, j) => (o && j === i ? { ...o, houses: o.houses + 1 } : o)) }, i);
