// Keyboard and mouse input. Held keys give a steering vector; one-shot
// presses (pass, shoot, tackle, pause, confirm) are queued as flags and
// taken once by the loop, so a press between two frames is never lost and
// never counted twice. The mouse position is tracked in logical 1280x720
// coordinates so clicks aim passes and shots the same way keys do.

export const ACT_PASS = 1;
export const ACT_SHOOT_DOWN = 2;
export const ACT_SHOOT_UP = 4;
export const ACT_TACKLE = 8;
export const ACT_PAUSE = 16;
export const ACT_CONFIRM = 32;
export const ACT_SWITCH = 64;

const UP = new Set(['ArrowUp', 'KeyW']);
const DOWN = new Set(['ArrowDown', 'KeyS']);
const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);
const PASS = new Set(['KeyZ']);
const SHOOT = new Set(['KeyX', 'Space']);
const TACKLE = new Set(['KeyC']);
const PAUSE = new Set(['KeyP', 'Escape']);
const CONFIRM = new Set(['Enter']);
const SWITCH = new Set(['Tab']);
const MUTE = new Set(['KeyM']);
const SPRINT = new Set(['ShiftLeft', 'ShiftRight']);

export function createInput(canvas) {
  const held = new Set();
  let actions = 0;
  let shootHeld = false;
  let mouse = { x: 640, y: 360, inside: false };
  let onMute = null;
  let onAnyKey = null;

  function toLogical(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * 1280,
      y: ((event.clientY - rect.top) / rect.height) * 720,
    };
  }

  window.addEventListener('keydown', (event) => {
    if (onAnyKey) onAnyKey();
    if (MUTE.has(event.code)) {
      if (!event.repeat && onMute) onMute();
      return;
    }
    if (SPRINT.has(event.code)) {
      held.add(event.code);
      return;
    }
    if (UP.has(event.code) || DOWN.has(event.code) || LEFT.has(event.code) || RIGHT.has(event.code)) {
      held.add(event.code);
      event.preventDefault();
    } else if (PASS.has(event.code)) {
      if (!event.repeat) actions |= ACT_PASS;
      event.preventDefault();
    } else if (SHOOT.has(event.code)) {
      if (!event.repeat) {
        actions |= ACT_SHOOT_DOWN;
        shootHeld = true;
      }
      event.preventDefault();
    } else if (TACKLE.has(event.code)) {
      if (!event.repeat) actions |= ACT_TACKLE;
      event.preventDefault();
    } else if (SWITCH.has(event.code)) {
      if (!event.repeat) actions |= ACT_SWITCH;
      event.preventDefault();
    } else if (PAUSE.has(event.code)) {
      if (!event.repeat) actions |= ACT_PAUSE;
    } else if (CONFIRM.has(event.code)) {
      if (!event.repeat) actions |= ACT_CONFIRM;
    }
  });

  window.addEventListener('keyup', (event) => {
    held.delete(event.code);
    if (SHOOT.has(event.code)) {
      actions |= ACT_SHOOT_UP;
      shootHeld = false;
    }
  });

  window.addEventListener('blur', () => {
    held.clear();
    shootHeld = false;
  });

  canvas.addEventListener('pointermove', (event) => {
    mouse = { ...toLogical(event), inside: true };
  });
  canvas.addEventListener('pointerdown', (event) => {
    if (onAnyKey) onAnyKey();
    mouse = { ...toLogical(event), inside: true };
    if (event.button === 0) actions |= ACT_PASS;
    else if (event.button === 2) actions |= ACT_TACKLE;
    event.preventDefault();
  });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());

  return {
    /** Normalised steering vector from held keys, {x, y} in [-1, 1]. */
    move() {
      let x = 0;
      let y = 0;
      for (const code of held) {
        if (LEFT.has(code)) x -= 1;
        if (RIGHT.has(code)) x += 1;
        if (UP.has(code)) y -= 1;
        if (DOWN.has(code)) y += 1;
      }
      if (x !== 0 && y !== 0) {
        const len = Math.sqrt(2);
        x /= len;
        y /= len;
      }
      return { x, y };
    },
    /** The one-shot presses since the last call, as ACT_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    isShootHeld() {
      return shootHeld;
    },
    /** True while either Shift key is held. */
    isSprint() {
      for (const code of held) if (SPRINT.has(code)) return true;
      return false;
    },
    mouse() {
      return mouse;
    },
    /** Queue a synthetic action (used by the self-test and the autopilot). */
    queue(action) {
      actions |= action;
    },
    onMute(fn) {
      onMute = fn;
    },
    onAnyKey(fn) {
      onAnyKey = fn;
    },
  };
}
