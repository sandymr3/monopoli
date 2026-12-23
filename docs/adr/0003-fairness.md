# ADR 0003: Fair Start

**Status:** accepted · **Date:** 2026-12-22, measured again 2026-12-23

## Context
Playing first is an advantage: the first player reaches unowned property first. The aim was equal
chances without changing how the game feels.

## Decision
- Turn order is drawn at random with the verified dice.
- Later seats start with a little more cash (`SEAT_BONUS` in `packages/game/src/rules.ts`). For four
  players it is $0, $45, $90 and $135. Two players need none.
- It is the default, and one click returns to Classic.

## Measured
Wins by seat over 20,000 bot matches per row (`pnpm balance 20000`), with the Rent Pardon cards that Fair
Start now has. *Spread* is how much more often the best seat wins than the worst.

| Players | Rules | Wins by seat, first to last | Spread |
|---|---|---|---|
| 2 | Classic | 49.8%, 50.2% | 1% |
| 2 | **Fair Start** | 50.8%, 49.2% | 3% |
| 3 | Classic | 34.6%, 33.4%, 31.9% | 8% |
| 3 | **Fair Start** | 33.8%, 33.2%, 32.9% | 3% |
| 4 | Classic | 28.2%, 25.5%, 24.0%, 22.4% | 26% |
| 4 | **Fair Start** | 25.1%, 24.3%, 25.4%, 25.2% | 4% |
| 5 | Classic | 23.1%, 21.4%, 20.0%, 18.3%, 17.2% | 34% |
| 5 | **Fair Start** | 19.9%, 20.0%, 20.1%, 20.2%, 19.7% | 3% |
| 6 | Classic | 20.1%, 18.4%, 17.4%, 16.2%, 14.4%, 13.5% | 49% |
| 6 | **Fair Start** | 17.0%, 17.2%, 16.7%, 16.0%, 16.4%, 16.8% | 8% |
| 7 | Classic | 18.1%, 16.8%, 14.9%, 13.8%, 12.9%, 12.3%, 11.1% | 64% |
| 7 | **Fair Start** | 14.8%, 14.1%, 14.3%, 14.3%, 13.9%, 14.4%, 14.2% | 6% |
| 8 | Classic | 16.1%, 14.7%, 14.0%, 12.7%, 11.7%, 11.0%, 10.0%, 9.8% | 64% |
| 8 | **Fair Start** | 13.5%, 12.2%, 12.8%, 12.1%, 12.4%, 12.6%, 12.2%, 12.4% | 12% |

## How to read it
- With 20,000 matches a figure can be off by about half a percentage point. If all seats were exactly equal,
  chance alone would still show a spread of about 3% with four players and 6% with eight.
- So the seats can hardly be told apart. The first of eight seats stands out most, with 13.5%. In 60,000
  other matches it wins 12.8%, and every seat lies between 12.3% and that: a spread of 4%.
- The Rent Pardon cards change nothing here. In those 60,000 matches the first seat wins 12.8% with them and
  12.7% without. For two players, over 120,000 matches, it wins 50.4% with them and 50.5% without.
- These are bots. They value property sensibly but don't bargain like people. The numbers show that the
  seat no longer matters much; they don't prove it for every table.
- Skill still decides matches. Fair Start only evens out the seat.
