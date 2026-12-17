# Giant's Kitchen

Tiny cooks. Enormous problems. A 3D voxel physics co-op game for two people sharing one tablet.
You each drag your own little cook around a giant's breakfast table, team up to carry ingredients
far too big for one of you, and cook the giant a proper breakfast: slice the bread, toast it, butter it,
fling an egg into the pan with a giant spoon, flip it onto the plate and ring the bell to serve.

Current version: **0.3, Cooperative Kitchen** (see [DEVELOPMENT.md](DEVELOPMENT.md)).

## Install

Requires Node.js 18 or newer.

```bash
npm install
```

## Commands

| Command | What it does |
| --- | --- |
| `npm run dev` | Dev server with hot reload at http://localhost:5173 (also on your local network, see below) |
| `npm run build` | Type-check and build a self-contained static site into `dist/` |
| `npm run preview` | Serve `dist/` at http://localhost:4173 (and on your network) |
| `npm run typecheck` | TypeScript check only |
| `npm run build:artifact` | Build into `dist-artifact/` with three.js and Rapier loaded from the jsDelivr CDN (used for the private Claude test link only) |
| `npm run test:e2e` | Headless-Chrome scripts with simulated multi-touch. Needs `npm run build && npm run preview -- --port 4173` running, and Chrome (`CHROME_PATH` env var if it's not at `/usr/bin/google-chrome`) |

## How to play

Hold the tablet flat, landscape, one player on each long side. **Red** sits on the near side, **Blue** on the far side.

- **Move**: put a finger on the table and drag. Your cook walks to your finger. Both players can drag at the same time.
- **Grab**: drag onto an ingredient and let your finger rest on it. Your cook grabs it. Lift your finger to let go.
- **Carry together**: heavy things (the egg, the bread) need both cooks holding on. Walk together, they follow.
- **Hop up**: drag onto something low (the spoon handle, the bell, a bowl rim) and your cook hops onto it.
- **Machines**: every machine is worked by hopping on its lever. Drag onto the lever top and your cook hops on.
- **Hints**: while your finger is down, a ring in your colour closes around the thing your cook will pick up (keep the
  finger still until it closes), and an arrow bobs over a lever your cook will hop onto.
- **Toss**: holding something light (butter, a slice, a garnish, the sponge), flick your finger off the glass. It
  flies the way you flicked. Flick roughly toward the other cook and it is passed to them: if their finger is down,
  they catch it.
- **The garnish lift**: one cook stands on the brass pad and stays there; the lift beside the tall shelf rises. The
  other cook rides it up, picks up the parsley or the cherry tomato and tosses it down. Step off the pad and the lift
  comes back down. Garnish on the plate makes the giant very happy.
- **Mess**: splatted egg leaves yellow footprints, butter carried over the bare table leaves a slippery trail, and a
  salt or pepper shaker you run into or drag topples and spills. Push or carry the sponge over a mess to clean it. Mess is never a penalty: the summary card
  just gives the kitchen a mess rating.
- **The giant watches**: he cheers catches, giggles at slips, thanks you for tidying, and comments on the plate
  (egg on toast or side by side, garnish, toast colour, butter).

### The Giant Breakfast

The recipe strip on the left shows the six steps; each one ticks when it happens.

1. **Crack an egg**: two cooks carry the egg to the big spoon and let go; it rolls into the bowl. One cook hops on
   the spoon handle (away from the pivot) and the egg flies into the pan.
2. **Slice bread**: push the loaf along the bread board until its end sticks out under the knife, then hop on the
   knife lever. Keep clear of the blade. The slice flips off onto the table in front of the board.
3. **Toast it**: carry the slice to the toaster and let go anywhere near it; it slides in. Hop on the toaster lever.
   It pops out after a few seconds. Toast it again for darker toast.
4. **Butter it**: one cook carries the butter from its dish and drags it back and forth across the toast. The cook
   climbs onto the toast if needed. Warm toast melts butter that is left on it.
5. **Plate it**: when the egg looks done, hop on the pan-handle pad and the egg flips onto the plate. Carry the toast
   to the plate too.
   For extra praise, fetch a garnish with the lift and put it on the plate as well.
6. **Serve**: hop on the bell. The giant eats, tells you what he thought, and a summary card appears. Press
   "Cook another breakfast" to go again. There is no timer and no failing: any breakfast gets a reaction.
- Fall off the table? The giant's hand puts you back. Lost or broken ingredients come back on their own.

### Desktop controls (for testing)

- **Mouse drag** moves the cook nearest the pointer (or the cook on that half of the screen).
- **Shift held when you release** keeps that cook holding on ("sticky"), so you can then drag the other cook. Click that cook again (without Shift) to release it.
- **Shift + drag** moves both cooks together, which lets one person test two-cook carrying.
- Settings: the gear button top right (sound, music, zoom out, reduced motion, bold player rings). Reduced motion also turns off the camera jolts and the title animation. Settings and progress are saved in the browser's local storage.
- Add `?fps` to the URL for a frame-rate readout.

## Testing on a tablet

On the same Wi-Fi as your computer:

```bash
npm run dev        # or: npm run build && npm run preview
```

Vite prints a `Network:` address such as `http://192.168.1.20:5173`. Open it in Safari on iPad or Chrome on Android.
Hold the tablet landscape. For the best result add it to the home screen (Share → Add to Home Screen) so the browser
bars don't take up room.

## Deployment (Cloudflare Pages)

The game is a static site, so any static host works. The intended setup is Cloudflare Pages connected to this GitHub repository:

1. Sign in at https://dash.cloudflare.com → **Workers & Pages** → **Create** → **Pages** → **Connect to Git**.
2. Pick the `giants-kitchen` repository.
3. Build settings: Framework preset **None** (or Vite), build command `npm run build`, output directory `dist`.
   Environment variable `NODE_VERSION` = `20`.
4. Save and deploy. Every push to `main` then publishes a new version at `https://<project>.pages.dev`,
   and every other branch gets its own preview URL.

## Architecture

```
src/
  main.ts            boot, fixed-step simulation loop, render loop, debug hook (window.__gk)
  config.ts          every tuning number in one place (speeds, strength, camera, limits)
  core/              small math helpers and an event bus
  voxel/mesher.ts    greedy voxel mesher with per-vertex ambient occlusion
  render/            three.js renderer, lights, dynamic resolution, the framing camera
  physics/world.ts   Rapier world, collision groups, ray-cast and launch helpers
  characters/        cook model (voxels) and cook controller (walk, hop, tumble, grab state)
  interact/          props (any physics object that can be grabbed or broken) and grabbing forces
  world/             the kitchen table and ingredients, the giant, the spoon, pan and bell
  stations/          levers/pads, chopping board and knife, bread slices and butter, toaster, plate
  recipes/           recipe steps, order card, serving and the end-of-meal summary, SVG icons
  input/touch.ts     multi-touch / mouse: one finger drives one cook; a quick flick on release tosses
  interact/toss.ts   tossing and catching (aimed at the partner when roughly pointed at them)
  world/mess.ts      mess spots (egg, butter, salt, crumbs, footprints), slips, sponge cleaning, mess rating
  world/reactions.ts the giant's reactions during play, with a history log
  stations/lift.ts   the garnish lift (a cooperative lever) and the garnish
  ui/hints.ts        targeting hints (grab ring, hop arrow)
  fx/                voxel debris and particles, both capped
  audio/sfx.ts       all sounds synthesised with WebAudio (no audio files)
  audio/music.ts     the plucked-guitar music loop and kitchen ambience, also synthesised
  save/storage.ts    settings and progress in localStorage
  ui/overlay.ts      title screen, settings panel, portrait warning
test/                headless Chrome scripts that drive the game with simulated multi-touch
```

Key ideas:

- **Physics**: Rapier at a fixed 60 Hz step, rendering interpolates between steps. Cooks are rotation-locked capsules.
  Grabbing is a strength-limited spring on a point of the object, so weight genuinely matters: one cook's strength
  can't lift the egg, two can.
- **Rendering**: every model is built from voxels in code and greedy-meshed with baked ambient occlusion, which keeps
  draw calls around 80 and triangles around 55k for the whole table.
- **All assets are procedural**: models, colours and sounds are generated in code. The only external asset is the
  Fredoka font from Google Fonts (SIL Open Font License).

## Performance

- Target 60 fps on a recent iPad / mid-range Android tablet.
- Dynamic quality: if frames run slow the game lowers the render resolution step by step, then the shadow-map size,
  and finally switches to a steady 30 fps rather than stuttering.
- Debris is capped at 40 bodies and particles at 260; older pieces are recycled first.
- Physics colliders are simple shapes (boxes, capsules, convex hulls), never the voxel meshes.
