// The match itself: kick-off, play, goals, celebrations, full time, and the penalty
// shootout. One fixed step at a time, driven by an input object the keyboard, the
// mouse and the screenshot autopilot all produce in the same shape.

import { BALL, DIFFICULTY, GOAL_CELEBRATION, MATCH_SECONDS, PLAYER, SHOOTOUT_ROUNDS, STEP, TEAMS } from './config.js';
import { createBall, kickBall, resetBall, updateBall } from './ball.js';
import { createRandom } from './random.js';
import { attackedLineX, clampToPitch, defendedLineX, formationSpots, goalBottom, goalTop, inGoalMouth, pitchCentreX, pitchCentreY, pitchLeft, pitchRight } from './pitch.js';
import { allPlayers, createTeam, moveToward, nearestPlayer, separatePlayers, updateGoalkeeper, updateOpponents, updateTeammates } from './team.js';

export function createMatch(difficulty, mode, seed) {
  const state = {
    mode,
    difficulty,
    seed,
    // The shootout's guesses draw from this stream, so a seeded match replays.
    rng: createRandom(seed),
    phase: mode === 'shootout' ? 'shootout' : 'kickoff',
    kickoffTimer: 0.9,
    kickoffTeam: 0,
    clock: MATCH_SECONDS,
    teams: [createTeam(0, 0), createTeam(1, 0)],
    ball: createBall(),
    controlled: null,
    celebration: { timer: 0, scorer: null, team: -1 },
    crowd: { excitement: 0.25, time: 0 },
    log: [],
    events: [],
    shootout: null,
    best: { wins: 0 },
    over: false,
  };
  if (mode === 'shootout') setupShootout(state, 'player');
  else resetKickoff(state, 0);
  return state;
}

export function resetKickoff(state, kickingOff) {
  state.kickoffTeam = kickingOff;
  for (let t = 0; t < 2; t += 1) {
    const spots = formationSpots(t, kickingOff);
    state.teams[t].players.forEach((p, i) => {
      p.x = spots[i].x;
      p.y = spots[i].y;
      p.homeX = spots[i].x;
      p.homeY = spots[i].y;
      p.vx = 0;
      p.vy = 0;
      p.stamina = PLAYER.staminaMax;
      p.stumble = 0;
      p.dive = 0;
    });
  }
  resetBall(state.ball, pitchCentreX(), pitchCentreY());
  const striker = state.teams[kickingOff].players.find((p) => p.role === 'ST');
  state.ball.owner = striker;
  state.ball.lastTouch = striker;
  state.controlled = kickingOff === 0 ? striker : nearestPlayer(state.teams[0].players, state.ball.x, state.ball.y, true);
  state.phase = 'kickoff';
  state.kickoffTimer = 0.9;
}

/** The pass in flight finds its receiver, an interception, or a loose-ball pickup. */
function resolvePossession(state, rng) {
  const ball = state.ball;
  if (ball.owner) return;
  const players = allPlayers(state);
  // A pass arriving at its receiver is trapped first.
  if (ball.pass) {
    const r = ball.pass.receiver;
    if (Math.hypot(ball.x - r.x, ball.y - r.y) < 30) {
      takePossession(state, r, true);
      return;
    }
    // An opponent stepping into the lane wins it back.
    for (const p of players) {
      if (p.team === ball.pass.team || p.role === 'GK') continue;
      if (Math.hypot(ball.x - p.x, ball.y - p.y) < 16 && ball.speed < 430) {
        takePossession(state, p, false);
        state.log.push(`${p.name} intercepts the pass`);
        return;
      }
    }
    if (ball.speed < 40) ball.pass = null;
  }
  // A slow loose ball is won by whoever gets there first.
  if (ball.speed < 130 && ball.looseTimer > 0.35) {
    const near = nearestPlayer(players, ball.x, ball.y, false);
    if (near && Math.hypot(ball.x - near.x, ball.y - near.y) < 18) takePossession(state, near, false);
  }
}

