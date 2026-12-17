# Giant's Kitchen: development log

## Current version

**0.1, Tiny Kitchen Prototype** (December 2026). Status: built, tested in headless Chrome only, waiting for QA approval before 0.2.

## Implemented in 0.1

Everything below exists in the code. The "Testing" section says which parts were actually exercised.

- TypeScript + Vite + Three.js 0.170 + Rapier 0.14 project, strict TypeScript, static build.
- 3D voxel kitchen table (28 × 18 units) with a sandbox of oversized ingredients and props:
  egg (needs two cooks), loaf of bread (very heavy, push only), rolling pin (rolls), tomato (bursts if dropped hard, then
  returns), two strawberries, butter, four blueberries in a bowl, four sugar cubes, wooden spoon, cutting board,
  salt and pepper shakers, mixing bowl, butter dish.
- Two cooks (Red with a dot on the hat, Blue with a stripe, so colour is not the only cue).
- Simultaneous multi-touch: every finger is tracked by its own pointer id; any number of fingers at once.
- Desktop controls: mouse drag, Shift-release "sticky" hold, Shift-drag moves both cooks.
- Shared camera: mostly top-down, slight tilt toward the giant so both long sides read fairly, frames both cooks and
  whatever they carry, gentle zoom.
- Grab, push, carry: strength-limited spring grabbing; carry speed depends on weight versus the strength of the cooks
  holding on; heavy things need two cooks; pushing works through normal physics contact.
- Grabbing requires the finger to settle on the object (slow or resting ≥ 0.2 s), so sweeping past things doesn't pick them up.
- Hops onto low ledges (spoon handle, bell, bowl rim, butter dish), auto-hop when stuck. Pointing at a grabbable
  object means grab, never climb.
- Automatic recovery: a cook that falls off the table is carried back by the giant's hand; ingredients that fall off
  or break come back after a short delay; a physics fault reloads the page (settings and progress kept) instead of freezing.
- The "Giant's Breakfast" loop from the prototype: carry egg to the spoon, stomp the handle, egg flies into the pan and
  fries (raw → perfect → brown → burnt), ring the bell to serve, giant reacts.
- The giant: face at the end of the table, reacts to carrying, breaking, flinging, serving.
- Voxel debris and particles with hard caps (40 bodies, 260 particles).
- Synthesised sound (WebAudio): material impacts, cook voices, giant voice. No audio files.
- Settings (sound volume, "show more of the table" zoom, reduced motion, bold player rings) and progress (meals served,
  eggs cracked) saved in localStorage under `giants-kitchen:v1`.
- Dynamic quality: render scale, then shadow size, then a steady 30 fps cap.
- Debug hook `window.__gk` (cooks, props, egg, giant, physics world, quality/fps, camera, toScreen, info) for automated tests.

## Technical decisions

- **Controls: "drag your cook" instead of virtual joysticks (deliberate deviation from brief section 11).**
  Tom chose this on 17 Dec 2026 after the prototype. Reasons: no on-screen controls to learn, works for any number of
  fingers, readable from both sides of the table. A joystick + contextual button scheme can be revisited later if needed.
- **Seating**: players sit on opposite long sides; Red near, Blue far. A finger picks the nearest free cook on screen,
  otherwise the cook of the player on that half of the screen.
- **Hosting**: GitHub + Cloudflare Pages (Tom's choice). The private Claude test link is built with `--mode artifact`,
  which loads three.js and Rapier from jsDelivr instead of bundling them.
- **Physics**: fixed 60 Hz step with interpolation; capsules with locked rotation for cooks; convex/simple colliders only.
- **Rapier WASM** is inlined (rapier3d-compat), so the build is plain static files with no special server headers.
- **Procedural assets only**: voxel models built in code, sounds synthesised. External: Fredoka font (OFL) from Google Fonts.

## Known issues

- Not yet run on a real iPad or Android tablet; real-finger feel, real frame rate and sound are untested (see Testing).
- In headless tests the breakfast loop (spoon launch → egg in pan) succeeded in 3 of 4 scripted runs; in the fourth the
  scripted finger path landed the cook near the spoon's pivot and the egg fell short. Likely a test-path issue, but
  the spoon's "hop onto the handle" targeting deserves a look on a real device.
- Ringing the bell to serve was not reached in the scripted runs (the scripted path to the bell got stuck); serving
  worked in the earlier prototype but has not been re-verified in 0.1.
- Small objects (sugar cubes) get kicked around a lot and end up in the cooks' paths.
- When the camera is zoomed in on the cooks, the giant's face can be off screen.
- Bundle is 2.6 MB (0.9 MB gzipped), mostly three.js + Rapier WASM.

## Testing results (0.1)

All tests ran in headless Chrome 158 (SwiftShader software rendering, 900 × 620) with simulated multi-touch via
Chrome DevTools Protocol. Software rendering runs at about 10–15 fps, so timings and feel are **not** representative.

| Test | Result |
| --- | --- |
| Type check (`tsc`) and production build | Pass |
| Page loads, title screen, start, no console errors | Pass |
| Two cooks grab the egg simultaneously (two touch points) and carry it ~5 units to the spoon | Pass |
| Accidental grabs while walking past objects | Fixed and re-tested (was grabbing sugar cubes / rolling pin) |
| One cook picks up a light object (butter) | Pass |
| Spoon stomp launches egg into pan, frying starts | Pass in 3 of 4 runs (see Known issues) |
| Cook pushed off the table edge → giant's hand returns it to its spawn | Pass (back in ~3 s) |
| Tomato dropped hard → bursts into debris → new tomato appears | Pass |
| Settings panel opens; zoom setting saved to localStorage | Pass |
| Physics crash when a broken prop respawned (double body removal) | Found, fixed, re-tested: no errors in subsequent runs |
| Real tablet, real fingers, sound, 60 fps on device | **Not tested** |

Test scripts: `test/carry.mjs`, `test/misc.mjs`, `test/loop.mjs`, `test/look.mjs`.

## Priorities

1. Feedback from Tom on a real tablet (feel of dragging, grab, carry speed, camera).
2. QA approval of 0.1.
3. Fix whatever QA and the device test find before starting 0.2.

## Next milestone

**0.2** as defined in the brief's roadmap, starting only after the QA thread approves 0.1.
