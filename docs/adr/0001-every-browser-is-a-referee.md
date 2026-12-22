# ADR 0001: Every browser is a referee

**Status:** accepted · **Date:** 2026-12-22

## Context
The game must run without a server, yet nobody should be able to act out of turn, spend money they
don't have or change the rules halfway. Unlike most games, a match has no secrets: everyone may see
every balance and every card once drawn.

## Decision
- `packages/game` is a deterministic function: the same actions in the same order give the same match.
- One player is the **host**. The host only decides the *order*: it numbers each action and sends it on.
- Every browser applies that action with the same engine, refuses it if it is illegal, and compares a
  hash of the result. A mismatch fetches a fresh copy and shows a warning.
- When the host goes silent for 9 seconds, the longest-present player takes over from their own copy.
  A `term` number that only goes up settles which host is right if two exist.
- If two players can't connect directly, `RelayTransport` sends their messages through a third.
- What is shown runs behind what is true: the engine's result is immediate, and `present/` plays its
  events in order. Buttons act on the true state.

## Consequences
- Any peer can continue the match, so there is nothing to lose with the host.
- Peers must run the same version. A different build is refused at the door with a message.
- The host can delay or reorder messages. See [ADR 0002](0002-dice-and-trust.md) for what that allows.
