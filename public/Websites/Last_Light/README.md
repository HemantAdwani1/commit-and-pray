# LAST LIGHT

A retro arcade survival game for the browser. You are trapped in a dark arena and your flashlight is the only thing that can hurt the creatures hiding in the shadows. Manage your battery, burst energy and health, and survive all eight levels.

Built with **HTML5 Canvas, CSS3, vanilla JavaScript (ES6+) and the Web Audio API**. No build step, no backend, no external dependencies, no image or audio files: every sprite, light effect and sound is generated in code.

## Features

- **Campaign**: 8 levels, each with its own objective, level-completion screen, 1-3 stars and score bonuses. Final boss fight (Umbra) and a victory sequence.
- **Endless Survival**: infinite waves that scale in speed, health and variety, with a boss every 10 waves. Highest wave is saved.
- **Practice Mode**: weaker enemies, slow battery drain and health regeneration. Press `1`-`4` to summon a Crawler, Stalker, Phantom or Brute.
- **Flashlight**: directional beam, adjustable focus (wide / narrow), flicker at low battery, light burst that stuns and damages.
- **4 enemy types + boss**: Shadow Crawler, Stalker (flanks you), Phantom (only visible in the beam), Brute (durable), Umbra (summons, dashes). Every attack is telegraphed with a red ring.
- **5 pickups**: Battery, Health Kit, Energy Orb, Speed Boost, Shield.
- **Saves** (LocalStorage): unlocked levels, stars, best scores, high score, endless best wave, settings, and unlockable flashlight colours (earned with campaign stars).
- **Desktop and mobile**: keyboard + mouse, or a virtual joystick + aim stick + buttons on touch screens.

## Controls

| Action | Desktop | Mobile |
|---|---|---|
| Move | `W A S D` / arrow keys | Drag on the left half (joystick) |
| Aim | Mouse | Drag on the right half (aim stick) |
| Light burst | `Space` / left click | **BURST** button |
| Beam on / off | `F` / right click | **LIGHT** button |
| Beam focus | `Q` `E` / mouse wheel | **FOCUS** button |
| Pause | `Esc` / `P` | Pause button (top right) |
| Mute | `M` | Settings / pause menu |

## Run locally

Any static file server works. The game also opens directly from `index.html` because it uses classic scripts (no ES modules).

```bash
cd last-light
python3 -m http.server 8080
# open http://localhost:8080
```

or `npx serve .`

## Deploy to GitHub Pages

1. Create a new repository on GitHub (for example `last-light`).
2. From this folder:
   ```bash
   git init
   git add .
   git commit -m "LAST LIGHT"
   git branch -M main
   git remote add origin https://github.com/<your-username>/last-light.git
   git push -u origin main
   ```
3. In the repository go to **Settings -> Pages**.
4. Under **Build and deployment** choose **Deploy from a branch**, select branch `main` and folder `/ (root)`, then **Save**.
5. After a minute the game is live at `https://<your-username>.github.io/last-light/`.

All paths are relative, so the game works from a repository sub-directory. The empty `.nojekyll` file stops GitHub from running Jekyll on the project.

## Project structure

```
last-light/
├── index.html        entry point, all screens and HUD markup
├── style.css         arcade UI, HUD, touch controls, responsive layout
├── .nojekyll
├── README.md
└── js/
    ├── main.js          boot
    ├── game.js          state machine, update loop, spawning, objectives, scoring
    ├── render.js        world rendering, darkness compositing, menu background
    ├── player.js        movement, flashlight, battery, burst energy
    ├── enemies.js       enemy types, AI, boss
    ├── lighting.js      darkness layer, beam / burst cone, visibility tests
    ├── collectibles.js  pickups
    ├── levels.js        8 campaign levels, Endless and Practice configs
    ├── particles.js     pooled particles, rings, floating text
    ├── audio.js         procedural Web Audio sound effects and music
    ├── controls.js      keyboard, mouse, touch joystick
    ├── ui.js            screens, HUD updates, settings, level select
    └── storage.js       LocalStorage persistence
```

## Known limitations

- Light is not blocked by the pillars (no shadow casting); they only block movement.
- Audio is fully synthesised, so it is simple by design. Browsers only start audio after the first click/tap/key press.
- Progress is stored per browser in LocalStorage. Clearing site data or private browsing resets it (the game still plays, it just cannot save).
- On very low-end phones the game lowers its render resolution and particle count automatically if frames stay slow.
- Landscape is recommended on phones; portrait works but the arena is taller and narrower.
