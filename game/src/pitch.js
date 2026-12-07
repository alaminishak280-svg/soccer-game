// Pitch geometry: where the lines, boxes, goals and formation slots sit. Every other
// module asks here instead of hard-coding a coordinate, so the pitch reads the same in
// the simulation, the renderer and the screenshot staging.

import { BOX, CENTRE_R, FORMATION, GOAL, PENALTY_SPOT, PITCH, SIX_YARD } from './config.js';

export const pitchLeft = () => PITCH.x;
export const pitchRight = () => PITCH.x + PITCH.w;
export const pitchTop = () => PITCH.y;
export const pitchBottom = () => PITCH.y + PITCH.h;
export const pitchCentreX = () => PITCH.x + PITCH.w / 2;
export const pitchCentreY = () => PITCH.y + PITCH.h / 2;

/** The goal mouth's vertical span, centred on the pitch. */
export const goalTop = () => pitchCentreY() - GOAL.half;
export const goalBottom = () => pitchCentreY() + GOAL.half;

export function inGoalMouth(y) {
  return y >= goalTop() && y <= goalBottom();
}

/** The x of the goal line a team defends: team 0 defends the left, team 1 the right. */
export function defendedLineX(team) {
  return team === 0 ? pitchLeft() : pitchRight();
}

/** The x of the goal line a team attacks. */
export function attackedLineX(team) {
  return team === 0 ? pitchRight() : pitchLeft();
}

/** +1 when team 0 attacks (toward the right), -1 when team 1 attacks. */
export function attackDirection(team) {
  return team === 0 ? 1 : -1;
}

export function clampToPitch(player, margin = 0) {
  player.x = Math.min(pitchRight() + margin, Math.max(pitchLeft() - margin, player.x));
  player.y = Math.min(pitchBottom() - margin, Math.max(pitchTop() + margin, player.y));
}

/**
 * Where each player stands at kick-off. `kickingOff` is the team with the ball: its
 * striker starts beside the centre spot, the other striker drops back to halfway.
 */
export function formationSpots(team, kickingOff) {
  const spots = [];
  const defs = [[0.03, 0.5]];
  defs.push(...FORMATION.DF, ...FORMATION.MF, ...FORMATION.ST);
  const dir = attackDirection(team);
  for (let i = 0; i < defs.length; i += 1) {
    const [fx, fy] = defs[i];
    let x = pitchLeft() + (dir === 1 ? fx : 1 - fx) * PITCH.w;
    const y = pitchTop() + fy * PITCH.h;
    // The kick-off striker stands a step behind the ball; the other striker waits
    // outside the centre circle, so the kick-off is not stolen before it starts.
    if (i === 5) x = pitchCentreX() + (team === kickingOff ? -26 * dir : 110 * dir);
    spots.push({ x, y });
  }
  return spots;
}

/** Penalty-box, six-yard box and penalty spot, for one end (team 0 = left end). */
export function endGeometry(team) {
  const left = team === 0;
  const lineX = defendedLineX(team);
  const sign = left ? 1 : -1;
  return {
    box: {
      x: left ? lineX : lineX - BOX.depth,
      y: pitchCentreY() - BOX.half,
      w: BOX.depth,
      h: BOX.half * 2,
    },
    sixYard: {
      x: left ? lineX : lineX - SIX_YARD.depth,
      y: pitchCentreY() - SIX_YARD.half,
      w: SIX_YARD.depth,
      h: SIX_YARD.half * 2,
    },
    spot: { x: lineX + sign * PENALTY_SPOT, y: pitchCentreY() },
    arcCentre: { x: lineX + sign * PENALTY_SPOT, y: pitchCentreY() },
    arcRadius: CENTRE_R,
  };
}
