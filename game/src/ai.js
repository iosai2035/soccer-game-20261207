// The football brain: formation shape, pressing, goalkeeping, off-ball runs
// and the ball-carrier's decisions. The ideas are the sport's own — hold
// your shape, let one man press, keepers track the ball — written here from
// scratch for this game.
//
// Shape rule: the whole outfield block slides with the ball, but only the
// single closest outfielder leaves shape to press it. Everyone else holds
// their shifted home spot, so a team keeps its structure while it defends.
// When a team has the ball, its players push forward into space instead.

import { CENTRE, GOAL, PITCH, PLAYER, STAMINA } from './config.js';
import { clamp, dist, range, turnToward } from './random.js';
import { attackGoalCentre, keeperOf, nearestPlayer, outfieldOf } from './teams.js';

/** How tired a player is: 1 fresh, 0 exhausted. Drives speed and power. */
export function freshness(player) {
  return clamp(player.stamina / STAMINA.max, 0, 1);
}

/** A player's top speed right now, stamina and difficulty folded in. */
export function topSpeed(player, sprinting, boost) {
  const base = sprinting ? PLAYER.sprint : PLAYER.jog;
  const tired = 0.72 + 0.28 * freshness(player);
  return base * tired * (boost || 1);
}

/** Accelerate a player toward a point and face the way he moves. */
export function moveToward(player, tx, ty, speed, dt) {
  const dx = tx - player.x;
  const dy = ty - player.y;
  const d = Math.sqrt(dx * dx + dy * dy);
  if (d < 4) {
    player.vx *= Math.max(0, 1 - 8 * dt);
    player.vy *= Math.max(0, 1 - 8 * dt);
    return;
  }
  const wantX = (dx / d) * speed;
  const wantY = (dy / d) * speed;
  player.vx += (wantX - player.vx) * Math.min(1, 10 * dt);
  player.vy += (wantY - player.vy) * Math.min(1, 10 * dt);
  player.x += player.vx * dt;
  player.y += player.vy * dt;
  player.x = clamp(player.x, PITCH.x - 6, PITCH.x + PITCH.width + 6);
  player.y = clamp(player.y, PITCH.y - 6, PITCH.y + PITCH.height + 6);
  if (Math.abs(player.vx) + Math.abs(player.vy) > 20) {
    player.dir = turnToward(player.dir, Math.atan2(player.vy, player.vx), 9 * dt);
  }
}

/** Drain or recover stamina from how the player just moved. */
export function updateStamina(player, sprinting, moving, dt) {
  if (player.state !== 'normal') return;
  if (sprinting && moving) player.stamina -= STAMINA.sprintDrain * dt;
  else if (moving) player.stamina -= STAMINA.jogDrain * dt;
  else player.stamina += STAMINA.recoverIdle * dt;
  if (!sprinting && moving) player.stamina += STAMINA.recover * dt;
  player.stamina = clamp(player.stamina, 0, STAMINA.max);
}

/**
 * Where the block sits: the formation slides toward the ball, more sideways
 * than lengthways, so the team stays compact and goal-side.
 */
export function shapeShift(ball) {
  return {
    x: clamp((ball.x - CENTRE.x) * 0.16, -110, 110),
    y: clamp((ball.y - CENTRE.y) * 0.26, -90, 90),
  };
}

/** A shifted home spot for an outfield player. */
function shiftedHome(player, shift, push) {
  return {
    x: clamp(player.home.x + shift.x + (push || 0), PITCH.x + 10, PITCH.x + PITCH.width - 10),
    y: clamp(player.home.y + shift.y, PITCH.y + 10, PITCH.y + PITCH.height - 10),
  };
}

/**
 * The keeper's spot: on the goal he DEFENDS — the opposite end from the one
 * his team attacks — tracking the ball across it, and when a shot is
 * coming, diving for the exact point where the ball will cross the line.
 */
export function keeperTarget(state, teamIndex) {
  const team = state.teams[teamIndex];
  const keeper = keeperOf(team);
  const ball = state.ball;
  const defendRight = !state.attackRight[teamIndex];
  const lineX = defendRight ? PITCH.x + PITCH.width : PITCH.x;
  const mouthTop = PITCH.y + (PITCH.height - GOAL.mouth) / 2;
  const mouthBot = mouthTop + GOAL.mouth;
  const ballComing = ball.owner === null && ball.vx !== 0;
  const towardGoal = ballComing && ((defendRight && ball.vx > 120) || (!defendRight && ball.vx < -120));
  if (towardGoal) {
    const t = (lineX - ball.x) / ball.vx;
    if (t > 0 && t < 0.6) {
      const crossY = ball.y + ball.vy * t;
      if (crossY > mouthTop - 30 && crossY < mouthBot + 30) {
        return { x: defendRight ? lineX - 22 : lineX + 22, y: clamp(crossY, mouthTop - 10, mouthBot + 10), danger: true };
      }
    }
  }
  const y = clamp(ball.y, mouthTop - 8, mouthBot + 8);
  return { x: defendRight ? lineX - 16 : lineX + 16, y, danger: false };
}

