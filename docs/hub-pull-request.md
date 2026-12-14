# Draft: Game Hub pull request for `add-prop-hunt`

Not opened yet. The branch exists only in the local Game Hub checkout. Open the pull request only when the owner of this repository agrees.

---

**Title:** Add Prop Hunt lobbies (2–6 players, embedded game)

## Summary

Adds Prop Hunt, a 2D top-down hide-and-seek game for 2–6 players by Vortezler, as an embedded game like Counter-Attack Web. Game Hub owns lobbies, seats, start and cleanup. The game runs in an iframe from `https://vortezler.github.io/prop-hunt/`. The lobby creator's browser runs the match and connects to each guest over WebRTC. A guest whose direct link fails within 18 s moves to private Realtime relay lanes.

The game is off by default: the catalog row ships with `playable=false`, and the hub hides the card and route unless `VITE_ENABLE_PROP_HUNT=true`.

| Hider view | Seeker view |
| --- | --- |
| ![Hider disguised as a plant](https://raw.githubusercontent.com/Vortezler/prop-hunt/main/docs/screenshots/hiding.png) | ![Seeker during seeking](https://raw.githubusercontent.com/Vortezler/prop-hunt/main/docs/screenshots/seeking.png) |

| Setup (host) | Results |
| --- | --- |
| ![Setup screen](https://raw.githubusercontent.com/Vortezler/prop-hunt/main/docs/screenshots/setup.png) | ![Results screen](https://raw.githubusercontent.com/Vortezler/prop-hunt/main/docs/screenshots/results.png) |

## Changes

- **Migration `20261213120000_prop_hunt_rooms.sql`** (new file; no applied migration is edited)
  - Catalog row `prop-hunt`: 2–6 players, contract version 2, launch path `/prop-hunt/`, `playable=false`.
  - `game_private.prop_hunt_room_adapter`: host-only start with at least two connected members. **Leave and prune differ from CS Web:** the host leaving or timing out closes the room; a guest leaving or timing out frees only that seat and the match continues. The adapter handles `prune` because the shared prune closes a playing room when any member loses its connection.
  - `dispatch_room_game`: copied from the newest version (`20261121160136_cs_web_rooms`) with a `prop-hunt` branch; every existing branch is unchanged.
  - `game_private.prop_hunt_signals` keyed `(lobby_id, user_id, peer_id)` with foreign keys to both memberships (cascade), and `public.prop_hunt_signal(lobby, peer, message)`. CS Web's single slot cannot serve five guests. A guest writes only to the host and reads only the host's message to it; the host writes to one guest at a time and reads all guests' messages in one call. Checks session, live membership, game, status, role, message shape and size (24,000 bytes).
  - Realtime policies: `prop-hunt:<lobby>:<round>:host` (host publishes, members read) and `prop-hunt:<lobby>:<round>:peer:<user_id>` (that guest publishes; host and that guest read; the guest needs read access to join its own private channel).
- `src/prop-hunt-room.js`, `src/prop-hunt-relay.js`: adapted from the CS Web files. Capacity 6, member list forwarded to the frame on change, `prop-hunt-ready` / `prop-hunt-connect` handshake with exact origin, frame and launch-id checks, sandbox `allow-scripts allow-same-origin`. Signals are queued per peer (latest wins) and sent one request at a time. The match stage reuses the `cs-match-stage` / `cs-match-bar` classes.
- `src/main.js` route `?game=prop-hunt`; `src/game-catalog.js` entry (`provider: 'Vortezler'`, `players: '2–6 players'`); `vite.config.js` adds the game origin to `frame-src` (local `http://127.0.0.1:5178/prop-hunt/`) and keeps CS Web's; `VITE_ENABLE_PROP_HUNT` gate in code and `.github/workflows/pages.yml`.
- `scripts/test-prop-hunt.mjs` (`npm run test:prop-hunt`), `tests/browser/prop-hunt.spec.js` (skipped unless `TEST_PROP_HUNT=true`), `docs/prop-hunt.md`.

## Budgets

- Requests: one hub tab makes about 24 room calls a minute plus signaling polls (750 ms while connecting, then 2.5 s). Measured about 95 calls a minute per tab while connecting; `consume_budget` allows 600.
- Realtime (Free plan: 100 messages/s, a broadcast counts once plus once per recipient): with five relayed guests, host lane 5 × 6 = 30/s plus guest input at most 5 × 5 × 2 = 50/s, about 80/s for one full match. Guests send input only on change plus a 1 s keepalive. Each lane is capped at 7 packets/s in the hub page. Direct connections cost nothing.

## Licenses

Game code MIT. Art: Kenney Roguelike Indoors, Roguelike Modern City and Roguelike Characters (CC0), plus sprites drawn for the game. Phaser (MIT). Sounds are synthesized. Details in the game's `THIRD_PARTY.md`.

## Tests

Ran:

- Hub `npm test`: 8 passed.
- Hub build with `VITE_ENABLE_PROP_HUNT=true VITE_ENABLE_CS_WEB=true`: `frame-src` lists both game origins.
- Migration parsed with `libpg-query` (27 statements). PL/pgSQL bodies checked by hand against the CS Web adapter.
- This branch's `prop-hunt-room.js` and `prop-hunt-relay.js` run in Playwright against a stand-in Supabase client with the real game in the frame: three players over direct connections and over the relay, a guest leaving (seat freed, match continues), the host leaving (lobby ends for everyone).
- Game repository: 37 unit tests, map checks, 6 Playwright tests (full local match, lag and loss, disguise pixel match, hub frame over WebRTC including reload and leave, relay fallback with rate checks).

Not run (no Docker on the development machine, so no local Supabase):

- `npm run test:prop-hunt`
- `TEST_PROP_HUNT=true npm run test:e2e -- tests/browser/prop-hunt.spec.js`
- The hub's other Supabase-backed suites (`test:lobbies`, `test:rooms`, `test:security`, …). The only shared function changed is `dispatch_room_game`, with one added branch.

Please run those against local Supabase before merging.

## Release order

Each step needs a go-ahead:

1. Publish the game to GitHub Pages.
2. Review and merge this pull request.
3. Apply the migration to the hosted project.
4. Set `VITE_ENABLE_PROP_HUNT=true` in this repository's Actions variables and `playable=true` for `prop-hunt`.
5. Smoke test with real players.
