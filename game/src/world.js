// The match itself: kick-offs, the clock, halves, goals, restarts, passes,
// shots, tackles, stamina and switching. The world owns the state; the AI
// decides what the computer players do, and the renderer draws it all.

import { BALL, CENTRE, DIFFICULTY, GOAL, HALF_SECONDS, PITCH, PLAYER, STAMINA, TICKER_LINES } from './config.js';
import { clamp, dist, pick, range } from './random.js';
import { createBall, kickBall, placeBall, stepBall } from './physics.js';
import { attackGoalCentre, createTeams, keeperOf, nearestPlayer, placeFormation } from './teams.js';
import {
  bestPassTarget, carrierIntent, freshness, moveToward, restPlayer,
  steerByVector, steerKeeper, steerOutfielder, topSpeed, updateStamina,
} from './ai.js';
import { createRandom } from './random.js';

export const PHASE_KICKOFF = 'kickoff';
export const PHASE_PLAY = 'play';
export const PHASE_GOAL = 'goal';
export const PHASE_RESTART = 'restart';
export const PHASE_HALFTIME = 'halftime';
export const PHASE_FULLTIME = 'fulltime';

/** A fresh match. `opts`: humanTeam (0|1), difficulty ('amateur'|'pro'|'legend'), seed, autopilot. */
export function createMatch(opts) {
  const options = opts || {};
  const state = {
    teams: createTeams(),
    ball: createBall(),
    attackRight: [true, false],
    humanTeam: options.humanTeam ?? 0,
    difficulty: DIFFICULTY[options.difficulty] || DIFFICULTY.pro,
    difficultyKey: options.difficulty || 'pro',
    autopilot: !!options.autopilot,
    rng: createRandom(options.seed ?? 20261207),
    phase: PHASE_KICKOFF,
    phaseT: 0,
    clock: 0,
    half: 1,
    score: [0, 0],
    kickoffTeam: 0,
    controlled: null,
    shotCharge: null,
    events: [],
    ticker: { text: 'Welcome to Harbour Lights — Rovers against Falcons under the lights.', until: 6 },
    tickerT: 14,
    crowd: 0.25,
    shake: 0,
    confetti: [],
    stats: { shots: [0, 0], passes: [0, 0], possession: [0, 0] },
    lastScorer: null,
    goalFlash: 0,
    finished: false,
    seed: options.seed ?? 20261207,
  };
  startKickoff(state, 0);
  return state;
}

function pushEvent(state, kind, data) {
  state.events.push({ kind, ...(data || {}) });
}

function setTicker(state, text, seconds) {
  state.ticker = { text, until: state.clock + (seconds || 6) };
}

/** Line both teams up and give the ball to a team's forward. */
export function startKickoff(state, teamIndex) {
  state.kickoffTeam = teamIndex;
  placeFormation(state.teams, state.attackRight);
  const taker = state.teams[teamIndex].players[5];
  state.ball.owner = taker;
  state.ball.x = taker.x + (state.attackRight[teamIndex] ? BALL.dribbleGap : -BALL.dribbleGap);
  state.ball.y = taker.y;
  state.ball.z = 0;
  state.ball.vx = 0;
  state.ball.vy = 0;
  state.ball.vz = 0;
  state.ball.spin = 0;
  state.phase = PHASE_KICKOFF;
  state.phaseT = 1.5;
  state.shotCharge = null;
  state.controlled = taker.team === state.humanTeam ? taker : nearestPlayer(state.teams[state.humanTeam], state.ball.x, state.ball.y, true);
  for (const team of state.teams) {
    for (const player of team.players) player.isControlled = false;
  }
  state.controlled.isControlled = true;
  pushEvent(state, 'whistle', { kind2: 'short' });
}

/** Swap ends for the second half. */
function swapEnds(state) {
  state.attackRight = [state.attackRight[1], state.attackRight[0]];
}

