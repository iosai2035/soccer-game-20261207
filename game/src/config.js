// Harbour Lights Soccer — tuning, pitch geometry, teams and palette.
// The playfield is a fixed 1280x720 logical area; the renderer scales it to
// the window, so no rule below depends on the screen size.

export const VIEW = { width: 1280, height: 720 };

// The pitch sits inside the stands. Goals open on the left and right ends.
export const PITCH = { x: 96, y: 92, width: 1088, height: 536 };
export const GOAL = { mouth: 150, depth: 26, bar: 46 };
export const CENTRE = { x: PITCH.x + PITCH.width / 2, y: PITCH.y + PITCH.height / 2 };

/** The simulation's fixed step, in seconds: 60 updates a second. */
export const STEP = 1 / 60;

/** A match is two halves of this many seconds (3 minutes of football). */
export const HALF_SECONDS = 90;

/** Ball radius on the ground, in pixels. */
export const BALL_RADIUS = 7;

export const PLAYER = {
  radius: 13,
  jog: 178,
  sprint: 262,
  accel: 1500,
  tackleLunge: 430,
  tackleTime: 0.34,
  stumbleTime: 0.75,
  tackleCooldown: 1.1,
};

export const BALL = {
  friction: 0.9, // ground friction, fraction of speed kept per second
  rollDrag: 42, // px/s^2 lost while rolling
  gravity: 1500, // px/s^2 pulling the ball back down
  bounce: 0.55, // how much vertical speed survives a bounce
  maxSpeed: 1250,
  passSpeed: 560,
  passLead: 0.55, // seconds of lead a pass aims ahead of its receiver
  // Passes are capped in the world at 640 px/s so a first touch can hold
  // them; shots run faster and deflect off a defender instead of sticking.
  shotBase: 760,
  shotExtra: 480,
  shotRise: 130,
  shotRiseExtra: 210,
  trapRadius: 20,
  interceptRadius: 15,
  dribbleGap: 16, // how far ahead of the carrier's feet the ball sits
  dribbleTouch: 0.22, // seconds between small dribble touches
};

export const STAMINA = {
  max: 100,
  sprintDrain: 24, // per second while sprinting
  jogDrain: 2.5, // per second while jogging with the ball
  recover: 11, // per second while not sprinting
  recoverIdle: 18, // per second while standing still
  tiredBelow: 32, // under this, speed and shot power fall away
};

export const DIFFICULTY = {
  amateur: { label: 'Amateur', reaction: 0.6, pressSpeed: 0.82, stamina: 1.15, shotError: 26, name: 'Amateur' },
  pro: { label: 'Pro', reaction: 0.38, pressSpeed: 0.95, stamina: 1.0, shotError: 15, name: 'Pro' },
  legend: { label: 'Legend', reaction: 0.22, pressSpeed: 1.08, stamina: 0.9, shotError: 8, name: 'Legend' },
};

export const TEAMS = [
  {
    id: 'rov',
    name: 'Harbour City Rovers',
    short: 'ROV',
    shirt: '#0e9aa7',
    shirtTrim: '#ffffff',
    shorts: '#12343a',
    socks: '#0e9aa7',
    gkShirt: '#e5488f',
    gkShorts: '#2b1030',
    skin: ['#f2c89b', '#c98d5f', '#8a5a3b', '#f2c89b', '#c98d5f', '#8a5a3b'],
  },
  {
    id: 'fal',
    name: 'Northgate Falcons',
    short: 'FAL',
    shirt: '#f5a623',
    shirtTrim: '#1d2b53',
    shorts: '#1d2b53',
    socks: '#f5a623',
    gkShirt: '#7ac74f',
    gkShorts: '#1d3a12',
    skin: ['#c98d5f', '#f2c89b', '#8a5a3b', '#c98d5f', '#f2c89b', '#8a5a3b'],
  },
];

/** First names for the squads — invented, never a real player's. */
export const SQUAD_NAMES = [
  ['Milo', 'Tariq', 'Jonas', 'Felix', 'Ruben', 'Oscar'],
  ['Dario', 'Kofi', 'Lena', 'Marco', 'Sana', 'Petra'],
];

/** Formation slots as fractions of the pitch, attacking to the right. */
export const FORMATION = [
  { role: 'GK', x: 0.045, y: 0.5 },
  { role: 'DF', x: 0.24, y: 0.26 },
  { role: 'DF', x: 0.24, y: 0.74 },
  { role: 'MF', x: 0.47, y: 0.3 },
  { role: 'MF', x: 0.47, y: 0.7 },
  { role: 'FW', x: 0.7, y: 0.5 },
];

/** The shape in the usual notation: keeper, two defenders, two midfielders, one forward. */
export const FORMATION_NAME = '1-2-2-1';

/** "1 GK · 2 DF · 2 MF · 1 FW" for the menu screen. */
export function formationLine() {
  const counts = {};
  for (const slot of FORMATION) counts[slot.role] = (counts[slot.role] || 0) + 1;
  return ['GK', 'DF', 'MF', 'FW'].map((role) => `${counts[role]} ${role}`).join(' · ');
}

export const PALETTE = {
  stand: '#232a3d',
  standDark: '#1a2030',
  pitchA: '#3da35d',
  pitchB: '#379452',
  line: 'rgba(255,255,255,0.92)',
  lineSoft: 'rgba(255,255,255,0.55)',
  hud: '#101623',
  hudEdge: '#2c3a55',
  text: '#f4f7fb',
  muted: '#aab6c8',
  accent: '#ffd166',
  banner: '#ffd166',
  danger: '#ff5d5d',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

/** Commentary lines the ticker draws from, filled in with team names. */
export const TICKER_LINES = [
  '{home} build patiently from the back.',
  '{away} press high — the Rovers keeper takes his time.',
  'A lovely weight of pass down the flank.',
  'The crowd are on their feet at Harbour Lights.',
  'Both midfields are cancelling each other out.',
  'End to end stuff under the lights tonight.',
  '{home} work the ball wide again.',
  'The Falcons shape is holding firm.',
];