function takePossession(state, player, completedPass) {
  const ball = state.ball;
  const prevTeam = ball.pass ? ball.pass.team : ball.lastTouch ? ball.lastTouch.team : -1;
  ball.owner = player;
  ball.pass = null;
  ball.vx = 0;
  ball.vy = 0;
  ball.vz = 0;
  ball.z = 0;
  ball.looseTimer = 0;
  // A first touch: the receiver must hold the ball a beat before passing on.
  player.passTimer = 0.45;
  if (completedPass && prevTeam === player.team) {
    player.passes += 1;
    state.teams[player.team].passes += 1;
    const passer = ball.lastTouch;
    if (passer && passer !== player && passer.team === player.team) state.pendingAssist = passer;
  }
  if (state.controlled && state.controlled.team === 0) {
    // Control follows the ball for the human side.
    if (player.team === 0) state.controlled = player;
  }
}

/** Pick the pass: the teammate most open, most forward, most in line with the run. */
export function tryPass(state, player, rng) {
  const ball = state.ball;
  if (ball.owner !== player || player.passTimer > 0) return false;
  const team = state.teams[player.team];
  const diff = DIFFICULTY[state.difficulty];
  let best = null;
  let bestScore = -Infinity;
  for (const mate of team.players) {
    if (mate === player) continue;
    const dx = mate.x - player.x;
    const dy = mate.y - player.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 1) continue;
    const align = (dx * player.fx + dy * player.fy) / dist;
    const forward = (mate.x - player.x) * (player.team === 0 ? 1 : -1);
    let nearestFoe = Infinity;
    for (const foe of state.teams[1 - player.team].players) {
      nearestFoe = Math.min(nearestFoe, Math.hypot(foe.x - mate.x, foe.y - mate.y));
    }
    const score = align * 2 + forward / 300 + Math.min(nearestFoe, 220) / 220 + (mate.role === 'GK' ? -3 : 0);
    if (score > bestScore) {
      bestScore = score;
      best = mate;
    }
  }
  if (!best) return false;
  const dist = Math.hypot(best.x - player.x, best.y - player.y);
  const lead = Math.min(dist / BALL.passSpeed, 0.6);
  const tx = best.x + best.vx * lead + (rng() - 0.5) * diff.passError;
  const ty = best.y + best.vy * lead + (rng() - 0.5) * diff.passError;
  kickBall(ball, tx, ty, BALL.passSpeed, 0, player);
  ball.pass = { receiver: best, team: player.team, tx, ty };
  state.pendingAssist = player;
  return true;
}

/** Shoot at the goal: aim for the far post, with a rise so the ball climbs. */
export function tryShoot(state, player, tx, ty, rng) {
  const ball = state.ball;
  if (ball.owner !== player) return false;
  const diff = DIFFICULTY[state.difficulty];
  const goalX = attackedLineX(player.team);
  const goalY = pitchCentreY();
  let aimX = tx;
  let aimY = ty;
  if (aimX === undefined || aimY === undefined) {
    aimX = goalX;
    // Far post from where the shooter stands, with a little error either way.
    aimY = goalY + (player.y < goalY ? 34 : -34) + (rng() - 0.5) * diff.shootError;
  }
  aimY = Math.min(goalBottom() + 30, Math.max(goalTop() - 30, aimY));
  // A shot climbs, but not over the bar: the rise is sized so the ball is back under
  // the crossbar by the time it reaches the line from shooting range.
  kickBall(ball, aimX, aimY, BALL.shotSpeed, 110 + rng() * 40, player);
  ball.pass = null;
  player.shots += 1;
  state.teams[player.team].shots += 1;
  if (inGoalMouth(aimY)) state.teams[player.team].onTarget += 1;
  state.pendingAssist = state.pendingAssist && state.pendingAssist.team === player.team ? state.pendingAssist : null;
  return true;
}

/** A tackle when the other side has the ball: win it, or stumble and lose ground. */
export function tryTackle(state, player, rng) {
  const ball = state.ball;
  if (player.tackleTimer > 0 || !ball.owner || ball.owner.team === player.team) return false;
  const carrier = ball.owner;
  const dist = Math.hypot(carrier.x - player.x, carrier.y - player.y);
  if (dist > PLAYER.tackleRange) return false;
  player.tackleTimer = PLAYER.tackleCooldown;
  const edge = (player.stamina - carrier.stamina) / 200;
  if (rng() < 0.45 + edge) {
    const mate = nearestPlayer(state.teams[player.team].players, player.x, player.y, false);
    const angle = Math.atan2((mate ? mate.y : pitchCentreY()) - player.y, (mate ? mate.x : pitchCentreX()) - player.x) + (rng() - 0.5) * 0.6;
    kickBall(ball, player.x + Math.cos(angle) * 120, player.y + Math.sin(angle) * 120, 300, 0, player);
    ball.looseTimer = 0;
    carrier.stumble = 0.6;
    state.log.push(`${player.name} wins it back`);
    return true;
  }
  player.stumble = 0.8;
  return false;
}

