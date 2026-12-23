import { BOARD, BOARDS, buildCost, GROUP_NAMES, ownsGroup, rentFor, siblings, spaceName, type GameState } from '@meridian/game';
import { inkOf } from '../art/colors.ts';
import { SpaceIcon } from '../art/SpaceIcon.tsx';
import { cx, money } from '../lib/format.ts';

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
    <div className={cx('deed pb-2.5', small ? 'text-[13px]' : 'text-[15px]')} data-testid="deed">
      {sp.group && <div className={cx('border-b border-keyline', small ? 'h-4' : 'h-6')} style={{ background: inkOf(i) }} aria-hidden />}
      <div className="flex items-center gap-2 px-3.5 pt-2">
        <div className="min-w-0 flex-1">
          <p className="text-[13px] text-faint">{sp.group ? GROUP_NAMES[sp.group] : sp.kind === 'station' ? BOARDS[s.rules.board].station : 'Utility'}</p>
          <p className={cx('font-display leading-tight font-semibold break-words', small ? 'text-[17px]' : 'text-[21px]')}>{spaceName(s.rules, i)}</p>
        </div>
        <SpaceIcon i={i} board={s.rules.board} className={cx('flex-none text-soft', small ? 'size-9' : 'size-12')} />
      </div>
      <dl className="num mt-1.5 px-2">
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
