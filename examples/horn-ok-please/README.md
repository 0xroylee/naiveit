# Horn OK Please

Pick up a roof band in one minute on a mountain road. This example runs from the Naiveit checkout. It imports Studio's editable puppet loader, the puppet SDK and the site’s type and paint kit directly.

After the [toolkit setup](../../README.md#install), install the site fonts and the game's dependencies from the repository root.

```sh
(cd site && bun install)
cd examples/horn-ok-please
bun install
bun run dev
```

Open the local address and press **Start the bus**. The eight dots mark the beat. There are two cycles to listen before the first pickup. Watch the cream ring close on the blue target, even with sound off.

| Cue | Touch or mouse | Keys |
| --- | --- | --- |
| Coral arrow | Tap the left half | F or ← |
| Green arrow | Tap the right half | J or → |
| Yellow horn | Tap both halves within 60 ms or tap the horn pad | Space |

Within 50 ms is Perfect. Within 110 ms is Good. Either boards one rider. If taps consistently register 40 ms late, try `?offset=40`. For early taps use a negative value. A miss costs a rider, or two for a horn. You always reach the stop.

The khartal joins at three riders and the dholak at eight. The radio opens at six and fourteen. The second and fifth pickups take the rear window seats. Eight riders sit inside and 24 ride on the roof, including both musicians. Later pickups still count toward delivery. Listen for the three repeats of the closing phrase, the tihai. The last horn lands on the first beat of the cycle.

## Edit the route

- [Default song](src/songs/default.ts) generates the original track, beat grid and chart. [Music guide](src/music/README.md) covers timing, the offline mix and the optional local pack.
- [Rider recipes](cast/recipes.ts) choose Studio faces, hair, outfits and accessories. Each outfit gets separate fits for standing, sitting on the cushioned benches and sitting on the roof. Leaps and falls use independent cloth. Add `?ordinary` to compare the same acting without crowd batching.
- [World art](art/world/) and [cast props](art/cast/) share Studio’s `sourceParts` worker with the character recipes. On page load, Sculta WebAssembly compiles each requested source once in the browser. Three.js parses independent joint trees from the in-memory bytes and Studio applies the `carved-wood` sculpt to visible rigid parts. The moving hems keep their original vertices so the cloth can bend. The road, painted hills, lane markings and timing signs come from [world](src/world/). Edit the Sculta sources and reload to regenerate the models. Only the song is prepared by `bun run assets`. No server-side model generation or prebuilt GLBs are required.

### Keep local audio private

Use only audio you can use locally. Select the optional pack with `?song=owner` during local development. Git ignores `public/song/owner/`, but Vite copies public files to the export even when the game plays the default song. Before any build, CLI check or shared preview, move the entire owner folder outside the checkout. Rebuild from a clean checkout for publishing and confirm `test ! -e dist/song/owner` before sharing. Keep previous exports containing the pack private.

## Check a ride

Run from this folder after [browser setup](../../README.md#install).

```sh
bun run check
../../bin/naiveit playtest
../../bin/naiveit critique --fail-on-findings
../../bin/naiveit film --take route
```

The browser scenario drives a perfect ride and an empty ride using the default pack and an explicit clock. Critique samples eight states. Film renders the full perfect ride without the controls and mixes the track, radio changes, band and landing clacks through the story soundtrack. Film needs FFmpeg. Browser timing and emulation do not measure physical phone latency.