function handleGoal(state, scoringTeam, scorer) {
  const team = state.teams[scoringTeam];
  team.score += 1;
  scorer.goals += 1;
  if (state.pendingAssist && state.pendingAssist !== scorer && state.pendingAssist.team === scoringTeam) {
    state.pendingAssist.assists += 1;
  }
  state.pendingAssist = null;
  state.celebration = { timer: GOAL_CELEBRATION, scorer, team: scoringTeam };
  state.crowd.excitement = 1;
  const minute = Math.max(1, Math.ceil((MATCH_SECONDS - state.clock) / 60 * 2));
  state.log.push(`GOAL! ${scorer.name} scores for ${team.def.name} — ${minute}'`);
  state.events.push({ type: 'goal', team: scoringTeam, scorer: scorer.name });
  state.phase = 'goal';
}

/** The keeper got a hand to it: catch the soft ones, parry the hard ones. */
function keeperSave(state, defendingTeam, rng) {
  const keeper = state.teams[defendingTeam].players.find((p) => p.role === 'GK');
  const ball = state.ball;
  const lineX = defendedLineX(defendingTeam);
  const dir = defendingTeam === 0 ? 1 : -1;
  if (ball.speed < 520) {
    ball.x = lineX + dir * 16;
    ball.y = Math.min(goalBottom(), Math.max(goalTop(), ball.y));
    takePossession(state, keeper, false);
    state.log.push(`${keeper.name} saves it!`);
  } else {
    const outAngle = (rng() - 0.5) * 1.6 + (defendingTeam === 0 ? 0 : Math.PI);
    kickBall(ball, ball.x + Math.cos(outAngle) * 200, ball.y + Math.sin(outAngle) * 200, 320, 60, keeper);
    state.log.push(`${keeper.name} parries it away!`);
  }
}

