# Who's That Pokémon?

**Play live:** https://aryancodes352.github.io/whos-that-pokemon/

A self-contained, offline-capable silhouette guessing game built with plain HTML, CSS, and JavaScript.

## Play

Open `index.html` in any modern browser — no build step or server required (a local server works too, e.g. `python -m http.server`).

- Identify the Pokémon from its silhouette and progressively unlock hints (type, region, color, shape, habitat, first letter, dex number).
- Pick a region (Gen I–VIII) and difficulty (Easy / Normal / Hard).
- Correct guesses earn points (100 base, minus 20 per hint and 10 per miss, plus streak bonus) and add the Pokémon to your Pokédex collection.
- Score, best streak, and caught Pokémon are saved in `localStorage`.
- Keyboard shortcuts: `Enter` guess / next, `H` hint, `R` reveal, `N` next Pokémon.

## Project layout

| Path | Purpose |
| --- | --- |
| `index.html` | Page structure |
| `styles.css` | Layout, theme, animations |
| `app.js` | Game logic, name aliases & typo tolerance, scoring, collection |
| `data/pokemon.js` | 898 Pokémon (Generations I–VIII) with types and clue metadata |
| `sprites/*.webp` | Bundled local official-artwork sprites (300×300 WebP) |
| `fonts/*.woff2` | Bundled Fredoka and Press Start 2P fonts |
| `scripts/build-data.mjs` | Regenerates `data/pokemon.js` from public Pokédex CSVs |
| `scripts/build-sprites.py` | Regenerates `sprites/*.webp` from PokeAPI artwork |

## Attribution

Fan-made educational/demo project. Pokémon names, types, and artwork are property of Nintendo, Creatures Inc., and GAME FREAK inc. Data sourced from the public [veekun Pokédex](https://github.com/veekun/pokedex) and [PokeAPI sprites](https://github.com/PokeAPI/sprites).
