# Words we use

[README](../README.md) · [All commands](commands.md) · [Advanced](advanced.md)

This page explains each name in Naiveit in plain words. The groups follow the order in which you meet them.

## Making a puppet

| Word | Meaning |
| --- | --- |
| **AI helper** | Claude Code or Codex. A program that reads and writes files on your computer when you ask it in a chat. |
| **Puppet**, **character**, **actor** | All three mean one wooden figure you make. |
| **Base** | The body a new puppet starts from: `courier` (the default), `clerk` or `attendant`. |
| **Build** | A slider in Cast that changes the shape of a biped. In the recipe, `build` runs from 0 for the original figure to 1 for a stout version of the same figure. |
| **Cast** | The puppets that already come with Naiveit. See them with `naiveit cast list`. |
| **Parts** | Heads, hair, outfits and accessories you can swap. For example, choose a woman's face, a low bun, a kurta or a sari. See all the choices with `naiveit parts list`. |
| **Recipe** | The file `src/recipe.json` in your puppet's folder. It remembers your choices: base, sizes, head, cap and so on. |
| **Contact sheet**, **character sheet** | One picture that shows your puppet from several sides. `naiveit character sheet <name>` saves it. |
| **Sculta** | A text format that describes a 3D shape. Files end in `.sculta`. Naiveit turns them into the wooden models. [Sculta on GitHub](https://github.com/wrong-nebula/sculta). |
| **Carve** | Building a model out of stacked, tapered sections. Also the Studio tab that reshapes the cap. |
| **Skill** | An instruction file for the AI helper. `/naiveit` in Claude Code or `$naiveit` in Codex starts it. The others are `web-game-lab` and `character-direction`. |

## Looking at it

| Word | Meaning |
| --- | --- |
| **Studio**, **Character Studio** | The page that opens when you run `naiveit dev` in a puppet's folder. |
| **Studio tabs** | **Cast** changes head, hair, outfit and sizes. **Carve** reshapes the cap. **Skeleton** shows the joints. **Acting** picks a move. **Light** picks the time of day. **Camera** moves the view. The **Play** button above the tabs runs the short story. |
| **Preview** | The page your puppet lives on while `naiveit dev` runs. |
| **Phone preview** | The same page shared on your Wi-Fi with `naiveit dev --lan`. Scan the QR code in the terminal with your phone. |
| **Take** | One recorded performance, such as `toss` or `mishap`. `naiveit film --take <name>` saves it as a video. |
| **Still** | A single 1080 × 1920 picture of a moment. |

## Games and sharing

| Word | Meaning |
| --- | --- |
| **Skit** | A short puppet scene you can play, such as *The Handoff*. |
| **Starter game** | A whole game that `naiveit create` copies into a new folder. See [Starter games](advanced.md#starter-games). |
| **Remix** | The menu after a skit ends. It changes timing or colors. |
| **Challenge link** | A link that gives a friend your timing and colors. |
| **Recipe JSON** | The same settings as text, such as `{"v":1,"tie":"indigo","cue":"late"}`. |
| **Arcade** | One site with all the story examples. See [Build the arcade](advanced.md#build-the-arcade). |

## Checks

| Word | Meaning |
| --- | --- |
| **Check** | `naiveit check`. Tests that the puppet's joints, grip and reset work. |
| **Playtest** | `naiveit playtest`. Plays the game by itself at phone sizes and saves screenshots. |
| **Critique** | `naiveit critique`. Looks at both phone sizes for parts cut off at the screen edge or hidden under buttons or your thumb. |
| **Test browsers** | Chromium and WebKit from Playwright. The checks use them. Install them with `naiveit browsers`. |

## The toolkit

| Word | Meaning |
| --- | --- |
| **Naiveit** | The whole project. Write it as one word, never "NaiveIT" or "Naive IT". The name also reads as a verb, *naive it*: to carve something, paint it bright and throw it across the room. |
| **Web Game Lab** | The default toolkit behind `naiveit`: carved puppets, skits and *Chomp!*. |
| **Puppet SDK** | The package that puts Naiveit puppets in your own Three.js app. See [Build your own app](advanced.md#build-your-own-app). |
| **Bun**, **Node.js** | Programs that run Naiveit's JavaScript. You install them once. |
| **Three.js** | The library that draws the 3D scenes in the browser. |
| **Playwright** | The tool that drives the test browsers. |
| **GLB** | A common 3D model file. The Studio can download the cap as GLB. |
| **Socket**, **pivot** | A named point where a part attaches, such as the cap on the head or a prop in the hand. |
| **Rig** | The joints inside a puppet that let it move. |

For the terms AI helpers use when they change the toolkit itself, see [CONTEXT.md](../CONTEXT.md).
