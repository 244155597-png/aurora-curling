// Aurora Curling — game flow: menu, aiming, charging weight, delivery,
// sweeping, the computer skip's turn, end scoring and the match result.
// You play Aurora Red against Solar Gold, who starts with the hammer.

import { DELIVERY, DIFFICULTIES, END_CHOICES, SHEET, TEAMS } from './config.js';
import {
  anyStoneMoving, isOutOfPlay, makeStone, stepWorld, stoneSpeed,
  stoppedShortOfHog,
} from './physics.js';
import {
  applyEndResult, chooseAiShot, deliveryForShot, endIsComplete, makeMatch,
  matchWinner, protectedGuards, scoreEnd, startNextEnd, teamToThrow,
} from './match.js';
import { Renderer, VIEW } from './render.js';
import { Input } from './input.js';
import { CurlingAudio } from './audio.js';

const canvas = document.getElementById('game');
canvas.width = VIEW.width;
canvas.height = VIEW.height;
const renderer = new Renderer(canvas);
const input = new Input(canvas);
const audio = new CurlingAudio();
const statusEl = document.getElementById('status');

const params = new URLSearchParams(location.search);
const shotScene = params.get('shot');

let match = makeMatch(8, 1);
let phase = 'menu';           // menu | aim | charging | sliding | aiThinking | endSummary | matchEnd
let aimY = 0;                 // lateral target at the tee, metres
let spin = 0.85;
let chargeStart = 0;
let chargeSpeed = null;
let lastSpeed = null;
let deliveredStone = null;
let sweeping = false;
let aiTimer = 0;
let aiPlan = null;
let guardSnapshot = [];
let message = '';
let hint = '';
let overlay = null;
let paused = false;
let trails = [];
let endChoiceIndex = 1;
let difficultyIndex = 1;
const random = Math.random;

function setMessage(text, hintText = '') {
  message = text;
  hint = hintText;
  if (statusEl) statusEl.textContent = text;
}

function newMatch() {
  match = makeMatch(END_CHOICES[endChoiceIndex], difficultyIndex);
  trails = [];
  overlay = null;
  beginTurn();
}

function beginTurn() {
  deliveredStone = null;
  chargeSpeed = null;
  sweeping = false;
  if (endIsComplete(match)) { finishEnd(); return; }
  const team = teamToThrow(match);
  if (team === 0) {
    phase = 'aim';
    aimY = 0;
    const hammerNote = match.hammer === 0 ? ' You hold the hammer.' : '';
    setMessage(
      `End ${match.end}: your stone ${match.thrown[0] + 1} of 8.${hammerNote}`,
      'Mouse / A,D: line · Q/E or wheel: handle · hold mouse or Space: charge weight, release to deliver',
    );
  } else {
    phase = 'aiThinking';
    aiTimer = 1.15;
    aiPlan = chooseAiShot(match, 1, random);
    setMessage(
      `Solar Gold plays a ${aiPlan.label}…`,
      match.hammer === 1 ? 'Gold holds the hammer — last stone of the end is theirs.' : '',
    );
  }
}

// Simulate the aim path with draw weight so the dotted line shows the curl.
function predictedPath() {
  const ghost = makeStone(0, SHEET.hackX, 0);
  const angle = Math.atan2(aimY, SHEET.teeX - SHEET.hackX);
  ghost.vx = Math.cos(angle) * 3.95;
  ghost.vy = Math.sin(angle) * 3.95;
  ghost.spin = spin;
  ghost.moving = true;
  const pts = [];
  for (let i = 0; i < 260 && ghost.moving; i++) {
    stepWorld([ghost], 1 / 60, -1, null);
    if (i % 3 === 0) pts.push({ x: ghost.x, y: ghost.y });
    if (ghost.x > SHEET.backX) break;
  }
  return pts;
}

function deliver(team, angle, speed, stoneSpin) {
  const stone = makeStone(team, SHEET.hackX, 0);
  stone.vx = Math.cos(angle) * speed;
  stone.vy = Math.sin(angle) * speed;
  stone.spin = stoneSpin;
  stone.moving = true;
  stone.thrownOrder = match.shotNumber;
  guardSnapshot = protectedGuards(match, team)
    .map((s) => ({ stone: s, x: s.x, y: s.y }));
  match.stones.push(stone);
  match.thrown[team] += 1;
  match.shotNumber += 1;
  deliveredStone = stone;
  lastSpeed = speed;
  phase = 'sliding';
  audio.ensureStarted();
  audio.release();
  setMessage(
    team === 0 ? 'Stone away — sweep to hold the line!' : 'Gold stone sliding…',
    'Hold Space or mouse to sweep: farther and straighter. Let go to let it curl.',
  );
}

