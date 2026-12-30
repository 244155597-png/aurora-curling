// Stone physics: sliding friction, curl from rotation, sweeping, collisions.
// Pure functions over plain stone objects so the same code can be unit-tested
// in Node and driven by the render loop in the browser.

import { PHYSICS, SHEET } from './config.js';

let nextStoneId = 1;

export function makeStone(team, x, y) {
  return {
    id: nextStoneId++, team, x, y, vx: 0, vy: 0,
    spin: 0, angle: 0, moving: false, inPlay: true, thrownOrder: -1,
  };
}

export function stoneSpeed(stone) {
  return Math.hypot(stone.vx, stone.vy);
}

// One physics step. `sweeping` is true while the delivering team brushes the
// ice in front of the moving stone: less friction, less curl, longer run.
export function stepStone(stone, dt, sweeping) {
  const speed = stoneSpeed(stone);
  if (speed <= 0) { stone.moving = false; return; }

  const ux = stone.vx / speed;
  const uy = stone.vy / speed;

  // Curl: rotation bends the path sideways, and the bend grows as the stone
  // slows — the classic late curl that makes a draw swing in behind a guard.
  const curlAccel = PHYSICS.curlStrength * stone.spin
    * (2.2 / (speed + 1.2))
    * (sweeping ? PHYSICS.sweptCurlFactor : 1);
  stone.vx += -uy * curlAccel * dt;
  stone.vy += ux * curlAccel * dt;

  // Sliding friction opposes travel and can stop the stone, never reverse it.
  const friction = sweeping ? PHYSICS.sweptFriction : PHYSICS.friction;
  const newSpeed = Math.max(0, stoneSpeed(stone) - friction * dt);
  if (newSpeed < PHYSICS.stopSpeed) {
    stone.vx = 0; stone.vy = 0; stone.moving = false;
  } else {
    const scale = newSpeed / stoneSpeed(stone);
    stone.vx *= scale; stone.vy *= scale; stone.moving = true;
  }

  stone.x += stone.vx * dt;
  stone.y += stone.vy * dt;
  stone.angle += stone.spin * dt * 1.4;
}

// Equal-mass elastic collision with a little energy loss. Returns the impact
// strength (closing speed) so the caller can play a click and shake the ice.
export function collideStones(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const minDist = SHEET.stoneRadius * 2;
  const distSq = dx * dx + dy * dy;
  if (distSq >= minDist * minDist || distSq === 0) return 0;
  const dist = Math.sqrt(distSq);
  const nx = dx / dist;
  const ny = dy / dist;

  // Separate overlapping stones so they never stick or tunnel.
  const overlap = (minDist - dist) / 2;
  a.x -= nx * overlap; a.y -= ny * overlap;
  b.x += nx * overlap; b.y += ny * overlap;

  const closing = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
  if (closing <= 0) return 0;
  const impulse = closing * (1 + PHYSICS.restitution) / 2;
  a.vx -= impulse * nx; a.vy -= impulse * ny;
  b.vx += impulse * nx; b.vy += impulse * ny;
  a.moving = stoneSpeed(a) >= PHYSICS.stopSpeed;
  b.moving = stoneSpeed(b) >= PHYSICS.stopSpeed;
  // A struck stone picks up a whisper of rotation from the contact.
  b.spin += ((a.vx * ny - a.vy * nx) * 0.04);
  return closing;
}

// Advance every stone, resolving collisions in substeps so a fast take-out
// cannot pass through its target. `sweptId` is the stone being swept, if any.
export function stepWorld(stones, dt, sweptId, onImpact) {
  const substeps = Math.max(1, Math.ceil(dt / (1 / 480)));
  const h = dt / substeps;
  for (let s = 0; s < substeps; s++) {
    for (const stone of stones) {
      if (stone.inPlay) stepStone(stone, h, stone.id === sweptId);
    }
    for (let i = 0; i < stones.length; i++) {
      for (let j = i + 1; j < stones.length; j++) {
        const a = stones[i]; const b = stones[j];
        if (!a.inPlay || !b.inPlay) continue;
        const impact = collideStones(a, b);
        if (impact > 0.12 && onImpact) onImpact(impact, b);
      }
    }
  }
}

export function anyStoneMoving(stones) {
  return stones.some((s) => s.inPlay && s.moving);
}

// A stone is out when it crosses a side line, passes the back line, or stops
// short of the hog line without touching another stone (checked by caller
// only once everything has come to rest).
export function isOutOfPlay(stone) {
  if (Math.abs(stone.y) > SHEET.halfWidth) return true;
  if (stone.x - SHEET.stoneRadius > SHEET.backX) return true;
  if (stone.x < 0.2) return true;
  return false;
}

export function stoppedShortOfHog(stone) {
  return stone.x + SHEET.stoneRadius < SHEET.hogX;
}

export function distanceToButton(stone) {
  return Math.hypot(stone.x - SHEET.teeX, stone.y);
}

export function isInHouse(stone) {
  return distanceToButton(stone) <= SHEET.houseRadius + SHEET.stoneRadius;
}

// A centre guard: between hog line and tee, outside the house. Protected by
// the five-rock rule early in an end.
export function isGuard(stone) {
  return stone.x > SHEET.hogX && stone.x < SHEET.teeX && !isInHouse(stone);
}
