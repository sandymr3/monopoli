# ADR 0004: Boards and Rent Pardons

**Status:** accepted · **Date:** 2026-12-23

## Context
- Players said that names and colours didn't match. Prices, rents and positions were those of the classic
  board, but the cities on them were our own choice. Six of them are also on an official board, and five of
  those have another colour there. Stations and utilities had colour bands too, which they shouldn't.
- Shown the official names instead, they asked for cities that everyone knows, grouped by country, a board of
  Indian cities grouped by state, and a photo of what each city is famous for.
- Players asked for a card that makes one rent free.

## Decision: a board is a set of names
- The host picks one of four: **World cities** (the default), **Indian cities**, **US streets** or **London
  streets**. The two boards of streets have the names, colours and order of the official boards they follow.
  Stations and utilities have no band.
- On a board of cities every colour is one country or one state, and that is what the game calls it. The
  classic board has two spaces in its first and last colour and three in the others, so there is room for
  eight countries or states with two or three cities each.
- Prices, rents and building costs are shared by all four, so no rule, bot or measurement depends on the
  board. A name stands in the same row as its colour and price (`BOARD` in `packages/game/src/board.ts`),
  so the two can't drift apart.
- Cards name spaces by number (`{39}`), filled in when they are read. A card is right on every board, and
  after the host renames a space.
- Boards bring their usual currency sign. The host can change it, and any name.
- The title, the drawings, the palette and the texts of the cards are our own.

## Decision: photos of the sights
- A photo belongs to a name, not to a space (`apps/web/src/art/photos.ts`). If the host renames Paris, the
  Eiffel Tower goes with the old name.
- The photos are by 44 photographers, in every kind of light. To look like one set, each has its
  sky cut out, and the board draws one sky behind them all, tinted with the colour of the street. Names are
  written on that sky, so they are as easy to read in Dusk as in Daylight. A test measures it for every colour
  in every look.
- The tip of every monument ends below the name. On a phone, where the board has no names until it is zoomed
  in, the photos are larger.
- All of them are from Open Images, under CC BY 2.0. `apps/web/src/art/credits.ts` has the title, photographer
  and page of each, and the game lists them under Credits. A test fails when a city has no photo or a photo has
  no credit.
- They are stored in the project, 240 pixels high for the board and 512 x 384 for the title deeds, and are part
  of the offline copy.

## Decision: Rent Pardon
- One card in Chance and one in Community Chest. It is kept until used, and can be traded.
- When a holder owes rent, the game asks: use the card, or pay. It is worth far more against a hotel than
  against a bare street, so using it unasked would waste most of them.
- Until the answer nothing is paid, and the two players concerned can't trade with each other. When time runs
  out, the rent is paid if the cash is there, and the card is used if it isn't.
- They are the last cards of each deck, so that the numbers of the others stay what they were. The host can
  take them out. Classic plays without them.

## Measured
60 matches between bots for each number of players, with Fair Start rules. The effect on who wins is in
[ADR 0003](0003-fairness.md).

| Players | Drawn per match | Used per match | Rent saved each time |
|---|---|---|---|
| 2 | 1.1 | 1.1 | $246 |
| 4 | 1.2 | 1.1 | $602 |
| 6 | 1.9 | 1.7 | $649 |

## Where the names come from
The reference sites could not be opened while this was written, so search extracts were used.
- **US and London:** names and colours, and most prices, match in several references.
- **World and Indian cities:** our own choice of cities with a sight that people know, not those of an official
  board. The airports and stations are real, and among the busiest or best known of their kind.
- The order of two neighbours with the same colour and price is mostly from memory. If a pair is the wrong
  way round, swapping the two names in `BOARD` is all it takes.

## Consequences
- Everyone in a room needs this version (`PROTOCOL_VERSION` 2). Older ones are asked to update.
- `upgradeMatch` opens matches kept by an older version. They go on with US names, and without pardons.
- The two boards of streets use the names of official boards, and all four use the classic layout and prices.
  Hasbro has registered its board design, artwork and cards. Our own cities, photos and drawings lower the
  risk but don't remove it: get legal advice before selling or widely promoting the game.
- The photos may be used, changed and sold as long as the photographers are named, so the list under Credits
  has to stay. They add 1.7 MB to the offline copy, which is now 2.8 MB of the 3 MB allowed by
  `tools/bundle-budget.mjs`.
