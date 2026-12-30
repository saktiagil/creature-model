---
name: creature-model
description: /creature-model <creature> builds a low-poly 3D model from a creature-sheet construction sheet (offline three.js viewer + GLB) and, on request, uploads and rigs it as a Roblox bird asset. Use for /creature-model, "buat model 3D", or putting a sheet's creature into Roblox Studio.
argument-hint: <creature name or spec.json path>
---

# /creature-model: sheet to 3D model to Roblox

Request: $ARGUMENTS. Answer in the user's language. Do stages 1-2; do stage 3 only when the user asks for it in Studio/Roblox.

## 1. Spec
Source of truth: `ccs_out/<slug>/spec.json`. No spec yet: make the sheet first with the `creature-sheet:creature-sheet` skill.

Add two keys (sheet space: faces +Z, y up):
- `joints`: pivot `[x,y,z]` for each group present among `Body, Head, Tail, Beak, WingL, WingR` (Body and Head required). Pivot = where the part attaches: neck, tail base, beak base, wing shoulder.
- `tailCm` `{min,max,ref}`: only when the game data has a tail-length range; adds a preview slider.

Part names are `Group` or `Group_detail`; `Leg*` and `Toe*` become the Legs group.

Example (Murai Batu): `"joints":{"Body":[0,1.4,0],"Head":[0,2.6,0.35],"Tail":[0,1.85,-0.75],"Beak":[0,2.95,1.15],"WingL":[0.7,2.35,0],"WingR":[-0.7,2.35,0]},"tailCm":{"min":17,"max":27,"ref":22}`

## 2. Build
`node ${CLAUDE_PLUGIN_ROOT}/skills/creature-model/scripts/build.mjs ccs_out/<slug>/spec.json` (optional: outDir, height in studs; default 1.14 = the placeholder bird). three.js is read from `~/.claude/skills/creature-sheet/node_modules` unless `CREATURE_SHEET_DIR` is set.

Writes `<slug>_3d.html` (double-click, offline: poses, game animations, plus proposed NGRUJI, MBAGONG and Ngerol wing flap that the game does not have yet) and `<slug>.glb`; prints `rig, meshes, tris, scale, joints`.

Done when the viewer has been opened headless (playwright in `~/.claude/skills/creature-sheet/node_modules`), screenshotted and looked at, with no page errors. Open it for the user with `Start-Process`.

## 3. Roblox
1. Uploading publishes assets to the user's account and can only be archived: get a yes for this model before uploading.
2. `upload_asset` (assetType Model, `userId` = `game.CreatorId`). It needs the user environment variable `ROBLOX_OPEN_CLOUD_API_KEY` (Assets read+write); after adding it the Claude app must be quit from the tray and reopened. Check only whether it exists; the user enters it themselves. Without a key: the user runs Studio File > Import 3D on the GLB.
3. `insert_asset` at position (0,50,0), then run `${CLAUDE_PLUGIN_ROOT}/skills/creature-model/scripts/rig.luau` with `NAME`, `SOURCE`, `JOINTS` filled in. Check the result: `beakZ < 0` and `wingLx < 0`; otherwise remove the 180° turn and rebuild.
4. Test: screenshot in a cage (`Builder.CreateCage` + `Builder.MoveTo`, move before parenting); playtest in Run mode (no player, so no DataStore writes) and drive `BirdReactionAnimator` on `AssetProvider.GetBird(NAME)`. Delete temporary instances.
5. `export_rbxm` to `ccs_out/<slug>/<NAME>.rbxm`. Leave publishing the game to the user.

Report: asset id, file paths, triangle count, what was tested and what was not. Birds already baked into the map stay placeholders until the map is rebuilt.
