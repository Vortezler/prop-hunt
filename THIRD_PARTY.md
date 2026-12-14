# Third-party assets and licenses

## Art

All committed sprites in `public/assets/` are built by `scripts/make-sprites.ts` from the sources below. The source sheets are kept in `art/kenney/` with their license files so the build is reproducible.

| Source | Author | License | Downloaded | Used for |
| --- | --- | --- | --- | --- |
| [Roguelike Indoors](https://kenney.nl/assets/roguelike-indoors) | Kenney (kenney.nl) | CC0 1.0 | 2026-12-13 | chair, stool, side table, floor lamp, plant, vase, bed, table, counter, fridge, stove, sink, wardrobe, bookshelf, piano, teacher desk, cafeteria table |
| [Roguelike Modern City](https://kenney.nl/assets/roguelike-modern-city) | Kenney (kenney.nl) | CC0 1.0 | 2026-12-13 | cardboard box, trash can, radio, backpack, crate, barrel, pallet, traffic cone, oil drum, tire, vending machine; wood, tile, linoleum, grass and concrete floors; boxes on shelving |
| [Roguelike Characters](https://kenney.nl/assets/roguelike-characters) | Kenney (kenney.nl) | CC0 1.0 | 2026-12-13 | six player characters (body, clothing and hair layers) |

The license was checked on each asset page and in each pack's `License.txt` on 2026-12-13.

Drawn for this project (16 x 16 pixel art in `scripts/make-sprites.ts`, MIT with the rest of the code): book stack, electric fan, floor cushion, student desk, globe, ball, lunch tray, toolbox, laundry basket, bucket, toilet, pistol, bathtub, lockers, chalkboard, shelving frame, pallet jack, forklift, workbench, basketball hoop, gym mat, sofa, carpet, rug, and walls.

## Code

| Package | License |
| --- | --- |
| Phaser 3.90.0 | MIT |

Sounds are synthesized at runtime with Web Audio; there are no sound files.