function settleShot() {
  // Remove stones that left play, and any that stopped short of the hog line
  // without reaching the action.
  for (const stone of match.stones) {
    if (!stone.inPlay) continue;
    if (isOutOfPlay(stone)) stone.inPlay = false;
    else if (stone === deliveredStone && stoppedShortOfHog(stone)) {
      const touched = match.stones.some(
        (s) => s !== stone && s.inPlay && s.thrownOrder < stone.thrownOrder,
      );
      if (!touched) stone.inPlay = false;
    }
  }
  // Five-rock rule: a protected guard knocked out is restored, and the
  // delivered stone is removed instead.
  let violation = false;
  for (const snap of guardSnapshot) {
    if (!snap.stone.inPlay) {
      snap.stone.inPlay = true;
      snap.stone.x = snap.x; snap.stone.y = snap.y;
      snap.stone.vx = 0; snap.stone.vy = 0; snap.stone.moving = false;
      violation = true;
    }
  }
  if (violation && deliveredStone) {
    deliveredStone.inPlay = false;
    setMessage('Five-rock rule! The guard is restored, your stone is removed.', '');
    phase = 'pause';
    aiTimer = 1.6;
    return;
  }
  beginTurn();
}

function finishEnd() {
  const result = scoreEnd(match.stones);
  const row = applyEndResult(match, result);
  if (result.team >= 0) audio.chime(result.points);
  const blank = result.team < 0;
  const scorer = blank ? null : TEAMS[result.team];
  const lastEnd = match.end >= match.totalEnds;
  const tied = match.scores[0] === match.scores[1];
  if (lastEnd && !tied) {
    phase = 'matchEnd';
    const winner = TEAMS[matchWinner(match)];
    overlay = {
      title: winner.id === 0 ? '🏆 YOU WIN THE BONSPIEL!' : 'SOLAR GOLD TAKES IT',
      lines: [
        `Final score — Aurora Red ${match.scores[0]} : ${match.scores[1]} Solar Gold`,
        `Ends: ${match.endScores.map((r) => `${r[0]}-${r[1]}`).join('   ')}`,
        winner.id === 0
          ? 'The hammer, the draws, the take-outs — a skip\'s game.'
          : 'Gold\'s last-stone advantage told. Run it back?',
      ],
      footer: 'Press R or click for a new match',
    };
    setMessage('Match complete.', '');
    return;
  }
  phase = 'endSummary';
  overlay = {
    title: blank ? 'BLANK END' : `${scorer.name} +${result.points}`,
    lines: [
      blank
        ? 'No stone in the house. The hammer stays put.'
        : `${result.points} counting stone${result.points > 1 ? 's' : ''} — hammer passes to ${TEAMS[match.hammer].name}.`,
      `Score after end ${match.end}:  RED ${match.scores[0]} — ${match.scores[1]} GOLD`,
      lastEnd && tied ? 'Tied! One extra end decides it.' : `End ${match.end + 1} of ${match.totalEnds} next.`,
    ],
    footer: 'Press Enter or click to continue',
  };
  setMessage(`End ${match.end} scored ${row[0]}–${row[1]}.`, '');
}

