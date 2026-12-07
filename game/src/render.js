// Everything the eye sees: the stands and crowd, the marked pitch, the
// goals with their nets, the players and the ball, the TV score bug, the
// commentary ticker, the goal banner and the menu screens. All canvas 2D,
// all drawn from the world state — nothing is a picture file.

import { BALL_RADIUS, FONT, GOAL, PALETTE, PITCH, VIEW } from './config.js';
import { clamp } from './random.js';
import { createRandom, range } from './random.js';
import { clockText, halfText, PHASE_FULLTIME, PHASE_GOAL, PHASE_HALFTIME, PHASE_KICKOFF, PHASE_PLAY, PHASE_RESTART } from './world.js';

/** Crowd dots: one seeded scatter per stand, fixed for the match. */
function buildCrowd(seed) {
  const rng = createRandom(seed);
  const dots = [];
  const colours = ['#e8dcc8', '#c9d6e8', '#e8b8b8', '#b8e8c9', '#e8e0a8', '#d8b8e8', '#f0f0f0', '#a8c8e8'];
  const zones = [
    { x0: 8, y0: 8, x1: 1272, y1: PITCH.y - 14 },
    { x0: 8, y0: PITCH.y + PITCH.height + 14, x1: 1272, y1: 712 },
    { x0: 8, y0: PITCH.y, x1: PITCH.x - 16, y1: PITCH.y + PITCH.height },
    { x0: PITCH.x + PITCH.width + 16, y0: PITCH.y, x1: 1272, y1: PITCH.y + PITCH.height },
  ];
  for (const zone of zones) {
    const count = Math.floor(((zone.x1 - zone.x0) * (zone.y1 - zone.y0)) / 260);
    for (let i = 0; i < count; i += 1) {
      dots.push({
        x: range(rng, zone.x0, zone.x1),
        y: range(rng, zone.y0, zone.y1),
        r: range(rng, 1.6, 3.1),
        color: colours[Math.floor(rng() * colours.length)],
        phase: range(rng, 0, Math.PI * 2),
        wave: rng() < 0.12,
      });
    }
  }
  return dots;
}

