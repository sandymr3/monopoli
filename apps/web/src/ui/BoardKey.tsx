/** The key to the board: what is printed on it, and what changes while you play. */
import type { ReactNode } from 'react';
import { BOARDS, DEFAULT_RULES, spaceName, type Rules } from '@meridian/game';
import { money } from '../lib/format.ts';
import { useGame } from '../store/game.ts';
import { blank, look, Print, type Space } from './Cell.tsx';

/** One street, so that only what is being explained changes; and a token whose colour isn't its own. On both boards of cities this is Agra, with the Taj Mahal. */
const STREET = 9;
const TOKEN = 1;

function Row({ rules, i, change, name, children }: { rules: Rules; i: number; change?: Partial<Space>; name: string; children: ReactNode }) {
  const space = { ...blank(rules, i), ...change };
  const { style, ...rest } = look(space);
  return (
    <li className="flex items-center gap-4">
      <span className="sample" data-corner={i % 10 === 0} aria-hidden><span className="sample-board"><span {...rest} data-side={rest['data-side'] && 'b'} style={style}><Print {...space} /></span></span></span>
      <span className="min-w-0 text-[14.5px] leading-snug"><b className="block font-display text-[15px] font-semibold text-ink">{name}</b><span className="text-soft">{children}</span></span>
    </li>
  );
}
const Group = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className="mt-6 first:mt-0"><h3 className="mb-3 text-[16px] text-note">{title}</h3><ul className="key grid gap-x-6 gap-y-4 sm:grid-cols-2">{children}</ul></section>
);

export function BoardKey() {
  const rules = useGame((g) => g.shown?.rules ?? g.room?.rules) ?? DEFAULT_RULES;
  const stations = BOARDS[rules.board].stations;
  const own = { owner: TOKEN };
  return (
    <>
      <p className="mb-5 text-soft">Tap or click any space on the board to see its rents and its owner. On a small screen the board shows only the colours: zoom in, and the names come back.</p>
      <Group title={BOARDS[rules.board].streets}>
        <Row rules={rules} i={STREET} name="For sale">The band on top is its colour, and at the bottom is the price.</Row>
        <Row rules={rules} i={STREET} change={own} name="Owned">The disc on the band is the owner’s token.</Row>
        <Row rules={rules} i={STREET} change={{ ...own, site: true }} name="Ready to build on">On your turn a white house marks where you can build: you own the whole colour, and have the cash.</Row>
        <Row rules={rules} i={STREET} change={{ ...own, houses: 3 }} name="With houses">Up to four. Every house raises the rent.</Row>
        <Row rules={rules} i={STREET} change={{ ...own, houses: 5 }} name="With a hotel">It replaces four houses and brings the highest rent.</Row>
        <Row rules={rules} i={STREET} change={{ ...own, mortgaged: true }} name="Mortgaged">Nobody pays rent here until the owner has paid the Bank back.</Row>
      </Group>
      <Group title="Other spaces">
        <Row rules={rules} i={5} name={`${stations[0]!.toUpperCase()}${stations.slice(1)}`}>The more of them someone owns, the higher the rent on each.</Row>
        <Row rules={rules} i={12} name="Utilities">The rent depends on the dice you rolled.</Row>
        <Row rules={rules} i={7} name={`${spaceName(rules, 7)} and ${spaceName(rules, 2)}`}>You draw a card, and it happens at once.</Row>
        <Row rules={rules} i={4} name="Taxes">You pay the Bank.</Row>
      </Group>
      <Group title="Corners">
        <Row rules={rules} i={0} name={spaceName(rules, 0)}>{rules.goSalary ? `Collect ${money(rules.goSalary, rules)} every time you pass it.` : 'Where everyone starts.'}</Row>
        <Row rules={rules} i={10} name={spaceName(rules, 10)}>At the edge you are just visiting. Only behind the bars are you locked up.</Row>
        <Row rules={rules} i={20} name={spaceName(rules, 20)}>{rules.parkingReward ? 'Collect the jackpot in the middle of the board.' : 'A free rest. Nothing happens here.'}</Row>
        <Row rules={rules} i={30} name={spaceName(rules, 30)}>You go straight to Jail, without passing GO.</Row>
      </Group>
      <Group title="Outlines">
        <Row rules={rules} i={STREET} change={{ lit: 'active' }} name="Playing now">The player whose turn it is stands here.</Row>
        <Row rules={rules} i={STREET} change={{ lit: 'dest' }} name="Next stop">The piece on its way will land here.</Row>
      </Group>
    </>
  );
}
