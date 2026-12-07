// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s
// steps (several in a slow frame, none in a fast one), and the renderer paints what is
// there. The game moves between four screens: title, play, paused and game over.
//
// ?seed=N fixes the random stream. ?shot=start|action|play|end (with &seed=N) stages
// that scene instead of running the loop, paints it twice and sets window.__shotReady
// for a screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createMatch, step } from './world.js';
import { ACTION_CONFIRM, ACTION_PAUSE, createInput } from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const rng = createRandom(seed);
const renderer = createRenderer(canvas);

// Settings the title screen owns; a new match is built from them when play starts.
const settings = { difficulty: 'amateur', menuMode: 1 };
let match = createMatch(settings.difficulty, 'match', seed);
match.menuMode = settings.menuMode;
match.best.wins = readBest();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the win tally then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, match, rng);
  // The playtest and the screenshot tool read the staged state through this handle.
  window.__match = {
    get state() {
      return match;
    },
    get screen() {
      return scene.screen;
    },
  };
  let painted = 0;
  function paint() {
    renderer.draw(match, scene.screen, match.best);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  let savedResult = false;

  // The playtest and the screenshot tool read the live state through this handle.
  window.__match = {
    get state() {
      return match;
    },
    get screen() {
      return screen;
    },
  };

  // Screen readers (and anyone watching the page's text) hear the screen changes.
  function announce(message) {
    status.textContent = message;
  }

  function startGame(mode) {
    match = createMatch(settings.difficulty, mode, Math.floor(Math.random() * 4294967296));
    match.menuMode = settings.menuMode;
    match.best.wins = best;
    accumulator = 0;
    savedResult = false;
    screen = SCREEN_PLAY;
    // Flush any one-shot presses (the Enter or click that started the game) so the
    // kick-off striker does not shoot the instant play begins.
    input.read();
    announce(mode === 'shootout' ? 'Penalty shootout. Aim with the mouse, click to shoot.' : 'Playing. Two minutes on the clock.');
  }

  function backToTitle() {
    match = createMatch(settings.difficulty, 'match', Math.floor(Math.random() * 4294967296));
    match.menuMode = settings.menuMode;
    match.best.wins = best;
    screen = SCREEN_TITLE;
    announce("Striker's Cup. Press Enter or click to start.");
  }

  function handleActions() {
    const actions = input.takeActions();
    const modeKey = input.takeMode();
    if (modeKey === 1 || modeKey === 2) {
      settings.menuMode = modeKey;
      match.menuMode = modeKey;
    }
    if (input.takeDiffToggle()) {
      settings.difficulty = settings.difficulty === 'amateur' ? 'pro' : 'amateur';
      match.difficulty = settings.difficulty;
      announce(`Difficulty ${settings.difficulty}.`);
    }
    if (actions & ACTION_CONFIRM && screen === SCREEN_TITLE) startGame(settings.menuMode === 2 ? 'shootout' : 'match');
    else if (actions & ACTION_CONFIRM && screen === SCREEN_OVER) startGame(match.mode);
    else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    } else if (actions & ACTION_PAUSE && screen === SCREEN_OVER) {
      backToTitle();
    }
  }

  function stepFrame() {
    if (screen === SCREEN_TITLE) {
      // The title plays a quiet attract loop behind the menu. When that match
      // ends, start a fresh one so the backdrop never freezes on full time.
      if (match.phase === 'fulltime') {
        match = createMatch(settings.difficulty, 'match', Math.floor(Math.random() * 4294967296));
        match.menuMode = settings.menuMode;
        match.best.wins = best;
      }
      step(match, { up: false, down: false, left: false, right: false, sprint: false, pass: false, shoot: false }, STEP, rng);
      return;
    }
    const frameInput = input.read();
    step(match, frameInput, STEP, rng);
    if ((match.phase === 'fulltime' || match.phase === 'shootout-done') && screen === SCREEN_PLAY) {
      screen = SCREEN_OVER;
      if (!savedResult) {
        savedResult = true;
        if (match.winner === 0) {
          best += 1;
          match.best.wins = best;
          saveBest(best);
        }
        announce(`Game over. ${match.teams[0].def.short} ${match.teams[0].score}, ${match.teams[1].def.short} ${match.teams[1].score}.`);
      }
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        stepFrame();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(match, screen, match.best);
  }

  // T returns to the title screen from the full-time screen.
  window.addEventListener('keydown', (event) => {
    if (event.code === 'KeyT' && screen === SCREEN_OVER && !event.repeat) backToTitle();
  });

  // Leaving the tab pauses a running game rather than letting the clock run unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce("Striker's Cup. Press Enter or click to start.");
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