/**
 * The keeper tries to save a free ball heading for his goal: catch it when
 * it is slow and low, parry it wide when it is not. Returns 'catch',
 * 'parry' or null.
 */
export function keeperSave(state, teamIndex) {
  const team = state.teams[teamIndex];
  const keeper = keeperOf(team);
  const ball = state.ball;
  if (ball.owner || keeper.state !== 'normal') return null;
  const d = dist(keeper.x, keeper.y, ball.x, ball.y);
  if (d > 34 || ball.z > 50) return null;
  const defendRight = !state.attackRight[teamIndex];
  const headingIn = defendRight ? ball.vx > 60 : ball.vx < -60;
  if (!headingIn && d > 20) return null;
  const speed = Math.sqrt(ball.vx * ball.vx + ball.vy * ball.vy);
  if (speed < 520 && ball.z < 26) return 'catch';
  return 'parry';
}

/** Pick the best pass target for a carrier: open, forward, and in line. */
export function bestPassTarget(state, carrier) {
  const team = state.teams[carrier.team];
  const goal = attackGoalCentre(carrier.team, state.attackRight);
  let best = null;
  let bestScore = -Infinity;
  for (const mate of team.players) {
    if (mate === carrier || mate.role === 'GK') continue;
    const d = dist(carrier.x, carrier.y, mate.x, mate.y);
    if (d < 40 || d > 560) continue;
    // Openness: how far the nearest opponent stands from the receiver.
    let nearestOpp = Infinity;
    for (const opp of state.teams[1 - carrier.team].players) {
      nearestOpp = Math.min(nearestOpp, dist(mate.x, mate.y, opp.x, opp.y));
    }
    // Forwardness: progress toward the goal the carrier attacks.
    const forward = dist(carrier.x, carrier.y, goal.x, goal.y) - dist(mate.x, mate.y, goal.x, goal.y);
    const score = nearestOpp * 1.4 + forward * 0.9 - d * 0.25;
    if (score > bestScore) {
      bestScore = score;
      best = mate;
    }
  }
  return best;
}

/**
 * The carrier's decision, refreshed every reaction interval: shoot when the
 * goal is open and close, pass when pressed, otherwise dribble into space.
 * Returns an intent the world executes.
 */
export function carrierIntent(state, carrier) {
  const ball = state.ball;
  const goal = attackGoalCentre(carrier.team, state.attackRight);
  const goalDist = dist(carrier.x, carrier.y, goal.x, goal.y);
  const diff = state.difficulty;
  const presser = nearestPlayer(state.teams[1 - carrier.team], carrier.x, carrier.y, true);
  const pressDist = presser ? dist(carrier.x, carrier.y, presser.x, presser.y) : Infinity;
  const intent = { move: { x: 0, y: 0 }, sprint: false, pass: false, shoot: false, shootPower: 0, shootAngle: 0 };

  // Shoot: close, with a lane, and not smothered.
  if (goalDist < 320 && pressDist > 34) {
    const aimY = goal.y + range(state.rng, -GOAL.mouth / 2 + 16, GOAL.mouth / 2 - 16);
    intent.shoot = true;
    intent.shootPower = clamp(0.45 + (320 - goalDist) / 320 * 0.55, 0.45, 1);
    intent.shootAngle = Math.atan2(aimY - carrier.y, goal.x - carrier.x);
    intent.shootAngle += range(state.rng, -1, 1) * (diff.shotError / Math.max(120, goalDist));
    return intent;
  }
  // Pass: pressed, or a team-mate is free ahead.
  if (pressDist < 46 || state.rng() < 0.08) {
    const target = bestPassTarget(state, carrier);
    if (target) {
      intent.pass = true;
      intent.passTarget = target;
      return intent;
    }
  }
  // Dribble: toward the goal, steering into the open lane.
  let aimX = goal.x;
  let aimY = goal.y;
  const nearestOpp = nearestPlayer(state.teams[1 - carrier.team], carrier.x, carrier.y, false);
  if (nearestOpp && dist(carrier.x, carrier.y, nearestOpp.x, nearestOpp.y) < 120) {
    // Swerve away from the nearest opponent.
    const away = Math.atan2(carrier.y - nearestOpp.y, carrier.x - nearestOpp.x);
    aimX = carrier.x + Math.cos(away) * 160 + (goal.x - carrier.x) * 0.4;
    aimY = carrier.y + Math.sin(away) * 160 + (goal.y - carrier.y) * 0.4;
  }
  const len = Math.max(1, Math.sqrt((aimX - carrier.x) ** 2 + (aimY - carrier.y) ** 2));
  intent.move = { x: (aimX - carrier.x) / len, y: (aimY - carrier.y) / len };
  intent.sprint = pressDist > 90 && goalDist > 200;
  return intent;
}

