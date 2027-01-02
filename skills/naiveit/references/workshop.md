# Build a carved figure

Use the project's `art/reference.png` for the lineup and the user's brief for identity. Read the saved recipe and matching records in `src/manifest.json`. The CLI uses saved values, so preview sliders alone do not change the exported character.

To reshape a postal cap, open Carve in Studio. Check Bow, save Sculta to `art/cap.sculta` for a permanent edit, then rebuild and compare the sheet. Save recipe alone does not store geometry.

## Pick a starting body

| Brief | Base | First change |
| --- | --- | --- |
| Tired office clerk | clerk | Lengthen the silhouette with narrow shoulders and a slight forward pose |
| Parcel courier | courier | Keep the satchel and check the hand against the parcel |
| Station attendant | attendant | Preserve the uniform and change the cap angle for personality |

For a wire fox terrier, run `naiveit character create rex --base terrier`. In `rex/src/recipe.json`, keep `defaultActor` set to `quadruped`. The terrier stands on the boards, so its recipe has no `ground`. A terrier recipe has no `build`. Set `headScale`, `bodyScale` and `legScale` from 0.8 to 1.2 and optionally choose a finish. Edit `art/dog.sculta` for carving changes. Run `naiveit character sheet rex` inside the project and review the muzzle, tail and paw contacts. The comparison lineup shows people.

## Shape and finish for bipeds

1. Save permanent choices in `src/recipe.json`. Keep the ID and default actor intact. The head, shoulder, arm and leg scale fields each accept 0.9 through 1.1. The optional `build` field accepts 0 through 1 and defaults to 0. Use existing head, hair and outfit IDs and the cap, satchel and parcel flags. Set `ground` to `meadow` to stand the character on grass, or `boards` for the painted floor. Keep invented traits in the brief until modeled.
2. Run `naiveit character inspect ID`. Judge head size, shoulder span, wrist reach and leg length together. For a lean figure, adjust shoulder spacing and leg length first. For a stout version of the same figure, raise `build`. Check the hands against the parcel afterwards. A uniform stretch also distorts the face and props.
3. For a missing detail, edit the matching Sculta source in the project. Keep named pivots, socket names and attachment points. Follow the existing contours for a tapered coat, rounded cheeks and raised brows. Reserve relief for details visible in silhouette. Rebuild through the project's art script.
4. Preserve the painted grain in `src/paint.ts`. Start with muted teal #497C76, ivory #DECBA5, charcoal #252729, ochre #B18A43 and sparing oxide red #8B3930. Keep highlights broad on matte wood. Check the same figure under neutral lighting before changing pigment.

## Dress a biped

In Cast, choose Head, Hair and Outfit independently. In `src/recipe.json`, set `outfit` to `kurta` for a teal tunic and ivory trousers or `sari` for a pleated red sari with a gold border. Try `"head": "woman-face"` and `"hair": "low-bun"` with either outfit. Set `cap` to `false` to show the centre part. Check the hem in Stride and the sleeves in Grip on the character sheet.

For a custom seated pose in Three.js, load the extra parts with `loadBiped({ fullWardrobe: true })`. Serve `kurta.glb`, `sari.glb`, `woman-face.glb` and `low-bun.glb` alongside the original models. Call `actor.refitDrape()` after moving the hips, knees or torso by hand. Studio's actions already fit the cloth on each pose.

### Keep poses independent in a crowd

Three.js shares geometry when you clone a model. Pose one source per recipe and keep its build and finish fixed. For each distinct leg pose, give the clone its own moving cloth before editing the joints.

```ts
actor.pose(0, 'rest', recipe)
const seated = actor.model.clone()
const cloth = actor.bindDrapeClone(seated)
for (const side of ['L', 'R']) {
  seated.getObjectByName('hip' + side)!.rotation.set(-Math.PI / 2, 0, 0)
  seated.getObjectByName('knee' + side)!.rotation.set(Math.PI / 2, 0, 0)
  seated.getObjectByName('foot' + side)!.rotation.set(0, 0, 0)
}
cloth?.fit()
```

Use separate standing and seated templates with `rigidBatch`. Fit each once before registering it and keep its cloth fixed. Each snapshot records transforms and shares the template's geometry. For a jump with changing leg angles, draw a separate clone and call its own `cloth?.fit()` after each pose. Use ordinary draws if the batch rejects a hierarchy. When retiring a clone, call `cloth?.dispose()` after its last draw. Keep the source alive until all clones are finished.

## Fit another head

For a bartender, run `naiveit character create barman --base attendant` from the parent folder. In `barman/src/recipe.json`, set `"head": "bartender-face"` and `"cap": true`. Enter `barman` and run `naiveit character inspect barman`. Check that the eyes track the same point after switching heads and the cap clears the brow.

For a new carving, study `art/bartender-face.sculta`. Bind `fitHead(driverHead, template, originals, map)` from `src/head.ts` once at rest. Supply a dedicated portrait instance. List only the parts it replaces in `originals`, leaving the cap mount out. Studio controls visibility in its wardrobe, so it passes an empty list.

The default pairs use `eyeL`, `eyeR`, `pupilL`, `pupilR`, `browL` and `browR`. For different names, map each pair in left driver, left target, right driver, right target order. Use `pupilScale` and `browScale` to adjust pupil travel and brow lift. Give a springy feature its own pivot and pass its name as `accessory`.

Pose the hidden driver first on every seek. Call the returned function with `(active, rebound, tilt)` to apply the expression and move the accessory from rest. A unit rebound lifts the accessory 3 mm and adds 0.18 radians to its tilt. Check the blink, sideways glance and moustache settling after a catch.

## Review a biped sheet

Run `naiveit character sheet ID` and open the returned PNG beside the lineup. Use `naiveit character compare ID` when a side-by-side comparison helps. Check the profile, limb lengths, cuffs, grip, feet and expression. Fix the most visible mismatch first. Regenerate after a correction. Honor an explicit request for user approval before proceeding to motion.

## Review a style and export for a game

Use Studio and the Sculta sheet for fast editing. For a style change, save the recipe and any carving edits first. Run `naiveit character proof ID --style clay` and inspect the returned PNG at game size. Check the eyes, surface detail and silhouette. Choose from `carved-wood` (default), `clay`, `felt` and `vintage-toy`. Keep an approved style in the recipe's `style` field. A flag only affects the current command. Preserve the separate paint `finish`.

For a final game model, run `naiveit character export ID --out ID.glb` with the same recipe and style. Return the GLB and proof alongside the editable project. The GLB has rigid joints and sockets in the rest pose. The game supplies motion. Both commands run the same browser generator in Chromium. Run `naiveit browsers` if needed. Studio also offers **Proof saved recipe** in Cast for all four styles. If an older Studio lacks browser export, preserve it and transfer the recipe and compatible custom artwork into a fresh sibling Studio before checking the new proof and rig.
