# Implementation decisions

Choices made where the build plan was silent or had to bend.

## Phase 1: Scaffold

- The repository root is the supplied workspace folder (`Hub Games/Prop Hunt`). The package and GitHub repository are named `prop-hunt`.
- `@supabase/supabase-js` is not a dependency of the game. The plan says the game never gets a Supabase session; the hub keeps it.
- The game's CSP has no Supabase origin in `connect-src`, because every backend call goes through the hub's MessagePort.
- `vite preview` uses port 4178 (CS Web uses 4177).
- Node 26 is installed locally; the engine floor stays at 22.12 and the Pages workflow uses Node 22.
- Docker is not installed on the build machine, so local Supabase cannot run here. This affects Phase 6 verification only.
