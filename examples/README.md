# Examples and troubleshooting

[Quick start](../README.md#quick-start) · [All guides](../docs/README.md) · [简体中文](README.zh-CN.md)

## Setup

Install [Bun](https://bun.sh/) 1.4.4+ and [Node.js](https://nodejs.org/) 22.18+ or 24 LTS. Clone the repository into the folder where you keep projects:

```sh
git clone https://github.com/0xroylee/naiveit.git
cd naiveit
```

Follow [Install](../docs/advanced.md#install-the-cli-globally). [Starter games](../docs/advanced.md#starter-games) shows how to create *The Handoff*. For the Chomp! examples below, run `naiveit create ../chomp --2d` from the toolkit root. Stop a running preview with **Ctrl+C** before typing more commands in the same shell.

### If the terminal cannot find naiveit

For a persistent installation that works across new terminals and coding agents (whose commands run in fresh shells), run this from the **toolkit root** and ensure Bun's global bin directory (`~/.bun/bin`) is on `PATH`:

```sh
bun run pack:cli && bun add -g ./naiveit-0.3.0.tgz
naiveit --help
```

If you only want `naiveit` in a single interactive terminal session, run this from the **toolkit root**, then return to the game folder:

```sh
export PATH="$PWD/bin:$PATH"
naiveit --help
```

You can also invoke `/path/to/naiveit/bin/naiveit` directly without changing `PATH`. To use the skills in another workspace, run `naiveit init` there and restart the agent. This installs skill files under `.agents/skills/` and `.claude/skills/`. It leaves a differing existing skill intact.

## Horn OK Please

[Drive the rhythm bus](horn-ok-please/README.md) from this checkout. Tap left or right to pick up wooden puppets, then tap both sides to sound the horn. The roof band joins as you collect riders. The example includes an original one-minute track, a playable chart and a film take.

## Replace the rabbit

In **chomp**, inspect the [fox](buddy.svg), import it, then restart the preview.

```sh
art=../naiveit/examples
naiveit asset inspect "$art/buddy.svg"
naiveit asset import "$art/buddy.svg"
naiveit dev --lan
```

The title screen now shows a fox. Its art changes, but the dodge timing and hit area stay the same. Import another file to switch characters.

## Try the 3D bee

From the **naiveit** folder in the same shell, create a separate Three.js game. The [Sculta source](bumble.sculta) describes the body, wings, eyes and stripe. You can edit the source and rerun the model and import commands.

```sh
art=../naiveit/examples
naiveit create ../chomp-3d --3d &&
  cd ../chomp-3d &&
  naiveit model "$art/bumble.sculta" \
    --out bee.glb &&
  naiveit asset import bee.glb &&
  naiveit dev --lan --port 5174
```

Scan the new code. You should see a lit 3D bee on the board. To inspect it and render eight transparent views, stop the preview and run these commands inside **chomp-3d**.

```sh
naiveit browsers
naiveit asset inspect bee.glb
naiveit sprites bee.glb \
  --frames 8 --size 256 \
  --out views.png
```

Open `views.png` to see a 2048 × 256 strip. Each frame shows a different angle of the same pose. The model and sprite commands replace their named outputs.

## Bring your own art

| File | 2D game | 3D game |
| --- | --- | --- |
| PNG, WebP or SVG | Sprite | Flat image on a moving plane |
| Self-contained GLB | Front view rendered by Chromium | Model with embedded animation or rigid motion |

- Keep images within 16 megapixels. Imports become PNGs up to 1024 pixels on the longest side. Trim empty margins so the character fills its space.
- Export uncompressed GLB with embedded textures, +Y up and the front facing +Z. Remove scenery and use in-place animations. The player prefers a run or walk clip, then the first available clip. Rigid characters bob and lean.
- `naiveit asset inspect` reports image size or model bounds in metres, stored geometry, materials and animation names. The estimated bounds exclude skeletal deformation. Reused meshes can appear more than once on screen.
- Use your agent’s available tools to generate artwork or reconstruct a model. The toolkit accepts finished files and compiles procedural Sculta models locally.

## Preview and test problems

| Symptom | What to do |
| --- | --- |
| The QR code is hard to scan | Open `.scratch/qr.png` in the game folder or type the printed URL into the phone browser. |
| The phone cannot connect | Keep the preview running. Check that both devices can reach each other on the same Wi-Fi. Guest networks may isolate devices. If a VPN changes the selected address, set `NAIVEIT_HOST` to the computer’s Wi-Fi IPv4 address. |
| The port is busy | Choose another port, for example `naiveit dev --lan --port 5180`. |
| The agent cannot launch a browser or bind a port | Run `naiveit playtest` or `naiveit dev --lan` directly from the game folder in your terminal. |
| A game folder already contains files | Pick a new folder for `naiveit create`, or open the existing game. For a deferred install, use `--no-install` and run `bun install` inside the new game later. |

## Toolkit development

The CLI workspace is in `packages/cli`. The game starter is in `packages/game`. Editing the starter affects future projects. Existing games keep their own source and lockfiles.

From the toolkit root, `bun run lint` runs Oxlint, `bun run format` applies Biome formatting and `bun run check` runs the full local checks. The separate `bun run test:e2e` suite creates temporary games, runs browser tests, decodes the preview codes and fetches their URLs from the host.
