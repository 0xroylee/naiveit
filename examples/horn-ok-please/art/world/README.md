# Replacing a world carving

The game generates all eight models in a browser worker from the Sculta files here. The normal build ships source and WebAssembly. No prebuilt GLBs are required.

To preview a baked replacement, put a self-contained file such as `tree.glb` beside `tree.sculta` in this directory. Restart the dev server or rebuild. Vite bundles that override in place of generating the tree at runtime. These local files are git-ignored. Remove them and rebuild to return to source generation. An older checkout may still have `public/models/`. Move that folder outside `public/` before sharing an export to keep unused files out of the download.

## File conventions

Use a self-contained GLB with rigid triangle meshes in the default scene. **No node or material names are required.** Use metres, +Y up, +X to the player’s right and −Z along the road. Apply mirrored scales before export. Keep roadside models to a few meshes since each mesh gets its own row of instances.

Embed the baked texture and its UVs, vertex colours (`COLOR_0`), or both. The loader keeps the materials of the entire painted file, including plain trim. The supplied Sculta sources use millimetres, export in metres and receive brushed tempera from `paintCast` followed by Studio’s `carved-wood` geometry, grain and normal map at load time. The supplied coach reserves the `glass` material for its translucent panes. For a baked replacement, author transparency in the GLB.

Each file below comes from the matching `.sculta` in this directory. Sizes are approximate unscaled bounds in metres, including underground and projecting parts.

| File | Width × height × depth | Placement |
| --- | --- | --- |
| `bus.glb` | 4.09 × 2.67 × 4.83 | Origin on the road below the front centre. Body extends towards +Z. Mirrors included in width. |
| `tree.glb` | 4.93 × 6.41 × 3.60 | Trunk base at origin. Fruit faces +Z. |
| `rock.glb` | 3.11 × 1.76 × 2.09 | Centre at ground level. About 0.97 m above ground. |
| `post.glb` | 0.31 × 1.13 × 0.33 | Upright at origin with a buried foot. Reflector faces +Z. |
| `kerb.glb` | 0.46 × 0.22 × 2.37 | Centre the first block at the origin and the second at Z = −1.2. Pairs repeat every 2.4 m. |
| `stall.glb` | 4.03 × 3.82 × 3.08 | Ground below counter centre at origin. Open side faces +Z. |
| `cow.glb` | 2.84 × 1.98 × 1.12 | Hooves at Y = 0. Head on +X, looking towards +Z. Game scale 0.71. |
| `goat.glb` | 1.90 × 1.85 × 1.00 | Same stance as cow. Game scale 0.82. |

The bus deck must be level at Y = 2.31 and clear from X = −1.4 to +1.4 and Z = 0.76 to 3.85. Keep the luggage in front of this space, the ladder behind it and the rails outside it. The cabin floor sits at Y = 0.88 with cushion tops at 0.99. Keep the rear bench and the three pairs of side seats aligned with [the seating plan](../../src/cast/seats.ts). Leave clear sightlines from the chase camera through both rear panes.
