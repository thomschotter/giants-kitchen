# Dragon's Drive-Thru: development log

## Current version

**0.1, first playable** (17 December 2026, branch `fantasy`). Tested in headless Chrome only.

On 17 Dec 2026 Tom pivoted the project from *Giant's Kitchen* to a fantasy fast-food restaurant with drive-thru and
front-counter orders, fantasy customers, magical cooking and split-screen minigames, keeping two-player co-op cooking
on one tablet at the core. He approved the plan in [DESIGN.md](DESIGN.md) and chose **cozy rush**: patience only
changes tips, nobody walks out and a night can't be lost. Giant's Kitchen 0.4 is kept on `v0.4-dev` (0.3 on `main`).
There is no separate QA reviewer any more, so I test each version myself.

## Implemented in 0.1

- **Restaurant** (voxels, built in code): stone-flagged kitchen, plank dining hall with candle-lit tables, cobbled
  drive-thru lane with a lamp post and a dragon sign, timber-and-plaster walls with night-blue windows, a low front
  wall so nothing hides the cooks. Warm key light, cool window fill, two lantern lights, and glowing stations.
- **Stations**: four ingredient crates (moon buns, ember patties, mana roots, empty bottles); the dragon grill with a
  dozing dragon that snores smoke; the green cauldron fryer (a root becomes Mana Fries after 6 s); the potion fountain
  with a floating crystal; the assembly table with three spots (a bun and a grilled patty become a Dragon Burger).
- **Controls**: drag your cook; rest the finger to pick up or to work a station; lift to put down in the spot nearest
  the finger; flick to toss (aimed passes to the partner, who catches with a finger down). A ring in the player's
  colour shows what a rest would pick up, or where a lift would put the item.
- **Customers**: elf, dwarf and orc, built from voxels. Walk-ins queue at three counter spots; one cart at a time,
  pulled by a lizard, comes to the drive-thru window. Each shows a picture bubble with a patience ring and face.
  First orders are single items (fries, then a burger), then one to three items.
- **Cozy rush**: price per item plus a tip (3 if served in the first half of their patience, 1 in the next part, 0
  after; plus up to 2 for how well it was made). Nobody leaves.
- **Minigames in a dynamic split screen**: putting a raw patty on the grill or a bottle at the fountain (or resting
  a finger there later) opens the minigame in that player's half. Red's half is the bottom, Blue's the top, turned to
  face Blue. The restaurant squeezes into the rest; with both in minigames each half is a minigame. Halves slide
  (instant with Reduced motion).
  - **Grill flip**: tap to wake the dragon, tap to flip when the bar is in the green zone, twice. Early or late
    still works; it only lowers the quality a little. Left too long, it flips itself.
  - **Potion stir**: stir in circles (3.5 turns); the potion turns from blue to pink and fizzes.
- **Night**: about five minutes, shown as a moon dial with the coin count on the dining-hall edge. Then the doors
  close; when everyone is served, a summary card shows food money, tips, happy customers and the happiest moment.
- **Kept from Giant's Kitchen**: cook models and animations (walk, carry, throw, catch, celebrate, idle fidgets,
  hat spring), synthesised sounds and music, settings, dynamic resolution.
- **Test hook** `window.__gk`: `state()`, `actions()`, `gameLog()`, `hints()`, `release()`, `anims()`, `perf()`,
  `audio()`, `shakes()`, `info()`, plus setup helpers (`spawn`, `openGame`, `setShiftTime`).

## Testing results (0.1)

Headless Chrome (SwiftShader software rendering, about 5 to 15 fps) with simulated multi-touch over the Chrome
DevTools Protocol. Not representative of a tablet.

| Test | Result |
| --- | --- |
| Type check and production build | Pass |
| `test/fries.mjs`: Red takes a root from the crate, walks round the table, drops it in the cauldron, waits, picks up the fries and serves the first customer | Pass (the first try failed because my script walked Red straight into the assembly table, which then took the root; the script now walks round it) |
| `test/burger.mjs`: both players at once. Red grills a patty (minigame in the bottom half), Blue stirs a potion (top half); Red builds a burger; both serve | Pass: grill quality 0.9, potion 1.0, burger made, 2 customers served (counter and drive-thru), 0 errors |
| `test/toss.mjs`: Red flicks a bun toward Blue, who catches it | Pass (flick sent with synthetic 16 ms timestamps; a live flick is too slow in headless Chrome) |
| `test/shift.mjs`: the night closes and the summary appears | Pass |
| Real tablet, real fingers, sound, frame rate | **Not tested** |

