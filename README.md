# Emberdeep — a pocket dungeon crawler

A first-person dungeon crawler that runs entirely in the mobile browser (built for iPhone Safari).
No server, no build step, no dependencies — progress is stored in `localStorage`.

**Play:** https://ricmars.github.io/dungeoncrawler/ (after GitHub Pages is enabled, see below)

Tip: on iPhone, use *Share → Add to Home Screen* to play full-screen.

## The game

- **Create a hero** — Fighter (sword, shield, heavy armor, stamina) or Mage (wand, orb, robes, mana).
  Spend 8 points across Strength, Dexterity, Vitality, Intellect, Wisdom and Luck.
- **Delve** — 10 floors across 5 themed zones, seen in first person. Turn, walk, and watch the
  auto-map fill in. Each floor has monsters, chests (some bite), hidden spike traps, a healing
  fountain, and a **boss guarding the stairs down**.
- **Fight** — turn-based combat with class abilities that unlock as you level, status effects
  (poison, burn, bleed, stun, chill, weaken), telegraphed heavy attacks you should Defend against,
  potions and fleeing.
- **Grow** — every kill gives XP; each level grants 2 attribute points and a full heal.
  Loot comes in five rarities (Common → Legendary) with random bonuses; bosses always drop a
  named Epic or Legendary relic.
- **Risk** — leave the dungeon at any time to bank your loot, rest and shop at Last Hearth.
  Monsters return when you go back down, but slain bosses stay dead and you can re-enter at any
  floor you have reached.
- **Death is permanent** — you lose the hero and everything carried. A grave marks the exact
  spot; the dungeon layout never changes, so a new hero who fights their way back to that spot
  recovers all the gear and gold.

## Controls

| Action | Touch | Keyboard |
| --- | --- | --- |
| Move forward / back | ▲ ▼ buttons, tap centre of view, swipe up/down | W / S, arrows |
| Turn | ↶ ↷ buttons, tap edges of view, swipe left/right | A / D, arrows |
| Map | Map button or tap the minimap | M |

## Project layout

```
index.html            page shell and screens
css/style.css         layout, HUD, animations
js/data.js            classes, abilities, items, monsters, bosses, themes, stat formulas
js/combat.js          turn-based combat rules (DOM-free)
js/dungeon.js         deterministic floor generator (seed + floor → layout)
js/art.js             procedural canvas art: wall textures, monsters, props
js/render.js          raycast first-person renderer and map drawing
js/game.js            state, saving, exploration, combat UI, inventory, town
.github/workflows/pages.yml   deploys the site to GitHub Pages on every push to main
```

## Deploying

1. Push or merge to `main`. The *Deploy to GitHub Pages* workflow builds the site and
   force-pushes it to the `gh-pages` branch.
2. One-time: in **Settings → Pages → Build and deployment**, set **Source** to
   **Deploy from a branch** and pick **gh-pages** / **(root)**.

## Running locally

```bash
python3 -m http.server 8000
```

Then open http://localhost:8000.
