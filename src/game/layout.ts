// Where everything stands in the restaurant, seen from above (x across the tablet, z toward Red's side).
// Red sits at +z (bottom of the screen), Blue at -z (top).

export const ROOM = { x0: -11, x1: 11, z0: -8, z1: 8, wallH: 2.4 };
export const COUNTER_H = 1.3;                     // worktop height everywhere
export const VIEW = { x0: -16.4, x1: 15.6, z0: -8.9, z1: 8.9 };

// the front counter: a long worktop on the left, customers on the far side of it
export const FRONT = { x: -11, hx: 0.65, z0: -7.1, z1: 7.1 };
export const SERVE_Z = [-4.3, 0, 4.3];
export const QUEUE_X = -13.1;
export const DINING = { x0: -17.5, x1: -11.7 };

// the drive-thru window on the right, the cart lane outside it
export const WINDOW = { x: 11, z: 0, hz: 1.9 };
export const LANE_X = 14.1;

// the cooking line along the back wall (Blue's side)
export const LINE_Z = -6.95;
export const GRILL = { x: -5.2, z: LINE_Z, hx: 1.4, hz: 0.75 };
export const FRYER = { x: 0, z: LINE_Z, hx: 1.3, hz: 0.75 };
export const FOUNTAIN = { x: 5.2, z: LINE_Z, hx: 1.3, hz: 0.75 };

// ingredient crates along the front wall (Red's side)
export const CRATE_Z = 7.05;
export const CRATES = [
  { kind: 'bun', x: -6.9 }, { kind: 'patty', x: -2.4 }, { kind: 'root', x: 2.4 }, { kind: 'bottle', x: 6.9 },
] as const;
export const CRATE_HX = 1.15, CRATE_HZ = 0.65, CRATE_H = 0.95;

// the assembly table in the middle
export const ISLAND = { x: 0, z: 0, hx: 2.9, hz: 0.95 };
export const ISLAND_SLOTS = [-1.9, 0, 1.9];
