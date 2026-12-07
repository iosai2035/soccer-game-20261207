// Teams, squads and formations. Two original clubs — Harbour City Rovers
// and Northgate Falcons — each six players: a keeper and five outfielders
// in a 1-2-2-1 shape. Every player carries a home position in the formation;
// the AI shifts the whole block with the ball and only the nearest player
// leaves shape to press.

import { FORMATION, PITCH, SQUAD_NAMES, STAMINA, TEAMS } from './config.js';

export const PLAYER_COUNT = 6;

export function createPlayer(teamIndex, slot, name) {
  const def = FORMATION[slot];
  return {
    team: teamIndex,
    slot,
    role: def.role,
    num: slot === 0 ? 1 : slot + 1,
    name,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    dir: teamIndex === 0 ? 0 : Math.PI, // facing the goal they attack
    home: { x: 0, y: 0 },
    target: { x: 0, y: 0 },
    stamina: STAMINA.max,
    state: 'normal', // normal | tackle | stumble | celebrate
    stateT: 0,
    tackleCd: 0,
    decisionT: 0,
    dribbleT: 0,
    speedBoost: 1,
    isControlled: false,
    runLane: 0,
  };
}

/** Build both squads for a fresh match. */
export function createTeams() {
  const teams = [];
  for (let t = 0; t < 2; t += 1) {
    const players = [];
    for (let slot = 0; slot < PLAYER_COUNT; slot += 1) {
      players.push(createPlayer(t, slot, SQUAD_NAMES[t][slot]));
    }
    teams.push({ def: TEAMS[t], players, shapeShift: { x: 0, y: 0 } });
  }
  return teams;
}

/**
 * A player's home position on the pitch. `attackRight` is true when the team
 * attacks toward the right-hand goal; the formation is mirrored otherwise.
 */
export function homePosition(teamIndex, slot, attackRight) {
  const def = FORMATION[slot];
  const fx = attackRight ? def.x : 1 - def.x;
  return {
    x: PITCH.x + fx * PITCH.width,
    y: PITCH.y + def.y * PITCH.height,
  };
}

/** Put both teams on their formation spots for a kick-off. */
export function placeFormation(teams, attackRightByTeam) {
  for (let t = 0; t < 2; t += 1) {
    for (const player of teams[t].players) {
      const home = homePosition(t, player.slot, attackRightByTeam[t]);
      player.home = home;
      player.x = home.x;
      player.y = home.y;
      player.vx = 0;
      player.vy = 0;
      player.dir = attackRightByTeam[t] ? 0 : Math.PI;
      player.target = { ...home };
      player.state = 'normal';
      player.stateT = 0;
      player.tackleCd = 0;
    }
  }
  // The kick-off taker stands on the ball; his partner tucks in behind.
  const kickoffTeam = attackRightByTeam[0] ? 0 : 1;
  const taker = teams[kickoffTeam].players[5];
  taker.x = PITCH.x + PITCH.width / 2 - (attackRightByTeam[kickoffTeam] ? 14 : -14);
  taker.y = PITCH.y + PITCH.height / 2;
}

/** The goalkeeper of a team. */
export function keeperOf(team) {
  return team.players[0];
}

/** Outfield players only. */
export function outfieldOf(team) {
  return team.players.slice(1);
}

/** The player on a team closest to a point (optionally outfield only). */
export function nearestPlayer(team, x, y, outfieldOnly) {
  let best = null;
  let bestDist = Infinity;
  for (const player of team.players) {
    if (outfieldOnly && player.role === 'GK') continue;
    const dx = player.x - x;
    const dy = player.y - y;
    const d = dx * dx + dy * dy;
    if (d < bestDist) {
      bestDist = d;
      best = player;
    }
  }
  return best;
}

/** The goal a team attacks: 1 for the right-hand goal, 0 for the left. */
export function attackGoalIndex(teamIndex, attackRightByTeam) {
  return attackRightByTeam[teamIndex] ? 1 : 0;
}

/** The centre of the goal a team attacks. */
export function attackGoalCentre(teamIndex, attackRightByTeam) {
  const right = attackRightByTeam[teamIndex];
  return {
    x: right ? PITCH.x + PITCH.width : PITCH.x,
    y: PITCH.y + PITCH.height / 2,
  };
}
