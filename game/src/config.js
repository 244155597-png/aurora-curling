// Aurora Curling — sheet geometry, teams and tuning constants.
// Distances are in metres on a compressed top-down sheet: the hack is on the
// left, the house on the right, so a whole end fits one landscape screen.

export const SHEET = {
  length: 20.5,        // metres, hack end to back boards
  halfWidth: 3.2,      // centre line to side line
  hackX: 1.2,          // delivery point
  hogX: 11.0,          // a stone stopping short of here is removed
  teeX: 16.8,          // centre of the house (the button)
  backX: 18.63,        // back line, tangent to the house
  houseRadius: 1.83,   // 12-foot ring
  stoneRadius: 0.30,   // drawn a little large so stones read at a glance
};

export const TEAMS = [
  { id: 0, name: 'AURORA RED', short: 'RED', handle: '#d7263d', dark: '#8f1626', light: '#ff7a8a' },
  { id: 1, name: 'SOLAR GOLD', short: 'GOLD', handle: '#f2a007', dark: '#9a6400', light: '#ffd166' },
];

export const STONES_PER_TEAM = 8;
export const END_CHOICES = [4, 8, 10];

export const PHYSICS = {
  friction: 0.50,        // m/s^2 sliding deceleration on clean ice
  sweptFriction: 0.42,   // sweeping melts a film of water: the stone runs farther
  curlStrength: 0.11,    // lateral acceleration from the stone's rotation
  sweptCurlFactor: 0.35, // sweeping also holds the stone straighter
  restitution: 0.92,     // granite on granite is lively, take-outs carry
  stopSpeed: 0.045,      // below this a stone is at rest
};

export const DELIVERY = {
  minSpeed: 2.4,         // a soft guard
  maxSpeed: 6.9,         // a firm take-out
  maxAimDegrees: 6,
  chargeSeconds: 1.6,    // hold to charge from guard weight to take-out weight
};

// Weight landmarks shown on the power meter, as release speeds in m/s.
export const WEIGHT_MARKS = [
  { speed: 3.45, label: 'GUARD' },
  { speed: 3.95, label: 'DRAW' },
  { speed: 4.55, label: 'HIT' },
  { speed: 5.60, label: 'PEEL' },
];

export const DIFFICULTIES = [
  { name: 'Club', angleError: 0.55, speedError: 0.045 },
  { name: 'League', angleError: 0.30, speedError: 0.028 },
  { name: 'Skip', angleError: 0.16, speedError: 0.016 },
];
