# StudyQuest 🗡️📚

A retro pixel RPG where **every battle is a quiz built from your own study material.**
Make an avatar and explore a top-down world. Monsters don't just fight you, they ask you questions.
Answer correctly to strike back. Miss, and they hit you. The only way to level up is to actually learn the material.

> Runs in the browser on desktop and phone. No installs, no accounts. All art and music are generated in code.

## Features

- **Bring your own material**
  - **Quizlet sets**: export a set (⋯ → Export → Copy text) and paste it in
  - **PowerPoint (.pptx) and PDF**: slides, speaker notes and PDF text are read in the browser. You can pick several files at once and merge them into one deck or keep one deck per file. Scanned PDFs (images only) are detected and flagged.
    - With a Claude API key, Claude writes exam-style multiple-choice questions and key-term cards
    - Without one, terms are pulled from `Term: definition` bullets and slide titles
  - **Notes → AI**: paste lecture notes or a study guide and get questions back
  - `.txt` / `.csv` / `.tsv` files with one `term, definition` per line
- **Turn-based quiz combat**: multiple choice in both directions (term → definition and definition → term), typed answers once you know a card well, a timer, critical hits for fast answers, a Focus meter for the *Brain Blast* special, potions and running away
- **Spaced repetition**: each card moves through Leitner boxes, and cards you miss come back more often until you master them. Mastery is tracked per deck, and the Character screen lists your weak spots.
- **RPG progression**: XP comes only from correct answers. Levels give stat points (Vitality, Strength, Guard, Wisdom).
  - Four zones gated by level: Meadow, Whisper Forest (Lv 3), Sunscorch Desert (Lv 6) and Exam Castle (Lv 10)
  - Each zone has a crowned guardian boss
- **3 save slots**: one per class or exam, each with its own hero, decks and progress. Progress saves automatically; **Transfer** copies a save as text or a file so you can move it to another device.
- **Avatar creator**: skin, hair style and color, outfit and accessories
- **Chiptune soundtrack**: original looping tracks per zone, battle and boss themes, and sound effects, all synthesized with the Web Audio API

## Controls

| | Desktop | Phone |
|---|---|---|
| Move | Arrow keys / WASD | Hold your finger where you want to walk |
| Talk to NPCs | Walk into them | Walk into them |
| Answer | Click, or keys `1`–`4` | Tap |
| Menu / decks | ☰ / 📚 buttons | ☰ / 📚 buttons |

## Run locally

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # production build in dist/
npm run build:single   # one self-contained HTML file in dist-single/
```

## Deploy (GitHub Pages)

The workflow in `.github/workflows/deploy.yml` builds and publishes on every push to `main`.
One-time setup: **Repo → Settings → Pages → Source: GitHub Actions**.

## The AI question maker (optional)

1. Create an account at [console.anthropic.com](https://console.anthropic.com). This is separate from a Claude.ai subscription.
2. Add a few dollars of credit under **Billing**. A 40-slide deck costs a few cents.
3. Under **API Keys**, create a key and copy it (it starts with `sk-ant-`).
4. In the game: **⚙ Settings → API key → Test key**.

The key is stored only in your browser's localStorage and sent only to `api.anthropic.com`. The browser calls the API directly, so the key never touches any other server. Don't use this setup on a shared computer.

## Project structure

```
src/
  main.js            app controller + Phaser config
  scenes/
    WorldScene.js    overworld: tilemap, NPCs, enemies, gates, bosses
    BattleScene.js   turn-based quiz battles
  ui.js              DOM menus: slots, avatar, library, importers, settings, HUD
  quiz.js            question generation + spaced repetition
  decks.js           Quizlet/CSV parsing, PPTX extraction, Claude API
  state.js           save slots, settings, leveling
  world.js           world map generation
  art.js             procedural pixel art (characters, monsters, tiles)
  audio.js           chiptune sequencer + SFX
```

## Roadmap ideas

- Google Slides import and OCR for scanned PDFs
- Study Hall mode (flashcards with no combat)
- More zones, equipment and a shop that sells gear
- Cloud sync between devices
- Multiplayer study duels

## License

MIT © Yousef Tahboub
