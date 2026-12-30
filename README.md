# Aurora Curling

A complete top-down curling game for the browser, built for make.fun's
"best curling game" bounty. You skip **Aurora Red** against **Solar Gold**
over 4, 8 or 10 ends; Gold starts with the hammer (last-stone advantage).

## Play

```sh
node serve.ts          # then open http://localhost:8080
```

- **Mouse / A,D** — set the line
- **Q / E or mouse wheel** — in-turn / out-turn handle (which way it curls)
- **Hold mouse or Space** — charge weight (guard → draw → hit → peel),
  release to deliver
- **Hold Space or mouse while it slides** — sweep: the stone runs farther
  and straighter, leaving a brush trail; let go and the late curl takes it
- **P** pause · **M** mute · **R** back to menu

Rules in play: 8 stones per team per end, alternating delivery with the
hammer team throwing last, closest-stone scoring, blank ends keep the
hammer, hog-line and out-of-play removal, and the five-rock free-guard rule.
The computer skip draws, guards and takes out, and its sweepers judge weight.

Physics is simulated, not scripted: sliding friction, rotation curl that
grows as the stone slows, sweeping that cuts friction and curl, and
equal-mass collisions with restitution for take-outs and raises.

## Layout

- `game/` — the static game (no build step, no network): `index.html` plus
  ES modules in `game/src/` (`config`, `physics`, `match`, `render`,
  `input`, `audio`, `main`)
- `main.ts` — entry hand-in: copies `game/` + `screenshots/` to the output
  directory and writes `dossier.json` via `vendor/makefun-game.ts`
- `screenshots/` — four real renders (`?shot=cover|sweep|aim|score` scenes)
- `serve.ts` — tiny local preview server

MIT licensed. Original names, art and sound (synthesised with WebAudio).
