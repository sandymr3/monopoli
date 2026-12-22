# ADR 0002: Dice nobody controls

**Status:** accepted · **Date:** 2026-12-22

## Context
With no server to roll, whoever rolls could cheat, and a shuffled deck could be read in advance.

## Decision
- Before the match each player makes a chain of SHA-256 hashes from a secret and publishes its end.
- For each roll or card the host shows its next link first, then everyone else shows theirs. The result
  is a hash of all of them, with rejection sampling so that no face is favoured.
- Every browser checks each link against the published chain. "Check the dice" lists the proofs.
- A card is drawn at the moment it is needed, from those not yet seen. There is no deck order to read.
- A player who doesn't answer within 1.5 seconds is left out of that draw, and the proof says so.

## What a modified copy could still do
- **Withhold:** a player who sees the other links first can work out the result and stay silent, which
  swaps it for another they can't predict. That is one blind re-roll, and it shows in the proof as a
  missing player. A dishonest host can do the same by claiming that someone didn't answer.
- **Two players acting together, one of them the host,** can do this more effectively.
- **Delay:** the host can hold back other players' actions, for example near the end of an auction.
- **Speak for others:** actions aren't signed, so a dishonest host could submit a legal action in
  another player's name. It would appear in everyone's activity list.

This is acceptable among friends. Signing actions and penalising missing answers are the next steps if
the game is ever opened to strangers.
