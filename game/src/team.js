// Teams and their brains: formations, runs, pressing, shooting and goalkeeping. The
// human controls one outfield player; every other player on both sides is driven here,
// from the same numbers, so a pass, a press and a dive all obey the same rules.

import { BALL, DIFFICULTY, PLAYER, PITCH, TEAMS } from './config.js';
import { kickBall } from './ball.js';
import { attackDirection, attackedLineX, clampToPitch, defendedLineX, formationSpots, goalBottom, goalTop, pitchCentreX, pitchCentreY, pitchLeft, pitchRight } from './pitch.js';

export function createPlayer(def, team, index, spot) {
  return {
    id: `${team}-${index}`,
    team,
    num: def.num,
    name: def.name,
    role: def.role,
    x: spot.x,
    y: spot.y,
    homeX: spot.x,
    homeY: spot.y,
    vx: 0,
    vy: 0,
    fx: attackDirection(team),
    fy: 0,
    stamina: PLAYER.staminaMax,
    sprinting: false,
    goals: 0,
    assists: 0,
    passes: 0,
    shots: 0,
    tackleTimer: 0,
    /** Seconds until this player may pass again: a first touch, not a ping-pong. */
    passTimer: 0,
    stumble: 0,
    dive: 0,
    diveX: 0,
    diveY: 0,
  };
}

export function createTeam(teamIndex, kickingOff) {
  const def = TEAMS[teamIndex];
  const spots = formationSpots(teamIndex, kickingOff);
  return {
    index: teamIndex,
    def,
    score: 0,
    shots: 0,
    onTarget: 0,
    passes: 0,
    possession: 0,
    players: def.players.map((p, i) => createPlayer(p, teamIndex, i, spots[i])),
  };
}

export function allPlayers(state) {
  return state.teams[0].players.concat(state.teams[1].players);
}

export function nearestPlayer(players, x, y, skipGoalkeeper) {
  let best = null;
  let bestDist = Infinity;
  for (const p of players) {
    if (skipGoalkeeper && p.role === 'GK') continue;
    const d = Math.hypot(p.x - x, p.y - y);
    if (d < bestDist) {
      bestDist = d;
      best = p;
    }
  }
  return best;
}

/** Steer a player toward a point at a speed; returns the distance left. */
export function moveToward(player, tx, ty, speed, dt) {
  const dx = tx - player.x;
  const dy = ty - player.y;
  const dist = Math.hypot(dx, dy);
  if (dist < 2) {
    player.vx = 0;
    player.vy = 0;
    return dist;
  }
  player.vx = (dx / dist) * speed;
  player.vy = (dy / dist) * speed;
  if (dist > 6) {
    player.fx = dx / dist;
    player.fy = dy / dist;
  }
  player.x += player.vx * dt;
  player.y += player.vy * dt;
  clampToPitch(player);
  return dist;
}

/** Ease a player to a stop when they have nowhere to go. */
export function holdStill(player) {
  player.vx = 0;
  player.vy = 0;
}

function staminaCost(player, sprinting, dt) {
  if (sprinting && player.stamina > 0) {
    player.stamina = Math.max(0, player.stamina - PLAYER.sprintDrain * dt);
  } else {
    player.stamina = Math.min(PLAYER.staminaMax, player.stamina + PLAYER.regen * dt);
  }
  player.sprinting = sprinting && player.stamina > 0;
}

export function playerSpeed(player, sprinting) {
  const base = PLAYER.speed * (player.role === 'GK' ? 1.08 : 1);
  const sprint = sprinting && player.stamina > 1 ? PLAYER.sprint : base;
  return sprint * (player.stumble > 0 ? 0.45 : 1);
}

/**
 * Teammates without the ball: hold a shape that shifts toward the ball, and make runs.
 * The striker pushes past the defence when a teammate carries the ball; the midfielders
 * spread wide so a pass has somewhere to go.
 */
