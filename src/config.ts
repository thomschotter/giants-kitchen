// Every gameplay number in one place, so feel can be tuned without hunting through systems.
export const CFG = {
  g: 18,
  dt: 1 / 60,

  // tiny cooks
  cookScale: 1.9,
  cookMass: 1,
  walk: 6.8,
  accel: 55,
  airAccel: 8,
  hopMin: 0.35,          // smallest ledge worth hopping onto
  hopMax: 2.0,           // tallest ledge a cook can hop onto
  hopReach: 2.8,

  // grabbing and carrying
  strength: 90,          // newtons of lift one cook has (an 8 kg egg weighs 144 N: it takes two)
  sideStrength: 0.55,    // sideways pull as a fraction of strength
  springK: 70, springC: 9,
  leash: 0.32, leashHard: 0.8, grabReach: 0.4, grabAimSpeed: 0.8, grabDwell: 0.6,
  slip: 1.4,
  tossSpeed: 5,          // finger speed (table units/s) at lift-off that counts as a flick
  tossMaxMass: 3.5,      // only light things fly

  // the world
  table: { x0: -14, x1: 14, z0: -9, z1: 9 },
  fallY: -4,

  // camera
  camMinWidth: 15,       // never zoom closer than this many units across
  camMargin: 4.5,
  camTilt: 0.42,         // mostly top-down, leaning a little so walls and people read as 3D
  camFov: 32,
  camSmooth: 2.2,

  // effects
  maxDebris: 40,
  maxParticles: 260,
};
export const CH = 0.617 * CFG.cookScale; // cook centre height above its feet
