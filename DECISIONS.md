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

## Phase 5: Networking

- `src/net/peers.ts` is CS Web's `PeerMatch` generalised to one link per guest. Each link has two data channels: `state` (unordered, no retransmits) for snapshots and input, `events` (reliable, ordered) for everything else. Same STUN servers and setup-message shape (`ready`/`offer`/`answer`/`relay`/`relay-ready`, epoch UUIDs, at most 24 candidates).
- Port protocol (game side in `src/net/hub.ts`, header comment lists every message): the hub page answers `prop-hunt-ready` with `prop-hunt-connect` carrying `host`, `self` (user id), `hostId` and `members`. Setup messages and relay packets name a `peer` (user id) because the host talks to several guests.
- Seats are assigned by the host's game, not the hub: the host is seat 1 and each guest gets the lowest free seat 2-6 on first contact, kept for the life of the lobby so a reload or rejoin returns the same seat. The host tells each guest its seat and the roster over the link.
- Relay: the host has one shared lane. Every 200 ms (5 Hz) it sends at most one packet holding the latest relay snapshot plus any queued reliable messages (welcome, roster, setup) addressed to a relayed guest by user id, capped under 16,000 characters. Guests send on their own lane. All relayed guests share one host lane epoch.
- Known limitation: the shared lane is readable by every lobby member, so while a relayed seeker is watching the bare-map preview during hiding, hider positions are in packets the seeker's browser receives (not drawn). Hiding them would break relayed hiders' own movement correction. Direct WebRTC players are unaffected.
- The setup screen's Start button no longer uses a `<form>`: the hub frame is sandboxed without `allow-forms`, which blocks form submission. Found by the hub-frame test.
- No local Supabase (Docker missing), so the bridge is tested against `tests/browser/fake-hub.html`, a stand-in hub page with the same port protocol over a `BroadcastChannel`, served from a real loopback server on port 4175 (a `page.route` page is blocked from framing 127.0.0.1 by Chromium's local network access checks). `block=1` drops offers and answers to force the 18 s relay fallback.
- Leaving inside the hub only posts `exit`; the hub page removes the frame. Opened outside the hub, leaving navigates to the hub.

## Phase 6: Hub integration (local branch `add-prop-hunt` in the Game Hub checkout, not pushed)

- Migration `20261213120000_prop_hunt_rooms.sql`: catalog row (`playable=false`), adapter, signals table, `public.prop_hunt_signal`, relay lane policies, and the newest `dispatch_room_game` (from `20261121160136_cs_web_rooms`) with a `prop-hunt` branch; all other branches kept.
- `prop_hunt_signal(lobby, peer, message)` returns `{sender user id: message}` for every message addressed to the caller, so the host polls once for all guests. The plan said "guest reads/writes only its exchange with host; host each guest's"; this keeps that rule with one call.
- Relay lane read access: a guest may also read its own `peer:<user id>` lane (the plan said "read host"). A private Realtime channel has to be joined before publishing on it, and joining needs read permission. The guest only sees its own packets there.
- The adapter's `leave` keeps the other members' memberships when the host leaves, so the guests' hub pages show the room closed with the reason ("The host left the lobby.") rather than "not a member".
- Rematch is in-game ("New match" on the results screen). The hub's `rematch` actions say to start another match from the game. New players cannot join a lobby once it is playing (the shared `join` rule).
- The match stage reuses the hub's `cs-match-stage` / `cs-match-bar` classes instead of copying the CSS.
- Not run: `npm run test:prop-hunt` and `tests/browser/prop-hunt.spec.js` need local Supabase, and Docker is not installed. Run instead: the hub's `npm test` (8 pass), a gated hub build (`frame-src` lists both games), a SQL parse of the migration with `libpg-query` (27 statements; the PL/pgSQL bodies were checked by hand against the CS Web adapter), and a throwaway Playwright harness that ran the hub's real `prop-hunt-room.js` and `prop-hunt-relay.js` against a fake Supabase client with the real game in the frame: three players, direct and relay, guest leave, host leave all passed. Measured there: host lane 4.75 packets/s, idle guest lanes about 1.4/s, about 95 RPC calls/min per tab while connecting.

## Phase 7: Polish and release prep

- Connection states: "Connecting to the Game Hub lobby…", "Still connecting…", "Connecting through the Game Hub relay…", "Reconnecting…", and the hub's close reason ("The host left the lobby.") on the end screen. Relayed players see a small **Relay** tag in the HUD.
- The results table drops the per-round Role column (it showed the last round's role) and only marks players who left. A leftover toast no longer shows through the results panel.
- Screenshots in `docs/screenshots/` come from a local three-tab match driven by Playwright.
- The hub pull request description is drafted in `docs/hub-pull-request.md`; it is not opened.
- GitHub: the user asked for a new public `prop-hunt` repository, a push, and `kumori1313` as a collaborator. Enabling GitHub Pages is the first release step in the plan and needs a separate go-ahead, so it is not turned on; until it is, the workflow's deploy job fails while its build and test job passes.

## Solo play against bots (added after release prep, at the user's request)

- Opened outside Game Hub, the start page offers solo play (1–5 computer players) next to the Game Hub link. `SoloTransport` makes this tab the host with bots in seats 2–6; nothing is sent over the network.
- Bots (`src/bots/`) act only through the messages a guest sends (input, disguise, shoot, reload), so the host's checks apply to them. They run in the host's 30 Hz loop before each tick.
- Hider bots choose a free tile beside a 1×1 object of the kind they copy, reachable before hiding ends, at least 4 tiles from other bots and the seeker spawn, weighted toward spots with more copies of that kind nearby. They walk one axis at a time and stop within 2.5 px of the tile center.
- The seeker bot reacts to what a player could see or hear: a hider moving on screen (30 × 17 tiles, walls block the view); an object within 6 tiles that is off the grid by more than 8 px, standing on furniture, left on a hider spawn point, or with no object of its kind within 3 tiles; whistles; footsteps within 4 tiles. It reacts after 0.35–0.7 s, aims with a small random error, shoots only when no wall or real object is in the way, and shoots the objects nearest a heard sound (up to 3 per whistle, 1 when its health is 20 or less). It knows each map's real layout, as a regular player would.
- Balance check (seeded simulations): against bots that stay still, the seeker finds about two-thirds of them after their whistles and usually spends 10–40 health on wrong guesses. A human hider who copies something that fits and keeps still is safe until they whistle.

## Disguise changes while seeking, roaming hider bots (user request)

- Hiders may change disguise while seeking. Each change made while seeking starts a 5 s cooldown (`DISGUISE_COOLDOWN`); changes while hiding are free and do not start one, so the first change after the seeker is released is immediate. Copying the object you already are is refused and does not use the cooldown. The usual 1.5-tile reach still applies.
- The remaining cooldown travels in the snapshot (`cd`) only to the hider it belongs to (on the relay lane, to relayed seats), so a seeker's client cannot use it to tell players from objects. The HUD shows "Switch again in N s".
- Whistles were already in (each hider every 60 s while seeking, 2 s apart in seat order); no change.
- Hider bots now roam while seeking: the first move comes 25–70 s in, then every 40–90 s, and half the time 1.5–4 s after the bot whistles. A move goes 3–14 tiles to a new free spot beside a copyable object, only when the seeker is not in sight; the bot freezes if the seeker comes within 8 tiles in view, then copies the object at the new spot when its cooldown allows.
- The seeker bot treats an object it can see turning into a different object like movement. Footsteps still mean actual movement.

## Map preview while hiding, end-of-round reveal (user request)

- During hiding the seeker's camera zooms out to fit the whole map and draws no players at all, its own sprite included, so the view is the bare map with only real objects. Hider positions were already withheld from the seeker's direct snapshots during hiding, so the preview shows nothing new about the hiders. A countdown banner replaces the old black screen.
- When a round ends with hiders still hidden (timer, seeker out of health, or the seeker leaving), every player's camera zooms out to the whole map and each remaining hider gets a red box and a "name · object" label. The user asked for this for the seeker; showing it to everyone costs nothing, since hiders already see each other.
- The round-end scoreboard moves to the right side during the reveal and the map is fitted into the space left of it. On screens 900 px wide or less there is no room for both, so the scoreboard waits for Tab and the hint says so.

## Infection mode (user request)

- `Settings.mode` is `'classic' | 'infection'` and optional, so a settings object without it means Classic. The host picks it on the setup screen; guests learn it from the `inf` flag in each snapshot's round.
- Rounds still rotate the first seeker through every player, as in Classic, so a match is one round per player. "The last person remaining wins" is read per round: when one hider is left (and the round began with at least two), the round ends and that hider gets 3 points (`SCORE_LAST_HIDER`). With a single hider, finding them ends the round as a seeker win.
- A found hider becomes a seeker where they were hit, loses the disguise, and cannot move or shoot for 3 s (`INFECTION_TURN_SECONDS`). The pause keeps a new seeker from instantly shooting a hider who happened to be next to them. Found hiders no longer whistle.
- Every seeker, the first one included, has 20 bullets (`INFECTION_AMMO`) for the round, with no reloads. The user set the bullet limit as the constraint, so there is no health in Infection: hitting a real object only wastes a bullet, and the health bar is hidden. When every connected seeker is out of bullets the round ends (`noAmmo`) and the hiders left score as if time ran out.
- The round ends early only when no seeker is left connected; the first seeker leaving does not end it while an infected seeker remains.
- Fire rate is now tracked per seeker (`lastShotAt` per seat), since several seekers shoot at once.
- Each seeker's bullets travel in the snapshot (`am`, all players), along with a `tu` flag while they are turning. Bullet counts reveal nothing about hiders, so they are not filtered.
- Bots: an infected bot hunts with the same rules as the first seeker bot, waits out the 3 s pause, gets more careful about checking noises when it has 6 bullets or fewer, and just wanders when it is out. Roaming hider bots watch the closest seeker in view instead of only the first seeker. In a 6-player test (5 bots), all 6 rounds ended with a last hider standing.

## Lining up with the grid, copying any object (user requests)

- Hiders can drag their own character (press within 26 px of it) and drop it nearby, or press Q, to land exactly where a real object of their shape would sit: the centre of a tile for one-tile objects, a tile corner or edge for 2-wide or 2-tall ones. Spotting a hider should come from knowing the map, not from a few pixels of misalignment that lag makes hard to avoid. A while-dragging preview shows the copy on the spot it would land, boxed green (allowed) or red. The hint says when you are off-centre.
- The host checks the move (`center` message, `centerOnTile`): only a hider who can move, a spot whose centre is within 1.5 tiles (+12 px slack), no wall under the footprint, and room for the 22 px body there. The move is instant, so a seeker watching sees the hider jump: like any movement, it gives them away if seen. The guest's own view glides there through the usual reconciliation smoothing.
- Every object on a map can now be copied, including the big furniture that used to be scenery only (beds, sofas, tables, lockers, shelving, the forklift...). Copy reach is now measured to the edge of an object's footprint (1 tile, `DISGUISE_RANGE`), not to its centre, so you copy a sofa by standing next to any part of it. For one-tile objects that is about the same reach as before.
- Disguised hiders keep the 22 px movement body whatever they look like, so a hider disguised as a sofa still fits through a doorway; the hit box is the object's.
- Hiders who never pick a disguise still get a random small object, not a big one. `scenery` stays on the big kinds only so the map checks keep requiring several copies of each small kind; scenery can be one-off.
- Hider bots still hide beside small objects, and now snap exactly onto their tile when they arrive (at most one try a second).

## Ten more maps, spectator view, Knife mode, sound arrows (user request)

- Ten new maps (rebuilt later, see below): Diner, Campsite, Garage, Office, Gym, Library, Apartments, Hospital, Hotel, Harbor (the first three stay 40x30). They are built from code with the same `MapBuilder`; it now takes a size and has helpers for edges, blocks, buildings and grids. Before placing anything it checks that every walkable tile stays connected and every object stays reachable, and `topUp` adds copies of any small object that has fewer than 4, so hiders always have something to blend in with. The setup list shows each map's size.
- Rotate is now a shuffled tour of all 13 maps (from the match's seeded random), so consecutive rounds never repeat a map.
- The camera works from each map's own size: smaller maps are centred, and the overview zooms to fit the whole map.
- Found hiders in Classic (and every spectator) see the whole map at once instead of following someone. The host option "Spectators see the hiders" (`spectatorInfo`) outlines the remaining hiders in yellow with their names, and shows the seeker's health and ammo. Only spectators get that data: it travels in the snapshot flag `si`, and the hider positions spectators already receive.
- Knife mode: the knife is a shot with 1.5 tiles of reach (`KNIFE_RANGE`) and a 0.5 s delay. A stab into a real object takes a chip off the knife instead of health; at 0 the round ends with `knifeBroke` and the hiders left score as if time ran out. There is no reload. Bot seekers walk up to arm's reach before stabbing.
- Sound arrows: whistles (yellow) and other players' shots (white) draw an arrow around your character pointing at the source, for 2.5 s. (A ring at the source was removed at the user's request: it showed exactly where the hider was.) They show for everyone, since hiders hear the same sounds.

## Infection options, Health, Revolver and Chaos modes (user request)

- Infection miss damage (`missDamage`: 0, 5, 10 or 20; default 0 so the original Infection is unchanged). Each seeker has their own 100 health (`seekerHp`); at 0 they can still walk but not shoot, and they count as out for the `noAmmo` end, same as a seeker with no bullets.
- The last 2 hiders in Infection get 2x speed and no disguise cooldown (`LAST_HIDERS`). Speed is now `speedOf(state, player)` everywhere (host, bots, client prediction). A boosted player gets an `sp` multiplier in their own snapshot so their prediction stays in step.
- "Seekers have health ... must shoot them 5 times" was read as the hiders having health, since the seeker already has health in Classic and 5 hits of 20 only adds up on the hiders' side. Health mode: hiders have 100 health, each hit does 20 (`HIT_DAMAGE`). A non-lethal hit sends a `hit` event: the seeker, the hider and spectators get a toast, and the hider sees their own health bar.
- Revolver: damage 1.5x (30), and the bullet pierces every hider and real object until a wall (`castPierce`). To keep that from being too strong, the revolver holds 6 shots, takes 2 s to reload and fires every 0.6 s. A shot that hits no hider but goes through real objects counts as one miss costing 1.5x (7.5).
- Chaos: events start 20 s into seeking and then every 25-40 s, never the same one twice in a row. The host runs the schedule from the match's seeded random. Blackout is drawn on a separate 2D canvas laid over the game (dark everywhere but a flashlight cone along the seeker's aim, plus a small glow so the sound arrows stay visible); spectators are not blacked out. Bot seekers only "see" inside the same cone during a blackout. Shuffle clears what bot seekers remember about objects, since every hider changed at once.
- The map builder's safety check used to search the whole map for every object, which took about 21 s for all 13 maps at page load. It now searches a 13x13 window around each spot (a spot whose sides only meet further away is simply skipped) and works on typed arrays, which takes 0.15 s. `check:maps` still checks reachability over the whole map.

## Rebuilt new maps with their own objects; armed hiders (user request)

- The ten newer maps were rebuilt smaller (28x20 Diner up to 44x30 Harbor) with at most 6 rooms each, every room a different kind (no repeated guest rooms or cubicles). Each map now uses only its own objects: 147 new objects, none shared between maps or with House, School and Warehouse (a few, such as the car, the pine tree and the hydrant, are unused Kenney tiles; the rest are drawn in code in `scripts/new-art.ts` with simple shapes and a Kenney-style outline). 15 new floor textures go with them, including water, which blocks movement and shots like a wall (`isWall`).
- With every map having its own set, the map check now asks for 8 small object kinds per map (it was 12) and at least 12 kinds in all. Each small kind still needs 4 or more copies.
- Sound cues are arrows only. The ring drawn where the sound started was removed: it showed exactly where a hider was.
- Chaos 'armed hiders': each hider gets a gun (3 shots) or a knife at random for 20 s. A hit stuns the seeker for 5 s (no moving or shooting), with 2 s of immunity afterwards so hiders cannot keep the seeker stunned. Shots go no further than walls and real objects, and a hider's shot sends only a sound and its source position (`hiderShot`), so other clients draw an arrow and no tracer. The weapon and shots left are sent only to that hider. Hider bots fire at a seeker that comes within reach; bot seekers treat the shot as a noise to check.
- All sprites now ship as one sheet (`public/assets/sprites.png` + `sprites.json`), cut into the same per-sprite textures at boot. With about 230 sprites, loading them as separate files took around 3.5 s before the setup screen appeared.