## Known issues (0.1)

- Seen from above, the cooks and customers are small and read mostly as hats and heads. The camera is the
  top-down view with a slight lean from Giant's Kitchen; a closer or more tilted view would show them better but
  favours one side of the table. Worth deciding with Tom after he has played it.
- The summary card and the title face Red's side only.
- Items left on the floor can be kicked around only by being picked up (cooks pass through them).
- No way to leave a minigame early (each takes about 5 to 10 seconds).
- Nothing throws an order away: a wrong item has to be put somewhere (the assembly table has three spots).
- Bundle is about 2.8 MB (1 MB gzipped), mostly the physics engine.

## Next steps

1. Tom plays it on a tablet: camera distance, readability of the bubbles, how the split screen feels.
2. More menu items and minigames, more races, upgrades between nights (to plan with Tom).

## Technical decisions (Dragon's Drive-Thru)

- **Snap-to-spot carrying** instead of Giant's Kitchen's physics carrying: at this scale food is small, and fast
  food needs reliable, readable placement. Dropped items still have physics.
- **Split screen with one canvas** and scissored viewports, so the restaurant keeps running under the minigame.
- **Blue's minigame camera is rolled 180 degrees** rather than mirrored, so both players see the same picture the
  right way up from their own side.
- **The minigame opens when the raw patty or bottle is put down at the station**, so the most common flow needs no
  extra gesture; resting a finger on the station also works (for food someone else put there).

---

## Giant's Kitchen (before the pivot)

### Status when the project pivoted

**0.4, Visual and Audio Polish** (in progress, December 2026, branch `v0.4-dev`). 0.3 was approved by QA on c2ad41b
and merged into `main`. Tested in headless Chrome only.


### Implemented in 0.4 (in progress)

Goal from the brief: "the visual quality and game feel of a polished indie title". Branch `v0.4-dev`.

**QA leftovers from 0.3**
- The rolling pin moved out of its cramped spot to (9.7, 1.1), turned along the table.
- A sugar cube resting on the butter no longer wins the grab over the butter (a small penalty for sugar that sits
  higher than 0.6).
- A slice carried on its own is turned gently flat, like a tray, instead of dragging on its edge.

**Audio** (all synthesised in code, no audio files)
- Music: a gentle plucked-guitar loop (Karplus-Strong strings, C Am F G C Em F G at 76 BPM, a little swing and
  timing jitter, a soft room reverb). Starts with "Let's cook!".
- Ambience: a low kitchen room tone and an occasional bird outside the window (every 12 to 30 s).
- New **Music** volume slider in Settings, separate from Sound (saved; default 0.5).
- New sounds: a throw whoosh, a squeak when a cook skates on butter, a salt/pepper trickle, a whirr while the lift
  moves. Prop impacts are logged by material for QA.

**Animation**
- Throw: an overarm swing of the free arm. Catch: arms out, then hugged in.
- Slip: arms windmill and the body wobbles while skating on butter.
- Idle fidgets after standing still for about 2.5 s: looking around, rocking on the heels, or straightening the hat.
- Breathing while idle, a lean into a run, and the tall hat lags behind speed changes on a small spring.

**Food and kitchen effects, lighting**
- The toaster casts a flickering warm light on the table while toasting.
- The stove burner glows (brighter while frying).
- Frying egg: soft steam while it cooks, golden oil droplets spitting over the rim; smoke when it browns (as before).

**Camera**
- A small, fast-fading jolt only for big moments: the knife chopping the loaf, something breaking, a long fall, a
  heavy prop landing hard. Off with Reduced motion (or the system setting). The old shake on the knife chop ignored
  Reduced motion; it now goes through the same switch. The view itself stays top-down with Tom's tilt; a question about
  a three-quarter view is with Tom.

**Menus**
- Title screen: an illustrated breakfast plate with rising steam and the two cooks hopping beside it; the start button
  gives a little wiggle now and then. All still with Reduced motion.

