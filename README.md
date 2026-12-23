# Meridian

A property-trading board game for 2 to 8 friends, each on their own device. It runs entirely in
the browser: there is no server, no account and nothing to install.

Classic rules on a board the host picks: world cities by country, Indian cities by state, US streets or
London streets. Behind every city stands a photo of its most famous sight. With auctions, trading and
counteroffers, houses and hotels, mortgages, jail, two decks of cards and bankruptcy. The host can change
about sixty house rules. Bots fill empty seats, or play you offline.

## Play

1. **Create a room** and send the link, the QR code or the six-character code.
2. Everyone picks a name, a portrait and a token. The host picks the board and the rules.
3. **Start match.** Anyone who arrives later can watch.

**Quick play** starts at once against bots and works offline.

**Theme** sets how the game looks on your own device: Daylight, Dusk, Sand or High contrast, or
whichever of the first two your device asks for. The colours on the board come in a colour-blind friendly
set too.

- **Dropped out?** Open the link again: your seat, cash and properties are kept.
- **The host left?** The next player takes over in about ten seconds and the match goes on.
- **Everyone left?** Each device keeps the match for seven days. Open the room again to continue.

### Rules

The host picks one of four sets, or changes anything under **Advanced rules**: money, turns, property,
Jail, how to win, the cards themselves. What was changed is listed for everyone, and can be undone in one
click. The names on the board can be changed too.

| Rules | What they are |
|---|---|
| **Fair Start** (default) | Classic rules, plus a small cash bonus for later seats, who otherwise win less ([how it was measured](docs/adr/0003-fairness.md)), and Rent Pardon cards |
| Classic | The traditional rules, unchanged |
| Short | Two properties each and a time limit |
| Long | More cash, and no clock on decisions |

**Rent Pardon:** Chance and Community Chest hold one of these cards each. Whoever draws it keeps it, and
can trade it. The next time they owe rent, the game asks whether to use it and pay nothing, or to pay and
save it for a higher rent. The host can take both cards out.

**Houses and hotels:** own every city of a country or state (or every street of a colour) and a **Build**
button appears on your turn. Four houses each, then a hotel.

The rules lock when the match starts. Everyone can read them in the menu, and what differs from Classic.

## Develop

Needs Node 22.12+ and pnpm 10.

```bash
pnpm install
```

```bash
pnpm dev
```

| Command | What it does |
|---|---|
| `pnpm verify` | Everything CI runs: types, unit tests, build, size budget, browser tests |
| `pnpm test` | Rules engine, network and app unit tests |
| `pnpm e2e` | Browser tests on the production build |
| `pnpm balance` | Win rate by seat over thousands of bot matches (about two minutes) |

Two switches in the address help with testing: `?net=local` connects tabs of one browser with no
network, and `?fast` removes the animation waits.

### Layout

| Path | What it holds |
|---|---|
| `packages/game` | The rules engine, bots and verified dice. No React, network, clock or `Math.random` |
| `packages/net` | Rooms, message order, host changes, reconnecting and routing through other players |
| `apps/web` | The app: React, the board and its photos, animation, sound |
| `tools` | Balance simulator and size budget |
| `docs/adr` | Why it is built this way, and [where the names on the boards come from](docs/adr/0004-boards-and-rent-pardons.md) |

Every house rule is one entry in `packages/game/src/rules.ts`. The settings panel, its help text,
validation and presets are all made from that list. The name is in `apps/web/src/brand.ts`.

## Host it

It is a static site: `pnpm build` writes `apps/web/dist`.

- **Vercel:** import the repository and leave the build settings alone. It works with the root directory
  set to the repository or to `apps/web`: each has a `vercel.json` with the right output folder.
- **Cloudflare Pages:** root directory left empty, build command `pnpm build`, output directory
  `apps/web/dist`.
- **Anywhere else:** serve `apps/web/dist` over HTTPS from the root of a domain.

Browsers connect directly to each other. When two players can't, their messages go through another
player in the room. If some of your players can't reach anyone, add a TURN relay at build time:

| Variable | Example |
|---|---|
| `VITE_TURN_URLS` | `turn:turn.example.com:3478,turns:turn.example.com:5349` |
| `VITE_TURN_USERNAME`, `VITE_TURN_CREDENTIAL` | Limited credentials: they are visible in the page |

## Known limits

- Players find each other through public Nostr relays. If none can be reached, only bot matches work.
- Without a TURN relay, a player on a very strict network (some offices and mobile carriers) may not
  be able to join. They get a message saying so.
- Names, statistics and history stay on one device, since there are no accounts.
- It is a game among friends. Nobody can choose a roll, but [a modified copy could still
  misbehave](docs/adr/0002-dice-and-trust.md) in small ways.

## Credits

Photos by 44 photographers (CC BY 2.0): each is named in the game under Credits, and in
[`credits.ts`](apps/web/src/art/credits.ts). Sounds by [Kenney](https://kenney.nl) (CC0), icons by
[Lucide](https://lucide.dev) (ISC). Type: Atkinson Hyperlegible Next, Bricolage Grotesque and Sofia Sans
Condensed (all OFL). All other art was drawn for this game. Meridian is an original game and isn't affiliated with or endorsed by the maker of
any other.