/**
 * Steer one AI outfielder for a step: press, hold shape, or make a run.
 * The controlled player (human) and the carrier are steered elsewhere.
 */
export function steerOutfielder(state, player, dt) {
  const team = state.teams[player.team];
  const ball = state.ball;
  const hasBall = ball.owner && ball.owner.team === player.team;
  const shift = team.shapeShift;
  const opponents = state.teams[1 - player.team];
  const goal = attackGoalCentre(player.team, state.attackRight);

  if (!hasBall) {
    // Defending: only the closest outfielder presses the ball.
    const presser = nearestPlayer(team, ball.x, ball.y, true);
    if (presser === player) {
      const lead = 0.18;
      moveToward(player, ball.x + ball.vx * lead, ball.y + ball.vy * lead, topSpeed(player, true, state.difficulty.pressSpeed), dt);
      updateStamina(player, true, true, dt);
      return;
    }
    // Everyone else holds the shifted shape, goal-side of the ball.
    const home = shiftedHome(player, shift, 0);
    moveToward(player, home.x, home.y, topSpeed(player, false, 1), dt);
    updateStamina(player, false, dist(player.x, player.y, home.x, home.y) > 12, dt);
    return;
  }

  // Attacking without the ball: make a run into space.
  const carrier = ball.owner;
  const forwardPush = player.role === 'FW' ? 150 : player.role === 'MF' ? 80 : 20;
  const dirSign = goal.x > CENTRE.x ? 1 : -1;
  let tx = clamp(player.home.x + shift.x + forwardPush * dirSign, PITCH.x + 12, PITCH.x + PITCH.width - 12);
  let ty = clamp(player.home.y + shift.y, PITCH.y + 12, PITCH.y + PITCH.height - 12);
  // Drift away from the nearest opponent into the open lane.
  const near = nearestPlayer(opponents, player.x, player.y, false);
  if (near && dist(player.x, player.y, near.x, near.y) < 90) {
    const away = Math.atan2(player.y - near.y, player.x - near.x);
    tx = clamp(tx + Math.cos(away) * 46, PITCH.x + 12, PITCH.x + PITCH.width - 12);
    ty = clamp(ty + Math.sin(away) * 46, PITCH.y + 12, PITCH.y + PITCH.height - 12);
  }
  // The forward runs behind the line when the carrier is deep.
  if (player.role === 'FW' && carrier && Math.abs(carrier.x - CENTRE.x) < 260) {
    tx = clamp(goal.x - dirSign * 130, PITCH.x + 12, PITCH.x + PITCH.width - 12);
    ty = clamp(CENTRE.y + (player.slot % 2 === 0 ? -90 : 90), PITCH.y + 12, PITCH.y + PITCH.height - 12);
  }
  const speed = topSpeed(player, false, 1);
  moveToward(player, tx, ty, speed, dt);
  updateStamina(player, false, true, dt);
}

/**
 * The keeper's step: hold the line, rush a shot, save what he can reach.
 * Returns 'catch' or 'parry' when a save happens; the world executes it.
 */
export function steerKeeper(state, teamIndex, dt) {
  const team = state.teams[teamIndex];
  const keeper = keeperOf(team);
  if (keeper.state !== 'normal') return null;
  const target = keeperTarget(state, teamIndex);
  const speed = topSpeed(keeper, target.danger, target.danger ? 1.15 : 1);
  moveToward(keeper, target.x, target.y, speed, dt);
  updateStamina(keeper, target.danger, true, dt);
  return keeperSave(state, teamIndex);
}

/** Move a player by a raw steering vector (used for the human carrier). */
export function steerByVector(player, mx, my, sprinting, dt, boost) {
  const speed = topSpeed(player, sprinting, boost || 1);
  const len = Math.sqrt(mx * mx + my * my);
  if (len < 0.05) {
    player.vx *= Math.max(0, 1 - 8 * dt);
    player.vy *= Math.max(0, 1 - 8 * dt);
    return;
  }
  const wantX = (mx / len) * speed;
  const wantY = (my / len) * speed;
  player.vx += (wantX - player.vx) * Math.min(1, 12 * dt);
  player.vy += (wantY - player.vy) * Math.min(1, 12 * dt);
  player.x = clamp(player.x + player.vx * dt, PITCH.x - 6, PITCH.x + PITCH.width + 6);
  player.y = clamp(player.y + player.vy * dt, PITCH.y - 6, PITCH.y + PITCH.height - 6);
  player.dir = turnToward(player.dir, Math.atan2(my, mx), 10 * dt);
  updateStamina(player, sprinting, true, dt);
}

/** Idle recovery for a player standing still. */
export function restPlayer(player, dt) {
  player.vx *= Math.max(0, 1 - 8 * dt);
  player.vy *= Math.max(0, 1 - 8 * dt);
  updateStamina(player, false, false, dt);
}