**QA hooks** (`window.__gk`)
- `perf()`: fps, pixel ratio, shadow-map size, 30 fps cap, quality tier.
- `audio()`: context state, volumes, how many times each sound played, the last 20 sounds, music state.
- `anims()`: per cook, the current animation state and a log of changes (idle, fidget, walk, carry, strain,
  team-carry, throw, catch, slip, hop, tumble, flung, celebrate, rescued).
- `shakes()`: each camera jolt with its strength.

### Testing results (0.4 so far)

Headless Chrome (SwiftShader software rendering, about 5–15 fps) with simulated multi-touch. Not representative of a
tablet.

| Test | Result |
| --- | --- |
| Type check and production build | Pass |
| QA's `qa02-onetake.cjs` (whole Giant Breakfast, fingers only, unmodified) | Pass 1 of 1 (all six steps, 205 s, 0 errors) |
| `test/toss.mjs` | Pass; the thrower's log shows `throw`, the catcher's `catch` |
| `test/mess.mjs`, `test/lift.mjs`, `test/plate.mjs`, `test/flip.mjs` (4 of 4), `test/serve.mjs`, `test/hints.mjs` | Pass |
| Idle fidgets appear in `anims()` after standing still | Pass |
| Music: context running, notes scheduled, music volume applied | Pass (checked by hook; I can't hear it) |
| Camera jolt on the knife chop, none with Reduced motion on | Pass (`shakes()`) |
| Real tablet: frame rate with the two new lights, music balance, feel of the animations | **Not tested** |

### Known issues (0.4 so far)

- Nobody has listened to the music or the new sounds on real speakers yet; the levels were set by reasoning
  about the existing sound effects, not by listening.
- Two extra point lights (toaster, burner) add some shading cost on every surface; not yet measured on a tablet.
- From 0.3, still open: a cook can stay perched on the shelf corner; the near-left corner sits partly under the
  recipe strip on narrow screens.

### Priorities

1. A real-tablet session (Tom): frame rate, music and sound balance, flick speed for tossing, hint visibility.
2. Tom's answer on the camera (keep top-down with a tilt, or try three-quarter).
3. QA review of 0.4.

### Next milestone

**0.5, Recipe Expansion** as defined in the brief's roadmap, starting only after the QA thread approves 0.4.

### Technical decisions (all versions)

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
- **Tossing is a flick on release** (0.3): no new gesture or button. The finger's speed over the last moment before
  it leaves the glass decides: still = put down, fast = throw. Throws toward the partner are aimed at them (a guided
  arc), so a pass works even when the flick is rough.
- **A finger held still pins its cook** (0.3): after 0.25 s without moving, the cook's target stays fixed in the
  kitchen instead of following the screen point while the camera glides. Needed so a cook can stand on a pad and hold
  it; before, the cook crept away (camera follows cook, screen point follows camera).
- **The finger reads the table at the cook's height** (0.3): a cook up on the shelf follows the finger, not a point
  1 unit below it.
- **Mess never punishes** (0.3): no score loss, only a playful mess rating on the summary card and a giggle from the
  giant. Butter on the table makes cooks skate for a moment; they don't fall.
- **Music is synthesised too** (0.4): plucked strings from a Karplus-Strong delay line, so no audio files or
  licences are needed. Music has its own volume, separate from sound effects.
- **Camera jolts are rare and small** (0.4): only big moments, never for ordinary bumps, and none with Reduced motion.
- **Procedural assets only**: voxel models built in code, sounds synthesised. External: Fredoka font (OFL) from Google Fonts.


---

---

## Giant's Kitchen history

### Version 0.3, Cooperative Kitchen

#### Implemented in 0.3

Goal from the brief: make cooperation genuinely enjoyable for two non-gamers.

- **Ingredient tossing and catching** (`src/interact/toss.ts`): while holding something light (up to 3.5 mass: butter,
  slices, garnish, sponge, sugar), flick the finger off the glass faster than 5 units/s and the cook throws it the
  way the finger went, 2 to 8 units far. If the flick points within 45° of the other cook (1.5 to 15 units away) the
  throw is aimed to land just in front of them at hand height. If their finger is down and their hands are free, they
  catch it when it comes within 1.7 units. Heavy things (egg, loaf) can't be thrown.
- **Cooperative lever: the garnish lift** (`src/stations/lift.ts`): a tall spice shelf (too high to hop onto) with a
  lift platform beside it and a brass hold-pad a few steps away. While a cook stands on the pad, the lift rises to the
  shelf top (about 2.5 s); step off and it sinks back. The other cook rides up, picks up parsley or a cherry tomato and
  tosses it down. A low lip keeps the garnish from rolling off the shelf. This is the first mechanism that needs one
  cook to hold while the other acts.
- **Mess system** (`src/world/mess.ts`): splatted eggs, butter carried over the bare table, salt and pepper spilled from
  a toppled shaker, crumbs from chopping and squashed fruit become mess spots (each kind capped). Walking through egg
  leaves yellow footprints for a few seconds (they fade). Butter makes a cook skate (weak steering for 0.7 s, no fall).
  Push or carry the **sponge** across a mess to clean it. Mess only feeds a playful **mess rating** on the summary card
  (from "Suspiciously Spotless" to "A Kitchen Legend", with thanks for any tidying).
- **More physical objects**: salt and pepper shakers are now real props (heavy base, topple if shoved, spill when
  lying down), a sponge, the garnish, and the rolling pin has two **handles**: two cooks each take one end
  (grab points, the first general "shared utensil" support).
- **Carrying stability**: a two-cook carry tolerates 1.6× more stretch before a cook loses grip; a cook's ground check
  ignores anything it holds (no more standing on your own butter).
- **Contextual targeting hints** (`src/ui/hints.ts`): while a finger is down, a ring in the cook's colour appears under
  the thing the cook will grab and closes into a full circle as the finger settles (the same 0.2 s rule the grab
  uses). Over a pad or lever a bobbing arrow shows the cook will hop on instead. Nothing shows without a finger down.
- **The giant's first reactions** (`src/world/reactions.ts`): faces plus short lines (rate-limited to one every 6 to 10 s,
  no repeats per meal) for catches, butter slips, tidying, lift rides, team carries, flights, the first egg splat, the
  first sizzle and first toast, spilled salt. The serving verdict now also says whether the egg is **on the toast or
  beside it** and praises **garnish** (and a new summary title, "Garnish Royalty").