/** Choose the pass target: aligned with the steering, open, and forward. */
function choosePassTarget(state, carrier, steer) {
  const team = state.teams[carrier.team];
  const goal = attackGoalCentre(carrier.team, state.attackRight);
  const aimX = steer && (steer.x !== 0 || steer.y !== 0) ? steer.x : (goal.x - carrier.x);
  const aimY = steer && (steer.x !== 0 || steer.y !== 0) ? steer.y : (goal.y - carrier.y);
  const aimLen = Math.max(1, Math.sqrt(aimX * aimX + aimY * aimY));
  let best = null;
  let bestScore = -Infinity;
  for (const mate of team.players) {
    if (mate === carrier || mate.role === 'GK') continue;
    const dx = mate.x - carrier.x;
    const dy = mate.y - carrier.y;
    const d = Math.sqrt(dx * dx + dy * dy);
    if (d < 36 || d > 600) continue;
    let nearestOpp = Infinity;
    for (const opp of state.teams[1 - carrier.team].players) {
      nearestOpp = Math.min(nearestOpp, dist(mate.x, mate.y, opp.x, opp.y));
    }
    const align = (dx * aimX + dy * aimY) / (d * aimLen);
    const forward = dist(carrier.x, carrier.y, goal.x, goal.y) - dist(mate.x, mate.y, goal.x, goal.y);
    const score = align * 120 + nearestOpp * 1.1 + forward * 0.7 - d * 0.2;
    if (score > bestScore) {
      bestScore = score;
      best = mate;
    }
  }
  return best || bestPassTarget(state, carrier);
}

/** Pass to a team-mate, leading them so the ball arrives at their feet. */
export function doPass(state, carrier, target, steer) {
  const mate = target || choosePassTarget(state, carrier, steer);
  if (!mate) return false;
  const lead = BALL.passLead;
  const tx = mate.x + mate.vx * lead;
  const ty = mate.y + mate.vy * lead;
  const d = dist(carrier.x, carrier.y, tx, ty);
  const angle = Math.atan2(ty - carrier.y, tx - carrier.x);
  const tired = freshness(carrier);
  const error = (1 - tired) * 0.35 + (carrier.stamina < STAMINA.tiredBelow ? 0.12 : 0);
  const wobble = range(state.rng, -1, 1) * error;
  // Passes stay trappable: no faster than a first touch can handle.
  const speed = clamp(BALL.passSpeed + d * 0.55, 420, 640);
  kickBall(state.ball, angle + wobble, speed, 6, range(state.rng, -30, 30), carrier.team);
  state.ball.lastTouch = carrier.team;
  state.stats.passes[carrier.team] += 1;
  state.ball.owner = null;
  pushEvent(state, 'kick', { power: 0.4 });
  return true;
}

/** Shoot at goal. `power` 0..1 charges speed, rise and curl. */
export function doShoot(state, shooter, power, angle) {
  const goal = attackGoalCentre(shooter.team, state.attackRight);
  const tired = freshness(shooter);
  const aim = angle !== undefined ? angle : Math.atan2(goal.y - shooter.y, goal.x - shooter.x);
  // Even a fresh striker misses sometimes: the error grows as the legs tire
  // and as the shot is rushed with less power behind it.
  const err = 0.028 + (1 - tired) * 0.1 + (1 - power) * 0.05;
  const finalAngle = aim + range(state.rng, -1, 1) * err;
  const speed = (BALL.shotBase + BALL.shotExtra * power) * (0.82 + 0.18 * tired);
  const rise = BALL.shotRise + BALL.shotRiseExtra * power;
  const spin = range(state.rng, -1, 1) * 90 * power;
  kickBall(state.ball, finalAngle, speed, rise, spin, shooter.team);
  state.stats.shots[shooter.team] += 1;
  state.lastShot = { team: shooter.team, at: state.clock };
  state.crowd = Math.min(1, state.crowd + 0.25);
  state.shake = Math.max(state.shake, 3 + power * 3);
  pushEvent(state, 'kick', { power: 0.6 + power * 0.4 });
  pushEvent(state, 'shot', { team: shooter.team });
}

/** A slide tackle: lunge forward, then a stumble while recovering. */
export function doTackle(state, player) {
  if (player.state !== 'normal' || player.tackleCd > 0) return false;
  player.state = 'tackle';
  player.stateT = PLAYER.tackleTime;
  player.tackleCd = PLAYER.tackleCooldown;
  player.vx = Math.cos(player.dir) * PLAYER.tackleLunge;
  player.vy = Math.sin(player.dir) * PLAYER.tackleLunge;
  return true;
}

/** The keeper catches the ball and owns it. */
function keeperCatch(state, keeper) {
  state.ball.owner = keeper;
  state.ball.x = keeper.x;
  state.ball.y = keeper.y;
  state.ball.z = 0;
  state.ball.vx = 0;
  state.ball.vy = 0;
  state.ball.vz = 0;
  state.ball.spin = 0;
  keeper.dribbleT = 0;
  keeper.decisionT = 0.6 + state.rng() * 0.3;
  keeper.distT = 1.2;
  keeper.intent = null;
  pushEvent(state, 'save', { team: keeper.team });
  setTicker(state, `${keeper.name} gathers it safely.`, 4);
}

