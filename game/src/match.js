// Match rules: ends, hammer (last-stone advantage), scoring, the five-rock
// free-guard rule, and the computer skip's shot selection.

import { DELIVERY, PHYSICS, SHEET, STONES_PER_TEAM } from './config.js';
import { distanceToButton, isGuard, isInHouse } from './physics.js';

export function makeMatch(totalEnds, difficulty) {
  return {
    totalEnds,
    difficulty,
    end: 1,
    scores: [0, 0],
    endScores: [],          // per-end [red, gold] for the scoreboard strip
    hammer: 1,              // Gold has last stone in end 1; player must steal or force
    stones: [],
    thrown: [0, 0],         // stones delivered this end, per team
    shotNumber: 0,          // 0..15 within the end
    message: '',
  };
}

// The team without hammer throws first; teams then alternate, so the hammer
// team always delivers the final stone of the end.
export function teamToThrow(match) {
  const first = 1 - match.hammer;
  return match.shotNumber % 2 === 0 ? first : match.hammer;
}

export function stonesRemaining(match, team) {
  return STONES_PER_TEAM - match.thrown[team];
}

export function endIsComplete(match) {
  return match.shotNumber >= STONES_PER_TEAM * 2;
}

// Closest stone in the house counts; its team scores one for every stone
// nearer the button than the opponent's best. A blank end scores nothing.
export function scoreEnd(stones) {
  const inHouse = stones
    .filter((s) => s.inPlay && isInHouse(s))
    .sort((a, b) => distanceToButton(a) - distanceToButton(b));
  if (inHouse.length === 0) return { team: -1, points: 0, counting: [] };
  const winner = inHouse[0].team;
  const counting = [];
  for (const stone of inHouse) {
    if (stone.team !== winner) break;
    counting.push(stone);
  }
  return { team: winner, points: counting.length, counting };
}

// Who is counting right now, mid-end (for the HUD "shot stone" marker).
export function currentShotStone(stones) {
  const inHouse = stones.filter((s) => s.inPlay && isInHouse(s));
  if (inHouse.length === 0) return null;
  return inHouse.sort((a, b) => distanceToButton(a) - distanceToButton(b))[0];
}

// Apply an end result: points, then hammer passes to the team that did not
// score. On a blank end the hammer stays where it is.
export function applyEndResult(match, result) {
  const row = [0, 0];
  if (result.team >= 0) {
    match.scores[result.team] += result.points;
    row[result.team] = result.points;
    match.hammer = 1 - result.team;
  }
  match.endScores.push(row);
  return row;
}

export function startNextEnd(match) {
  match.end += 1;
  match.stones = [];
  match.thrown = [0, 0];
  match.shotNumber = 0;
}

export function matchWinner(match) {
  if (match.scores[0] === match.scores[1]) return -1;
  return match.scores[0] > match.scores[1] ? 0 : 1;
}

// Five-rock rule: until five stones have been played, an opponent guard in
// the free-guard zone may not be removed. The caller snapshots positions
// before the shot; if a protected guard has been knocked out, it is restored
// and the delivered stone is removed instead.
export function protectedGuards(match, throwingTeam) {
  if (match.shotNumber >= 5) return [];
  return match.stones.filter(
    (s) => s.inPlay && s.team !== throwingTeam && isGuard(s),
  );
}

// ---- the computer skip -------------------------------------------------

function gaussian(random) {
  let u = 0; let v = 0;
  while (u === 0) u = random();
  while (v === 0) v = random();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

// Release speed so the stone still carries `arrival` m/s after travelling
// `distance` against friction.
function speedForArrival(distance, arrival) {
  return Math.sqrt(arrival * arrival + 2 * PHYSICS.friction * Math.max(0, distance));
}

// How far a stone with this spin bends sideways on its way to the house;
// the skip aims off by this much, and the player's aim line shows it too.
export function expectedCurl(spin, speed) {
  return spin * 0.88 * (3.95 / Math.max(2.6, speed));
}

// Choose a shot for the AI team: take out a counting opponent stone, guard a
// lead, or draw to the button. Returns { aimY, speed, spin, kind, label }
// where aimY is the lateral target at the tee line before curl compensation.
export function chooseAiShot(match, team, random) {
  const shot = currentShotStone(match.stones);
  const myStonesLeft = stonesRemaining(match, team);
  const lateEnd = match.shotNumber >= 10;

  if (shot && shot.team !== team && (lateEnd || distanceToButton(shot) < 1.1)) {
    // Take-out: hit the counting stone full enough to remove it and stay.
    const dist = Math.hypot(shot.x - SHEET.hackX, shot.y);
    return {
      kind: 'takeout', label: 'take-out',
      aimY: shot.y, targetX: shot.x,
      speed: speedForArrival(dist, 2.1),
      spin: shot.y >= 0 ? -0.55 : 0.55,
    };
  }

  if (shot && shot.team === team && myStonesLeft > 2 && match.shotNumber < 9) {
    // Counting already: put a guard in front of the house.
    return {
      kind: 'guard', label: 'guard',
      aimY: (random() - 0.5) * 0.7, targetX: SHEET.hogX + 2.4,
      speed: speedForArrival(SHEET.hogX + 2.4 - SHEET.hackX, 0),
      spin: random() < 0.5 ? -0.8 : 0.8,
    };
  }

  // Draw toward the button, tucking to one side when a guard blocks centre.
  const centreGuard = match.stones.some(
    (s) => s.inPlay && isGuard(s) && Math.abs(s.y) < 0.75,
  );
  const side = random() < 0.5 ? -1 : 1;
  return {
    kind: 'draw', label: 'draw',
    aimY: centreGuard ? side * 0.85 : (random() - 0.5) * 0.5,
    targetX: SHEET.teeX - 0.15,
    speed: speedForArrival(SHEET.teeX - 0.15 - SHEET.hackX, 0),
    spin: side * 0.85,
  };
}

// Turn a chosen shot into a delivery (angle, speed, spin) with human error.
export function deliveryForShot(shot, difficulty, random) {
  const run = shot.targetX - SHEET.hackX;
  const aimAtTee = shot.aimY - expectedCurl(shot.spin, shot.speed);
  const angle = Math.atan2(aimAtTee, SHEET.teeX - SHEET.hackX)
    + gaussian(random) * difficulty.angleError * Math.PI / 180;
  const speed = shot.speed * (1 + gaussian(random) * difficulty.speedError);
  return {
    angle,
    speed: Math.min(DELIVERY.maxSpeed, Math.max(DELIVERY.minSpeed, speed)),
    spin: shot.spin,
    run,
  };
}
