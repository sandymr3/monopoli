# ADR 0004: Boards and Rent Pardons

**Status:** accepted · **Date:** 2026-12-23

## Context
- Players said that names and colours didn't match. Prices, rents and positions were those of the classic
  board, but the cities on them were our own choice. Six of them are also on an official board, and five of
  those have another colour there. Stations and utilities had colour bands too, which they shouldn't.
- Players asked for a card that makes one rent free.

## Decision: a board is a set of names
- The host picks one of three: **US streets** (the default), **London streets** or **World cities**. Each has
  the names, colours and order of the official board it follows. Stations and utilities have no band.
- Prices, rents and building costs are shared by all three, so no rule, bot or measurement depends on the
  board. A name stands in the same row as its colour and price (`BOARD` in `packages/game/src/board.ts`),
  so the two can't drift apart.
- Cards name spaces by number (`{39}`), filled in when they are read. A card is right on every board, and
  after the host renames a space.
- Boards bring their usual currency sign. The host can change it, and any name.
- The title, the drawings, the palette and the texts of the cards are our own.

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
- **World cities:** Hasbro's press release and news reports confirm 11 of the 22 (Montreal, Riga, London,
  New York, Sydney, Toronto, Kyiv, Istanbul, Vancouver, Taipei, Gdynia). The other 11 come from two pages
  made by fans. The official transport names carry the brand, so ours say Meridian instead.
- The order of two neighbours with the same colour and price is mostly from memory. If a pair is the wrong
  way round, swapping the two names in `BOARD` is all it takes.

## Consequences
- Everyone in a room needs this version (`PROTOCOL_VERSION` 2). Older ones are asked to update.
- `upgradeMatch` opens matches kept by an older version. They go on with US names, and without pardons.
- The place names follow official boards. Hasbro has registered its board design, artwork and cards. Our own
  drawings lower the risk but don't remove it: get legal advice before selling or widely promoting the game.