function stepMatch(state, input, dt, rng) {
  const ball = state.ball;
  if (state.phase === 'kickoff') {
    state.kickoffTimer -= dt;
    if (state.kickoffTimer <= 0) state.phase = 'play';
    return;
  }
  if (state.phase === 'goal') {
    state.celebration.timer -= dt;
    state.crowd.excitement = Math.max(0.3, state.crowd.excitement - dt * 0.25);
    if (state.celebration.timer <= 0) {
      resetKickoff(state, 1 - state.celebration.team);
    }
    return;
  }
  if (state.phase !== 'play') return;

  state.clock -= dt;
  state.crowd.time += dt;
  state.crowd.excitement = Math.max(0.12, state.crowd.excitement - dt * 0.05);
  for (const p of allPlayers(state)) {
    if (p.passTimer > 0) p.passTimer -= dt;
  }
  if (state.clock <= 0) {
    state.clock = 0;
    state.phase = 'fulltime';
    state.over = true;
    const winner = state.teams[0].score === state.teams[1].score ? -1 : state.teams[0].score > state.teams[1].score ? 0 : 1;
    state.winner = winner;
    if (winner === 0) state.best.wins += 1;
    state.log.push(winner === -1 ? 'Full time — a draw' : `Full time — ${state.teams[winner].def.name} win`);
    return;
  }

  // The human's player: move, sprint, pass, shoot, tackle.
  const me = state.controlled;
  if (me) {
    if (me.tackleTimer > 0) me.tackleTimer -= dt;
    if (me.stumble > 0) me.stumble -= dt;
    const mx = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    const my = (input.down ? 1 : 0) - (input.up ? 1 : 0);
    const len = Math.hypot(mx, my) || 1;
    const hasBall = ball.owner === me;
    const sprinting = !!input.sprint && (mx !== 0 || my !== 0);
    let speed = PLAYER.speed * (hasBall ? PLAYER.dribble : 1);
    if (sprinting && me.stamina > 1) speed = PLAYER.sprint * (hasBall ? PLAYER.dribble : 1);
    if (me.stumble > 0) speed *= 0.45;
    me.vx = (mx / len) * speed;
    me.vy = (my / len) * speed;
    me.x += me.vx * dt;
    me.y += me.vy * dt;
    if (mx !== 0 || my !== 0) {
      me.fx = mx / len;
      me.fy = my / len;
    }
    me.sprinting = sprinting && me.stamina > 0;
    if (sprinting) me.stamina = Math.max(0, me.stamina - PLAYER.sprintDrain * dt);
    else me.stamina = Math.min(PLAYER.staminaMax, me.stamina + PLAYER.regen * dt);
    clampToPitch(me);
    if (input.pass) {
      if (ball.owner === me) tryPass(state, me, rng);
      else tryTackle(state, me, rng);
    }
    if (input.shoot) {
      if (ball.owner === me) {
        const gx = attackedLineX(0);
        if (input.shootX !== undefined && input.shootY !== undefined) tryShoot(state, me, input.shootX, input.shootY, rng);
        else tryShoot(state, me, gx, pitchCentreY() + (me.y < pitchCentreY() ? 34 : -34), rng);
      }
    }
  }

  // The rest of the pitch thinks for itself.
  const actions = {
    pass: (p) => tryPass(state, p, rng),
    shoot: (p, tx, ty) => tryShoot(state, p, tx, ty, rng),
  };
  updateTeammates(state, dt, rng);
  updateOpponents(state, dt, rng, actions);
  updateGoalkeeper(state, 0, dt, rng);
  updateGoalkeeper(state, 1, dt, rng);

  // The ball: dribbled, or flying free.
  if (ball.owner) {
    const o = ball.owner;
    ball.x = o.x + o.fx * (PLAYER.radius + BALL.radius + 2);
    ball.y = o.y + o.fy * (PLAYER.radius + BALL.radius + 2);
    ball.z = 0;
    ball.vz = 0;
    state.teams[o.team].possession += dt;
    // A goalkeeper who has caught the ball does not hold it forever: after a beat
    // he distributes upfield to a teammate.
    if (o.role === 'GK') {
      state.keeperHold = (state.keeperHold || 0) + dt;
      if (state.keeperHold > 0.9) {
        state.keeperHold = 0;
        tryPass(state, o, rng);
      }
    } else {
      state.keeperHold = 0;
    }
  } else {
    const result = updateBall(ball, dt);
    if (result === 'goal-left' || result === 'goal-right') {
      const scoringTeam = result === 'goal-left' ? 1 : 0;
      const defendingTeam = 1 - scoringTeam;
      const keeper = state.teams[defendingTeam].players.find((p) => p.role === 'GK');
      const diff = DIFFICULTY[state.difficulty];
      const reach = diff.gkReach + (keeper.dive > 0 ? diff.diveBonus : 0);
      const crossX = defendedLineX(defendingTeam);
      if (Math.hypot(ball.x - keeper.x, ball.y - keeper.y) < reach && Math.abs(ball.x - crossX) < 60) {
        keeperSave(state, defendingTeam, rng);
      } else {
        handleGoal(state, scoringTeam, ball.lastTouch && ball.lastTouch.team === scoringTeam ? ball.lastTouch : state.teams[scoringTeam].players.find((p) => p.role === 'ST'));
      }
    }
  }
  resolvePossession(state, rng);
  separatePlayers(allPlayers(state));

  // Control follows the ball for the human side.
  if (state.phase === 'play') {
    if (ball.owner && ball.owner.team === 0) state.controlled = ball.owner;
    else {
      const near = nearestPlayer(state.teams[0].players, ball.x, ball.y, true);
      if (near) state.controlled = near;
    }
  }
}

// ---- Penalty shootout -------------------------------------------------------

function setupShootout(state, turn) {
  const so = {
    round: 1,
    turn,
    playerScore: 0,
    aiScore: 0,
    kicks: [],
    phase: 'aim',
    timer: 0,
    aimX: pitchRight() - 30,
    aimY: pitchCentreY(),
    result: null,
    winner: -1,
    early: false,
  };
  state.shootout = so;
  state.phase = 'shootout';
  // Everyone else watches from the halfway line.
  const spots = formationSpots(0, 0);
  for (let t = 0; t < 2; t += 1) {
    state.teams[t].players.forEach((p, i) => {
      p.x = spots[i].x;
      p.y = spots[i].y;
      p.vx = 0;
      p.vy = 0;
    });
  }
  placeShootoutKick(state);
}

