// Free-ball physics. The ball is never glued to a player's feet: it rolls,
// bounces, rises and curls on its own, and dribbling is a series of small
// touches ahead of the carrier. Everything here is pure motion — the world
// decides who owns the ball and when it is kicked.

import { BALL, GOAL, PITCH } from './config.js';
import { clamp } from './random.js';

/** A fresh ball at the centre spot. */
export function createBall() {
  return {
    x: PITCH.x + PITCH.width / 2,
    y: PITCH.y + PITCH.height / 2,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    spin: 0,
    owner: null,
    lastTouch: -1,
    freeTime: 0,
  };
}

export function ballSpeed(ball) {
  return Math.sqrt(ball.vx * ball.vx + ball.vy * ball.vy);
}

/**
 * Step the ball one fixed step. Returns 'goal-left' / 'goal-right' when it
 * crosses a goal line inside the mouth and under the bar, 'out' when it
 * leaves the pitch anywhere else, otherwise null. The caller handles the
 * consequence; the ball itself just keeps moving.
 */
export function stepBall(ball, dt) {
  if (ball.owner) return null;
  ball.freeTime += dt;
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  // Curl: spin bends the ball sideways while it is in the air.
  if (ball.z > 2 && ball.spin !== 0) {
    const px = -ball.vy;
    const py = ball.vx;
    const speed = Math.max(1, ballSpeed(ball));
    ball.vx += (px / speed) * ball.spin * dt;
    ball.vy += (py / speed) * ball.spin * dt;
  }
  // Vertical flight: rise, fall, bounce.
  if (ball.z > 0 || ball.vz !== 0) {
    ball.z += ball.vz * dt;
    ball.vz -= BALL.gravity * dt;
    if (ball.z <= 0) {
      ball.z = 0;
      if (Math.abs(ball.vz) > 90) ball.vz = -ball.vz * BALL.bounce;
      else ball.vz = 0;
      ball.spin *= 0.6;
    }
  }
  // Rolling friction on the ground.
  const speed = ballSpeed(ball);
  if (speed > 0) {
    const drag = BALL.rollDrag * dt + speed * BALL.friction * dt * 0.35;
    const next = Math.max(0, speed - drag);
    ball.vx = (ball.vx / speed) * next;
    ball.vy = (ball.vy / speed) * next;
  }
  if (ballSpeed(ball) > BALL.maxSpeed) {
    const s = BALL.maxSpeed / ballSpeed(ball);
    ball.vx *= s;
    ball.vy *= s;
  }
  // A dead ball that has rolled to a stop inside the pitch stays put.
  if (ballSpeed(ball) < 4 && ball.z === 0) {
    ball.vx = 0;
    ball.vy = 0;
  }

  const goalTop = PITCH.y + (PITCH.height - GOAL.mouth) / 2;
  const goalBottom = goalTop + GOAL.mouth;
  const inMouth = ball.y > goalTop && ball.y < goalBottom;

  // The goal lines decide at once: inside the mouth and under the bar is a
  // goal; anywhere else over the line is out of play (a goal kick). A ball
  // over the bar is out too, however close to the mouth it crossed.
  if (ball.x < PITCH.x) {
    if (inMouth && ball.z < GOAL.bar) return 'goal-left';
    return 'out-left';
  }
  if (ball.x > PITCH.x + PITCH.width) {
    if (inMouth && ball.z < GOAL.bar) return 'goal-right';
    return 'out-right';
  }
  // The side lines: out for a throw-in.
  if (ball.y < PITCH.y) return 'out-top';
  if (ball.y > PITCH.y + PITCH.height) return 'out-bottom';
  return null;
}

/** Kick the ball in a direction with a ground speed and a rise. */
export function kickBall(ball, angle, speed, rise, spin, teamIndex) {
  ball.owner = null;
  ball.vx = Math.cos(angle) * speed;
  ball.vy = Math.sin(angle) * speed;
  ball.vz = rise;
  ball.spin = spin || 0;
  ball.freeTime = 0;
  ball.lastTouch = teamIndex;
}

/** Place the ball at a spot, dead still, owned by nobody. */
export function placeBall(ball, x, y) {
  ball.x = clamp(x, PITCH.x + 4, PITCH.x + PITCH.width - 4);
  ball.y = clamp(y, PITCH.y + 4, PITCH.y + PITCH.height - 4);
  ball.z = 0;
  ball.vx = 0;
  ball.vy = 0;
  ball.vz = 0;
  ball.spin = 0;
  ball.owner = null;
  ball.freeTime = 0;
}