- **Meal assembly and serving**: verdict lines as above; up to four lines. The plate assist and other launch assists
  now lift the item clear before throwing (a flat toast launched off the table used to lose most of the throw).
- **QA leftovers from 0.2**: a cut slice re-picks a free landing spot halfway through its arc and its speed is capped for
  0.6 s after landing (it was sometimes flung or came to rest on a cook); the shortened loaf no longer starts with the
  blade inside it, which shoved it back down the rail after each cut.
- **Fixes found while building**: a finger held still no longer lets its cook creep away as the camera glides (this
  made holding a pad impossible); the finger maps to the table at the height the cook stands on; flat slices only get
  the "stay put" damping when actually resting on something (it used to stop mid-air plate assists).
- **No climbing what you're reaching for**: a cook whose finger rests on something to pick up no longer auto-hops onto
  it when blocked (Red sometimes ended up standing on the butter pat, unable to grab it; this could happen in 0.2 too).
- **Layout**: the lift and shelf sit behind the spoon, clear of the plate, with the hold pad beside the bread board out of the walkways; shakers moved to the near-left corner; the
  tomato moved out of the walkways.
- **QA hooks** on `window.__gk`: `mess()` (live spots by kind, totals made/cleaned, slips, footprints, rating, spot
  positions), `tosses()` (every throw: who, what, aimed at whom, caught, distance), `lift()` (height, held, who holds,
  riders, rides, pad state, garnish on shelf and positions), `hints()` (per cook: grab/hop/none, target, settle 0–1),
  `giantLog()` (every reaction: time, event, mood, line, including the serving verdict).

#### QA round 1 fixes (0.3)

QA's first verdict on 5b7535d was "not yet": two mess effects could not happen with fingers only. Fixed:

- **Butter slip**: the smear needed the held butter below y 0.75, but a carried butter rides at 1.2–1.35. Now butter
  carried over the bare table (not over a slice or its dish) leaves a buttery trail, one spot every 1.8 units, and a
  cook running over it skates.