/** The keeper parries a shot away from goal. */
function keeperParry(state, keeper) {
  const goal = attackGoalCentre(1 - keeper.team, state.attackRight);
  const away = Math.atan2(keeper.y - state.ball.y, keeper.x - state.ball.x);
  const up = state.rng() < 0.5 ? -1 : 1;
  kickBall(state.ball, away + up * 0.9, range(state.rng, 380, 520), range(state.rng, 60, 140), range(state.rng, -120, 120), keeper.team);
  state.crowd = Math.min(1, state.crowd + 0.2);
  pushEvent(state, 'save', { team: keeper.team });
  setTicker(state, `What a save by ${keeper.name}!`, 4);
}

/** A goal has been scored by `teamIndex` (the team attacking that goal). */
function onGoal(state, scoringTeam) {
  state.score[scoringTeam] += 1;
  state.lastScorer = scoringTeam;
  state.phase = PHASE_GOAL;
  state.phaseT = 3.2;
  state.goalFlash = 1;
  state.crowd = 1;
  state.shake = 16;
  state.shotCharge = null;
  const scorer = state.teams[scoringTeam].def;
  const conceder = state.teams[1 - scoringTeam].def;
  setTicker(state, `GOAL! ${scorer.name} find the net — ${state.score[0]}-${state.score[1]}.`, 6);
  pushEvent(state, 'goal', { team: scoringTeam });
  pushEvent(state, 'whistle', { kind2: 'goal' });
  pushEvent(state, 'cheer', {});
  // Confetti bursts from both ends.
  state.confetti = [];
  for (let i = 0; i < 160; i += 1) {
    state.confetti.push({
      x: range(state.rng, PITCH.x, PITCH.x + PITCH.width),
      y: range(state.rng, PITCH.y, PITCH.y + 160),
      vx: range(state.rng, -40, 40),
      vy: range(state.rng, 40, 160),
      size: range(state.rng, 3, 7),
      color: pick(state.rng, ['#ffd166', '#0e9aa7', '#f5a623', '#e5488f', '#ffffff', '#7ac74f']),
      spin: range(state.rng, -6, 6),
      rot: range(state.rng, 0, Math.PI * 2),
      life: range(state.rng, 2.2, 3.2),
    });
  }
  // Everyone near the scorer celebrates; the keeper stays put.
  for (const player of state.teams[scoringTeam].players) {
    if (player.role !== 'GK') {
      player.state = 'celebrate';
      player.stateT = 2.6;
    }
  }
}

/** The ball left the pitch somewhere that is not a goal: restart it. */
function onOutOfBounds(state, side) {
  const ball = state.ball;
  // A shot that flies out within a beat of being struck earns the crowd's groan.
  if (state.lastShot && state.clock - state.lastShot.at < 1.5 && ball.lastTouch === state.lastShot.team) {
    pushEvent(state, 'near-miss', { team: state.lastShot.team });
  }
  const lastTouch = ball.lastTouch;
  const crossedGoalLine = side === 'out-left' || side === 'out-right';
  let awardTeam;
  let spot;
  if (crossedGoalLine) {
    // Goal kick to the team defending that goal: the team attacking the
    // other end. (Team 0 attacks right, so team 0 defends the left goal.)
    const defendingLeft = state.attackRight[0] ? 0 : 1;
    awardTeam = side === 'out-left' ? defendingLeft : 1 - defendingLeft;
    spot = { x: side === 'out-left' ? PITCH.x + 130 : PITCH.x + PITCH.width - 130, y: CENTRE.y + (ball.y > CENTRE.y ? 90 : -90) };
  } else {
    // Throw-in to the opponents of whoever touched it last.
    awardTeam = lastTouch < 0 ? 0 : 1 - lastTouch;
    spot = { x: clamp(ball.x, PITCH.x + 30, PITCH.x + PITCH.width - 30), y: ball.y < CENTRE.y ? PITCH.y + 14 : PITCH.y + PITCH.height - 14 };
  }
  const receiver = nearestPlayer(state.teams[awardTeam], spot.x, spot.y, false);
  placeBall(ball, spot.x, spot.y);
  ball.owner = receiver;
  receiver.x = spot.x;
  receiver.y = spot.y;
  receiver.vx = 0;
  receiver.vy = 0;
  state.phase = PHASE_RESTART;
  state.phaseT = 0.9;
  pushEvent(state, 'whistle', { kind2: 'short' });
}

