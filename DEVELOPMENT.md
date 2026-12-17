# Giant's Kitchen: development log

## Current version

**0.2, Cooking Fundamentals** (December 2026). Status: QA round 1 fixes done, tested in headless Chrome only, waiting for QA's retest before 0.3.

## Implemented in 0.2

One complete recipe, the **Giant Breakfast**: crack an egg into the pan, slice bread, toast it, butter it, put the fried
egg and the toast on the plate, ring the bell.

- **"Hop on it to make it go"**: every machine is worked by a cook hopping onto a pad (a lever top that sinks when landed
  on). Hop magnets pull a hop onto a pad when the finger is near it, and a finger on a pad never grabs the object lying
  next to it.
- **Chopping station**: a bread board with a loaf that slides along a rail. Push the loaf under the guillotine knife,
  then hop on the knife lever: a slice of 0.6–0.8 units is cut off and topples onto the board. The loaf gets shorter,
  and a fresh loaf arrives when only the heel is left. Fruit, butter and sugar under the blade are chopped into debris
  and come back later. A cook under the blade is knocked aside, not hurt.
- **Toaster**: let go of a slice anywhere near the toaster (within about 6 units) and it slides into the slot. Hop on the
  lever: 5 s later the toast pops out onto the table. Each round goes bread → golden → dark → burnt. Pressing with no
  bread just boings the cook.
- **Butter spreading**: carry the butter (one cook can) and drag it across a slice. Each face has a 10 × 10 butter grid
  that is painted where the butter passes; warm toast slowly melts butter resting on it. The butter shrinks as it is
  used and a new pat appears on the dish when it runs out. Assists: the held butter lifts over a slice instead of
  shoving it, a slice lying flat stays put, and a cook holding the butter steps up onto the toast.
- **Slices settle flat**: a slice left on its edge or propped on something tips itself flat after half a second.
- **Physical egg cracking**: unchanged from 0.1 (spoon catapult; the egg cracks when it lands in the pan, breaks if dropped hard).
- **Frying pan**: the egg fries raw → perfect → brown → burnt. Hop on the pan-handle pad to flip the fried egg out onto
  the plate. The flip is a guided arc (the egg does one full turn in the air), so nothing in the way can knock it off
  course. A new egg appears in the nest 3 s later.
- **Plate**: a plate prop beside the pan; the game knows what is on it (items and any cooks standing on it). Let go of
  toast or a fried egg within about 3 units of the plate's rim and it hops on, over the cook who carried it.
- **Recipe tracking**: an order card at the start, then a strip of six step icons that tick off as they happen (crack,
  slice, toast, butter, plate, serve). Butter counts once a toast is a third covered.
- **Serving**: ring the bell. Cooks on the plate are lifted off first; an empty plate gets a "hmph"; otherwise the food
  flies to the giant, who comments on what was actually on the plate (never a fail state), then an end-of-meal summary
  card with a title and stats, and a "Cook another breakfast" button.
- **Camera**: tilted a little more than in 0.1 (Tom's choice), still mostly top-down. It moves 5× slower while fingers
  are down, so finger targets don't drift.
- **Cook recovery**: a cook stuck on an edge (not grounded, almost not moving for 0.45 s) is treated as standing.
- **Grabbing**: stricter, to stop accidental pick-ups: the finger must be nearly still (under 0.8 units/s, or under 1.04
  after resting 0.6 s) and the cook touching the object.
- **QA hook**: `window.__gk.stations()` returns recipe steps, chopping (state, slices cut, loaf length and position),
  toaster (state, timer, rounds), slices (toast stage, butter coverage 0–1, position, held), butter left, pan (on, time,
  doneness), plate contents and serving state. `__gk.makeSlice`, `__gk.setToast`, `__gk.tipPan`, `__gk.recipe`,
  `__gk.PAN`, `__gk.PLATE` help set up scenes.
- Layout: rolling pin and a strawberry moved out of the toast landing area and the walk to the pan handle. Slices are
  0.6–0.8 thick and topple gently so they stay on the board.

## QA round 1 fixes (0.2)

QA's first verdict was "not yet": the whole breakfast could not be finished in one finger-only run. Fixed:

- **Cut slices** now flip off the board on a scripted arc and land flat on a clear spot in front of the board, on the
  cooks' side (first free of three spots), instead of sliding to the far table edge behind the loaf.
- **Grab targeting** prefers a slice over the loaf, and when the finger is inside two things the one whose middle is
  nearer wins (the egg, not the butter lying beside it).
- **Still fingers count as still**: grab speed is now measured from the finger's own motion on the glass, so the camera
  gliding under a resting finger no longer stops a grab. This was why the two-cook egg grab failed.
- **Camera** keeps fresh slices and popped toast in frame for 8 s, until someone picks them up.
- **Spoon bowl assist**: let go of the egg within about 3.4 units of the spoon and it rolls into the bowl, over the
  cooks; a cook standing in the bowl hops out to make room.
- **Spoon power**: full power over most of the handle (not just the outer end), and the aim nudge from where the egg
  sits in the bowl is capped so a full stomp always lands in the pan.
- **Butter**: a flat slice resists being shoved (strong damping), and a cook can no longer stand on the butter it is
  holding (ground rays ignore held objects). The butter smear is wider (5 × 5 cells) and the pat lasts longer.

## Known issues (0.2)

- Not yet run on a real tablet (see Testing). Butter scrubbing, lever hops and the feel of the assists need a real-finger check.
- My own one-take script (`test/breakfast.mjs`) is less robust than QA's adaptive one (it doesn't retry a step), so it
  can still stop at a step when a finger path misses. QA's script is the one-take reference now.