function update(dt, time) {
  if (paused) return;

  // Brush trails fade back into the ice.
  for (const t of trails) t.life -= dt * 0.25;
  trails = trails.filter((t) => t.life > 0);

  if (phase === 'menu') {
    if (input.wasPressed('arrowleft', 'a')) endChoiceIndex = (endChoiceIndex + 2) % 3;
    if (input.wasPressed('arrowright', 'd')) endChoiceIndex = (endChoiceIndex + 1) % 3;
    if (input.wasPressed('1')) difficultyIndex = 0;
    if (input.wasPressed('2')) difficultyIndex = 1;
    if (input.wasPressed('3')) difficultyIndex = 2;
    if (input.wasPressed('enter', ' ', 'mouse')) { audio.ensureStarted(); newMatch(); }
    overlay = {
      title: '🥌 AURORA CURLING',
      lines: [
        'You skip Aurora Red against Solar Gold, who starts with the hammer.',
        'Draw to the button, guard your shot stone, take out theirs —',
        'sweep to bend the line, and mind the five-rock rule.',
        '',
        `Ends:  ${END_CHOICES.map((n, i) => (i === endChoiceIndex ? `[ ${n} ]` : `${n}`)).join('   ')}    (← →)`,
        `Opponent:  ${DIFFICULTIES.map((d, i) => (i === difficultyIndex ? `[ ${d.name} ]` : d.name)).join('   ')}    (1/2/3)`,
      ],
      footer: 'Press Enter or click to play',
    };
    setMessage('Welcome to the Aurora Curling Club.', 'Mouse aims, hold to charge weight, sweep while it slides.');
    return;
  }

  if (phase === 'aim' || phase === 'charging') {
    // Mouse position sets the line; A/D nudge it for keyboard players.
    const mouseAim = (input.mouseY - 0.545) * 7.2;
    if (Math.abs(mouseAim - aimY) > 0.001 && input.mouseY > 0.2 && input.mouseY < 0.85) {
      aimY = mouseAim;
    }
    if (input.down('a', 'arrowleft')) aimY -= dt * 1.6;
    if (input.down('d', 'arrowright')) aimY += dt * 1.6;
    aimY = Math.max(-2.6, Math.min(2.6, aimY));
    if (input.wasPressed('q')) spin = -0.85;
    if (input.wasPressed('e')) spin = 0.85;
    if (input.wheelSteps !== 0) spin = input.wheelSteps > 0 ? -0.85 : 0.85;

    if (phase === 'aim' && input.charging) {
      phase = 'charging';
      chargeStart = time;
    }
    if (phase === 'charging') {
      const held = Math.min(1, (time - chargeStart) / DELIVERY.chargeSeconds);
      // Ease out so draw weight is easy to find, peel weight takes commitment.
      chargeSpeed = DELIVERY.minSpeed
        + (DELIVERY.maxSpeed - DELIVERY.minSpeed) * (1 - (1 - held) * (1 - held));
      if (!input.charging) {
        const angle = Math.atan2(aimY, SHEET.teeX - SHEET.hackX);
        const speed = chargeSpeed;
        chargeSpeed = null;
        deliver(0, angle, speed, spin);
      }
    }
    return;
  }

  if (phase === 'aiThinking') {
    aiTimer -= dt;
    if (aiTimer <= 0) {
      const d = deliveryForShot(aiPlan, DIFFICULTIES[match.difficulty], random);
      spin = d.spin;
      deliver(1, d.angle, d.speed, d.spin);
    }
    return;
  }

  if (phase === 'pause') {
    aiTimer -= dt;
    if (aiTimer <= 0) beginTurn();
    return;
  }

  if (phase === 'sliding') {
    const mine = deliveredStone && deliveredStone.team === 0;
    sweeping = Boolean(deliveredStone && deliveredStone.moving
      && (mine ? input.charging : aiSweepDecision()));
    stepWorld(match.stones, dt, sweeping ? deliveredStone.id : -1,
      (impact) => audio.click(impact));
    if (deliveredStone && deliveredStone.moving) {
      const s = deliveredStone;
      trails.push({
        x: s.x, y: s.y,
        angle: Math.atan2(s.vy, s.vx),
        life: sweeping ? 1 : 0.45,
      });
      if (trails.length > 260) trails.splice(0, trails.length - 260);
    }
    const fastest = Math.max(0, ...match.stones.map((s) => (s.inPlay ? stoneSpeed(s) : 0)));
    audio.setSlide(fastest, sweeping);
    if (!anyStoneMoving(match.stones)) {
      audio.setSlide(0, false);
      sweeping = false;
      settleShot();
    }
    return;
  }

  if (phase === 'endSummary') {
    if (input.wasPressed('enter', ' ', 'mouse')) {
      overlay = null;
      if (match.end >= match.totalEnds && match.scores[0] === match.scores[1]) {
        match.totalEnds += 1; // extra end
      }
      startNextEnd(match);
      trails = [];
      beginTurn();
    }
    return;
  }

  if (phase === 'matchEnd') {
    if (input.wasPressed('r', 'enter', 'mouse')) {
      overlay = null;
      phase = 'menu';
    }
  }
}

// Gold's sweepers work when a draw looks light, rest when it looks heavy.
function aiSweepDecision() {
  if (!deliveredStone || !aiPlan) return false;
  if (aiPlan.kind === 'takeout') return false;
  const remaining = aiPlan.targetX - deliveredStone.x;
  const speed = stoneSpeed(deliveredStone);
  const needed = Math.sqrt(2 * 0.5 * Math.max(0, remaining));
  return speed < needed * 1.04;
}

