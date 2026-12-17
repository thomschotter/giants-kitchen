# Dragon's Drive-Thru

A cozy co-op cooking game for two people sharing one tablet (working title). Run a fantasy fast-food joint at night:
a sleepy little dragon heats the grill, a cauldron does the frying and potions come from a magic fountain. Elves,
dwarves and orcs queue at the front counter, and carts pulled by friendly lizards roll up to the drive-thru window.
When a cook works the grill or the fountain, that player's half of the tablet turns into a close-up minigame while
the other player keeps the kitchen going.

Current version: **0.1, first playable** (see [DEVELOPMENT.md](DEVELOPMENT.md) and the design brief in
[DESIGN.md](DESIGN.md)). This project started as *Giant's Kitchen*; that game is kept on the `v0.4-dev` branch.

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

Lay the tablet flat, landscape, one player on each long side. **Red** sits on the near side, **Blue** on the far side.

- **Move**: put a finger down and drag. Your cook walks to your finger. Both players can drag at once.
- **Pick up**: rest your finger on a crate, an item or a station. A ring in your colour shows what you'll pick up.
- **Put down**: lift your finger. The thing you carry goes into the spot nearest your finger (the ring shows where).
  Away from any spot it drops on the floor, and can be picked up again.
- **Toss**: flick your finger off the glass while carrying something. Flick toward the other cook and it's a pass:
  they catch it if their finger is down.
- **Menu**:
  - **Mana Fries**: a mana root (purple crate) into the green cauldron. Wait a few seconds, then pick up the fries.
  - **Dragon Burger**: an ember patty (red crate) on the dragon grill opens the **grill flip** minigame: tap to wake
    the dragon, tap to flip when the bar reaches the green zone, twice. Then put a moon bun (yellow crate) on the
    middle table and the grilled patty on the bun.
  - **Fizzy Potion**: an empty bottle (crate with bottles) at the blue fountain opens the **potion stir** minigame:
    stir round and round with your finger until it fizzes.
- **Serve**: put the food on the mat in front of the customer at the counter, or on the drive-thru window ledge.
  Their bubble shows what they want and how patient they still are.
- **Cozy rush**: patience only changes the tip. Nobody walks out and the night can't be lost. After about five
  minutes the doors close; serve whoever is still waiting and the night's summary appears.

### Desktop controls (for testing)

- Mouse drag moves the cook nearest the pointer; holding still picks up, releasing puts down. Click in a minigame half
  to tap; drag in circles to stir.
- Settings: the gear button top right (sound, music, reduced motion, bold player rings). Reduced motion turns off the
  split-screen slide, the title animation and the camera jolt. Settings and progress are saved in the browser.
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
2. Pick the `giants-kitchen` repository (the repo keeps its old name for now).
3. Build settings: Framework preset **None** (or Vite), build command `npm run build`, output directory `dist`.
   Environment variable `NODE_VERSION` = `20`.
4. Save and deploy. Every push to `main` then publishes a new version at `https://<project>.pages.dev`,
   and every other branch gets its own preview URL.

## Architecture

```
src/
  main.ts            boot, fixed-step loop, end-of-night summary, test hook (window.__gk)
  config.ts          tuning numbers (speeds, camera)
  game/layout.ts     where everything stands in the restaurant
  game/build.ts      the restaurant in voxels: floors, walls, counter, window, crates, grill, cauldron, fountain, lights
  game/items.ts      carryable items, spots (slots) on worktops and stations, tossing arcs, items on the floor
  game/stations.ts   crates, the grill and fountain (minigame stations), the cauldron fryer, the assembly table
  game/customers.ts  customers, order bubbles, patience and tips, the shift clock, coins
  game/folk.ts       elf, dwarf and orc models, the lizard cart
  game/chef.ts       a cook: movement, carrying, animation
  game/input.ts      multi-touch: fingers drive cooks or play minigames; pick up, put down, toss, hint rings
  game/minigames.ts  grill flip and potion stir, each in its own little scene
  game/view.ts       the dynamic split screen (viewports, sliding halves, dividers)
  game/icons.ts      order icons drawn on canvas
  characters/        the cook model (voxels)
  voxel/mesher.ts    greedy voxel mesher with ambient occlusion
  render/            renderer, lights, dynamic resolution
  physics/world.ts   Rapier world and helpers
  audio/             all sound and music synthesised with WebAudio (no audio files)
  ui/overlay.ts      title screen and settings
test/                headless Chrome scripts that play with simulated fingers
```

- **Physics**: Rapier at a fixed 60 Hz step. Cooks are rotation-locked capsules; counters and stations are boxes.
  Carried and placed items are not physics bodies (they snap to hands and spots); dropped ones are.
- **Split screen**: one canvas, drawn in up to three viewports with scissoring. Minigame scenes have their own
  camera; Blue's is rolled 180 degrees so it reads the right way up from the far side, and touches there are turned
  the same way.
- **All assets are procedural**: models, colours, icons, sounds and music are generated in code. The only external
  asset is the Fredoka font from Google Fonts (SIL Open Font License).

## Performance

- Target 60 fps on a recent iPad / mid-range Android tablet.
- Dynamic quality: if frames run slow the game lowers the render resolution step by step, then the shadow-map size,
  and finally switches to a steady 30 fps rather than stuttering.
- Particles are capped at 260; older ones are recycled first. Items on the floor are the only small physics bodies.
- With a split screen the restaurant and a minigame are drawn in the same frame (two passes).
- Physics colliders are simple shapes (boxes, capsules, convex hulls), never the voxel meshes.
