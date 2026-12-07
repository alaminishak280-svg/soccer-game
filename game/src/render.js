// Everything the eye sees: the stands and the crowd, the marked pitch, the players and
// the ball, the scoreboard and the clock, and the title, pause, goal and full-time
// screens. One draw per frame, from the state alone — no state is kept here except
// the crowd's seats, which are fixed at boot so they never jump around.

import { BALL, FONT, GOAL, MATCH_SECONDS, PALETTE, PITCH, PLAYER, SHOOTOUT_ROUNDS, VIEW } from './config.js';
import { ballDrawPosition } from './ball.js';
import { endGeometry, goalBottom, goalTop, pitchBottom, pitchCentreX, pitchCentreY, pitchLeft, pitchRight, pitchTop } from './pitch.js';
import { bestPlayer } from './world.js';
import { createRandom, hashString } from './random.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

function fmtClock(seconds) {
  const s = Math.max(0, Math.ceil(seconds));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const crowd = [];
  const crowdRandom = createRandom(20261207);
  const bands = [
    { x0: 90, x1: 1190, y0: 22, y1: 104 },
    { x0: 90, x1: 1190, y0: 668, y1: 706 },
    { x0: 10, x1: 66, y0: 130, y1: 650 },
    { x0: 1214, x1: 1270, y0: 130, y1: 650 },
  ];
  for (const band of bands) {
    const count = Math.floor(((band.x1 - band.x0) * (band.y1 - band.y0)) / 260);
    for (let i = 0; i < count; i += 1) {
      crowd.push({
        x: band.x0 + crowdRandom() * (band.x1 - band.x0),
        y: band.y0 + crowdRandom() * (band.y1 - band.y0),
        c: PALETTE.crowd[Math.floor(crowdRandom() * PALETTE.crowd.length)],
        phase: crowdRandom() * Math.PI * 2,
        size: 3.5 + crowdRandom() * 2.5,
      });
    }
  }

  function fitCanvas() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const scale = Math.min(window.innerWidth / VIEW.width, window.innerHeight / VIEW.height);
    canvas.width = Math.floor(VIEW.width * scale * dpr);
    canvas.height = Math.floor(VIEW.height * scale * dpr);
    canvas.style.width = `${Math.floor(VIEW.width * scale)}px`;
    canvas.style.height = `${Math.floor(VIEW.height * scale)}px`;
    ctx.setTransform((canvas.width / VIEW.width), 0, 0, (canvas.height / VIEW.height), 0, 0);
  }
  fitCanvas();
  window.addEventListener('resize', fitCanvas);

  function drawCrowd(state) {
    const excitement = state.crowd.excitement;
    const t = state.crowd.time;
    for (const dot of crowd) {
      const bounce = excitement * (4 + 4 * Math.sin(t * 9 + dot.phase));
      ctx.fillStyle = dot.c;
      ctx.globalAlpha = 0.55 + excitement * 0.45;
      ctx.beginPath();
      ctx.arc(dot.x, dot.y - bounce, dot.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawPitch() {
    // Mowing stripes, then the white markings.
    const stripes = 14;
    for (let i = 0; i < stripes; i += 1) {
      ctx.fillStyle = i % 2 === 0 ? PALETTE.grassA : PALETTE.grassB;
      ctx.fillRect(PITCH.x + (i * PITCH.w) / stripes, PITCH.y, PITCH.w / stripes + 1, PITCH.h);
    }
    ctx.strokeStyle = PALETTE.line;
    ctx.lineWidth = 3;
    ctx.strokeRect(PITCH.x, PITCH.y, PITCH.w, PITCH.h);
    // Halfway line and centre circle.
    ctx.beginPath();
    ctx.moveTo(pitchCentreX(), PITCH.y);
    ctx.lineTo(pitchCentreX(), pitchBottom());
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(pitchCentreX(), pitchCentreY(), 80, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = PALETTE.line;
    ctx.beginPath();
    ctx.arc(pitchCentreX(), pitchCentreY(), 4, 0, Math.PI * 2);
    ctx.fill();
    // Boxes, spots and corner arcs at both ends.
    for (let team = 0; team < 2; team += 1) {
      const g = endGeometry(team);
      ctx.strokeRect(g.box.x, g.box.y, g.box.w, g.box.h);
      ctx.strokeRect(g.sixYard.x, g.sixYard.y, g.sixYard.w, g.sixYard.h);
      ctx.beginPath();
      ctx.arc(g.spot.x, g.spot.y, 4, 0, Math.PI * 2);
      ctx.fill();
      // The arc outside the box, around the penalty spot.
      const arc = g.arcCentre;
      const startAngle = team === 0 ? -Math.PI / 3.2 : Math.PI - Math.PI / 3.2;
      const endAngle = team === 0 ? Math.PI / 3.2 : Math.PI + Math.PI / 3.2;
      ctx.beginPath();
      ctx.arc(arc.x, arc.y, g.arcRadius, startAngle, endAngle, team === 1);
      ctx.stroke();
    }
    // Corner arcs.
    const corners = [
      [pitchLeft(), pitchTop(), 0],
      [pitchRight(), pitchTop(), Math.PI / 2],
      [pitchRight(), pitchBottom(), Math.PI],
      [pitchLeft(), pitchBottom(), -Math.PI / 2],
    ];
    for (const [x, y, a] of corners) {
      ctx.beginPath();
      ctx.arc(x, y, 12, a, a + Math.PI / 2);
      ctx.stroke();
    }
  }

  function drawGoals() {
    for (let team = 0; team < 2; team += 1) {
      const left = team === 0;
      const x0 = left ? pitchLeft() - GOAL.depth : pitchRight();
      ctx.fillStyle = 'rgba(244, 247, 242, 0.16)';
      ctx.fillRect(x0, goalTop(), GOAL.depth, goalBottom() - goalTop());
      ctx.strokeStyle = PALETTE.line;
      ctx.lineWidth = 4;
      ctx.strokeRect(x0, goalTop(), GOAL.depth, goalBottom() - goalTop());
      // Net mesh.
      ctx.lineWidth = 1;
      ctx.strokeStyle = 'rgba(244, 247, 242, 0.5)';
      for (let i = 1; i < 4; i += 1) {
        ctx.beginPath();
        ctx.moveTo(x0 + (i * GOAL.depth) / 4, goalTop());
        ctx.lineTo(x0 + (i * GOAL.depth) / 4, goalBottom());
        ctx.stroke();
      }
      for (let i = 1; i < 6; i += 1) {
        ctx.beginPath();
        ctx.moveTo(x0, goalTop() + (i * (goalBottom() - goalTop())) / 6);
        ctx.lineTo(x0 + GOAL.depth, goalTop() + (i * (goalBottom() - goalTop())) / 6);
        ctx.stroke();
      }
      // Posts.
      ctx.fillStyle = PALETTE.line;
      ctx.beginPath();
      ctx.arc(left ? pitchLeft() : pitchRight(), goalTop(), 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(left ? pitchLeft() : pitchRight(), goalBottom(), 5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawPlayer(p, controlled) {
    // Shadow.
    ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + PLAYER.radius - 2, PLAYER.radius, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    const team = p.team === 0 ? { colour: '#e2483d', trim: '#ffb03a' } : { colour: '#2f7fe0', trim: '#bfe3ff' };
    if (controlled) {
      ctx.strokeStyle = '#f2c94c';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(p.x, p.y, PLAYER.radius + 6, 0, Math.PI * 2);
      ctx.stroke();
      // Marker triangle above the controlled player.
      ctx.fillStyle = '#f2c94c';
      ctx.beginPath();
      ctx.moveTo(p.x - 7, p.y - PLAYER.radius - 16);
      ctx.lineTo(p.x + 7, p.y - PLAYER.radius - 16);
      ctx.lineTo(p.x, p.y - PLAYER.radius - 7);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = team.colour;
    ctx.beginPath();
    ctx.arc(p.x, p.y, PLAYER.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = team.trim;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(p.x, p.y, PLAYER.radius - 1, 0, Math.PI * 2);
    ctx.stroke();
    // Goalkeeper wears a gold band.
    if (p.role === 'GK') {
      ctx.strokeStyle = '#f2c94c';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(p.x, p.y, PLAYER.radius - 5, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.fillStyle = '#ffffff';
    ctx.font = `bold 12px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(p.num), p.x, p.y + 0.5);
    // Stamina bar under the controlled player; the name goes above the marker
    // triangle, clear of the ball at the player's feet.
    if (controlled) {
      const w = 46;
      const x = p.x - w / 2;
      const y = p.y + PLAYER.radius + 6;
      ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
      roundRect(ctx, x - 1, y - 1, w + 2, 8, 3);
      ctx.fill();
      ctx.fillStyle = p.stamina > 30 ? '#7bd88a' : '#e2483d';
      roundRect(ctx, x, y, (w * p.stamina) / 100, 6, 3);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = `bold 11px ${FONT}`;
      ctx.fillText(p.name.toUpperCase(), p.x, p.y - PLAYER.radius - 22);
    }
  }

  function drawBall(ball) {
    const pos = ballDrawPosition(ball);
    // Motion trail on a fast ball, so it reads at speed.
    if (ball.speed > 380) {
      const len = Math.hypot(ball.vx, ball.vy) || 1;
      for (let i = 1; i <= 3; i += 1) {
        ctx.fillStyle = `rgba(248, 248, 242, ${0.22 - i * 0.05})`;
        ctx.beginPath();
        ctx.arc(ball.x - (ball.vx / len) * i * 12, ball.y - (ball.vy / len) * i * 12, BALL.radius - i, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    // Shadow stays on the grass and shrinks as the ball climbs.
    const shrink = Math.max(0.45, 1 - ball.z / 160);
    ctx.fillStyle = `rgba(0, 0, 0, ${0.35 * shrink})`;
    ctx.beginPath();
    ctx.ellipse(ball.x, pos.shadowY + 4, BALL.radius * shrink + 2, 4, 0, 0, Math.PI * 2);
    ctx.fill();
    // The ball itself, lifted by its height.
    ctx.fillStyle = PALETTE.ball;
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, BALL.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#222222';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = '#222222';
    ctx.beginPath();
    ctx.arc(pos.x - 2, pos.y - 1, 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(pos.x + 3, pos.y + 2, 1.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(pos.x + 1, pos.y - 4, 1.4, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawScoreboard(state) {
    const a = state.teams[0];
    const b = state.teams[1];
    ctx.fillStyle = 'rgba(16, 24, 39, 0.92)';
    roundRect(ctx, 330, 8, 620, 66, 12);
    ctx.fill();
    ctx.strokeStyle = '#f2c94c';
    ctx.lineWidth = 2;
    roundRect(ctx, 330, 8, 620, 66, 12);
    ctx.stroke();
    ctx.textBaseline = 'middle';
    ctx.font = `bold 22px ${FONT}`;
    ctx.textAlign = 'right';
    ctx.fillStyle = '#ff8a7a';
    ctx.fillText(a.def.name.toUpperCase(), 545, 32);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#8dbcff';
    ctx.fillText(b.def.name.toUpperCase(), 735, 32);
    ctx.font = `bold 36px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(String(a.score), 585, 34);
    ctx.fillText(String(b.score), 695, 34);
    ctx.fillStyle = '#f2c94c';
    ctx.font = `bold 24px ${FONT}`;
    ctx.fillText(state.mode === 'shootout' ? `R${Math.min(state.shootout.round, SHOOTOUT_ROUNDS)}/${SHOOTOUT_ROUNDS}` : fmtClock(state.clock), 640, 34);
    ctx.fillStyle = '#aab4c0';
    ctx.font = `13px ${FONT}`;
    const sub = state.mode === 'shootout'
      ? `PENALTY SHOOTOUT · FOX ${state.shootout.playerScore} — ${state.shootout.aiScore} WOL`
      : `${a.def.short} ${a.shots} SHOTS · ${b.def.short} ${b.shots} SHOTS`;
    ctx.fillText(sub, 640, 60);
    // Last event, under the board, on its own dark pill so it reads over the crowd.
    if (state.log.length > 0) {
      const text = state.log[state.log.length - 1];
      ctx.font = `bold 15px ${FONT}`;
      const w = ctx.measureText(text).width + 24;
      ctx.fillStyle = 'rgba(12, 18, 32, 0.75)';
      roundRect(ctx, 640 - w / 2, 78, w, 24, 12);
      ctx.fill();
      ctx.fillStyle = '#f2c94c';
      ctx.textAlign = 'center';
      ctx.fillText(text, 640, 90);
    }
  }

  function drawShootoutHud(state) {
    const so = state.shootout;
    // Kick dots: five per side, green scored, red missed, grey to come.
    for (let team = 0; team < 2; team += 1) {
      const kicks = so.kicks.filter((k) => k.by === team);
      const y = 100;
      const x0 = team === 0 ? 350 : 880;
      ctx.font = `bold 13px ${FONT}`;
      ctx.textAlign = 'left';
      ctx.fillStyle = '#aab4c0';
      ctx.fillText(team === 0 ? 'FOX' : 'WOL', x0 - 44, y + 4);
      for (let i = 0; i < SHOOTOUT_ROUNDS; i += 1) {
        const kx = x0 + i * 26;
        ctx.fillStyle = i < kicks.length ? (kicks[i].scored ? '#7bd88a' : '#e2483d') : 'rgba(255,255,255,0.25)';
        ctx.beginPath();
        ctx.arc(kx, y, 8, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.textAlign = 'center';
    if (so.phase === 'aim') {
      ctx.fillStyle = '#ffffff';
      ctx.font = `bold 18px ${FONT}`;
      ctx.fillText('Move the mouse to aim — click or press Space to shoot', 640, 660);
      // Aim marker.
      ctx.strokeStyle = '#f2c94c';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(so.aimX, so.aimY, 12, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(so.aimX - 18, so.aimY);
      ctx.lineTo(so.aimX + 18, so.aimY);
      ctx.moveTo(so.aimX, so.aimY - 18);
      ctx.lineTo(so.aimX, so.aimY + 18);
      ctx.stroke();
    } else if (so.phase === 'ai-aim') {
      ctx.fillStyle = '#ffffff';
      ctx.font = `bold 18px ${FONT}`;
      ctx.fillText('They are shooting — move the keeper with Up / Down!', 640, 660);
    }
  }

  function drawConfetti(state) {
    const t = state.crowd.time;
    for (let i = 0; i < 90; i += 1) {
      const h = hashString(`confetti-${i}`);
      const x = (h % 1280);
      const speed = 60 + (h % 90);
      const y = ((h % 720) + t * speed) % 720;
      ctx.fillStyle = PALETTE.crowd[h % PALETTE.crowd.length];
      ctx.fillRect(x, y, 6, 9);
    }
  }

  function drawGoalBanner(state) {
    const c = state.celebration;
    const team = state.teams[c.team];
    drawConfetti(state);
    ctx.fillStyle = 'rgba(12, 18, 32, 0.55)';
    ctx.fillRect(0, 250, VIEW.width, 190);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#f2c94c';
    ctx.font = `bold 72px ${FONT}`;
    ctx.fillText('GOAL!', 640, 320);
    ctx.fillStyle = '#ffffff';
    ctx.font = `bold 26px ${FONT}`;
    ctx.fillText(`${c.scorer.name} scores for ${team.def.name}`, 640, 366);
    ctx.font = `bold 30px ${FONT}`;
    ctx.fillText(`${state.teams[0].def.short} ${state.teams[0].score} — ${state.teams[1].score} ${state.teams[1].def.short}`, 640, 408);
  }

  function drawHudHint() {
    ctx.fillStyle = 'rgba(16, 24, 39, 0.8)';
    roundRect(ctx, 380, 694, 520, 20, 10);
    ctx.fill();
    ctx.fillStyle = '#c8d2de';
    ctx.font = `12px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('WASD / Arrows move · Space pass · X or click shoot · Shift sprint · P pause', 640, 704);
  }

  function drawTitle(state, best) {
    ctx.fillStyle = 'rgba(12, 18, 32, 0.82)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#f2c94c';
    ctx.font = `bold 76px ${FONT}`;
    ctx.fillText("STRIKER'S CUP", 640, 150);
    ctx.fillStyle = '#ffffff';
    ctx.font = `bold 24px ${FONT}`;
    ctx.fillText('5-a-side soccer — shape the move, bury the shot', 640, 192);
    ctx.fillStyle = '#aab4c0';
    ctx.font = `18px ${FONT}`;
    ctx.fillText('10 outfield stars · 2 goalkeepers · stamina that matters · 2-minute matches', 640, 224);
    // Mode cards.
    const cards = [
      { key: '1', title: 'QUICK MATCH', lines: ['2-minute match', 'First to the final whistle'] },
      { key: '2', title: 'PENALTY SHOOTOUT', lines: ['Best of 5 kicks each', 'You shoot, then you save'] },
    ];
    cards.forEach((card, i) => {
      const x = 300 + i * 340;
      const selected = (state.menuMode || 1) === i + 1;
      ctx.fillStyle = selected ? 'rgba(242, 201, 76, 0.16)' : 'rgba(255, 255, 255, 0.06)';
      roundRect(ctx, x, 270, 300, 130, 14);
      ctx.fill();
      ctx.strokeStyle = selected ? '#f2c94c' : 'rgba(255,255,255,0.35)';
      ctx.lineWidth = selected ? 3 : 1.5;
      roundRect(ctx, x, 270, 300, 130, 14);
      ctx.stroke();
      ctx.fillStyle = '#f2c94c';
      ctx.font = `bold 20px ${FONT}`;
      ctx.fillText(`[${card.key}]  ${card.title}`, 640 - 170 + i * 340 + 20, 306);
      ctx.fillStyle = '#ffffff';
      ctx.font = `16px ${FONT}`;
      card.lines.forEach((line, j) => ctx.fillText(line, x + 150, 340 + j * 26));
    });
    ctx.fillStyle = '#ffffff';
    ctx.font = `bold 18px ${FONT}`;
    ctx.fillText(`Difficulty: ${state.difficulty === 'amateur' ? 'Amateur' : 'Pro'}  (press F to change)`, 640, 440);
    ctx.fillStyle = '#aab4c0';
    ctx.font = `16px ${FONT}`;
    ctx.fillText('Move  WASD / Arrows      Pass  Space      Shoot  X or click      Sprint  Shift      Pause  P', 640, 480);
    ctx.fillText('Control switches to the Fox nearest the ball — pass to shape the move, shoot when the keeper is beaten.', 640, 508);
    if (best.wins > 0) {
      ctx.fillStyle = '#7bd88a';
      ctx.font = `bold 16px ${FONT}`;
      ctx.fillText(`Foxes wins so far: ${best.wins}`, 640, 544);
    }
    ctx.fillStyle = '#f2c94c';
    ctx.font = `bold 22px ${FONT}`;
    ctx.fillText('Press Enter or click to start', 640, 600);
  }

  function drawPaused() {
    ctx.fillStyle = 'rgba(12, 18, 32, 0.7)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = `bold 56px ${FONT}`;
    ctx.fillText('PAUSED', 640, 340);
    ctx.font = `20px ${FONT}`;
    ctx.fillStyle = '#aab4c0';
    ctx.fillText('Press P to resume', 640, 384);
  }

  function drawFullTime(state) {
    const a = state.teams[0];
    const b = state.teams[1];
    const totalPoss = a.possession + b.possession || 1;
    const best = bestPlayer(state);
    ctx.fillStyle = 'rgba(12, 18, 32, 0.88)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#f2c94c';
    ctx.font = `bold 64px ${FONT}`;
    const title = state.mode === 'shootout'
      ? (state.winner === 0 ? 'FOXES WIN THE SHOOTOUT!' : state.winner === 1 ? 'WOLVES WIN THE SHOOTOUT' : 'DEAD LEVEL')
      : 'FULL TIME';
    ctx.fillText(title, 640, 150);
    ctx.fillStyle = '#ffffff';
    ctx.font = `bold 54px ${FONT}`;
    ctx.fillText(`${a.def.name}  ${a.score} — ${b.score}  ${b.def.name}`, 640, 224);
    ctx.font = `20px ${FONT}`;
    ctx.fillStyle = '#aab4c0';
    const rows = state.mode === 'shootout'
      ? [
        ['Kicks scored', `${state.shootout.playerScore} / ${state.shootout.kicks.filter((k) => k.by === 0).length}`, `${state.shootout.aiScore} / ${state.shootout.kicks.filter((k) => k.by === 1).length}`],
      ]
      : [
        ['Shots', String(a.shots), String(b.shots)],
        ['Shots on target', String(a.onTarget), String(b.onTarget)],
        ['Passes completed', String(a.passes), String(b.passes)],
        ['Possession', `${Math.round((a.possession / totalPoss) * 100)}%`, `${Math.round((b.possession / totalPoss) * 100)}%`],
      ];
    const y0 = 290;
    ctx.font = `bold 18px ${FONT}`;
    ctx.fillStyle = '#f2c94c';
    ctx.fillText(a.def.short, 480, y0);
    ctx.fillText(b.def.short, 800, y0);
    ctx.font = `18px ${FONT}`;
    ctx.fillStyle = '#ffffff';
    rows.forEach((row, i) => {
      const y = y0 + 36 + i * 32;
      ctx.fillStyle = '#aab4c0';
      ctx.fillText(row[0], 640, y);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(row[1], 480, y);
      ctx.fillText(row[2], 800, y);
    });
    const by = y0 + 36 + rows.length * 32 + 30;
    if (best) {
      ctx.fillStyle = '#7bd88a';
      ctx.font = `bold 20px ${FONT}`;
      ctx.fillText(`Best player: ${best.name} (${best.team === 0 ? a.def.name : b.def.name}) — ${best.goals} goal${best.goals === 1 ? '' : 's'}, ${best.assists} assist${best.assists === 1 ? '' : 's'}, ${best.passes} passes`, 640, by);
    }
    ctx.fillStyle = '#f2c94c';
    ctx.font = `bold 22px ${FONT}`;
    ctx.fillText('Press Enter for a rematch — or P for the title screen', 640, by + 52);
  }

  function drawWorld(state) {
    ctx.fillStyle = PALETTE.stand;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    drawCrowd(state);
    drawPitch();
    drawGoals();
    // Players, controlled one last so its ring sits on top.
    const players = state.teams[0].players.concat(state.teams[1].players);
    for (const p of players) {
      if (p !== state.controlled) drawPlayer(p, false);
    }
    if (state.controlled) drawPlayer(state.controlled, true);
    drawBall(state.ball);
  }

  return {
    draw(state, screen, best) {
      ctx.clearRect(0, 0, VIEW.width, VIEW.height);
      ctx.textBaseline = 'alphabetic';
      if (screen === SCREEN_TITLE) {
        drawWorld(state);
        drawTitle(state, best);
        return;
      }
      drawWorld(state);
      drawScoreboard(state);
      if (state.mode === 'shootout' && state.phase !== 'shootout-done') drawShootoutHud(state);
      if (state.phase === 'goal') drawGoalBanner(state);
      if (screen === SCREEN_PAUSED) drawPaused();
      else if (screen === SCREEN_OVER) drawFullTime(state);
      else if (state.phase === 'shootout-done') drawFullTime(state);
      else drawHudHint();
    },
  };
}

export { fmtClock };