function frame(nowMs) {
  const time = nowMs / 1000;
  const dt = Math.min(0.05, frame.last ? time - frame.last : 0.016);
  frame.last = time;

  if (input.wasPressed('p')) paused = !paused;
  if (input.wasPressed('m')) { audio.muted = !audio.muted; }
  if (input.wasPressed('r') && phase !== 'menu' && phase !== 'matchEnd') {
    overlay = null;
    phase = 'menu';
  }

  if (!shotScene) update(dt, time);

  const turnTeam = phase === 'menu' ? -1 : teamToThrow(match);
  renderer.render(match, {
    phase,
    turnTeam,
    message: paused ? 'Paused — press P to resume' : message,
    hint,
    aim: (phase === 'aim' || phase === 'charging')
      ? { path: predictedPath(), aimY } : null,
    spin,
    chargeSpeed,
    lastSpeed,
    deliveredStone: phase === 'sliding' ? deliveredStone : null,
    sweeping,
    overlay,
  }, trails, time);
  input.endFrame();
  requestAnimationFrame(frame);
}

// ---- deterministic scenes for screenshots (?shot=cover|aim|sweep|score) --
// Real game states, arranged so a screenshot shows the sheet, the house,
// both teams' stones, a brush trail, and end / hammer / score at a glance.
function setupShotScene(name) {
  match = makeMatch(8, 1);
  match.end = 4;
  match.scores = [5, 3];
  match.endScores = [[2, 0], [0, 2], [3, 1]];
  match.hammer = 0;
  overlay = null;
  const place = (team, x, y, order) => {
    const s = makeStone(team, x, y);
    s.thrownOrder = order;
    s.angle = order * 0.7;
    match.stones.push(s);
    return s;
  };
  // A developed end: guards, stones in the house, a counting red stone.
  place(1, 13.1, 0.35, 0);
  place(0, 13.55, -0.55, 1);
  place(1, 16.15, 0.95, 2);
  place(0, 16.55, -0.35, 3);
  place(1, 17.35, -0.85, 4);
  place(0, 16.82, 0.28, 5);   // shot stone, near the button
  place(1, 15.9, -1.25, 6);
  match.thrown = [3, 4];
  match.shotNumber = 7;

  if (name === 'aim') {
    phase = 'charging';
    match.thrown = [3, 4];
    match.shotNumber = 7;
    aimY = -0.75;
    spin = 0.85;
    chargeSpeed = 5.15;
    lastSpeed = 5.15;
    setMessage('Charging take-out weight — release to peel the guard!',
      'Weight meter: GUARD · DRAW · HIT · PEEL — the handle decides which way it curls');
  } else if (name === 'cover') {
    phase = 'aim';
    match.thrown = [3, 4];
    match.shotNumber = 7;
    aimY = 0.55;
    spin = -0.85;
    lastSpeed = 3.95;
    // A fading brush trail from the last delivery.
    for (let i = 0; i < 60; i++) {
      const t = i / 60;
      trails.push({
        x: 4 + t * 11.5, y: 0.9 - t * 0.75 + Math.sin(t * 5) * 0.08,
        angle: -0.06, life: 0.25 + t * 0.7,
      });
    }
    setMessage('End 4: your stone 4 of 8. You hold the hammer.',
      'Mouse / A,D: line · Q/E or wheel: handle · hold mouse or Space: charge weight, release to deliver');
  } else if (name === 'sweep') {
    phase = 'sliding';
    const s = place(0, 11.7, -1.05, 7);
    s.vx = 2.6; s.vy = 0.16; s.spin = -0.85; s.moving = true;
    deliveredStone = s;
    match.thrown = [4, 4];
    match.shotNumber = 8;
    match.hammer = 1;
    sweeping = true;
    lastSpeed = 4.1;
    for (let i = 0; i < 70; i++) {
      const t = i / 70;
      trails.push({
        x: 2.2 + t * 9.3, y: -1.35 + t * 0.3,
        angle: 0.04, life: 0.2 + t * 0.8,
      });
    }
    setMessage('Stone away — sweep to hold the line!',
      'Hold Space or mouse to sweep: farther and straighter. Let go to let it curl.');
  } else if (name === 'score') {
    match.thrown = [8, 8];
    match.shotNumber = 16;
    place(0, 17.05, 0.75, 13);
    place(1, 16.35, -0.15, 14);
    place(0, 16.68, -0.52, 15);
    phase = 'endSummary';
    overlay = {
      title: 'AURORA RED +2',
      lines: [
        '2 counting stones — hammer passes to SOLAR GOLD.',
        'Score after end 4:  RED 7 — 3 GOLD',
        'End 5 of 8 next.',
      ],
      footer: 'Press Enter or click to continue',
    };
    match.scores = [7, 3];
    match.endScores = [[2, 0], [0, 2], [3, 1], [2, 0]];
    match.hammer = 1;
    setMessage('End 4 scored 2–0.', '');
  }
}

if (shotScene) setupShotScene(shotScene);
requestAnimationFrame(frame);