function placeShootoutKick(state) {
  const so = state.shootout;
  const ball = state.ball;
  const diff = DIFFICULTY[state.difficulty];
  if (so.turn === 'player') {
    // The human shoots at the right-hand goal; the Wolves' keeper waits on the line.
    const striker = state.teams[0].players.find((p) => p.role === 'ST');
    const keeper = state.teams[1].players.find((p) => p.role === 'GK');
    striker.x = pitchRight() - 95;
    striker.y = pitchCentreY();
    keeper.x = pitchRight() - 14;
    keeper.y = pitchCentreY();
    keeper.dive = 0;
    resetBall(ball, pitchRight() - 95, pitchCentreY());
    ball.owner = striker;
    state.controlled = striker;
    so.aimX = pitchRight() - 10;
    so.aimY = pitchCentreY() + (state.rng() < 0.5 ? -30 : 30);
    so.phase = 'aim';
    // The keeper guesses a side before the kick, and commits to it.
    so.keeperGuess = pitchCentreY() + (state.rng() < 0.5 ? -1 : 1) * (diff.gkReach + 26);
  } else {
    // The Wolves shoot at the left-hand goal; the human moves the Foxes' keeper.
    const striker = state.teams[1].players.find((p) => p.role === 'ST');
    const keeper = state.teams[0].players.find((p) => p.role === 'GK');
    striker.x = pitchLeft() + 95;
    striker.y = pitchCentreY();
    keeper.x = pitchLeft() + 14;
    keeper.y = pitchCentreY();
    keeper.dive = 0;
    resetBall(ball, pitchLeft() + 95, pitchCentreY());
    ball.owner = striker;
    state.controlled = keeper;
    so.phase = 'ai-aim';
    so.timer = 0.9;
    // Where the shot is going: inside the mouth, with an error the keeper can read.
    so.aimX = pitchLeft() + 8;
    so.aimY = pitchCentreY() + (state.rng() - 0.5) * 86;
  }
  so.result = null;
}

function shootoutKickOver(state, scored) {
  const so = state.shootout;
  const ball = state.ball;
  if (so.turn === 'player') {
    if (scored) so.playerScore += 1;
    so.kicks.push({ by: 0, scored });
    so.turn = 'ai';
  } else {
    if (scored) so.aiScore += 1;
    so.kicks.push({ by: 1, scored });
    so.turn = 'player';
    so.round += 1;
  }
  // Decided early: the other side cannot catch up in the kicks left.
  const playerLeft = SHOOTOUT_ROUNDS - (so.round - 1) - (so.turn === 'ai' ? 0 : 0);
  const aiLeft = SHOOTOUT_ROUNDS - (so.round - 1) - (so.turn === 'player' ? 1 : 0);
  const decided =
    so.playerScore > so.aiScore + aiLeft || so.aiScore > so.playerScore + playerLeft;
  if ((so.round > SHOOTOUT_ROUNDS && so.turn === 'player') || decided) {
    so.winner = so.playerScore === so.aiScore ? -1 : so.playerScore > so.aiScore ? 0 : 1;
    // Level after five each: sudden death, one kick each until someone leads.
    if (so.winner === -1 && so.round > SHOOTOUT_ROUNDS) {
      so.round = SHOOTOUT_ROUNDS + 1;
      so.suddenDeath = true;
      placeShootoutKick(state);
      return;
    }
    if (so.winner === -1) {
      so.round = SHOOTOUT_ROUNDS + 1;
      so.suddenDeath = true;
      placeShootoutKick(state);
      return;
    }
    so.phase = 'done';
    state.phase = 'shootout-done';
    state.winner = so.winner;
    state.over = true;
    if (so.winner === 0) state.best.wins += 1;
    return;
  }
  if (so.suddenDeath && so.turn === 'player') {
    const lastTwo = so.kicks.slice(-2);
    if (lastTwo.length === 2 && lastTwo[0].scored !== lastTwo[1].scored) {
      so.winner = lastTwo[0].scored ? 0 : 1;
      so.phase = 'done';
      state.phase = 'shootout-done';
      state.winner = so.winner;
      state.over = true;
      if (so.winner === 0) state.best.wins += 1;
      return;
    }
  }
  placeShootoutKick(state);
}

