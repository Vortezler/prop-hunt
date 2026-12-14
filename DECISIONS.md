# Implementation decisions

Choices made where the build plan was silent or had to bend.

## Phase 1: Scaffold

- The repository root is the supplied workspace folder (`Hub Games/Prop Hunt`). The package and GitHub repository are named `prop-hunt`.
- `@supabase/supabase-js` is not a dependency of the game. The plan says the game never gets a Supabase session; the hub keeps it.
- The game's CSP has no Supabase origin in `connect-src`, because every backend call goes through the hub's MessagePort.
- `vite preview` uses port 4178 (CS Web uses 4177).
- Node 26 is installed locally; the engine floor stays at 22.12 and the Pages workflow uses Node 22.
- Docker is not installed on the build machine, so local Supabase cannot run here. This affects Phase 6 verification only.

## Phase 2: Rules

- World units are 2x pixels: one tile is 32 units. Movement and hit boxes are axis-aligned boxes. Every player moves with a 22 x 22 box whatever the disguise, so a doorway never admits one disguise and not another.
- A disguised hider's hit box is the copied prop's box. Every prop, scenery included, stops shots and costs 5 health when hit. `solid` only decides whether players walk through it (books, balls, trays and similar small items are walk-over).
- A hider standing exactly on a matching prop is treated as in front of it, so a tied shot finds the hider.
- The host accepts shots 40 ms early (`FIRE_TOLERANCE`) so network jitter does not drop shots fired at the 0.25 s limit. The client enforces the full 0.25 s.
- Disguise range is checked with 12 px of slack on the host for movement between the key press and the host tick.
- A player who is disconnected when a round starts sits it out. A player whose seeker turn comes while disconnected is skipped.
- When the seeker leaves, the round ends with no end-of-round points; finds already scored stay. When the last living hider leaves, the round ends with no bonus.
- "Find every hider" counts connected hiders only.
- Guest movement reconciliation: the guest numbers every 30 Hz input tick. The host acknowledges the last received `seq` plus the ticks it has applied since, which lines up with the guest's own tick history even when relay mode only sends input on change.
- Relayed guests share one snapshot that carries each relayed seat's acknowledgement in `acks`.

## Phase 3: Maps and art

- Kenney's signed download links need a browser session, so the zips were fetched through the in-app browser after the user approved the download. All three packs are CC0 (checked on the page and in `License.txt`).
- Roguelike Indoors has no floors or walls and is fantasy-styled, so floors come from Roguelike Modern City and walls are drawn. Items missing from all packs are drawn in the same palette (listed in `THIRD_PARTY.md`).
- Footprints follow the art: the bed is 2 x 2 (plan example said "beds" without a size), the table is 2 x 1, and a piano replaces the television (no TV tile in the packs).
- Maps are written with a small builder (`src/maps/build.ts`) that carves rooms and 2-tile doors from solid rock, then exported as the character grid and prop list the plan describes.
- Each map has a fifth hider spawn and an extra closed room for the seeker: closet (House), janitor's closet (School), security booth (Warehouse).
- `check-maps` checks reachability on whole tiles because every player moves with the same 22 px box, which fits any 1-tile gap. It also checks that every disguisable prop can be reached to copy.
- Counts: House 144 props / 14 disguisable types, School 202 / 15, Warehouse 146 / 13; every disguisable type has at least 4 copies.

## Phase 4: Playable locally

- The setup and results screens are DOM panels over thin Phaser scenes, so form controls, focus and text work natively and names are set with `textContent`.
- Local play (`?dev=local`, dev builds only) uses a `BroadcastChannel` transport with the same interface the network uses. Options: `host=1`, `name`, `room`, `lag` (ms), `loss` (%), `relay=1` (5 Hz relay rates). Each tab keeps its seat across a reload through `sessionStorage`.
- The host's own client runs through the same prediction path as guests (zero latency), so there is one client code path.
- Your own character gets a small marker only on your screen; nobody else sees it, so it gives nothing away.
- The whistle is sound only, positioned by distance and left/right pan, as the plan says; no visual ping.
- Playwright drives Microsoft Edge (`channel: 'msedge'`) on Windows because Playwright's own Chromium download is not installed here; CI on Linux uses the bundled browser. Set `PROP_HUNT_BROWSER_CHANNEL` to override.
- `window.propHunt` exposes the session for tests (host state, client). It holds nothing secret: the host already has the whole state.
- The playtest pause was skipped because the user was away and asked me to keep deciding; four Playwright tests stand in for it (full Rotate match, guest leaving, disguise pixel match, lag 150 ms / loss 5%).
