// Harbour Lights Soccer — entry point. Wires the canvas, the loop, the
// menus and the sounds together, and stages the deterministic screenshot
// scenes (?shot=kickoff|play|shot|goal) and the self-test (?selftest=1).

import { DIFFICULTY, formationLine, STEP, VIEW } from './config.js';
import { createAudio } from './audio.js';
import { ACT_CONFIRM, ACT_PASS, ACT_PAUSE, ACT_SHOOT_DOWN, ACT_SHOOT_UP, ACT_SWITCH, ACT_TACKLE, createInput } from './input.js';
import { createRenderer } from './render.js';
import { stageShotScene } from './shots.js';
import {
  clockText, createMatch, doShoot,
  PHASE_FULLTIME, PHASE_PLAY, stepMatch,
} from './world.js';
import { attackGoalCentre } from './teams.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(window.location.search);
const audio = createAudio();
const input = createInput(canvas);
const renderer = createRenderer(11);

let screen = 'menu';
let match = null;
let paused = false;
let teamPick = 0;
let difficultyPick = 'pro';
let lastTime = 0;
let accumulator = 0;
let elapsed = 0;

input.onAnyKey(() => audio.unlock());
input.onMute(() => {
  const muted = audio.toggleMute();
  if (match) match.muted = muted;
});

/** Fit the 1280x720 canvas into the window, letterboxed. */
function fitCanvas() {
  const scale = Math.min(window.innerWidth / VIEW.width, window.innerHeight / VIEW.height);
  canvas.style.width = `${Math.floor(VIEW.width * scale)}px`;
  canvas.style.height = `${Math.floor(VIEW.height * scale)}px`;
}
window.addEventListener('resize', fitCanvas);
fitCanvas();

/** Drain the match's event queue into sounds. */
function drainEvents(state) {
  while (state.events.length > 0) {
    const event = state.events.shift();
    if (event.kind === 'kick') audio.thump(event.power || 0.5);
    else if (event.kind === 'whistle') audio.whistle(event.kind2 || 'short');
    else if (event.kind === 'cheer') audio.cheer();
    else if (event.kind === 'near-miss') audio.ooh();
    else if (event.kind === 'save') audio.thump(0.3);
    else if (event.kind === 'goal') audio.cheer();
  }
}

function startMatch() {
  match = createMatch({ humanTeam: teamPick, difficulty: difficultyPick, seed: (Math.random() * 1e9) | 0, autopilot: false });
  match.muted = audio.isMuted();
  screen = 'game';
  paused = false;
  audio.unlock();
  audio.click();
}

/** Menu buttons, in logical coordinates. */
function menuButtons() {
  return {
    rovers: { x: 290, y: 300, w: 320, h: 74 },
    falcons: { x: 670, y: 300, w: 320, h: 74 },
    amateur: { x: 290, y: 420, w: 200, h: 52 },
    pro: { x: 540, y: 420, w: 200, h: 52 },
    legend: { x: 790, y: 420, w: 200, h: 52 },
    start: { x: 490, y: 510, w: 300, h: 64 },
  };
}

function hit(button, point) {
  return point.x >= button.x && point.x <= button.x + button.w && point.y >= button.y && point.y <= button.y + button.h;
}