function stepShootout(state, input, dt, rng) {
  const so = state.shootout;
  const ball = state.ball;
  state.crowd.time += dt;
  if (so.phase === 'aim') {
    // The mouse aims inside the goal; the keeper has already guessed a side.
    if (input.mouseX !== undefined && input.mouseY !== undefined) {
      so.aimX = Math.min(pitchRight() - 4, Math.max(pitchRight() - 60, input.mouseX));
      so.aimY = Math.min(goalBottom() + 20, Math.max(goalTop() - 20, input.mouseY));
    }
    if (input.left) so.aimY -= 160 * dt;
    if (input.right) so.aimY += 160 * dt;
    // Click, Space or Enter shoots: the mouse aims, the keyboard confirms.
    if (input.shoot || input.pass) {
      const striker = state.teams[0].players.find((p) => p.role === 'ST');
      const keeper = state.teams[1].players.find((p) => p.role === 'GK');
      tryShoot(state, striker, so.aimX, so.aimY, rng);
      keeper.dive = 0.5;
      keeper.diveX = pitchRight() - 8;
      keeper.diveY = so.keeperGuess;
      so.phase = 'flight';
      so.timer = 1.4;
    }
    return;
  }
  if (so.phase === 'ai-aim') {
    so.timer -= dt;
    // The human keeper slides along the line with the arrow keys.
    const keeper = state.teams[0].players.find((p) => p.role === 'GK');
    const my = (input.down ? 1 : 0) - (input.up ? 1 : 0);
    keeper.y = Math.min(goalBottom() + 20, Math.max(goalTop() - 20, keeper.y + my * 340 * dt));
    if (so.timer <= 0) {
      const striker = state.teams[1].players.find((p) => p.role === 'ST');
      tryShoot(state, striker, so.aimX, so.aimY, rng);
      so.phase = 'flight';
      so.timer = 1.4;
    }
    return;
  }
  if (so.phase === 'flight') {
    so.timer -= dt;
    const keeper = state.teams[so.turn === 'player' ? 1 : 0].players.find((p) => p.role === 'GK');
    if (keeper.dive > 0) {
      keeper.dive -= dt;
      moveToward(keeper, keeper.diveX, keeper.diveY, PLAYER.speed * 1.8, dt);
    }
    const result = updateBall(ball, dt);
    const lineX = so.turn === 'player' ? pitchRight() : pitchLeft();
    const crossX = so.turn === 'player' ? pitchRight() : pitchLeft();
    void lineX;
    if (result === 'goal-left' || result === 'goal-right') {
      const scored = (so.turn === 'player' && result === 'goal-right') || (so.turn === 'ai' && result === 'goal-left');
      if (scored) {
        const keeperAtBall = Math.hypot(ball.x - keeper.x, ball.y - keeper.y);
        const diff = DIFFICULTY[state.difficulty];
        if (keeperAtBall < diff.gkReach + diff.diveBonus) {
          so.result = 'saved';
          state.crowd.excitement = 0.6;
          shootoutKickOver(state, false);
          return;
        }
        so.result = 'goal';
        state.crowd.excitement = 1;
        shootoutKickOver(state, true);
        return;
      }
      so.result = 'wide';
      shootoutKickOver(state, false);
      return;
    }
    if (result.startsWith('out-')) {
      // A shot that misses the mouth is wide, not a bounce, in a shootout.
      if ((so.turn === 'player' && result === 'out-right') || (so.turn === 'ai' && result === 'out-left')) {
        so.result = inGoalMouth(ball.y) ? 'saved' : 'wide';
        shootoutKickOver(state, false);
        return;
      }
    }
    if (so.timer <= 0 || ball.speed < 20) {
      so.result = 'saved';
      shootoutKickOver(state, false);
    }
    return;
  }
}

export function step(state, input, dt, rng) {
  if (state.mode === 'shootout') {
    if (state.phase === 'shootout' || state.phase === 'shootout-done') stepShootout(state, input, dt, rng);
    return;
  }
  stepMatch(state, input, dt, rng);
}

/** Best player of the match: goals first, then assists, then passes. */
export function bestPlayer(state) {
  let best = null;
  let bestScore = -1;
  for (const team of state.teams) {
    for (const p of team.players) {
      const score = p.goals * 3 + p.assists * 2 + p.passes * 0.05 + p.shots * 0.1;
      if (score > bestScore) {
        bestScore = score;
        best = p;
      }
    }
  }
  return best;
}

export { STEP, TEAMS };