/** Switch the human's controlled player to the best candidate. */
export function autoSwitch(state, force) {
  const team = state.teams[state.humanTeam];
  const ball = state.ball;
  let want = state.controlled;
  if (ball.owner && ball.owner.team === state.humanTeam) {
    want = ball.owner;
  } else {
    const near = nearestPlayer(team, ball.x, ball.y, true);
    if (near) {
      if (force || !want || dist(near.x, near.y, ball.x, ball.y) + 40 < dist(want.x, want.y, ball.x, ball.y)) want = near;
    }
  }
  if (want && want !== state.controlled) {
    for (const player of team.players) player.isControlled = false;
    state.controlled = want;
    want.isControlled = true;
  }
}

/** Cycle the controlled player to the next-nearest team-mate to the ball. */
export function cycleControlled(state) {
  const team = state.teams[state.humanTeam];
  const sorted = [...team.players]
    .filter((p) => p.role !== 'GK')
    .sort((a, b) => dist(a.x, a.y, state.ball.x, state.ball.y) - dist(b.x, b.y, state.ball.x, state.ball.y));
  const current = sorted.indexOf(state.controlled);
  const next = sorted[(current + 1) % sorted.length];
  if (next && next !== state.controlled) {
    for (const player of team.players) player.isControlled = false;
    state.controlled = next;
    next.isControlled = true;
  }
}

/** Give the ball to a player standing on it, with a first touch. */
function tryTrap(state, player) {
  const ball = state.ball;
  if (ball.owner) return;
  if (ball.z > 26) return;
  const d = dist(player.x, player.y, ball.x, ball.y);
  if (d > BALL.trapRadius + 6) return;
  const speed = Math.sqrt(ball.vx * ball.vx + ball.vy * ball.vy);
  // Nobody touches their own team's kick for a beat: without this a shot
  // deflects off the shooter's own feet on its first step.
  if (player.team === ball.lastTouch && ball.freeTime < 0.2) return;
  if (speed > 720) {
    // Too hot to trap. A team-mate lets it run; an opponent in the way
    // blocks it and it deflects off him.
    if (player.team === ball.lastTouch) return;
    const ang = Math.atan2(ball.vy, ball.vx) + Math.PI + range(state.rng, -0.5, 0.5);
    kickBall(ball, ang, speed * 0.35, 40, 0, player.team);
    return;
  }
  ball.owner = player;
  ball.x = player.x + Math.cos(player.dir) * BALL.dribbleGap;
  ball.y = player.y + Math.sin(player.dir) * BALL.dribbleGap;
  ball.z = 0;
  ball.vx = 0;
  ball.vy = 0;
  ball.vz = 0;
  ball.spin = 0;
  ball.lastTouch = player.team;
  player.dribbleT = 0;
  // A first touch needs a beat before the next decision: without it the
  // receiver passes or shoots on the very next step, every time.
  player.decisionT = 0.45 + state.rng() * 0.35;
  player.intent = null;
  if (player.team === state.humanTeam) autoSwitch(state, true);
}

