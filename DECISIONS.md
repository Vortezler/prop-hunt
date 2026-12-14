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