export function updateTeammates(state, dt, rng) {
  const home = state.teams[0];
  const ball = state.ball;
  const diff = DIFFICULTY[state.difficulty];
  const hasBall = ball.owner && ball.owner.team === 0;
  for (const p of home.players) {
    if (p === state.controlled || p.role === 'GK') continue;
    if (p.stumble > 0) p.stumble -= dt;
    // A pass is coming to this player: run onto the ball, not back to shape.
    if (ball.pass && ball.pass.receiver === p) {
      const dist = moveToward(p, ball.x, ball.y, PLAYER.speed * 1.05, dt);
      staminaCost(p, false, dt);
      if (dist < 4) holdStill(p);
      continue;
    }
    // Shape shifts toward the ball: the team leans up the pitch as the ball advances.
    const lean = (ball.x - pitchCentreX()) / PITCH.w;
    let tx = p.homeX + lean * 170;
    let ty = p.homeY + (ball.y - pitchCentreY()) * 0.22;
    if (hasBall && ball.owner !== p) {
      if (p.role === 'ST') {
        // The striker makes the run: past the last defender, toward the far post.
        tx = attackedLineX(0) - 190;
        ty = ball.y < pitchCentreY() ? pitchCentreY() + 130 : pitchCentreY() - 130;
      } else if (p.role === 'MF') {
        tx = p.homeX + lean * 220;
        ty = p.num === 4 ? pitchCentreY() - 190 : pitchCentreY() + 190;
      }
    } else if (!hasBall && ball.owner && ball.owner.team === 1) {
      // Out of possession: drop back and narrow, between the ball and our goal.
      tx = p.homeX - 70 + lean * 120;
    }
    const speed = PLAYER.speed * diff.aiSpeed * 0.92;
    const dist = moveToward(p, tx, ty, speed, dt);
    staminaCost(p, false, dt);
    if (dist < 4) holdStill(p);
  }
}

/**
 * The away side: the nearest outfield player presses the carrier, the next cuts the
 * passing lane, the rest hold their shape. With the ball they dribble up the pitch,
 * pass when a teammate is freer, and shoot when the goal is in range.
 */
export function updateOpponents(state, dt, rng, actions) {
  const away = state.teams[1];
  const ball = state.ball;
  const diff = DIFFICULTY[state.difficulty];
  const carrier = ball.owner;
  const awayHasBall = carrier && carrier.team === 1;

  // Who presses: the closest outfield player to the ball, plus a second when it is close.
  const pressers = away.players
    .filter((p) => p.role !== 'GK')
    .sort((a, b) => Math.hypot(a.x - ball.x, a.y - ball.y) - Math.hypot(b.x - ball.x, b.y - ball.y));

  for (const p of away.players) {
    if (p.role === 'GK') continue;
    if (p.stumble > 0) p.stumble -= dt;
    if (p.tackleTimer > 0) p.tackleTimer -= dt;
    const speed = PLAYER.speed * diff.aiSpeed;
    // A pass is coming to this player: run onto the ball, not back to shape.
    if (ball.pass && ball.pass.receiver === p) {
      moveToward(p, ball.x, ball.y, speed * 1.05, dt);
      staminaCost(p, false, dt);
      continue;
    }
    if (awayHasBall && carrier === p) {
      // The carrier dribbles at the goal; shoot in range, pass when a teammate is free.
      const goalX = attackedLineX(1);
      const goalY = pitchCentreY();
      const distGoal = Math.hypot(goalX - p.x, goalY - p.y);
      // Pressed means a Fox is close to the carrier, not a teammate.
      const nearestFox = nearestPlayer(state.teams[0].players, p.x, p.y, true);
      const presserNear = nearestFox !== null && Math.hypot(nearestFox.x - p.x, nearestFox.y - p.y) < 60;
      if (distGoal < 340 && (rng() < 0.5 || presserNear)) {
        actions.shoot(p, goalX, goalY + (rng() - 0.5) * 70);
      } else if (presserNear && rng() < 0.5) {
        actions.pass(p);
      } else {
        // Dribble: toward the goal, steering away from the nearest presser.
        let tx = goalX;
        let ty = goalY + (p.y < pitchCentreY() ? -40 : 40);
        const near = nearestPlayer(state.teams[0].players, p.x, p.y, true);
        if (near && Math.hypot(near.x - p.x, near.y - p.y) < 60) {
          ty = p.y + (p.y < near.y ? -90 : 90);
        }
        moveToward(p, tx, ty, speed * PLAYER.dribble, dt);
        staminaCost(p, false, dt);
      }
    } else if (awayHasBall) {
      // Support: push up, spread wide, offer the pass. The striker makes the run
      // past the last defender, toward the far post, so a forward pass has a target.
      const lean = (ball.x - pitchCentreX()) / PITCH.w;
      let tx = p.homeX + lean * 200;
      let ty = p.homeY + (ball.y - pitchCentreY()) * 0.25;
      if (p.role === 'ST') {
        tx = attackedLineX(1) + 190;
        ty = ball.y < pitchCentreY() ? pitchCentreY() + 130 : pitchCentreY() - 130;
      } else if (p.role === 'MF') {
        tx = p.homeX + lean * 220;
        ty = p.num === 4 ? pitchCentreY() - 190 : pitchCentreY() + 190;
      }
      moveToward(p, tx, ty, speed * 0.92, dt);
      staminaCost(p, false, dt);
    } else {
      // Defending: press, or cut the lane, or hold shape.
      const rank = pressers.indexOf(p);
      if (rank === 0) {
        const tx = ball.x + (ball.owner ? ball.owner.fx * 8 : 0);
        const ty = ball.y + (ball.owner ? ball.owner.fy * 8 : 0);
        const distToBall = Math.hypot(ball.x - p.x, ball.y - p.y);
        // Pressing: sprint to close down from distance, then match the carrier.
        const pressSpeed = speed * (distToBall > 70 ? 1.14 : 0.98);
        moveToward(p, tx, ty, pressSpeed, dt);
        staminaCost(p, distToBall > 70, dt);
        // Close enough to nick it: the same tackle the human makes with Space.
        if (ball.owner && ball.owner.team === 0 && p.tackleTimer <= 0) {
          const carrier = ball.owner;
          if (Math.hypot(carrier.x - p.x, carrier.y - p.y) < PLAYER.tackleRange) {
            p.tackleTimer = PLAYER.tackleCooldown;
            const edge = (p.stamina - carrier.stamina) / 200;
            if (rng() < 0.45 + edge) {
              const mate = nearestPlayer(away.players, p.x, p.y, false);
              const angle = Math.atan2((mate ? mate.y : pitchCentreY()) - p.y, (mate ? mate.x : pitchCentreX()) - p.x) + (rng() - 0.5) * 0.6;
              kickBall(ball, p.x + Math.cos(angle) * 120, p.y + Math.sin(angle) * 120, 300, 0, p);
              ball.looseTimer = 0;
              carrier.stumble = 0.6;
            } else {
              p.stumble = 0.8;
            }
          }
        }
      } else if (rank === 1 && ball.owner && ball.owner.team === 0) {
        // Cut the lane between the carrier and the most advanced teammate.
        const striker = state.teams[0].players.find((q) => q.role === 'ST');
        const mx = (ball.owner.x + striker.x) / 2;
        const my = (ball.owner.y + striker.y) / 2;
        moveToward(p, mx, my, speed * 0.95, dt);
        staminaCost(p, false, dt);
      } else {
        const lean = (ball.x - pitchCentreX()) / PITCH.w;
        moveToward(p, p.homeX + lean * 150, p.homeY + (ball.y - pitchCentreY()) * 0.2, speed * 0.9, dt);
        staminaCost(p, false, dt);
      }
    }
  }
}

