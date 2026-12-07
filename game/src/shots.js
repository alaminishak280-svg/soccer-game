// The screenshot scenes behind ?shot=start|action|play|end. Each one plays the real
// rules forward from a fresh match for a fixed number of steps, steered by a simple
// autopilot that plays like a decent human (chase the ball, pass when pressed, shoot
// in range), so every frame is what a short game really looks like and the same seed
// always gives the same frame.

import { MATCH_SECONDS, STEP } from './config.js';
import { attackedLineX, pitchCentreX, pitchCentreY } from './pitch.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { step } from './world.js';

const START_SECONDS = 5;
const ACTION_LIMIT_SECONDS = 400;
const PLAY_LIMIT_SECONDS = 150;
const END_LIMIT_SECONDS = 600;
const SAMPLE = 1;

/**
 * Play like a decent human: chase the ball, dribble at the goal, pass when pressed,
 * shoot in range. Returns the input object the world consumes, fresh each step.
 */
export function autopilot(state, rng) {
  const input = {
    up: false,
    down: false,
    left: false,
    right: false,
    sprint: false,
    pass: false,
    shoot: false,
    mouseX: undefined,
    mouseY: undefined,
  };
  if (state.phase !== 'play') return input;
  const me = state.controlled;
  const ball = state.ball;
  if (!me) return input;
  const goalX = attackedLineX(0);
  const goalY = pitchCentreY();
  const distGoal = Math.hypot(goalX - me.x, goalY - me.y);
  const nearestFoe = state.teams[1].players.reduce(
    (best, p) => Math.min(best, Math.hypot(p.x - me.x, p.y - me.y)),
    Infinity,
  );

  let tx;
  let ty;
  if (ball.owner === me) {
    // With the ball: shoot in range, pass when pressed, else dribble at the goal.
    if (distGoal < 330) {
      input.shoot = true;
      input.shootX = goalX;
      input.shootY = goalY + (me.y < goalY ? 34 : -34);
      return input;
    }
    if (nearestFoe < 42) {
      input.pass = true;
      return input;
    }
    tx = goalX;
    ty = goalY + (me.y < goalY ? -60 : 60);
  } else if (ball.owner && ball.owner.team === 1) {
    // Chasing their carrier: run at them, and tackle when close enough.
    tx = ball.owner.x;
    ty = ball.owner.y;
    if (Math.hypot(ball.owner.x - me.x, ball.owner.y - me.y) < 28) input.pass = true;
  } else {
    // Loose ball or a teammate has it: get to where it is going.
    const lead = ball.owner ? 0 : Math.min(0.5, Math.hypot(ball.vx, ball.vy) / 900);
    tx = ball.x + ball.vx * lead;
    ty = ball.y + ball.vy * lead;
  }
  const dx = tx - me.x;
  const dy = ty - me.y;
  const dist = Math.hypot(dx, dy);
  if (dist > 8) {
    input.right = dx > 8;
    input.left = dx < -8;
    input.down = dy > 8;
    input.up = dy < -8;
    input.sprint = dist > 200 && me.stamina > 30;
  }
  return input;
}

/**
 * Set `state` to the named scene (start, action, play or end; any other name is start)
 * and return the screen to draw over it and the best score to show.
 */
export function stageShot(name, state, rng) {
  if (name !== 'action' && name !== 'play' && name !== 'end') {
    for (let i = 0; i < START_SECONDS / STEP; i += 1) step(state, autopilot(state, rng), STEP, rng);
    return { screen: SCREEN_TITLE, best: 0 };
  }
  if (name === 'end') {
    for (let i = 0; i < END_LIMIT_SECONDS / STEP; i += 1) {
      step(state, autopilot(state, rng), STEP, rng);
      if (state.phase === 'fulltime') break;
    }
    return { screen: SCREEN_OVER, best: 0 };
  }
  if (name === 'play') {
    for (let i = 0; i < PLAY_LIMIT_SECONDS / STEP; i += 1) {
      step(state, autopilot(state, rng), STEP, rng);
      const ball = state.ball;
      // A build-up in flight, well into the match: the clock has run, shots have
      // been taken, and the ball is travelling through the attacking half.
      const underway = state.clock <= 100;
      const action = state.teams[0].shots + state.teams[1].shots >= 2;
      const attacking = ball.x > pitchCentreX() + 120 || ball.x < pitchCentreX() - 120;
      if (state.phase === 'play' && underway && action && attacking && ball.pass && ball.speed > 300) break;
    }
    return { screen: SCREEN_PLAY, best: 0 };
  }
  // action: the cover. Play until a goal has been scored and a shot is flying at a
  // goal — a non-zero score, a ball in motion, a game in full flight. Fall back to
  // the second goal's celebration frame itself.
  let goalsSeen = 0;
  for (let i = 0; i < ACTION_LIMIT_SECONDS / STEP; i += 1) {
    step(state, autopilot(state, rng), STEP, rng);
    const goals = state.teams[0].score + state.teams[1].score;
    if (state.phase === 'goal' && goals > goalsSeen) goalsSeen = goals;
    if (state.phase === 'goal' && goalsSeen >= 2 && state.celebration.timer < 2.2 && state.celebration.timer > 1.4) break;
    if (state.phase === 'play' && goals > 0) {
      const ball = state.ball;
      const flying = ball.owner === null && ball.speed > 420;
      const inFinalThird = ball.x > pitchCentreX() + 120 || ball.x < pitchCentreX() - 120;
      if (flying && inFinalThird) break;
    }
    if (state.phase === 'fulltime') break;
  }
  return { screen: SCREEN_PLAY, best: 0 };
}

export { MATCH_SECONDS, SAMPLE };