function drawMenu(t) {
  ctx.fillStyle = '#101623';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  // A painted pitch behind the menu, faint.
  ctx.save();
  ctx.globalAlpha = 0.16;
  ctx.fillStyle = '#3da35d';
  ctx.fillRect(96, 92, 1088, 536);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2;
  ctx.strokeRect(96, 92, 1088, 536);
  ctx.beginPath();
  ctx.arc(640, 360, 74, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffd166';
  ctx.font = 'bold 64px system-ui, sans-serif';
  ctx.fillText('HARBOUR LIGHTS', VIEW.width / 2, 120);
  ctx.fillStyle = '#f4f7fb';
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.fillText('FIVE-A-SIDE SOCCER', VIEW.width / 2, 168);
  ctx.fillStyle = '#aab6c8';
  ctx.font = '16px system-ui, sans-serif';
  ctx.fillText('Three minutes. Two clubs. One cup under the lights.', VIEW.width / 2, 200);
  ctx.fillStyle = '#ffd166';
  ctx.font = 'bold 14px system-ui, sans-serif';
  ctx.fillText(`Formation ${formationLine()}  •  five-a-side, both teams`, VIEW.width / 2, 226);

  const buttons = menuButtons();
  const mouse = input.mouse();
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.fillStyle = '#aab6c8';
  ctx.fillText('PICK YOUR CLUB', VIEW.width / 2, 272);
  const club = (rect, name, short, shirt, picked, hover) => {
    ctx.fillStyle = picked ? shirt : '#1b2436';
    ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
    ctx.strokeStyle = picked ? '#ffffff' : hover ? '#ffd166' : '#2c3a55';
    ctx.lineWidth = picked ? 3 : 2;
    ctx.strokeRect(rect.x, rect.y, rect.w, rect.h);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.fillText(name, rect.x + rect.w / 2, rect.y + 28);
    ctx.fillStyle = '#dbe4f0';
    ctx.font = '13px system-ui, sans-serif';
    ctx.fillText(picked ? '★ YOUR CLUB' : short, rect.x + rect.w / 2, rect.y + 54);
  };
  club(buttons.rovers, 'Harbour City Rovers', 'ROV  •  teal', '#0e9aa7', teamPick === 0, hit(buttons.rovers, mouse));
  club(buttons.falcons, 'Northgate Falcons', 'FAL  •  amber', '#f5a623', teamPick === 1, hit(buttons.falcons, mouse));

  ctx.fillStyle = '#aab6c8';
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.fillText('DIFFICULTY', VIEW.width / 2, 404);
  const diff = (rect, key, label, blurb, hover) => {
    const picked = difficultyPick === key;
    ctx.fillStyle = picked ? '#2c3a55' : '#1b2436';
    ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
    ctx.strokeStyle = picked ? '#ffd166' : hover ? '#ffd166' : '#2c3a55';
    ctx.lineWidth = picked ? 3 : 2;
    ctx.strokeRect(rect.x, rect.y, rect.w, rect.h);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 16px system-ui, sans-serif';
    ctx.fillText(label, rect.x + rect.w / 2, rect.y + 18);
    ctx.fillStyle = '#aab6c8';
    ctx.font = '11px system-ui, sans-serif';
    ctx.fillText(blurb, rect.x + rect.w / 2, rect.y + 38);
  };
  diff(buttons.amateur, 'amateur', 'Amateur', 'slow reactions', hit(buttons.amateur, mouse));
  diff(buttons.pro, 'pro', 'Pro', 'a fair fight', hit(buttons.pro, mouse));
  diff(buttons.legend, 'legend', 'Legend', 'relentless press', hit(buttons.legend, mouse));

  const start = buttons.start;
  const hoverStart = hit(start, mouse);
  ctx.fillStyle = hoverStart ? '#ffcf4d' : '#ffd166';
  ctx.fillRect(start.x, start.y, start.w, start.h);
  ctx.fillStyle = '#101623';
  ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.fillText('KICK OFF  ▶', start.x + start.w / 2, start.y + start.h / 2 + 1);
  ctx.fillStyle = '#aab6c8';
  ctx.font = '12px system-ui, sans-serif';
  ctx.fillText('WASD move  •  Z pass  •  X hold to shoot  •  Shift sprint  •  C tackle  •  P pause  •  M mute', VIEW.width / 2, 620);
  ctx.fillText('Click a club and a difficulty, then Kick Off — or press Enter.', VIEW.width / 2, 644);
}

function menuStep(actions) {
  const mouse = input.mouse();
  const buttons = menuButtons();
  // A mouse click (ACT_PASS) picks a button; Enter (ACT_CONFIRM) starts.
  if ((actions & ACT_PASS) !== 0) {
    if (hit(buttons.rovers, mouse)) { teamPick = 0; audio.click(); }
    else if (hit(buttons.falcons, mouse)) { teamPick = 1; audio.click(); }
    else if (hit(buttons.amateur, mouse)) { difficultyPick = 'amateur'; audio.click(); }
    else if (hit(buttons.pro, mouse)) { difficultyPick = 'pro'; audio.click(); }
    else if (hit(buttons.legend, mouse)) { difficultyPick = 'legend'; audio.click(); }
    else if (hit(buttons.start, mouse)) { startMatch(); }
  }
  if ((actions & ACT_CONFIRM) !== 0) startMatch();
}

function buildCommand(actions) {
  const move = input.move();
  return {
    mx: move.x,
    my: move.y,
    sprint: input.isSprint(),
    pass: (actions & ACT_PASS) !== 0,
    shootDown: (actions & ACT_SHOOT_DOWN) !== 0,
    shootUp: (actions & ACT_SHOOT_UP) !== 0,
    shootHeld: input.isShootHeld(),
    tackle: (actions & ACT_TACKLE) !== 0,
    switch: (actions & ACT_SWITCH) !== 0,
  };
}

function frame(now) {
  requestAnimationFrame(frame);
  const dtMs = Math.min(100, now - lastTime || 16);
  lastTime = now;
  elapsed += dtMs / 1000;
  const actions = input.takeActions();

  if (screen === 'menu') {
    menuStep(actions);
    drawMenu(elapsed);
    return;
  }

  if ((actions & ACT_PAUSE) !== 0 && match.phase === PHASE_PLAY) {
    paused = !paused;
    audio.click();
  }
  if (match.phase === PHASE_FULLTIME && (actions & ACT_CONFIRM) !== 0) {
    startMatch();
    return;
  }

  if (!paused && match.phase !== PHASE_FULLTIME) {
    accumulator += dtMs / 1000;
    let guard = 0;
    // One-shot presses belong to the first fixed step only: repeating them
    // across the steps of one frame would pass or shoot several times.
    let cmd = buildCommand(actions);
    while (accumulator >= STEP && guard < 5) {
      stepMatch(match, cmd, STEP);
      drainEvents(match);
      accumulator -= STEP;
      guard += 1;
      cmd = { ...cmd, pass: false, shootDown: false, shootUp: false, tackle: false, switch: false };
    }
    if (guard >= 5) accumulator = 0;
  }

  const charge = match.shotCharge ? { power: match.shotCharge.power } : null;
  renderer.render(ctx, match, elapsed, charge);

  if (paused) {
    renderer.drawCentredPanel(ctx, 'PAUSED', ['Take a breather — the clock is stopped.'], 'Press P or Esc to resume');
  }
  document.getElementById('status').textContent =
    `${match.teams[0].def.short} ${match.score[0]}-${match.score[1]} ${match.teams[1].def.short}, ${clockText(match)}`;
}

/** Screenshot mode: stage one scene, draw it once, and stop. */
function shotMode(name, seed) {
  const state = stageShotScene(name, seed);
  state.muted = true;
  renderer.render(ctx, state, 1.2, null);
  document.title = `shot:${name}:ready`;
}

/** Self-test: drive the real simulation through its paces and report. */
function selfTest() {
  const out = { ok: true, checks: [] };
  const check = (name, pass, detail) => {
    out.checks.push({ name, pass: !!pass, detail: detail || '' });
    if (!pass) out.ok = false;
  };
  try {
    const state = createMatch({ humanTeam: 0, difficulty: 'pro', seed: 42, autopilot: true });
    check('match-created', state.phase === 'kickoff', `phase=${state.phase}`);
    const cmd = { mx: 0, my: 0, sprint: false, pass: false, shootDown: false, shootUp: false, shootHeld: false, tackle: false, switch: false };
    for (let i = 0; i < 120; i += 1) stepMatch(state, cmd, STEP);
    check('kickoff-ends', state.phase === 'play', `phase=${state.phase} clock=${state.clock.toFixed(1)}`);
    // Play until half time (stoppages stretch the wall time past 90s).
    let guard = 0;
    while (state.half === 1 && state.phase !== 'fulltime' && guard < 12000) {
      stepMatch(state, cmd, STEP);
      guard += 1;
    }
    check('halftime-reached', state.half === 2 || state.phase === 'fulltime', `half=${state.half} phase=${state.phase} score=${state.score}`);
    // Force a goal: a point-blank rocket at the far corner, too fast for
    // the keeper's dive to reach.
    state.phase = 'play';
    const striker = state.teams[0].players[5];
    striker.x = 1090;
    striker.y = 300;
    state.ball.owner = striker;
    state.ball.x = 1106;
    state.ball.y = 300;
    state.ball.z = 0;
    const goal = attackGoalCentre(0, state.attackRight);
    const farCorner = goal.y + (striker.y < 360 ? 55 : -55);
    doShoot(state, striker, 1, Math.atan2(farCorner - striker.y, goal.x - striker.x));
    let scored = false;
    for (let i = 0; i < 120; i += 1) {
      stepMatch(state, cmd, STEP);
      if (state.phase === 'goal') { scored = true; break; }
    }
    check('goal-scores', scored, `score=${state.score}`);
    check('goal-banner-phase', state.phase === 'goal', `phase=${state.phase}`);
    for (let i = 0; i < 300; i += 1) stepMatch(state, cmd, STEP);
    check('kickoff-after-goal', state.phase === 'kickoff' || state.phase === 'play', `phase=${state.phase}`);
    // Run the clock to full time.
    state.half = 2;
    state.clock = 179.5;
    state.phase = 'play';
    for (let i = 0; i < 60; i += 1) stepMatch(state, cmd, STEP);
    check('fulltime', state.phase === 'fulltime', `phase=${state.phase} score=${state.score}`);
    // Restart works.
    const again = createMatch({ humanTeam: 1, difficulty: 'legend', seed: 7, autopilot: false });
    check('restart', again.phase === 'kickoff' && again.score[0] === 0, `phase=${again.phase}`);
    // A minute of autopilot football produces passes and shots.
    const passState = createMatch({ humanTeam: 0, difficulty: 'pro', seed: 99, autopilot: true });
    for (let i = 0; i < 3600; i += 1) stepMatch(passState, cmd, STEP);
    check('passes-happen', passState.stats.passes[0] + passState.stats.passes[1] > 0, `passes=${passState.stats.passes}`);
    check('shots-happen', passState.stats.shots[0] + passState.stats.shots[1] > 0, `shots=${passState.stats.shots}`);
  } catch (err) {
    out.ok = false;
    out.error = String(err && err.stack || err);
  }
  const el = document.getElementById('test-result');
  el.textContent = JSON.stringify(out, null, 2);
  document.title = out.ok ? 'selftest:PASS' : 'selftest:FAIL';
}

/** Test hook: read-only access to the live match for automated play-tests. */
window.__harbour = {
  get screen() { return screen; },
  get match() { return match; },
  get paused() { return paused; },
};

if (params.has('shot')) {
  shotMode(params.get('shot') || 'kickoff', Number(params.get('seed') || 11));
} else if (params.has('selftest')) {
  selfTest();
} else {
  requestAnimationFrame(frame);
}