/**
 * The goalkeeper: holds the line and tracks the ball, then dives when a shot is coming.
 * A dive is a burst toward where the ball will cross the line; it leaves the keeper
 * committed, so a well-placed shot still beats a keeper who guessed wrong.
 */
export function updateGoalkeeper(state, team, dt, rng) {
  const keeper = state.teams[team].players.find((p) => p.role === 'GK');
  const ball = state.ball;
  const diff = DIFFICULTY[state.difficulty];
  const lineX = defendedLineX(team);
  const dir = team === 0 ? 1 : -1;
  if (keeper.dive > 0) {
    keeper.dive -= dt;
    const speed = PLAYER.speed * 1.8;
    moveToward(keeper, keeper.diveX, keeper.diveY, speed, dt);
    return;
  }
  // Resting spot: a step off the line, tracking the ball's height on the pitch.
  const restX = lineX + dir * 22;
  const restY = Math.min(goalBottom() + 30, Math.max(goalTop() - 30, ball.y));
  // A shot is coming: the ball is fast, close, and heading at our goal.
  const towardUs = team === 0 ? ball.vx < -160 : ball.vx > 160;
  const close = Math.abs(ball.x - lineX) < 330;
  if (ball.owner === null && towardUs && close && ball.z < 60) {
    const timeToLine = Math.abs((lineX - ball.x) / (ball.vx || 1));
    const crossY = ball.y + ball.vy * timeToLine;
    keeper.dive = 0.45;
    keeper.diveX = lineX + dir * 8;
    // The keeper guesses: the error is the gap between a dive and a goal.
    keeper.diveY = Math.min(goalBottom() + 14, Math.max(goalTop() - 14, crossY + (rng() - 0.5) * diff.diveError));
    return;
  }
  moveToward(keeper, restX, restY, PLAYER.speed * 1.05, dt);
  staminaCost(keeper, false, dt);
}

/** Keep players from standing inside each other: a gentle push apart. */
export function separatePlayers(players) {
  for (let i = 0; i < players.length; i += 1) {
    for (let j = i + 1; j < players.length; j += 1) {
      const a = players[i];
      const b = players[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy);
      const min = PLAYER.radius * 2 - 2;
      if (dist > 0.01 && dist < min) {
        const push = (min - dist) / 2;
        const nx = dx / dist;
        const ny = dy / dist;
        a.x -= nx * push;
        a.y -= ny * push;
        b.x += nx * push;
        b.y += ny * push;
        clampToPitch(a);
        clampToPitch(b);
      }
    }
  }
}

export { BALL, pitchLeft, pitchRight };