- **Salt spill**: the heavy-based shakers could not be tipped by a cook. Now a shaker topples when a cook runs into it
  (moving toward it faster than 1.2 units/s within 2 units) or drags it more than 0.6 units. A shaker leaning on
  something (up below 0.7) counts as tipped. It spills up to 3 little heaps, and after 12 s on its side the giant
  stands it back up (it drops back in at its spot).
- New finger-only test `test/mess.mjs`: Red carries the butter across the table (trail appears), Blue runs across the
  trail (slip), Blue runs into the salt shaker (topples, spills; up to 3 tries), Red grabs and pulls the pepper shaker
  (topples, spills). **Pass 4 of 4.**
- QA's heads-up about `fingers.mjs` `lift()`: checked with two fingers down. Sending `touchEnd` naming only the lifted
  point releases exactly that cook and the other stays down (a test that lifts Red, moves Blue, re-presses Red, then
  lifts Blue showed the right cook released each time). Sending the remaining points instead released the wrong
  finger, so the driver keeps naming the lifted point. `liftAll()` no longer errors when no finger is down.
- Regression after the fixes: QA's `qa02-onetake.cjs` 2 of 2 (204 s and 199 s, all six steps, 0 errors); toss, lift,
  hints, plate, serve pass.
- Not changed yet (QA's non-blocking notes): a carried toast standing on its edge drags along, the rolling pin's spot is
  boxed in at one end, a sugar cube lying on the butter can be grabbed instead of the butter.

#### QA round 2 fixes (0.3)

QA's retest of 3a8809c: both mess fixes worked, but passing the butter was caught 0 of 4 in their toss scenario. I could
not reproduce that exact failure (their scenario passed 2 of 2 on 3a8809c here, also with the CPU slowed 2.5×), but
tracing their scenario on my side found real causes, fixed:

- **A catch could be logged with nobody holding the item**: the catch grabbed the item where it was, up to 1.7 units
  away, and the grab could find no hold point or be yanked out of the hands by the spring. Now a caught item is placed
  in the catcher's hands (0.6 in front, hand height, stopped), the grab falls back to the item's middle, and
  `caught: true` is only recorded when the catcher really holds it.
- **No butter trail at the partner's feet** (within 3 units of the cook not holding it), and **a cook standing still
  doesn't skate** (slips need a speed above 0.8), so a catcher waiting on a smear keeps its footing.
- **Shaker stood back up** by moving the same physics body (position, rotation, speeds reset) instead of removing and
  re-creating it, the path QA suspected in a one-off Rapier panic.
- In QA's toss scenario the catcher waits at about (-4.5, 7.4), on top of the wooden spoon and near the sugar cubes. In
  my runs of it (with a release log added), every remaining miss was Blue already holding the spoon or a sugar cube when
  the pass arrived (a cook with full hands can't catch). Their scenario: 4 of 6 with the final build, the 2 misses both
  that case.
- Regression: `test/mess.mjs`, toss, lift pass; QA's `qa02-onetake.cjs` 1 of 1 (215 s, all six steps, 0 errors).

#### Known issues (0.3)

- Nothing in 0.3 has been tried on a real tablet: tossing in particular depends on how fast real flicks are
  (threshold 5 units/s, a guess), and the hint ring size/visibility needs a real-screen check.
- The shakers look very tall from the tilted camera and the near-left corner is partly under the recipe strip on
  narrow screens.
- A cook that walks off the shelf edge sometimes stays perched on the corner until dragged again.
- A slice carried standing on its edge drags along the table behind the cook instead of being lifted (seen in
  `test/plate.mjs`, same in 0.2); the plate assist still gets it onto the plate.
- `test/flip.mjs` occasionally misses its first round because Blue reaches the pan handle late (test timing, 1 of 12
  rounds in my runs).
- Bundle is 2.6 MB (0.9 MB gzipped).

#### Testing results (0.3)

Headless Chrome (SwiftShader software rendering, about 10–15 fps) with simulated multi-touch over the Chrome DevTools
Protocol. Timings and feel are **not** representative of a tablet.

| Test | Result |
| --- | --- |
| Type check and production build | Pass |
| **Whole Giant Breakfast, fingers only** (QA's `qa02-onetake.cjs`, unmodified) | **Pass 2 of 2 on the final build** (all six steps, 192–193 s, 0 errors). Earlier 0.3 builds: 4 of 6 (a seventh was discarded because I rebuilt mid-run); one run failed at plating because the toast snagged on the lift pad (pad moved out of the walkway) and one because Red climbed onto the butter instead of grabbing it (fixed, see below). Logs in the project files under `qa/v0.3/dev-runs/` |
| Toss: Red picks up the butter and flicks it toward Blue, Blue (finger down) catches it (`test/toss.mjs`) | Pass; giant says a catch line, logged in `giantLog()` |
| Lift: Red steps on the platform, Blue holds the pad, lift rises with Red, Red grabs the parsley on the shelf and flicks it down to Blue, Blue steps off and the lift comes down (`test/lift.mjs`) | Before the last fix: 9 of 12 runs passed. In the miss I inspected, Red boarded on the way up and the ride counter (checked only at the moment the lift arrived) missed it; now a rider counts whenever they are up top. After the fix: 5 of 5 |
| Hints: grab ring closes on the butter before the grab, hop arrow shows on the way to the pad (`test/hints.mjs`) | Pass |
| A cook holding a pad stays on it for 6 s with the camera moving | Pass (was drifting off before the fix) |
| Plate carry (`test/plate.mjs`), pan flip (`test/flip.mjs`), serve (`test/serve.mjs`) regressions | Pass (flip 4 of 4 in the last run, see known issues) |
| Mess: salt spill from a toppled shaker counted, rating shown on the summary card | Pass (seen while the shakers were placed badly; they now stand) |
| Butter slip and shaker spills with fingers only (`test/mess.mjs`, after QA round 1) | Pass 4 of 4 |
| Sponge cleaning, egg footprints | Implemented; QA checked both; no automated test of my own yet |
| No page errors in any run above | Pass |
| Real tablet, real fingers, sound, 60 fps on device | **Not tested** |

New test scripts: `test/toss.mjs`, `test/lift.mjs`, `test/hints.mjs`; the flick helper in `test/fingers.mjs` sends
CDP touch events with synthetic timestamps 16 ms apart, because headless Chrome can't move a finger fast enough live.


### Version 0.2, Cooking Fundamentals

Approved by QA on commit 19faad0.

#### Implemented in 0.2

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

#### QA round 1 fixes (0.2)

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

#### Known issues (0.2)

- Not yet run on a real tablet (see Testing). Butter scrubbing, lever hops and the feel of the assists need a real-finger check.
- My own one-take script (`test/breakfast.mjs`) is less robust than QA's adaptive one (it doesn't retry a step), so it
  can still stop at a step when a finger path misses. QA's script is the one-take reference now.
- A stomp right next to the spoon's pivot still launches short and splats the egg on the table (by design: stomp the end).
- Toast now pops onto a fixed clear spot of the table (aimed arc) after it landed on the mixing bowl and a cook in
  earlier runs. Checked in one run since (landed flat at 7.7, 1.2 and was buttered to 0.82); a cook standing there
  will still catch it.
- Bundle is 2.6 MB (0.9 MB gzipped).

#### Testing results (0.2)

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

### Version 0.1, Tiny Kitchen Prototype

#### Implemented in 0.1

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

#### Known issues (0.1)

- Not yet run on a real iPad or Android tablet; real-finger feel, real frame rate and sound are untested (see Testing).
- In headless tests the breakfast loop (spoon launch → egg in pan) succeeded in 3 of 4 scripted runs; in the fourth the
  scripted finger path landed the cook near the spoon's pivot and the egg fell short. Likely a test-path issue, but
  the spoon's "hop onto the handle" targeting deserves a look on a real device.
- Ringing the bell to serve was not reached in the scripted runs (the scripted path to the bell got stuck); serving
  worked in the earlier prototype but has not been re-verified in 0.1.
- Small objects (sugar cubes) get kicked around a lot and end up in the cooks' paths.
- When the camera is zoomed in on the cooks, the giant's face can be off screen.
- Bundle is 2.6 MB (0.9 MB gzipped), mostly three.js + Rapier WASM.

#### Testing results (0.1)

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
