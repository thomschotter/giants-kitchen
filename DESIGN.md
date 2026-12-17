# Dragon's Drive-Thru: design brief

Working title, easy to change. Pivot from Giant's Kitchen, agreed with Tom on 17 Dec 2026. Giant's Kitchen 0.4 stays
on the `v0.4-dev` branch (0.3 on `main`); the new game is built on the `fantasy` branch.

## The idea

A cozy fantasy fast-food joint, run by two cooks on one tablet. Customers from fantasy races come to the front
counter, and carts pulled by beasts roll up to the drive-thru window. The cooking is magical: a tiny dragon heats the
grill, a cauldron does the frying, and potions are poured from a fountain. When a cook works a station, that
player's half of the screen cuts to a close-up minigame, while the other player keeps the kitchen going.

## Players and controls

- Two players, one tablet lying flat between them, landscape. **Red** sits on the near long side, **Blue** on the far side.
- Same control as Giant's Kitchen: put a finger down and drag, and your cook walks to it. No buttons or joysticks.
- **Pick up**: rest your finger on a crate or an item, and your cook picks it up. A cook holds one thing at a time.
- **Put down**: lift your finger next to a station, a counter spot or the assembly table, and the item goes into the
  nearest free spot. Lifted away from any spot, it is dropped on the floor (it can be picked up again).
- **Toss**: flick your finger off the glass while holding something, and it flies. Flicked roughly toward the other
  cook, it is passed to them, and they catch it if their finger is down.
- **Work a station**: drag your cook onto a station that has something to work on (a raw patty on the grill, an empty
  bottle at the fountain), and that player's half of the screen opens the minigame.

## Split screen

- Normally the whole tablet shows the restaurant from above, framed for both players.
- When Red starts a minigame, the screen splits: the near half (Red's side) becomes Red's minigame, the far half keeps
  showing the restaurant for Blue. When Blue starts one, the same happens mirrored, with Blue's minigame turned to
  face Blue.
- If both play minigames at once, each half shows its own minigame, facing its own player.
- Halves slide open and closed (no slide with Reduced motion).

## Restaurant layout (first version)

Seen from above, inspired by a real fast-food kitchen plan:

- **Middle**: the kitchen. An assembly table in the centre.
- **Back wall (Blue's side)**: the cooking line: dragon grill, cauldron fryer, potion fountain.
- **Front wall (Red's side)**: ingredient crates (moon buns, ember patties, mana roots, potion bottles).
- **Left**: the front counter with three serving spots, and the dining hall beyond it where walk-in customers queue.
- **Right**: the drive-thru window with one serving spot, and the lane outside where carts pull up.
- Look: stone floor, timber beams, lanterns, candles, a hearth glow, night-blue windows. Warm and cozy, built from
  voxels in code.

## Menu (first version)

| Item | How it is made |
| --- | --- |
| **Dragon Burger** | Put an ember patty on the dragon grill and play the **grill flip** minigame (wake the dragon, flip the patty at the right moment). Put a moon bun on the assembly table, then the cooked patty on the bun. |
| **Mana Fries** | Drop a mana root into the cauldron fryer. It bubbles for a few seconds and the fries are ready to pick up. No minigame. |
| **Fizzy Potion** | Take an empty bottle to the potion fountain and play the **potion stir** minigame (stir in circles until it fizzes). |

Orders have one to three items. Serve by putting each item on the customer's serving spot.

## Customers (first version)

- **Elf** (tall, pointed ears, green cloak), **Dwarf** (short, big beard, helmet), **Orc** (big, green-grey, tusks).
- Walk-ins queue at the counter (up to three at once). Carts come to the drive-thru one at a time.
- Each shows a picture bubble of the order and a patience ring.

## Cozy rush (Tom's choice)

- Patience runs down while a customer waits. A happy customer tips more; a grumpy one tips little.
- Customers never walk out, and a shift can't be failed. No game-over screens.
- A shift lasts about five minutes. Then a summary: customers served, coins and tips, the happiest moment.

## Minigames (first version)

- **Grill flip**: the patty sizzles over the dragon's breath. A colour bar shows how cooked the side is. Tap to flip
  when it is golden; after both sides, it's done. Flipping early or late still works (it is just less perfect,
  which lowers the tip a little).
- **Potion stir**: drag your finger round and round in the cauldron. The potion swirls and changes colour; after
  enough turns it fizzes and the bottle fills.

## Keeping from Giant's Kitchen

Rapier physics, voxel mesher, drag-your-cook controls, toss and catch, cook models and animations, synthesised sound
and music, settings (sound, music, reduced motion, bold rings), title screen style.

## Not in the first version

More menu items, more races, customisation, upgrades between shifts, cookbook, more minigames, mess. These come later,
version by version, with Tom's input.