/** One fixed step of the match. `cmd` is the human (or autopilot) command. */
export function stepMatch(state, cmd, dt) {
  const ball = state.ball;
  state.goalFlash = Math.max(0, state.goalFlash - dt * 0.5);
  state.shake = Math.max(0, state.shake - dt * 22);
  state.crowd = Math.max(0.22, state.crowd - dt * 0.05);
  for (const c of state.confetti) {
    c.x += c.vx * dt;
    c.y += c.vy * dt;
    c.rot += c.spin * dt;
    c.life -= dt;
  }
  state.confetti = state.confetti.filter((c) => c.life > 0);

  if (state.phase === PHASE_KICKOFF || state.phase === PHASE_RESTART) {
    state.phaseT -= dt;
    // Everyone holds shape while the whistle settles.
    for (const team of state.teams) {
      for (const player of team.players) {
        if (player.state === 'normal') restPlayer(player, dt);
      }
    }
    if (state.phaseT <= 0) state.phase = PHASE_PLAY;
    return;
  }

  if (state.phase === PHASE_GOAL) {
    state.phaseT -= dt;
    for (const team of state.teams) {
      for (const player of team.players) {
        if (player.state === 'celebrate') {
          player.stateT -= dt;
          if (player.stateT <= 0) player.state = 'normal';
        }
      }
    }
    if (state.phaseT <= 0) startKickoff(state, 1 - state.lastScorer);
    return;
  }

  if (state.phase === PHASE_HALFTIME) {
    state.phaseT -= dt;
    if (state.phaseT <= 0) {
      swapEnds(state);
      state.half = 2;
      startKickoff(state, 1);
    }
    return;
  }

  if (state.phase === PHASE_FULLTIME) return;

  // ---- PHASE_PLAY ----
  state.clock += dt;
  if (state.clock >= HALF_SECONDS * 2) {
    state.phase = PHASE_FULLTIME;
    state.finished = true;
    pushEvent(state, 'whistle', { kind2: 'long' });
    const home = state.teams[0].def.name;
    const away = state.teams[1].def.name;
    const result = state.score[0] === state.score[1] ? 'It finishes level.' : state.score[0] > state.score[1] ? `${home} take it.` : `${away} take it.`;
    setTicker(state, `Full time: ${home} ${state.score[0]}-${state.score[1]} ${away}. ${result}`, 30);
    return;
  }
  if (state.clock >= HALF_SECONDS && state.half === 1) {
    state.half = 2;
    state.phase = PHASE_HALFTIME;
    state.phaseT = 4;
    pushEvent(state, 'whistle', { kind2: 'long' });
    setTicker(state, `Half time: ${state.teams[0].def.short} ${state.score[0]}-${state.score[1]} ${state.teams[1].def.short}.`, 6);
    return;
  }

  // Ambient commentary every so often.
  state.tickerT -= dt;
  if (state.tickerT <= 0 && state.clock < state.ticker.until) {
    state.tickerT = 16;
    const line = pick(state.rng, TICKER_LINES)
      .replace('{home}', state.teams[0].def.name)
      .replace('{away}', state.teams[1].def.name);
    setTicker(state, line, 7);
  }

  // Shape shifts follow the ball for both teams.
  for (const team of state.teams) {
    const shift = { x: clamp((ball.x - CENTRE.x) * 0.16, -110, 110), y: clamp((ball.y - CENTRE.y) * 0.26, -90, 90) };
    team.shapeShift = shift;
  }

  // Possession time.
  if (ball.owner) state.stats.possession[ball.owner.team] += dt;

  // --- The human's controlled player ---
  const human = state.controlled;
  const humanHasBall = ball.owner === human;
  const humanTeamHasBall = ball.owner && ball.owner.team === state.humanTeam;

  if (state.autopilot) {
    runAutopilot(state, human, cmd, dt);
  } else if (human && human.state === 'normal') {
    if (cmd.switch) cycleControlled(state);
    const sprinting = !!cmd.sprint && human.stamina > 1;
    if (humanHasBall) {
      steerByVector(human, cmd.mx, cmd.my, sprinting, dt, 1);
      if (cmd.pass) doPass(state, human, null, { x: cmd.mx, y: cmd.my });
      if (cmd.shootDown) state.shotCharge = { power: 0.25 };
      if (state.shotCharge) {
        state.shotCharge.power = Math.min(1, state.shotCharge.power + dt / 0.7);
        if (cmd.shootUp || state.shotCharge.power >= 1) {
          const moving = Math.abs(cmd.mx) + Math.abs(cmd.my) > 0.1;
          const goal = attackGoalCentre(state.humanTeam, state.attackRight);
          const angle = moving ? Math.atan2(cmd.my, cmd.mx) : Math.atan2(goal.y - human.y, goal.x - human.x);
          // Aim with the stick: toward the goal, biased by the steering.
          const goalAngle = Math.atan2(goal.y - human.y, goal.x - human.x);
          const aim = moving ? angle * 0.55 + goalAngle * 0.45 : goalAngle;
          doShoot(state, human, state.shotCharge.power, aim);
          state.shotCharge = null;
        }
      }
      if (cmd.tackle) cycleControlled(state);
    } else {
      steerByVector(human, cmd.mx, cmd.my, sprinting, dt, 1);
      if (cmd.tackle) doTackle(state, human);
      if (cmd.pass && !ball.owner) autoSwitch(state, true);
    }
    if (!humanHasBall) autoSwitch(state, false);
  }

  // --- Player states advance for everyone, controlled included ---
  for (let t = 0; t < 2; t += 1) {
    for (const player of state.teams[t].players) {
      player.tackleCd = Math.max(0, player.tackleCd - dt);
      if (player.state === 'tackle') {
        player.stateT -= dt;
        player.x = clamp(player.x + player.vx * dt, PITCH.x - 6, PITCH.x + PITCH.width + 6);
        player.y = clamp(player.y + player.vy * dt, PITCH.y - 6, PITCH.y + PITCH.height - 6);
        player.vx *= Math.max(0, 1 - 5 * dt);
        player.vy *= Math.max(0, 1 - 5 * dt);
        if (player.stateT <= 0) {
          player.state = 'stumble';
          player.stateT = PLAYER.stumbleTime;
        }
      } else if (player.state === 'stumble') {
        player.stateT -= dt;
        player.vx *= Math.max(0, 1 - 6 * dt);
        player.vy *= Math.max(0, 1 - 6 * dt);
        if (player.stateT <= 0) player.state = 'normal';
      } else if (player.state === 'celebrate') {
        player.stateT -= dt;
        if (player.stateT <= 0) player.state = 'normal';
      }
    }
  }

  // --- Steering for every player the human (or autopilot) is not driving ---
  for (let t = 0; t < 2; t += 1) {
    const team = state.teams[t];
    for (const player of team.players) {
      if (player === state.controlled) continue;
      if (player.state !== 'normal') continue;
      if (player.role === 'GK') continue; // keepers are steered below
      if (ball.owner === player) {
        // AI carrier: a decision lasts its reaction interval; while the
        // timer runs after a first touch the carrier just dribbles on.
        player.decisionT -= dt;
        if (player.decisionT <= 0) {
          player.intent = carrierIntent(state, player);
          player.decisionT = state.difficulty.reaction * (0.7 + state.rng() * 0.6);
        }
        const intent = player.intent;
        if (intent && intent.shoot) {
          doShoot(state, player, intent.shootPower, intent.shootAngle);
          player.intent = null;
          player.decisionT = 0.5;
        } else if (intent && intent.pass && intent.passTarget) {
          doPass(state, player, intent.passTarget, null);
          player.intent = null;
          player.decisionT = 0.5;
        } else if (intent) {
          steerByVector(player, intent.move.x, intent.move.y, intent.sprint, dt, 1);
        } else {
          const goal = attackGoalCentre(player.team, state.attackRight);
          const gd = Math.max(1, dist(player.x, player.y, goal.x, goal.y));
          steerByVector(player, (goal.x - player.x) / gd, (goal.y - player.y) / gd, false, dt, 1);
        }
      } else {
        steerOutfielder(state, player, dt);
        // The presser slides in when he gets tight to the carrier.
        if (ball.owner && ball.owner.team !== player.team && player.role !== 'GK') {
          const presser = nearestPlayer(team, ball.x, ball.y, true);
          if (presser === player && dist(player.x, player.y, ball.owner.x, ball.owner.y) < 34 && player.tackleCd <= 0) {
            player.dir = Math.atan2(ball.owner.y - player.y, ball.owner.x - player.x);
            doTackle(state, player);
          }
        }
      }
    }
  }

  // Keepers: position, then save what they can reach. A keeper who has
  // caught the ball distributes it upfield after a beat, like a goal kick.
  for (let t = 0; t < 2; t += 1) {
    const keeper = keeperOf(state.teams[t]);
    if (ball.owner === keeper) {
      keeper.distT = (keeper.distT ?? 1.2) - dt;
      if (keeper.distT <= 0) {
        const target = bestPassTarget(state, keeper);
        if (target) doPass(state, keeper, target, null);
        keeper.distT = 1.2;
      }
      continue;
    }
    const save = steerKeeper(state, t, dt);
    if (save === 'catch') keeperCatch(state, keeper);
    else if (save === 'parry') keeperParry(state, keeper);
  }

  // Slide tackles that connect knock the ball loose.
  for (let t = 0; t < 2; t += 1) {
    for (const player of state.teams[t].players) {
      if (player.state !== 'tackle') continue;
      if (ball.owner && ball.owner.team !== player.team) {
        const owner = ball.owner;
        if (dist(player.x, player.y, owner.x, owner.y) < 26) {
          const ang = Math.atan2(owner.y - player.y, owner.x - player.x) + range(state.rng, -0.6, 0.6);
          kickBall(ball, ang, range(state.rng, 260, 380), 30, 0, player.team);
          owner.state = 'stumble';
          owner.stateT = 0.55;
          player.state = 'stumble';
          player.stateT = 0.4;
          pushEvent(state, 'kick', { power: 0.3 });
        }
      }
    }
  }

  // The carrier dribbles: the ball sits just ahead of his feet in touches.
  if (ball.owner) {
    const owner = ball.owner;
    owner.dribbleT -= dt;
    const gap = BALL.dribbleGap + (owner.dribbleT > 0 ? 7 : 0);
    ball.x = owner.x + Math.cos(owner.dir) * gap;
    ball.y = owner.y + Math.sin(owner.dir) * gap;
    ball.z = 0;
    if (owner.dribbleT <= 0) owner.dribbleT = BALL.dribbleTouch;
  } else {
    // Loose ball: anyone close traps it; keepers dive on it too.
    for (let t = 0; t < 2; t += 1) {
      for (const player of state.teams[t].players) {
        if (player.state === 'normal' || player.role === 'GK') tryTrap(state, player);
        if (ball.owner) break;
      }
      if (ball.owner) break;
    }
  }

  // Ball flight and the lines.
  const outcome = stepBall(ball, dt);
  if (outcome === 'goal-left' || outcome === 'goal-right') {
    // The team attacking that goal scores.
    const scoring = state.attackRight[0] ? (outcome === 'goal-right' ? 0 : 1) : (outcome === 'goal-left' ? 0 : 1);
    onGoal(state, scoring);
  } else if (outcome && outcome.startsWith('out')) {
    // Any line the ball crosses is a restart: a goal kick off the goal
    // line, a throw-in off the side line. Never let the ball sit dead
    // outside the pitch — no one can reach it there.
    onOutOfBounds(state, outcome);
  }
}

