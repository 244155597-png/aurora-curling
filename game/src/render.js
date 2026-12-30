// Rendering: top-down sheet with the house, both teams' stones, brush trails,
// sweepers, aim line, weight meter and a scoreboard that always shows the
// end, the hammer and the score. Canvas 2D, drawn fresh every frame; the ice
// texture is pre-rendered once to an offscreen canvas.

import { SHEET, TEAMS, WEIGHT_MARKS, DELIVERY } from './config.js';
import { currentShotStone, stonesRemaining } from './match.js';

export const VIEW = { width: 1280, height: 720 };
const ICE = { x: 64, y: 212, w: 1152, h: 360 };
const SCALE = ICE.w / SHEET.length;

export function worldToScreen(x, y) {
  return {
    x: ICE.x + x * SCALE,
    y: ICE.y + ICE.h / 2 + y * SCALE,
  };
}

function mulberry(seed) {
  let a = seed;
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.iceTexture = this.makeIceTexture();
    this.crowd = this.makeCrowd();
  }

  makeIceTexture() {
    const c = document.createElement('canvas');
    c.width = ICE.w; c.height = ICE.h;
    const g = c.getContext('2d');
    const grad = g.createLinearGradient(0, 0, 0, ICE.h);
    grad.addColorStop(0, '#dceef7');
    grad.addColorStop(0.5, '#f4fbff');
    grad.addColorStop(1, '#d3e7f2');
    g.fillStyle = grad;
    g.fillRect(0, 0, ICE.w, ICE.h);
    // Pebbled ice: thousands of tiny frozen droplets catching the light.
    const rand = mulberry(20261228);
    for (let i = 0; i < 5200; i++) {
      const x = rand() * ICE.w; const y = rand() * ICE.h;
      g.fillStyle = rand() < 0.5 ? 'rgba(255,255,255,0.55)' : 'rgba(150,190,215,0.35)';
      g.beginPath(); g.arc(x, y, 0.7 + rand() * 1.3, 0, Math.PI * 2); g.fill();
    }
    // Faint skate and brush scuffs along the sheet.
    g.strokeStyle = 'rgba(170,205,228,0.35)';
    for (let i = 0; i < 46; i++) {
      const y = rand() * ICE.h;
      g.lineWidth = 1 + rand() * 2;
      g.beginPath();
      g.moveTo(rand() * ICE.w * 0.5, y);
      g.lineTo(ICE.w * (0.5 + rand() * 0.5), y + (rand() - 0.5) * 26);
      g.stroke();
    }
    return c;
  }

  makeCrowd() {
    const rand = mulberry(777);
    const dots = [];
    const palette = ['#31435c', '#47617f', '#7d93ad', '#b0483e', '#c98a2d', '#e8e2d4', '#2e6f6a'];
    for (let i = 0; i < 900; i++) {
      dots.push({
        x: rand() * VIEW.width,
        row: rand(),
        r: 2.2 + rand() * 2.6,
        color: palette[Math.floor(rand() * palette.length)],
      });
    }
    return dots;
  }

  drawArena(g) {
    const grad = g.createLinearGradient(0, 0, 0, VIEW.height);
    grad.addColorStop(0, '#0d1b2e');
    grad.addColorStop(0.55, '#16324f');
    grad.addColorStop(1, '#0a1626');
    g.fillStyle = grad;
    g.fillRect(0, 0, VIEW.width, VIEW.height);
    // Crowd banks above and below the sheet.
    for (const d of this.crowd) {
      const top = d.row < 0.5;
      const y = top ? 118 + d.row * 150 : 592 + (d.row - 0.5) * 150;
      g.fillStyle = d.color;
      g.globalAlpha = 0.38;
      g.beginPath(); g.arc(d.x, y, d.r, 0, Math.PI * 2); g.fill();
    }
    g.globalAlpha = 1;
    // Aurora ribbons over the arena — the rink's own character.
    for (let band = 0; band < 3; band++) {
      g.beginPath();
      for (let x = 0; x <= VIEW.width; x += 16) {
        const y = 96 + band * 13 + Math.sin(x / 190 + band * 1.7) * 16;
        if (x === 0) g.moveTo(x, y); else g.lineTo(x, y);
      }
      g.strokeStyle = ['rgba(64,224,178,0.30)', 'rgba(84,160,255,0.26)', 'rgba(178,120,255,0.20)'][band];
      g.lineWidth = 9 - band * 2;
      g.stroke();
    }
  }

  drawSheet(g) {
    // Boards and advertising hoardings around the ice.
    g.fillStyle = '#0b2a44';
    roundRect(g, ICE.x - 14, ICE.y - 14, ICE.w + 28, ICE.h + 28, 16); g.fill();
    g.fillStyle = '#e8f4fb';
    g.font = '700 17px system-ui, sans-serif';
    g.textAlign = 'center';
    g.fillText('A U R O R A   C U R L I N G   C L U B', VIEW.width / 2, ICE.y - 22);
    g.fillText('·  H U R R Y   H A R D  ·', VIEW.width / 2, ICE.y + ICE.h + 34);

    g.save();
    roundRect(g, ICE.x, ICE.y, ICE.w, ICE.h, 8);
    g.clip();
    g.drawImage(this.iceTexture, ICE.x, ICE.y);

    const line = (x, color, width) => {
      const p = worldToScreen(x, 0);
      g.strokeStyle = color; g.lineWidth = width;
      g.beginPath(); g.moveTo(p.x, ICE.y); g.lineTo(p.x, ICE.y + ICE.h); g.stroke();
    };
    // Centre line and side lines.
    const midY = ICE.y + ICE.h / 2;
    g.strokeStyle = 'rgba(70,120,165,0.55)'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(ICE.x, midY); g.lineTo(ICE.x + ICE.w, midY); g.stroke();
    for (const side of [-1, 1]) {
      const p = worldToScreen(0, side * SHEET.halfWidth);
      g.strokeStyle = 'rgba(30,90,140,0.8)'; g.lineWidth = 3;
      g.beginPath(); g.moveTo(ICE.x, p.y); g.lineTo(ICE.x + ICE.w, p.y); g.stroke();
    }
    line(SHEET.hogX, '#c0392b', 5);          // hog line
    line(SHEET.teeX, 'rgba(30,90,140,0.65)', 3); // tee line
    line(SHEET.backX, 'rgba(30,90,140,0.65)', 3); // back line

    // The house: blue, white and red rings around the button.
    const tee = worldToScreen(SHEET.teeX, 0);
    const ring = (radiusM, color) => {
      g.fillStyle = color;
      g.beginPath(); g.arc(tee.x, tee.y, radiusM * SCALE, 0, Math.PI * 2); g.fill();
    };
    ring(SHEET.houseRadius, '#2b6cb0');
    ring(SHEET.houseRadius * 0.667, '#ffffff');
    ring(SHEET.houseRadius * 0.333, '#d7263d');
    ring(0.16, '#ffffff');

    // Hack at the delivery end.
    const hack = worldToScreen(SHEET.hackX, 0);
    g.fillStyle = '#33475e';
    roundRect(g, hack.x - 16, hack.y - 22, 10, 44, 4); g.fill();
    g.fillStyle = '#5b7a99';
    g.font = '600 13px system-ui, sans-serif';
    g.fillText('HOG LINE', worldToScreen(SHEET.hogX, 0).x + 34, ICE.y + 18);
    g.restore();
  }

  drawBrushTrails(g, trails) {
    for (const t of trails) {
      const p = worldToScreen(t.x, t.y);
      g.save();
      g.translate(p.x, p.y);
      g.rotate(t.angle);
      g.fillStyle = `rgba(255,255,255,${0.34 * t.life})`;
      // Two broom heads leave twin polished streaks either side of the path.
      roundRect(g, -4, -14, 24, 5, 2); g.fill();
      roundRect(g, -4, 9, 24, 5, 2); g.fill();
      g.restore();
    }
  }

  drawStone(g, stone, highlight) {
    const p = worldToScreen(stone.x, stone.y);
    const r = SHEET.stoneRadius * SCALE;
    const team = TEAMS[stone.team];
    if (highlight) {
      g.strokeStyle = 'rgba(255,209,102,0.95)';
      g.lineWidth = 3;
      g.beginPath(); g.arc(p.x, p.y, r + 6 + Math.sin(performance.now() / 180) * 2, 0, Math.PI * 2); g.stroke();
    }
    // Shadow, granite body, running band, coloured handle that rotates.
    g.fillStyle = 'rgba(20,50,80,0.30)';
    g.beginPath(); g.ellipse(p.x + 3, p.y + 5, r, r * 0.92, 0, 0, Math.PI * 2); g.fill();
    const body = g.createRadialGradient(p.x - r * 0.35, p.y - r * 0.4, r * 0.2, p.x, p.y, r);
    body.addColorStop(0, '#f2f5f7');
    body.addColorStop(0.65, '#c3ced6');
    body.addColorStop(1, '#8d9aa6');
    g.fillStyle = body;
    g.beginPath(); g.arc(p.x, p.y, r, 0, Math.PI * 2); g.fill();
    g.strokeStyle = 'rgba(70,90,110,0.7)'; g.lineWidth = 1.5; g.stroke();
    g.strokeStyle = 'rgba(120,140,160,0.8)'; g.lineWidth = 2.5;
    g.beginPath(); g.arc(p.x, p.y, r * 0.78, 0, Math.PI * 2); g.stroke();
    g.save();
    g.translate(p.x, p.y);
    g.rotate(stone.angle);
    g.fillStyle = team.handle;
    roundRect(g, -r * 0.62, -r * 0.20, r * 1.24, r * 0.40, r * 0.2); g.fill();
    g.fillStyle = team.dark;
    g.beginPath(); g.arc(0, 0, r * 0.24, 0, Math.PI * 2); g.fill();
    g.fillStyle = team.light;
    g.beginPath(); g.arc(r * 0.45, 0, r * 0.11, 0, Math.PI * 2); g.fill();
    g.restore();
  }

  // Two sweepers skating backwards in front of the stone, brooms working.
  drawSweepers(g, stone, sweeping, time) {
    if (!stone || !stone.moving) return;
    const speed = Math.hypot(stone.vx, stone.vy);
    if (speed < 0.25) return;
    const ux = stone.vx / speed; const uy = stone.vy / speed;
    const team = TEAMS[stone.team];
    for (const side of [-1, 1]) {
      const ahead = 0.85;
      const wx = stone.x + ux * ahead - uy * side * 0.55;
      const wy = stone.y + uy * ahead + ux * side * 0.55;
      const p = worldToScreen(wx, wy);
      const bob = Math.sin(time * (sweeping ? 14 : 7) + side) * (sweeping ? 3 : 1.5);
      // Broom shaft down to the ice in front of the stone.
      const brush = worldToScreen(stone.x + ux * 0.55 - uy * side * 0.28,
        stone.y + uy * 0.55 + ux * side * 0.28);
      g.strokeStyle = '#7a5a34'; g.lineWidth = 3;
      g.beginPath(); g.moveTo(p.x, p.y + 4); g.lineTo(brush.x + bob, brush.y); g.stroke();
      g.fillStyle = sweeping ? '#ffd166' : '#c9a86a';
      g.save(); g.translate(brush.x + bob, brush.y); g.rotate(Math.atan2(uy, ux));
      roundRect(g, -5, -11, 10, 22, 3); g.fill(); g.restore();
      // Body: team jacket, head, skating legs.
      g.strokeStyle = '#22344a'; g.lineWidth = 4; g.lineCap = 'round';
      g.beginPath();
      g.moveTo(p.x, p.y + 8); g.lineTo(p.x - 8, p.y + 20);
      g.moveTo(p.x, p.y + 8); g.lineTo(p.x + 9, p.y + 19);
      g.stroke();
      g.fillStyle = team.handle;
      roundRect(g, p.x - 8, p.y - 10 + bob * 0.3, 16, 20, 6); g.fill();
      g.fillStyle = '#f0c8a0';
      g.beginPath(); g.arc(p.x, p.y - 16 + bob * 0.3, 6.5, 0, Math.PI * 2); g.fill();
      g.fillStyle = team.dark;
      g.beginPath(); g.arc(p.x, p.y - 19 + bob * 0.3, 6.5, Math.PI, Math.PI * 2); g.fill();
    }
  }

  drawAim(g, aim) {
    // Dotted predicted path: the first stretch is firm, then it fades — the
    // late curl is yours to judge.
    const pts = aim.path;
    for (let i = 0; i < pts.length; i += 2) {
      const p = worldToScreen(pts[i].x, pts[i].y);
      const fade = 1 - i / pts.length;
      g.fillStyle = `rgba(215,38,61,${0.25 + 0.65 * fade})`;
      g.beginPath(); g.arc(p.x, p.y, 3.4, 0, Math.PI * 2); g.fill();
    }
    const target = worldToScreen(SHEET.teeX, aim.aimY);
    g.strokeStyle = 'rgba(215,38,61,0.85)'; g.lineWidth = 2;
    g.beginPath(); g.arc(target.x, target.y, 12, 0, Math.PI * 2); g.stroke();
    g.beginPath();
    g.moveTo(target.x - 17, target.y); g.lineTo(target.x + 17, target.y);
    g.moveTo(target.x, target.y - 17); g.lineTo(target.x, target.y + 17);
    g.stroke();
  }

  drawScoreboard(g, match, state) {
    // Top bar: end, both scores, hammer, stones remaining. Always on screen.
    g.fillStyle = 'rgba(8,22,38,0.92)';
    roundRect(g, 24, 14, VIEW.width - 48, 94, 14); g.fill();
    g.strokeStyle = 'rgba(120,180,225,0.5)'; g.lineWidth = 1.5; g.stroke();

    g.textAlign = 'left';
    g.fillStyle = '#9fc6e8';
    g.font = '700 15px system-ui, sans-serif';
    g.fillText('AURORA CURLING', 44, 44);
    g.fillStyle = '#ffffff';
    g.font = '800 30px system-ui, sans-serif';
    g.fillText(`END ${Math.min(match.end, match.totalEnds)} / ${match.totalEnds}`, 44, 82);

    const teamBlock = (team, cx) => {
      const t = TEAMS[team];
      g.textAlign = 'center';
      g.fillStyle = t.light;
      g.font = '800 19px system-ui, sans-serif';
      g.fillText(t.name, cx, 42);
      g.fillStyle = '#ffffff';
      g.font = '900 40px system-ui, sans-serif';
      g.fillText(String(match.scores[team]), cx, 80);
      // Stones remaining as pips.
      const left = stonesRemaining(match, team);
      for (let i = 0; i < 8; i++) {
        g.fillStyle = i < left ? t.handle : 'rgba(255,255,255,0.18)';
        g.beginPath();
        g.arc(cx - 49 + i * 14, 96, 5, 0, Math.PI * 2);
        g.fill();
      }
      if (match.hammer === team) {
        // Hammer badge: last-stone advantage.
        g.fillStyle = '#ffd166';
        roundRect(g, cx + 74, 24, 108, 26, 13); g.fill();
        g.fillStyle = '#4a3200';
        g.font = '800 15px system-ui, sans-serif';
        g.fillText('🔨 HAMMER', cx + 128, 42);
      }
      if (state.turnTeam === team && state.phase !== 'menu') {
        g.fillStyle = '#7bf1c0';
        roundRect(g, cx - 62, 48, 124, 4, 2); g.fill();
      }
    };
    teamBlock(0, 470);
    teamBlock(1, 810);
    g.fillStyle = '#9fc6e8';
    g.font = '800 26px system-ui, sans-serif';
    g.textAlign = 'center';
    g.fillText('—', 640, 76);

    // Per-end strip on the right.
    g.textAlign = 'right';
    g.fillStyle = '#9fc6e8';
    g.font = '700 13px system-ui, sans-serif';
    g.fillText('ENDS', VIEW.width - 44, 40);
    g.font = '700 16px ui-monospace, monospace';
    const strip = match.endScores.map((r) => `${r[0]}-${r[1]}`).join('  ');
    g.fillStyle = '#ffffff';
    g.fillText(strip || '·', VIEW.width - 44, 64);
    const shot = currentShotStone(match.stones);
    g.fillStyle = '#ffd166';
    g.font = '700 14px system-ui, sans-serif';
    g.fillText(shot ? `SHOT: ${TEAMS[shot.team].short}` : 'SHOT: —', VIEW.width - 44, 86);
  }

  drawBottomPanel(g, match, state) {
    g.fillStyle = 'rgba(8,22,38,0.92)';
    roundRect(g, 24, 606, VIEW.width - 48, 98, 14); g.fill();
    g.strokeStyle = 'rgba(120,180,225,0.5)'; g.lineWidth = 1.5; g.stroke();

    g.textAlign = 'left';
    g.fillStyle = '#ffffff';
    g.font = '700 20px system-ui, sans-serif';
    g.fillText(state.message || '', 44, 640);
    g.fillStyle = '#9fc6e8';
    g.font = '500 15px system-ui, sans-serif';
    g.fillText(state.hint || '', 44, 668);

    // Weight meter with guard / draw / hit / peel landmarks.
    const mx = 760; const mw = 430; const my = 636;
    g.fillStyle = '#9fc6e8';
    g.font = '700 13px system-ui, sans-serif';
    g.fillText('WEIGHT', mx, my - 8);
    const frac = (s) => (s - DELIVERY.minSpeed) / (DELIVERY.maxSpeed - DELIVERY.minSpeed);
    g.fillStyle = 'rgba(255,255,255,0.15)';
    roundRect(g, mx, my, mw, 18, 9); g.fill();
    const power = state.chargeSpeed ?? state.lastSpeed;
    if (power) {
      const grad = g.createLinearGradient(mx, 0, mx + mw, 0);
      grad.addColorStop(0, '#57c7ff'); grad.addColorStop(0.55, '#7bf1c0');
      grad.addColorStop(0.8, '#ffd166'); grad.addColorStop(1, '#ff6b6b');
      g.fillStyle = grad;
      roundRect(g, mx, my, Math.max(14, mw * frac(power)), 18, 9); g.fill();
    }
    g.textAlign = 'center';
    for (const mark of WEIGHT_MARKS) {
      const x = mx + mw * frac(mark.speed);
      g.strokeStyle = 'rgba(255,255,255,0.75)'; g.lineWidth = 2;
      g.beginPath(); g.moveTo(x, my - 3); g.lineTo(x, my + 21); g.stroke();
      g.fillStyle = '#dceef7';
      g.font = '700 12px system-ui, sans-serif';
      g.fillText(mark.label, x, my + 38);
    }
    // Spin indicator.
    g.textAlign = 'left';
    g.fillStyle = '#9fc6e8';
    g.font = '700 13px system-ui, sans-serif';
    const spinText = state.spin > 0.15 ? 'IN-TURN ↷ curls right'
      : state.spin < -0.15 ? 'OUT-TURN ↶ curls left' : 'NO TURN';
    g.fillText(`HANDLE: ${spinText}`, mx, my + 58);
  }

  drawOverlay(g, title, lines, footer) {
    g.fillStyle = 'rgba(6,16,30,0.78)';
    g.fillRect(0, 0, VIEW.width, VIEW.height);
    g.textAlign = 'center';
    g.fillStyle = '#ffffff';
    g.font = '900 64px system-ui, sans-serif';
    g.fillText(title, VIEW.width / 2, 238);
    g.font = '500 22px system-ui, sans-serif';
    g.fillStyle = '#dceef7';
    lines.forEach((line, i) => g.fillText(line, VIEW.width / 2, 300 + i * 36));
    if (footer) {
      g.fillStyle = '#ffd166';
      g.font = '800 24px system-ui, sans-serif';
      g.fillText(footer, VIEW.width / 2, 300 + lines.length * 36 + 44);
    }
  }

  render(match, state, trails, time) {
    const g = this.ctx;
    this.drawArena(g);
    this.drawSheet(g);
    this.drawBrushTrails(g, trails);
    if (state.aim) this.drawAim(g, state.aim);
    const shot = currentShotStone(match.stones);
    const sorted = [...match.stones].filter((s) => s.inPlay)
      .sort((a, b) => a.y - b.y);
    for (const stone of sorted) this.drawStone(g, stone, shot === stone && !stone.moving);
    if (state.deliveredStone) {
      this.drawSweepers(g, state.deliveredStone, state.sweeping, time);
    }
    if (state.phase === 'aim' || state.phase === 'charging') {
      // The stone waiting in the hack.
      const preview = {
        x: SHEET.hackX, y: 0, team: state.turnTeam, angle: state.spin * 0.6,
      };
      this.drawStone(g, preview, false);
    }
    this.drawScoreboard(g, match, state);
    this.drawBottomPanel(g, match, state);
    if (state.overlay) {
      this.drawOverlay(g, state.overlay.title, state.overlay.lines, state.overlay.footer);
    }
  }
}

export function roundRect(g, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  g.beginPath();
  g.moveTo(x + rr, y);
  g.arcTo(x + w, y, x + w, y + h, rr);
  g.arcTo(x + w, y + h, x, y + h, rr);
  g.arcTo(x, y + h, x, y, rr);
  g.arcTo(x, y, x + w, y, rr);
  g.closePath();
}