export function createRenderer(seed) {
  const crowd = buildCrowd(seed ?? 7);
  let shakeX = 0;
  let shakeY = 0;

  function drawPitch(ctx, state, t) {
    // Stands.
    ctx.fillStyle = PALETTE.stand;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.fillStyle = PALETTE.standDark;
    ctx.fillRect(0, 0, VIEW.width, PITCH.y - 8);
    ctx.fillRect(0, PITCH.y + PITCH.height + 8, VIEW.width, VIEW.height - PITCH.y - PITCH.height - 8);
    // Crowd, with a Mexican wave rolling round the stands after a goal.
    const wave = state.phase === PHASE_GOAL ? (t * 2.2) % (Math.PI * 2) : -1;
    for (const dot of crowd) {
      let y = dot.y;
      if (wave >= 0 && dot.wave) {
        const along = (dot.x / VIEW.width) * Math.PI * 2;
        const d = Math.abs(((along - wave + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
        if (d < 0.9) y -= (0.9 - d) * 9;
      }
      const bob = state.crowd > 0.6 ? Math.sin(t * 9 + dot.phase) * 1.2 : 0;
      ctx.fillStyle = dot.color;
      ctx.globalAlpha = 0.92;
      ctx.beginPath();
      ctx.arc(dot.x, y + bob, dot.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    // Advertising boards.
    ctx.fillStyle = '#101623';
    ctx.fillRect(0, PITCH.y - 12, VIEW.width, 6);
    ctx.fillRect(0, PITCH.y + PITCH.height + 6, VIEW.width, 6);
    ctx.fillStyle = PALETTE.accent;
    ctx.font = 'bold 9px ' + FONT;
    ctx.textAlign = 'center';
    ctx.fillText('HARBOUR LIGHTS  •  MAKE.FUN CUP  •  HARBOUR LIGHTS  •  MAKE.FUN CUP', VIEW.width / 2, PITCH.y - 4);
    ctx.fillStyle = '#7dd3fc';
    ctx.fillText('ROVERS  •  FALCONS  •  FIVE-A-SIDE UNDER THE LIGHTS', VIEW.width / 2, PITCH.y + PITCH.height + 11);

    // The pitch: mowing stripes.
    const stripes = 11;
    for (let i = 0; i < stripes; i += 1) {
      ctx.fillStyle = i % 2 === 0 ? PALETTE.pitchA : PALETTE.pitchB;
      ctx.fillRect(PITCH.x + (i * PITCH.width) / stripes, PITCH.y, PITCH.width / stripes + 1, PITCH.height);
    }
    // Markings.
    ctx.strokeStyle = PALETTE.line;
    ctx.lineWidth = 2.5;
    ctx.strokeRect(PITCH.x, PITCH.y, PITCH.width, PITCH.height);
    ctx.beginPath();
    ctx.moveTo(PITCH.x + PITCH.width / 2, PITCH.y);
    ctx.lineTo(PITCH.x + PITCH.width / 2, PITCH.y + PITCH.height);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(PITCH.x + PITCH.width / 2, PITCH.y + PITCH.height / 2, 74, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = PALETTE.line;
    ctx.beginPath();
    ctx.arc(PITCH.x + PITCH.width / 2, PITCH.y + PITCH.height / 2, 3.5, 0, Math.PI * 2);
    ctx.fill();
    // Penalty boxes and arcs, both ends.
    for (const left of [true, false]) {
      const bx = left ? PITCH.x : PITCH.x + PITCH.width - 150;
      ctx.strokeRect(bx, PITCH.y + 128, 150, PITCH.height - 256);
      const sx = left ? PITCH.x + 84 : PITCH.x + PITCH.width - 84;
      ctx.strokeRect(sx, PITCH.y + 196, left ? 66 : -66, PITCH.height - 392);
      ctx.beginPath();
      ctx.arc(left ? PITCH.x + 150 : PITCH.x + PITCH.width - 150, PITCH.y + PITCH.height / 2, 52, left ? -Math.PI / 3 : Math.PI - Math.PI / 3, left ? Math.PI / 3 : Math.PI + Math.PI / 3);
      ctx.stroke();
      // Corner arcs.
      const cx = left ? PITCH.x : PITCH.x + PITCH.width;
      const cyTop = PITCH.y;
      const cyBot = PITCH.y + PITCH.height;
      ctx.beginPath();
      ctx.arc(cx, cyTop, 14, left ? 0 : Math.PI / 2, left ? Math.PI / 2 : Math.PI);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx, cyBot, 14, left ? -Math.PI / 2 : Math.PI, left ? 0 : Math.PI * 1.5);
      ctx.stroke();
    }
    drawGoals(ctx, state, t);
  }

  function drawGoals(ctx, state, t) {
    const goalTop = PITCH.y + (PITCH.height - GOAL.mouth) / 2;
    const goalBottom = goalTop + GOAL.mouth;
    for (const left of [true, false]) {
      const outerX = left ? PITCH.x - GOAL.depth : PITCH.x + PITCH.width + GOAL.depth;
      const innerX = left ? PITCH.x : PITCH.x + PITCH.width;
      // Net: a pale mesh that ripples for a moment after a goal.
      const ripple = state.phase === PHASE_GOAL && state.phaseT > 1.6 ? Math.sin(t * 22) * 3 * (state.phaseT - 1.6) : 0;
      ctx.fillStyle = 'rgba(255,255,255,0.10)';
      ctx.fillRect(Math.min(outerX, innerX), goalTop, GOAL.depth, GOAL.mouth);
      ctx.strokeStyle = 'rgba(255,255,255,0.5)';
      ctx.lineWidth = 1;
      for (let gx = 0; gx <= GOAL.depth; gx += 6) {
        const x = left ? innerX - gx : innerX + gx;
        ctx.beginPath();
        ctx.moveTo(x + (gx === GOAL.depth ? ripple : 0), goalTop);
        ctx.lineTo(x + (gx === GOAL.depth ? ripple : 0), goalBottom);
        ctx.stroke();
      }
      for (let gy = 0; gy <= GOAL.mouth; gy += 9) {
        ctx.beginPath();
        ctx.moveTo(outerX + ripple, goalTop + gy);
        ctx.lineTo(innerX, goalTop + gy);
        ctx.stroke();
      }
      // Posts and crossbar.
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(outerX, goalTop);
      ctx.lineTo(innerX, goalTop);
      ctx.lineTo(innerX, goalBottom);
      ctx.lineTo(outerX, goalBottom);
      ctx.stroke();
      ctx.lineCap = 'butt';
    }
  }

  function drawPlayer(ctx, player, state, t) {
    const team = state.teams[player.team];
    const def = team.def;
    const isGK = player.role === 'GK';
    const shirt = isGK ? def.gkShirt : def.shirt;
    const trim = isGK ? '#ffffff' : def.shirtTrim;
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.beginPath();
    ctx.ellipse(player.x + 3, player.y + 10, 13, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    // Controlled-player ring.
    if (player.isControlled) {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(player.x, player.y, 19 + Math.sin(t * 5) * 1.5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(player.x, player.y - 30);
      ctx.lineTo(player.x - 6, player.y - 38);
      ctx.lineTo(player.x + 6, player.y - 38);
      ctx.closePath();
      ctx.fill();
    }
    // Tackle lunge: stretch the body along the slide.
    const sliding = player.state === 'tackle';
    ctx.save();
    ctx.translate(player.x, player.y);
    if (sliding) ctx.rotate(player.dir);
    // Body: shirt circle with trim ring, shorts wedge, head.
    ctx.fillStyle = shirt;
    ctx.beginPath();
    ctx.arc(0, 0, sliding ? 15 : 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = trim;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 13, 0, Math.PI * 2);
    ctx.stroke();
    // Facing tick.
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(Math.cos(player.dir) * 8, Math.sin(player.dir) * 8);
    ctx.lineTo(Math.cos(player.dir) * 15, Math.sin(player.dir) * 15);
    ctx.stroke();
    // Number.
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 11px ' + FONT;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(player.num), 0, 0.5);
    ctx.restore();
    // Stumble stars.
    if (player.state === 'stumble') {
      ctx.fillStyle = '#ffd166';
      ctx.font = 'bold 13px ' + FONT;
      ctx.textAlign = 'center';
      ctx.fillText('* *', player.x, player.y - 24);
    }
    // Name tag for the controlled player and the carrier.
    if (player.isControlled || state.ball.owner === player) {
      ctx.fillStyle = 'rgba(16,22,35,0.85)';
      const label = player.name;
      ctx.font = 'bold 10px ' + FONT;
      const w = ctx.measureText(label).width + 10;
      ctx.fillRect(player.x - w / 2, player.y + 18, w, 14);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(label, player.x, player.y + 25);
    }
  }

  function drawBall(ctx, state) {
    const ball = state.ball;
    const heightScale = clamp(ball.z / 120, 0, 1);
    // Shadow shrinks and fades as the ball rises.
    ctx.fillStyle = `rgba(0,0,0,${0.35 - heightScale * 0.22})`;
    ctx.beginPath();
    ctx.ellipse(ball.x + 2, ball.y + 5, 9 - heightScale * 3, 4 - heightScale * 1.5, 0, 0, Math.PI * 2);
    ctx.fill();
    const bx = ball.x;
    const by = ball.y - ball.z * 0.55;
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.arc(bx, by, BALL_RADIUS, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(bx, by, BALL_RADIUS, 0, Math.PI * 2);
    ctx.stroke();
    // Pentagon and seams so the ball reads at speed.
    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.arc(bx - 1, by - 1, 2.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(30,41,59,0.65)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(bx - 1, by - 1);
    ctx.lineTo(bx - 6, by - 5);
    ctx.moveTo(bx - 1, by - 1);
    ctx.lineTo(bx + 5, by - 4);
    ctx.moveTo(bx - 1, by - 1);
    ctx.lineTo(bx, by + 6);
    ctx.stroke();
  }

  function drawConfetti(ctx, state) {
    for (const c of state.confetti) {
      ctx.save();
      ctx.translate(c.x, c.y);
      ctx.rotate(c.rot);
      ctx.globalAlpha = clamp(c.life / 1.2, 0, 1);
      ctx.fillStyle = c.color;
      ctx.fillRect(-c.size / 2, -c.size / 4, c.size, c.size / 2);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  function drawHud(ctx, state, charge) {
    const home = state.teams[0].def;
    const away = state.teams[1].def;
    // Score bug.
    ctx.fillStyle = 'rgba(16,22,35,0.92)';
    const bugW = 340;
    const bugX = (VIEW.width - bugW) / 2;
    ctx.fillRect(bugX, 10, bugW, 40);
    ctx.strokeStyle = PALETTE.hudEdge;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(bugX, 10, bugW, 40);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = home.shirt;
    ctx.fillRect(bugX + 4, 14, 52, 32);
    ctx.fillStyle = away.shirt;
    ctx.fillRect(bugX + bugW - 56, 14, 52, 32);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 15px ' + FONT;
    ctx.fillText(home.short, bugX + 30, 31);
    ctx.fillText(away.short, bugX + bugW - 30, 31);
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 20px ' + FONT;
    ctx.fillText(`${state.score[0]}  –  ${state.score[1]}`, bugX + bugW / 2, 29);
    ctx.font = 'bold 11px ' + FONT;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText(`${clockText(state)}   ${halfText(state)}`, bugX + bugW / 2, 44);
    // Mute state, top right.
    ctx.fillStyle = 'rgba(16,22,35,0.85)';
    ctx.fillRect(VIEW.width - 118, 10, 108, 26);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = '11px ' + FONT;
    ctx.textAlign = 'left';
    ctx.fillText(state.muted ? 'MUTED  (M)' : 'SOUND ON  (M)', VIEW.width - 110, 23);
    // Difficulty tag, top left.
    ctx.fillStyle = 'rgba(16,22,35,0.85)';
    ctx.fillRect(10, 10, 128, 26);
    ctx.fillStyle = PALETTE.accent;
    ctx.font = 'bold 11px ' + FONT;
    ctx.fillText(`${state.difficulty.label}  •  ${state.autopilot ? 'DEMO' : 'YOU: ' + state.teams[state.humanTeam].def.short}`, 18, 23);
    // Stamina bar for the controlled player.
    const me = state.controlled;
    if (me && state.phase !== PHASE_FULLTIME) {
      const barW = 150;
      const barX = 10;
      const barY = VIEW.height - 44;
      ctx.fillStyle = 'rgba(16,22,35,0.85)';
      ctx.fillRect(barX - 6, barY - 16, barW + 12, 40);
      ctx.fillStyle = PALETTE.muted;
      ctx.font = 'bold 10px ' + FONT;
      ctx.fillText(`${me.name.toUpperCase()}  •  STAMINA`, barX, barY - 6);
      ctx.fillStyle = '#26314a';
      ctx.fillRect(barX, barY, barW, 9);
      const frac = clamp(me.stamina / 100, 0, 1);
      ctx.fillStyle = frac > 0.5 ? '#4ade80' : frac > 0.25 ? '#facc15' : '#f87171';
      ctx.fillRect(barX, barY, barW * frac, 9);
      if (me.stamina < 32) {
        ctx.fillStyle = '#f87171';
        ctx.font = 'bold 10px ' + FONT;
        ctx.fillText('TIRED — shots & passes suffer', barX + barW + 10, barY + 8);
      }
    }
    // Shot charge meter.
    if (charge) {
      const w = 190;
      const x = (VIEW.width - w) / 2;
      const y = VIEW.height - 118;
      ctx.fillStyle = 'rgba(16,22,35,0.9)';
      ctx.fillRect(x - 8, y - 18, w + 16, 34);
      ctx.fillStyle = PALETTE.muted;
      ctx.font = 'bold 11px ' + FONT;
      ctx.textAlign = 'center';
      ctx.fillText('SHOT POWER', VIEW.width / 2, y - 6);
      ctx.fillStyle = '#26314a';
      ctx.fillRect(x, y, w, 10);
      ctx.fillStyle = charge.power > 0.8 ? '#f87171' : PALETTE.accent;
      ctx.fillRect(x, y, w * charge.power, 10);
    }
    // Commentary ticker.
    ctx.fillStyle = 'rgba(16,22,35,0.88)';
    ctx.fillRect(0, VIEW.height - 26, VIEW.width, 26);
    ctx.fillStyle = PALETTE.accent;
    ctx.font = 'bold 11px ' + FONT;
    ctx.textAlign = 'left';
    ctx.fillText('▸', 12, VIEW.height - 9);
    ctx.fillStyle = PALETTE.text;
    ctx.font = '12px ' + FONT;
    ctx.fillText(state.ticker.text, 30, VIEW.height - 9);
    // Controls hint, bottom right above the ticker.
    const hint = 'WASD move  •  Z / click pass  •  X hold shoot  •  Shift sprint  •  C tackle  •  P pause';
    ctx.font = '11px ' + FONT;
    const hintW = ctx.measureText(hint).width + 16;
    ctx.fillStyle = 'rgba(16,22,35,0.7)';
    ctx.fillRect(VIEW.width - 12 - hintW, VIEW.height - 50, hintW, 18);
    ctx.fillStyle = PALETTE.muted;
    ctx.textAlign = 'right';
    ctx.fillText(hint, VIEW.width - 20, VIEW.height - 37);
  }

  function drawGoalBanner(ctx, state) {
    const t = 3.2 - state.phaseT;
    const pop = t < 0.25 ? t / 0.25 : 1;
    const alpha = state.phaseT < 0.6 ? state.phaseT / 0.6 : 1;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(VIEW.width / 2, 210);
    ctx.scale(pop, pop);
    ctx.fillStyle = 'rgba(16,22,35,0.92)';
    ctx.fillRect(-260, -52, 520, 104);
    ctx.strokeStyle = PALETTE.accent;
    ctx.lineWidth = 3;
    ctx.strokeRect(-260, -52, 520, 104);
    ctx.fillStyle = PALETTE.accent;
    ctx.font = 'bold 64px ' + FONT;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('GOAL!', 0, -6);
    const scorer = state.teams[state.lastScorer].def.name;
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 17px ' + FONT;
    ctx.fillText(`${scorer}  ${state.score[0]} – ${state.score[1]}`, 0, 36);
    ctx.restore();
  }

  function drawCentredPanel(ctx, title, lines, foot) {
    ctx.fillStyle = 'rgba(10,14,24,0.72)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    const w = 620;
    const h = 120 + lines.length * 30;
    const x = (VIEW.width - w) / 2;
    const y = (VIEW.height - h) / 2;
    ctx.fillStyle = '#101623';
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = PALETTE.hudEdge;
    ctx.lineWidth = 2;
    ctx.strokeRect(x, y, w, h);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = PALETTE.accent;
    ctx.font = 'bold 34px ' + FONT;
    ctx.fillText(title, VIEW.width / 2, y + 44);
    ctx.fillStyle = PALETTE.text;
    ctx.font = '17px ' + FONT;
    lines.forEach((line, i) => {
      ctx.fillText(line, VIEW.width / 2, y + 92 + i * 30);
    });
    if (foot) {
      ctx.fillStyle = PALETTE.muted;
      ctx.font = '13px ' + FONT;
      ctx.fillText(foot, VIEW.width / 2, y + h - 24);
    }
  }

  /** Draw one frame of the match. `t` is wall seconds for ambient motion. */
  function render(ctx, state, t, charge) {
    ctx.save();
    if (state.shake > 0.5) {
      shakeX = (Math.random() - 0.5) * state.shake;
      shakeY = (Math.random() - 0.5) * state.shake;
      ctx.translate(shakeX, shakeY);
    }
    drawPitch(ctx, state, t);
    // Players, sorted so lower ones draw last.
    const players = [...state.teams[0].players, ...state.teams[1].players].sort((a, b) => a.y - b.y);
    for (const player of players) drawPlayer(ctx, player, state, t);
    drawBall(ctx, state);
    drawConfetti(ctx, state);
    ctx.restore();
    drawHud(ctx, state, charge);
    if (state.phase === PHASE_GOAL) drawGoalBanner(ctx, state);
    if (state.phase === PHASE_KICKOFF) {
      ctx.fillStyle = 'rgba(16,22,35,0.85)';
      ctx.fillRect(VIEW.width / 2 - 130, 84, 260, 40);
      ctx.fillStyle = PALETTE.text;
      ctx.font = 'bold 18px ' + FONT;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(state.half === 1 ? 'KICK-OFF' : 'SECOND HALF', VIEW.width / 2, 105);
    }
    if (state.phase === PHASE_HALFTIME) {
      drawCentredPanel(ctx, 'HALF TIME', [
        `${state.teams[0].def.name} ${state.score[0]} – ${state.score[1]} ${state.teams[1].def.name}`,
        `Shots ${state.stats.shots[0]} – ${state.stats.shots[1]}   •   Passes ${state.stats.passes[0]} – ${state.stats.passes[1]}`,
      ], 'Second half kicks off shortly…');
    }
    if (state.phase === PHASE_FULLTIME) {
      const home = state.teams[0].def.name;
      const away = state.teams[1].def.name;
      const verdict = state.score[0] === state.score[1] ? 'It finishes all square.' : state.score[0] > state.score[1] ? `${home} win it.` : `${away} win it.`;
      drawCentredPanel(ctx, 'FULL TIME', [
        `${home} ${state.score[0]} – ${state.score[1]} ${away}`,
        verdict,
        `Shots ${state.stats.shots[0]} – ${state.stats.shots[1]}   •   Passes ${state.stats.passes[0]} – ${state.stats.passes[1]}`,
      ], 'Press Enter to play again');
    }
  }

  return { render, drawCentredPanel };
}