/** Autopilot: the computer plays the human's side too (demo and screenshots). */
function runAutopilot(state, controlled, cmd, dt) {
  const ball = state.ball;
  if (!controlled || controlled.state !== 'normal') return;
  if (ball.owner === controlled) {
    controlled.decisionT -= dt;
    if (controlled.decisionT <= 0) {
      controlled.intent = carrierIntent(state, controlled);
      controlled.decisionT = state.difficulty.reaction * (0.7 + state.rng() * 0.6);
    }
    const intent = controlled.intent;
    if (intent && intent.shoot) {
      doShoot(state, controlled, intent.shootPower, intent.shootAngle);
      controlled.intent = null;
      controlled.decisionT = 0.5;
    } else if (intent && intent.pass && intent.passTarget) {
      doPass(state, controlled, intent.passTarget, null);
      controlled.intent = null;
      controlled.decisionT = 0.5;
    } else if (intent) {
      steerByVector(controlled, intent.move.x, intent.move.y, intent.sprint, dt, 1);
    } else {
      const goal = attackGoalCentre(controlled.team, state.attackRight);
      const gd = Math.max(1, dist(controlled.x, controlled.y, goal.x, goal.y));
      steerByVector(controlled, (goal.x - controlled.x) / gd, (goal.y - controlled.y) / gd, false, dt, 1);
    }
  } else {
    // Chase the ball when defending, hold shape when the team has it.
    if (!ball.owner || ball.owner.team !== state.humanTeam) {
      autoSwitch(state, false);
      const me = state.controlled;
      if (me && me.state === 'normal') {
        const bd = Math.max(1, dist(me.x, me.y, ball.x, ball.y));
        steerByVector(me, (ball.x - me.x) / bd, (ball.y - me.y) / bd, true, dt, 0.95);
        if (ball.owner && ball.owner.team !== state.humanTeam && bd < 34 && me.tackleCd <= 0) {
          me.dir = Math.atan2(ball.owner.y - me.y, ball.owner.x - me.x);
          doTackle(state, me);
        }
      }
    } else {
      steerOutfielder(state, controlled, dt);
    }
  }
}

/** Human-readable clock: MM:SS of the match so far. */
export function clockText(state) {
  const total = Math.floor(state.clock);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

/** "1st HALF" / "2nd HALF" / "FULL TIME" for the score bug. */
export function halfText(state) {
  if (state.phase === PHASE_FULLTIME) return 'FULL TIME';
  if (state.phase === PHASE_HALFTIME) return 'HALF TIME';
  return state.half === 1 ? '1st HALF' : '2nd HALF';
}
