# Prop Hunt

A 2D top-down Prop Hunt for 2–6 players, played from a [Game Hub](https://kumori1313.github.io/game-hub/) lobby, or solo against computer players at https://vortezler.github.io/prop-hunt/. Hiders disguise themselves as objects in a house, a school or a warehouse. The seeker has one pistol, and every shot that hits a real object costs health.

![A hider disguised as a potted plant](docs/screenshots/hiding.png)

## How a match works

- Everyone takes one turn as the seeker, in seat order. The host picks a mode (Classic, Infection, Knife, Health, Revolver or Chaos), a map (one of 13, or Rotate for a different map each round) and a round length on the setup screen.
- **Hiding** (20/30/45 s): the seeker cannot move and sees the whole map zoomed out, with only the real objects (no players), to learn what belongs where. Hiders walk up to any object on the map (small things, or big furniture like beds, sofas and shelving) and copy it. They can keep changing disguise until hiding ends.
- **Seeking** (2/3/5 min): hiders can still move and change disguise, but after each change they must wait 5 seconds before the next (changes while hiding are free). Every 60 seconds each hider whistles, a few seconds apart, and the sound comes from where they are.
- The seeker starts with 100 health and a 17-round magazine. Hitting a real object costs 5 health; hitting a wall is free. A hit on a hider finds them, and found hiders spectate.
- Spectators see the whole map at once. If the host ticks **Spectators see the hiders** on the setup screen, spectators also see the remaining hiders outlined in yellow, and the seeker's health and ammo.
- Sounds also show on screen: when a hider whistles or someone else fires, an arrow around your character points the way it came from. Nothing is drawn where the sound started.
- The round ends when every hider is found, the timer runs out, or the seeker's health reaches 0. If any hiders are left, everyone's view zooms out to the whole map and the remaining hiders are outlined in red, with their name and the object they were.
- Points: 1 per hider found and 2 more for finding everyone; 2 to each hider still hidden when time runs out or the seeker's health reaches 0. Highest total after the last round wins.

### Infection mode

Pick **Infection** as the mode on the setup screen. Everything above applies, except:

- A hider who is found becomes a seeker on the spot. After a 3-second pause they can move and shoot, and they hunt the remaining hiders too.
- Every seeker, the first one included, gets 20 bullets for the whole round. There is no reloading and no health: a shot at a real object just wastes a bullet. A seeker who is out of bullets can still walk around but cannot shoot.
- The round ends when one hider is left (that hider wins), when every seeker is out of bullets, or when time runs out. With only one hider in the round, finding them ends it.
- Points: 1 per hider found (to whoever found them), 3 to the last hider standing, 2 to each hider still hidden when time or bullets run out.
- The host can set **Missed shot damage** (none, 5, 10 or 20). Then each seeker has 100 health, a shot into a real object costs that much, and a seeker at 0 cannot shoot any more.
- When only 2 hiders are left, they move twice as fast and can change disguise with no cooldown.

### Other modes

- **Knife**: the seeker has a knife instead of a gun. It reaches about one tile. Each stab into a real object chips it, and after 12 chips it breaks and the hiders win the round. Misses cost no health.
- **Health**: hiders have 100 health and each hit does 20, so it takes 5 hits to find someone. Otherwise as Classic.
- **Revolver**: 6 shots, a 2-second reload and a slower rate of fire, but each bullet goes through every object and every hider in its path until it hits a wall. Hits do 30 (1.5x) of a hider's 100 health. A shot that hits no hider but goes through real objects costs 7.5 health.
- **Chaos**: Classic plus a random event every 25-40 seconds, starting 20 seconds into seeking: *Blackout* (20 s: the seeker only sees along a flashlight cone where they aim, hiders see a small circle around themselves), *Whistle storm* (every hider whistles at once), *Sprint* (15 s: hiders move 1.6x faster), *Shuffle* (every hider turns into a random object), *Free shots* (12 s: misses cost nothing and the gun fires twice as fast) and *Armed hiders* (20 s: each hider gets a gun with 3 shots or a knife; clicking fires at the seeker, and a hit stuns the seeker for 5 seconds, then they can't be stunned again for 2 seconds. Real objects and walls stop the shots, and other players only hear the shot and see an arrow, never where it came from).

## Controls

| Key | Action |
| --- | --- |
| W A S D or arrow keys | Move (spectators move the camera) |
| Mouse | Aim |
| Click | Shoot (seeker) |
| R | Reload (seeker) |
| E | Copy the highlighted object (hider; 5 s cooldown while seeking) |
| Drag yourself (mouse) | Hider: drop onto a nearby spot to line up exactly with the floor tiles, like a real object |
| Q | Hider: line up exactly with the tiles where you stand |
| Tab (hold) | Scoreboard |

Click the game once so it has keyboard focus.

## Playing solo

Open https://vortezler.github.io/prop-hunt/, type a name, choose 1–5 computer players and press **Play against bots**. Everything runs in your browser. `?solo=1&bots=3` skips the start page.

- **Hider bots** pick a spot during hiding: a free tile beside an object of the same kind. They walk there, line up exactly with the tile and copy it. While seeking they sometimes move to a new spot (often just after whistling, and never while the seeker is in sight) and copy the object there.
- **The seeker bot** only uses what a player could see or hear. It shoots a hider it sees moving, or changing into a different object, on its screen. It shoots an object close by that is clearly out of place: off the tile grid, inside furniture, left on a hider spawn point, or with nothing of the same kind nearby. When it hears a whistle, or footsteps close by, it walks over and shoots the objects nearest the sound. Wrong guesses cost it health like anyone else.

## Playing through Game Hub

1. Open Game Hub, choose **Prop Hunt**, and create a lobby (public or code-only) or join one.
2. When at least two players are in, the creator chooses **Start match**, then everyone chooses **Open match**.
3. The creator picks the map and round length in the game and starts.

The lobby creator's browser runs the match. **Keep that tab open and visible** until the match ends; the game warns the host when the tab is hidden. If the host leaves, the lobby closes. If another player leaves, the match goes on without them, and a player who reloads the game gets their seat back.

Players connect to the host directly (WebRTC). If a direct connection cannot be made within 18 seconds, that player switches to the Game Hub relay, which updates less often; the HUD shows **Relay**.

## Run locally

Needs Node 22.12 or newer.

```sh
npm ci
npm run dev        # http://127.0.0.1:5178/prop-hunt/
```

Without a hub you can play in several tabs of the dev server:

- Host: `http://127.0.0.1:5178/prop-hunt/?dev=local&host=1&name=Ana`
- Guests: `http://127.0.0.1:5178/prop-hunt/?dev=local&name=Ben`

Add `&lag=150&loss=5` to simulate a slow connection, `&relay=1` on a guest for relay rates, and `&room=abc` on every tab to run separate games. Local mode exists only in dev builds.

To play through a local Game Hub, see `docs/prop-hunt.md` in the Game Hub repository (branch `add-prop-hunt`).

## Checks

```sh
npm test               # rule, host-authority, bot and hub-bridge unit tests (Vitest)
npm run check:maps     # map size, prop counts, spawns, reachability
npm run test:browser   # Playwright: full local match, lag, disguise pixels, hub frame over WebRTC and relay, solo vs bots
npm run build          # type check and production build
npm run sprites        # rebuild public/assets from art/kenney and the drawn sprites
```

Playwright uses Microsoft Edge on Windows (`PROP_HUNT_BROWSER_CHANNEL` overrides the channel).

## Project layout

- `src/sim/` — rules and host authority (no rendering or networking)
- `src/maps/` — the 13 maps, the map builder and the prop catalog
- `src/game/` — Phaser scenes, client prediction, HUD, input and sound
- `src/net/` — WebRTC links, the Game Hub bridge, solo play, and the local test transport
- `src/bots/` — computer players and tile navigation
- `scripts/` — sprite builder, map checker, security policy
- `DECISIONS.md` — choices made where the build plan left room

## Credits and license

Code is MIT licensed (see `LICENSE`). Art is from Kenney's CC0 packs plus sprites drawn for this game; see `THIRD_PARTY.md`.
