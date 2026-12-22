# ADR 0003: Fair Start

**Status:** accepted · **Date:** 2026-12-22

## Context
Playing first is an advantage: the first player reaches unowned property first. The aim was equal
chances without changing how the game feels.

## Decision
- Turn order is drawn at random with the verified dice.
- Later seats start with a little more cash (`SEAT_BONUS` in `packages/game/src/rules.ts`). For four
  players it is $0, $45, $90 and $135. Two players need none.
- It is the default, and one click returns to Classic.

## Measured
Wins by seat over 6,000 bot matches per row (`pnpm balance`). *Spread* is how much more often the best
seat wins than the worst.

| Players | Rules | Wins by seat, first to last | Spread |
|---|---|---|---|
| 2 | Classic | 50.1%, 49.9% | 1% |
| 2 | **Fair Start** | 50.1%, 49.9% | 0% |
| 3 | Classic | 34.6%, 33.0%, 32.4% | 7% |
| 3 | **Fair Start** | 33.6%, 34.1%, 32.3% | 6% |
| 4 | Classic | 28.2%, 25.2%, 23.5%, 23.1% | 22% |
| 4 | **Fair Start** | 25.2%, 24.3%, 25.1%, 25.4% | 4% |
| 5 | Classic | 22.9%, 21.5%, 20.7%, 18.0%, 16.9% | 36% |
| 5 | **Fair Start** | 20.1%, 20.6%, 20.1%, 19.3%, 20.0% | 6% |
| 6 | Classic | 20.7%, 19.1%, 17.1%, 15.7%, 14.4%, 13.1% | 58% |
| 6 | **Fair Start** | 17.1%, 17.1%, 16.1%, 16.3%, 16.8%, 16.7% | 6% |
| 7 | Classic | 18.9%, 16.0%, 15.4%, 13.7%, 12.9%, 11.2%, 11.9% | 69% |
| 7 | **Fair Start** | 14.2%, 13.9%, 14.2%, 14.0%, 13.5%, 15.3%, 14.8% | 14% |
| 8 | Classic | 16.3%, 14.4%, 13.3%, 13.0%, 12.0%, 11.1%, 10.3%, 9.6% | 70% |
| 8 | **Fair Start** | 12.8%, 12.4%, 12.9%, 12.1%, 12.2%, 12.5%, 11.7%, 13.5% | 16% |

## How to read it
- With 6,000 matches a figure can be off by about one percentage point. If all seats were exactly equal,
  chance alone would still show a spread of about 5% with four players and 10% with eight.
- So up to six players the seats can't be told apart. With seven and eight a small edge may remain for the
  last seats (14% and 16%), against about 70% under Classic rules.
- These are bots. They value property sensibly but don't bargain like people. The numbers show that the
  seat no longer matters much; they don't prove it for every table.
- Skill still decides matches. Fair Start only evens out the seat.
