// Every tuning number, team and colour in one place. The playfield is a fixed 1280x720
// logical area; the renderer scales it to the window, so no rule below depends on the
// screen size.

export const VIEW = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** A 2-minute match: short enough to finish, long enough for a comeback. */
export const MATCH_SECONDS = 120;

export const PITCH = { x: 80, y: 120, w: 1120, h: 480 };
export const GOAL = { half: 55, depth: 26, bar: 34 };
export const BOX = { depth: 130, half: 150 };
export const SIX_YARD = { depth: 55, half: 90 };
export const PENALTY_SPOT = 95;
export const CENTRE_R = 80;

export const PLAYER = {
  radius: 13,
  speed: 208,
  sprint: 292,
  dribble: 0.88,
  staminaMax: 100,
  sprintDrain: 22,
  regen: 14,
  tackleRange: 30,
  tackleCooldown: 0.8,
};

export const BALL = {
  radius: 7,
  passSpeed: 560,
  shotSpeed: 800,
  /** Exponential damping per second while the ball rolls. */
  friction: 0.9,
  stopSpeed: 12,
  /** Gravity on the ball's height, so a shot rises and drops. */
  gravity: 560,
  wallBounce: 0.55,
};

export const GOAL_CELEBRATION = 2.6;

export const TEAMS = [
  {
    name: 'Ember Foxes',
    short: 'FOX',
    colour: '#e2483d',
    trim: '#ffb03a',
    dark: '#8f1f18',
    players: [
      { num: 1, name: 'Finn', role: 'GK' },
      { num: 2, name: 'Ash', role: 'DF' },
      { num: 3, name: 'Bram', role: 'DF' },
      { num: 4, name: 'Cato', role: 'MF' },
      { num: 5, name: 'Dex', role: 'MF' },
      { num: 9, name: 'Eli', role: 'ST' },
    ],
  },
  {
    name: 'Frost Wolves',
    short: 'WOL',
    colour: '#2f7fe0',
    trim: '#bfe3ff',
    dark: '#173f73',
    players: [
      { num: 1, name: 'Leo', role: 'GK' },
      { num: 2, name: 'Gus', role: 'DF' },
      { num: 3, name: 'Hugo', role: 'DF' },
      { num: 4, name: 'Ivo', role: 'MF' },
      { num: 5, name: 'Jett', role: 'MF' },
      { num: 9, name: 'Kai', role: 'ST' },
    ],
  },
];

/** Formation slots as fractions of the pitch, for the team attacking right. */
export const FORMATION = {
  GK: [0.03, 0.5],
  DF: [[0.22, 0.26], [0.22, 0.74]],
  MF: [[0.42, 0.3], [0.42, 0.7]],
  ST: [[0.58, 0.5]],
};

export const DIFFICULTY = {
  amateur: { label: 'Amateur', aiSpeed: 0.86, gkReach: 30, diveBonus: 15, diveError: 150, shootError: 26, passError: 18, pressDelay: 0.5 },
  pro: { label: 'Pro', aiSpeed: 1.0, gkReach: 30, diveBonus: 16, diveError: 130, shootError: 14, passError: 9, pressDelay: 0.15 },
};

export const SHOOTOUT_ROUNDS = 5;

export const PALETTE = {
  backdrop: '#0c1220',
  stand: '#141c30',
  grassA: '#2f9e4f',
  grassB: '#2a8f47',
  line: '#f4f7f2',
  crowd: ['#e2483d', '#f2c94c', '#2f7fe0', '#f5f0e6', '#7bd88a', '#ff8fb2', '#9b7ff0', '#ff9a3d'],
  ball: '#f8f8f2',
  text: '#f2f5f0',
  muted: '#aab4c0',
  panel: '#101827',
  gold: '#f2c94c',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the win tally is kept between visits (this browser only). */
export const BEST_KEY = 'strikers-cup.wins';
