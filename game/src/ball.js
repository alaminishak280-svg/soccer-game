// The ball: rolling friction, wall bounces, and a shot that rises. Height (z) is a real
// part of the physics — a shot climbs over a defender's foot and drops back down — and
// the renderer draws the ball above its shadow by exactly that height.

import { BALL, GOAL, PITCH, STEP } from './config.js';
import { goalBottom, goalTop, inGoalMouth, pitchBottom, pitchLeft, pitchRight, pitchTop } from './pitch.js';

export function createBall() {
  return {
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    z: 0,
    vz: 0,
    /** The player dribbling the ball, or null while it travels free. */
    owner: null,
    /** The pass in flight, or null: { receiver, team, tx, ty }. */
    pass: null,
    /** How long since the ball last changed feet, so a passer cannot win it straight back. */
    looseTimer: 0,
    lastTouch: null,
    /** Distance covered while airborne, for the trail the renderer draws. */
    speed: 0,
  };
}

export function resetBall(ball, x, y) {
  ball.x = x;
  ball.y = y;
  ball.vx = 0;
  ball.vy = 0;
  ball.z = 0;
  ball.vz = 0;
  ball.owner = null;
  ball.pass = null;
  ball.looseTimer = 0;
  ball.lastTouch = null;
  ball.speed = 0;
}

/** Kick the ball toward a point at a speed, with an optional rise (a shot climbs). */
export function kickBall(ball, tx, ty, speed, rise, kicker) {
  const dx = tx - ball.x;
  const dy = ty - ball.y;
  const len = Math.hypot(dx, dy) || 1;
  ball.vx = (dx / len) * speed;
  ball.vy = (dy / len) * speed;
  ball.vz = rise;
  ball.owner = null;
  ball.pass = null;
  ball.looseTimer = 0;
  if (kicker) ball.lastTouch = kicker;
}

/**
 * Advance the ball one fixed step. Returns 'goal-left' / 'goal-right' when it crosses a
 * goal line inside the mouth and under the bar, 'out-left' / 'out-right' / 'out-top' /
 * 'out-bottom' when it crosses a line anywhere else (the walls bounce it back), else ''.
 */
export function updateBall(ball, dt) {
  const damp = Math.exp(-BALL.friction * dt);
  ball.vx *= damp;
  ball.vy *= damp;
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  ball.speed = Math.hypot(ball.vx, ball.vy);
  if (ball.speed < BALL.stopSpeed && ball.z === 0) {
    ball.vx = 0;
    ball.vy = 0;
    ball.speed = 0;
  }
  // Height: rise, then gravity pulls it back to the grass.
  if (ball.z > 0 || ball.vz !== 0) {
    ball.z += ball.vz * dt;
    ball.vz -= BALL.gravity * dt;
    if (ball.z <= 0) {
      ball.z = 0;
      ball.vz = ball.vz < -80 ? -ball.vz * 0.35 : 0;
    }
  }
  ball.looseTimer += dt;

  const r = BALL.radius;
  // Goal lines: inside the mouth and under the bar is a goal; anywhere else the wall
  // bounces the ball back into play, so the game never needs a throw-in.
  if (ball.x - r < pitchLeft()) {
    if (inGoalMouth(ball.y) && ball.z < GOAL.bar) return 'goal-left';
    ball.x = pitchLeft() + r;
    ball.vx = Math.abs(ball.vx) * BALL.wallBounce;
    return 'out-left';
  }
  if (ball.x + r > pitchRight()) {
    if (inGoalMouth(ball.y) && ball.z < GOAL.bar) return 'goal-right';
    ball.x = pitchRight() - r;
    ball.vx = -Math.abs(ball.vx) * BALL.wallBounce;
    return 'out-right';
  }
  if (ball.y - r < pitchTop()) {
    ball.y = pitchTop() + r;
    ball.vy = Math.abs(ball.vy) * BALL.wallBounce;
    return 'out-top';
  }
  if (ball.y + r > pitchBottom()) {
    ball.y = pitchBottom() - r;
    ball.vy = -Math.abs(ball.vy) * BALL.wallBounce;
    return 'out-bottom';
  }
  return '';
}

/** The ball's shadow stays on the grass; the ball itself draws above it by its height. */
export function ballDrawPosition(ball) {
  return { x: ball.x, y: ball.y - ball.z * 0.9, shadowY: ball.y };
}

export { PITCH, STEP, goalBottom, goalTop };