- A stomp right next to the spoon's pivot still launches short and splats the egg on the table (by design: stomp the end).
- Toast now pops onto a fixed clear spot of the table (aimed arc) after it landed on the mixing bowl and a cook in
  earlier runs. Checked in one run since (landed flat at 7.7, 1.2 and was buttered to 0.82); a cook standing there
  will still catch it.
- Bundle is 2.6 MB (0.9 MB gzipped).

## Testing results (0.2)

Headless Chrome (SwiftShader software rendering, 900 × 620, about 10–15 fps) with simulated multi-touch over the Chrome
DevTools Protocol. Finger paths are now paced by the real clock. Timings and feel are **not** representative of a tablet.

| Test | Result |
| --- | --- |
| **Whole Giant Breakfast, fingers only, one run** (QA's `qa02-onetake.cjs`, unmodified, final build) | **Pass 3 of 3**: all six steps ticked each run, served in 3 to 4.5 min, 0 errors. Logs in the project files under `qa/v0.2/dev-retest/` |
| Type check and production build | Pass |
| No page errors during any 0.2 run | Pass (0 errors in every run) |
| Blue pushes the loaf along its rail under the knife | Pass in every one-take run |
| Red hops on the knife lever, a slice is cut, loaf shortens, "slice" step ticks | Pass in every one-take run |
| Blue grabs the slice and carries it to the toaster, it slides in | Pass in most of 7 one-take runs. Failed twice when the slice was let go just outside the assist radius (widened from 5.2 to about 6 units after that) and once when Blue did not pick up a slice lying at the table edge |
| Red hops on the toaster lever, toast pops golden after 5 s, "toast" step ticks | Pass whenever the slice was loaded |
| Red carries the butter and scrubs a toast, "butter" step ticks | Pass: coverage 1.0 in the isolated test, 0.42 to 0.63 in the 4 one-take runs where the toast lay flat on the table. Failed when the popped toast landed on another prop; the pop is now aimed at a clear spot |
| Egg in spoon, Blue stomps the handle, egg cracks into the pan, frying starts | Pass in the isolated test and in most one-take runs; a short stomp sometimes drops the egg on the table |
| Blue hops on the pan handle when the egg is done, fried egg lands on the plate | Pass 3 of 3 (`test/flip.mjs`) and in the one-take run with the guided arc; before it, it missed the plate in 2 one-take runs |
| Red carries a toast across the table and lets go beside the plate, toast ends on the plate | Pass (`test/plate.mjs`) with the plate assist; failed twice before it |
| Toast + fried egg on plate, bell rung, food flies to giant, verdict, summary card | Pass (`test/serve.mjs`: "Michelin Star-ish", all six steps ticked) |
| Empty plate + bell: giant says "hmph", no summary | Pass |
| Real tablet, real fingers, sound, 60 fps on device | **Not tested** |

Test scripts: `test/breakfast.mjs` (whole meal in one take, `ONLY=chop,toast,...` to run parts), `test/serve.mjs`
(pan flip, plate and bell from a placed setup), `test/flip.mjs` (pan flip repeated, `N=4`), `test/plate.mjs` (carry toast to the plate), `test/fingers.mjs` (per-cook finger driver), plus the 0.1 scripts.

## Priorities

1. QA approval of 0.2.
2. Real-tablet check of butter scrubbing, lever hops and the plate/bell.
3. Make the toast pop and spoon launch land more predictably.

## Next milestone

**0.3** as defined in the brief's roadmap, starting only after the QA thread approves 0.2.

## Technical decisions (all versions)

- **Controls: "drag your cook" instead of virtual joysticks (deliberate deviation from brief section 11).**
  Tom chose this on 17 Dec 2026 after the prototype. Reasons: no on-screen controls to learn, works for any number of
  fingers, readable from both sides of the table. A joystick + contextual button scheme can be revisited later if needed.
- **Seating**: players sit on opposite long sides; Red near, Blue far. A finger picks the nearest free cook on screen,
  otherwise the cook of the player on that half of the screen.
- **Hosting**: GitHub + Cloudflare Pages (Tom's choice). The private Claude test link is built with `--mode artifact`,
  which loads three.js and Rapier from jsDelivr instead of bundling them.
- **Physics**: fixed 60 Hz step with interpolation; capsules with locked rotation for cooks; convex/simple colliders only.
- **Rapier WASM** is inlined (rapier3d-compat), so the build is plain static files with no special server headers.
- **Camera** (0.2): Tom chose "top-down, a bit more tilt" over a three-quarter view. `camTilt` 0.3 → 0.42 rad.
- **Machines are worked by hopping on pads** (0.2): the same "hop onto it" gesture as the spoon and bell, so there is still
  no button or extra control to learn.
- **Procedural assets only**: voxel models built in code, sounds synthesised. External: Fredoka font (OFL) from Google Fonts.


---

# History

## Version 0.1, Tiny Kitchen Prototype

### Implemented in 0.1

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

### Known issues (0.1)

- Not yet run on a real iPad or Android tablet; real-finger feel, real frame rate and sound are untested (see Testing).
- In headless tests the breakfast loop (spoon launch → egg in pan) succeeded in 3 of 4 scripted runs; in the fourth the
  scripted finger path landed the cook near the spoon's pivot and the egg fell short. Likely a test-path issue, but
  the spoon's "hop onto the handle" targeting deserves a look on a real device.
- Ringing the bell to serve was not reached in the scripted runs (the scripted path to the bell got stuck); serving
  worked in the earlier prototype but has not been re-verified in 0.1.
- Small objects (sugar cubes) get kicked around a lot and end up in the cooks' paths.
- When the camera is zoomed in on the cooks, the giant's face can be off screen.
- Bundle is 2.6 MB (0.9 MB gzipped), mostly three.js + Rapier WASM.

### Testing results (0.1)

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
