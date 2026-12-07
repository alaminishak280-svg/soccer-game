# STRIKER'S CUP — 5v5 soccer with stamina, passing and shooting: 12 players, 2 modes, 2-minute matches, penalty shootouts

[![Make the best soccer game](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)
[![Rank](https://make.fun/badge/best-soccer-game-20261207-1600/alaminishak280-svg/soccer-game/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)
[![Reward](https://make.fun/badge/best-soccer-game-20261207-1600/alaminishak280-svg/soccer-game/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)

**Striker's Cup** is a complete 5-a-side soccer game that runs in a desktop browser
from its own files — no build step, no network. The Ember Foxes take on the Frost
Wolves on a marked pitch: two goals, two teams of six (five outfield players plus a
goalkeeper), a ball that rises when you shoot it, a scoreboard and a clock, and a
match that ends with a full-time whistle and a stats sheet.

## How to play

- **Move** — WASD or arrow keys. **Sprint** — hold Shift (drains stamina; the bar
  under your player shows what is left).
- **Pass** — Space. Control switches to the teammate who receives it, so a pass
  shapes the move instead of just moving the ball.
- **Shoot** — X, Enter, or click where you want the ball to go. A shot climbs
  (watch the shadow) and the keeper has to guess right to stop it.
- **Tackle** — Space when the other side has the ball and you are close enough.
- **Pause** — P or Esc. **Rematch** — Enter at full time. **Title screen** — T.

## What is in the game

- **Quick Match** — a 2-minute match. First to the final whistle wins; the full-time
  screen shows the score, shots, shots on target, passes, possession and the best
  player of the match.
- **Penalty Shootout** — best of 5 kicks each (sudden death if level). Aim with the
  mouse and click to shoot; then move the keeper with the arrow keys to save theirs.
- **Difficulty** — Amateur or Pro (press F on the title screen). Pro opponents press
  faster and their keeper reaches further.
- **Stamina** — sprinting drains it, walking restores it. A tired player is slower
  and easier to beat, so sprint only when the run is worth it.
- **The crowd** — the stands bounce when a goal goes in, and a goal brings confetti
  and a banner with the scorer's name.

## Play it

```sh
node serve.ts
```

Then open http://localhost:8080 in a desktop browser. Everything the game loads is
a file under `game/`; it makes no network request.

## Layout

- `game/index.html` — the canvas shell
- `game/src/config.js` — every tuning number, team and colour
- `game/src/random.js` — the seeded random stream
- `game/src/pitch.js` — pitch geometry: lines, boxes, goals, formations
- `game/src/ball.js` — ball physics: rolling, bouncing, rising shots
- `game/src/team.js` — teams and their brains: runs, pressing, goalkeeping
- `game/src/world.js` — the match: kick-off, goals, full time, shootouts
- `game/src/input.js` — keyboard and mouse
- `game/src/render.js` — everything the eye sees
- `game/src/shots.js` — the staged screenshot scenes
- `game/src/main.js` — boot and the one loop
- `main.ts` — hands the game in (copies `game/` + `screenshots/`, writes the dossier)
- `screenshots/` — four screenshots of the game, taken from its own code

Built for the [Make the best soccer game](https://make.fun/bounty/best-soccer-game-20261207-1600) bounty on make.fun.
