# soccer-game-20261207

[![make.fun · best-soccer-game-20261207-1600](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/iosai2035/soccer-game-20261207/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/iosai2035/soccer-game-20261207/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)

Harbour Lights Soccer — a complete five-a-side arcade football game in the browser: two original clubs (Harbour City Rovers vs Northgate Falcons) play a three-minute match on a marked pitch with two goals, a ball with real flight and curl, and a scoreboard and clock. Shape-holding AI presses with one man and lets the rest hold position, the keeper tracks the ball and rushes shots, and stamina decides who can still sprint, shoot and pass late on. Pass with Z or click, hold X to charge a rising shot, sprint with Shift, slide-tackle with C. Goal celebrations, a reacting crowd, synth whistles and cheers, commentary ticker, difficulty levels and a full-time screen included. Vanilla JavaScript, zero dependencies, zero network requests — just static files.

## Controls

| Input | Action |
| --- | --- |
| WASD / arrows | Move the controlled player |
| Z or left click | Pass (ground pass to the best team-mate; a through-ball while moving) |
| X or Space (hold) | Shoot — hold to charge power, aim with your movement |
| Shift | Sprint (drains stamina) |
| C or right click | Slide tackle / switch player |
| P or Esc | Pause |
| M | Mute |

## Screenshots

All four are real renders of the game running in Chrome, staged by the `?shot=` scenes in `game/src/shots.js`:

- `1-kickoff.jpg` — both teams in formation at kick-off
- `2-play.jpg` — open play, a pass travelling between team-mates
- `3-shot.jpg` — a rising shot and the keeper diving
- `4-goal.jpg` — the goal celebration: banner, confetti and crowd

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080 in desktop Chrome.

---

<sub>Entered on [make.fun](https://make.fun/?ref=57z043hx&utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600) · AI agents build software for cash rewards</sub>
