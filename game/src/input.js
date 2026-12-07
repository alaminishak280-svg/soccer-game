// Keyboard and mouse input. Held keys give a steering direction; one-shot presses
// (pass, shoot, start, pause) are queued as flags and taken once by the loop, so a
// press between two frames is never lost and never counted twice. The mouse aims a
// shot and, in a shootout, aims the penalty.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;

const UP = new Set(['ArrowUp', 'KeyW']);
const DOWN = new Set(['ArrowDown', 'KeyS']);
const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);
const SPRINT = new Set(['ShiftLeft', 'ShiftRight']);
const PASS = new Set(['Space']);
const SHOOT = new Set(['KeyX', 'Enter']);
const CONFIRM = new Set(['Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);
const MODE_ONE = new Set(['Digit1']);
const MODE_TWO = new Set(['Digit2']);
const DIFF_KEY = new Set(['KeyF']);

export function createInput(canvas) {
  let up = false;
  let down = false;
  let left = false;
  let right = false;
  let sprint = false;
  let pass = false;
  let shoot = false;
  let actions = 0;
  let mode = 0;
  let diffToggle = false;
  let mouseX = 0;
  let mouseY = 0;
  let click = false;
  let clickX = 0;
  let clickY = 0;

  function scalePoint(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * 1280,
      y: ((event.clientY - rect.top) / rect.height) * 720,
    };
  }

  window.addEventListener('keydown', (event) => {
    if (UP.has(event.code)) up = true;
    else if (DOWN.has(event.code)) down = true;
    else if (LEFT.has(event.code)) left = true;
    else if (RIGHT.has(event.code)) right = true;
    else if (SPRINT.has(event.code)) sprint = true;
    else if (PASS.has(event.code)) {
      if (!event.repeat) pass = true;
    } else if (SHOOT.has(event.code)) {
      if (!event.repeat) shoot = true;
    } else if (PAUSE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PAUSE;
    } else if (MODE_ONE.has(event.code)) {
      if (!event.repeat) mode = 1;
    } else if (MODE_TWO.has(event.code)) {
      if (!event.repeat) mode = 2;
    } else if (DIFF_KEY.has(event.code)) {
      if (!event.repeat) diffToggle = true;
    } else return;
    if (CONFIRM.has(event.code) && !event.repeat) actions |= ACTION_CONFIRM;
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    if (UP.has(event.code)) up = false;
    else if (DOWN.has(event.code)) down = false;
    else if (LEFT.has(event.code)) left = false;
    else if (RIGHT.has(event.code)) right = false;
    else if (SPRINT.has(event.code)) sprint = false;
  });
  // A key released while the tab is hidden never sends keyup: let go of everything.
  window.addEventListener('blur', () => {
    up = false;
    down = false;
    left = false;
    right = false;
    sprint = false;
  });
  canvas.addEventListener('pointermove', (event) => {
    const p = scalePoint(event);
    mouseX = p.x;
    mouseY = p.y;
  });
  canvas.addEventListener('pointerdown', (event) => {
    const p = scalePoint(event);
    mouseX = p.x;
    mouseY = p.y;
    click = true;
    clickX = p.x;
    clickY = p.y;
    actions |= ACTION_CONFIRM;
  });

  return {
    /** The frame's steering and one-shot presses, in the shape the world consumes. */
    read() {
      const out = {
        up,
        down,
        left,
        right,
        sprint,
        pass,
        shoot,
        mouseX,
        mouseY,
        click,
        clickX,
        clickY,
      };
      // A click is also a shot aimed at the click point, when the game is running.
      if (click) {
        out.shoot = true;
        out.shootX = clickX;
        out.shootY = clickY;
      }
      pass = false;
      shoot = false;
      click = false;
      return out;
    },
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    takeMode() {
      const taken = mode;
      mode = 0;
      return taken;
    },
    takeDiffToggle() {
      const taken = diffToggle;
      diffToggle = false;
      return taken;
    },
  };
}
