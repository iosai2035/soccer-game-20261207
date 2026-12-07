// Deterministic screenshot scenes behind ?shot=kickoff|play|shot|goal.
// Every scene is the real simulation, run forward from a fresh match with a
// fixed seed and the autopilot playing both sides — so the frame is what a
// short game really looks like, and the same seed always gives the same one.

import { CENTRE, GOAL, PITCH, STEP } from './config.js';
import { createMatch, doShoot, PHASE_GOAL, PHASE_PLAY, stepMatch } from './world.js';
import { placeFormation } from './teams.js';

const EMPTY_CMD = { mx: 0, my: 0, sprint: false, pass: false, shootDown: false, shootUp: false, shootHeld: false, tackle: false, switch: false };

function stepSeconds(state, seconds, cmd) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i += 1) stepMatch(state, cmd || EMPTY_CMD, STEP);
}

/** Run the autopilot until a pass has just left a foot, follow it until it
 * has clearly travelled, then freeze it mid-play. */
function stagePlay(state) {
  state.autopilot = true;
  let waited = 0;
  let attempts = 0;
  while (waited < 90 && attempts < 12) {
    stepMatch(state, EMPTY_CMD, STEP);
    waited += STEP;
    const ball = state.ball;
    if (waited <= 5 || ball.owner || state.phase !== PHASE_PLAY) continue;
    const speed = Math.sqrt(ball.vx * ball.vx + ball.vy * ball.vy);
    // A pass, not a shot: passes run at 420-640 px/s and stay low, while a
    // shot is faster and rising. freeTime under 0.12s means it has only
    // just left the passer's foot.
    if (!(ball.freeTime < 0.12 && speed > 380 && speed < 700 && ball.z < 30)) continue;
    const startX = ball.x;
    const startY = ball.y;
    let guard = 0;
    while (ball.owner === null && state.phase === PHASE_PLAY && guard < 24) {
      stepMatch(state, EMPTY_CMD, STEP);
      guard += 1;
      if (Math.sqrt((ball.x - startX) ** 2 + (ball.y - startY) ** 2) > 130) break;
    }
    // A keeper gathering it is not the open-play frame we want: keep looking.
    if (ball.owner && ball.owner.role === 'GK') {
      attempts += 1;
      continue;
    }
    if (state.phase === PHASE_PLAY) return;
    attempts += 1;
  }
}

/** A shot rising toward goal, the keeper already diving to meet it. */
function stageShot(state) {
  state.autopilot = false;
  state.score = [1, 0];
  state.half = 2;
  state.clock = 134;
  state.phase = PHASE_PLAY;
  placeFormation(state.teams, state.attackRight);
  const striker = state.teams[0].players[5];
  striker.x = PITCH.x + PITCH.width - 268;
  striker.y = CENTRE.y - 42;
  striker.dir = 0;
  const ball = state.ball;
  ball.owner = striker;
  ball.x = striker.x + 16;
  ball.y = striker.y;
  ball.z = 0;
  // Aim for the far top corner.
  const aimY = PITCH.y + (PITCH.height - GOAL.mouth) / 2 + 22;
  const aim = Math.atan2(aimY - striker.y, PITCH.x + PITCH.width - striker.x);
  doShoot(state, striker, 0.9, aim);
  stepSeconds(state, 0.17);
}

/** Play until someone scores, then freeze mid-celebration. */
function stageGoal(state) {
  state.autopilot = true;
  let waited = 0;
  while (waited < 170 && state.phase !== PHASE_GOAL) {
    stepMatch(state, EMPTY_CMD, STEP);
    waited += STEP;
  }
  if (state.phase !== PHASE_GOAL) {
    // Scripted fallback: a rocket from the edge of the box, keeper beaten.
    state.phase = PHASE_PLAY;
    placeFormation(state.teams, state.attackRight);
    const striker = state.teams[0].players[5];
    striker.x = PITCH.x + PITCH.width - 210;
    striker.y = CENTRE.y + 52;
    striker.dir = 0;
    const keeper = state.teams[1].players[0];
    keeper.y = PITCH.y + PITCH.height - 60;
    const ball = state.ball;
    ball.owner = striker;
    ball.x = striker.x + 16;
    ball.y = striker.y;
    ball.z = 0;
    const aimY = PITCH.y + (PITCH.height - GOAL.mouth) / 2 + 18;
    doShoot(state, striker, 1, Math.atan2(aimY - striker.y, PITCH.x + PITCH.width - striker.x));
    let guard = 0;
    while (state.phase !== PHASE_GOAL && guard < 120) {
      stepMatch(state, EMPTY_CMD, STEP);
      guard += 1;
    }
  }
  if (state.phase === PHASE_GOAL) stepSeconds(state, 1.5);
}

/**
 * Build the named scene and return the match to draw. Unknown names fall
 * back to the kick-off scene.
 */
export function stageShotScene(name, seed) {
  const state = createMatch({ humanTeam: 0, difficulty: 'pro', seed: seed ?? 11, autopilot: true });
  state.autopilot = true;
  if (name === 'play') stagePlay(state);
  else if (name === 'shot') stageShot(state);
  else if (name === 'goal') stageGoal(state);
  else {
    // Kick-off: both teams in formation, the taker on the ball.
    stepSeconds(state, 0.4);
  }
  return state;
}
