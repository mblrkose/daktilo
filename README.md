# Daktilo

A typewriter for quiet hours. Full-screen paper, typewriter key sounds, a lamp that follows the caret. Everything runs in the browser and nothing is ever sent to a server.

**Live demo:** https://mblrkose.github.io/daktilo/

![Daktilo typing room](docs/screenshots/room.png)

## Run it locally

You need [Node.js](https://nodejs.org/) 20 or newer (22 recommended).

```bash
git clone https://github.com/mblrkose/daktilo.git
cd daktilo
npm install
npm run dev
```

Open the address the terminal prints (http://localhost:5173) in Chrome, Edge, Firefox or Safari.

Other scripts:

```bash
npm run build      # type check + production build into dist/
npm run preview    # serve dist/ locally (http://localhost:4173)
npm test           # unit tests
```

> Do not open `index.html` by double-clicking it. Browsers block module scripts and stylesheets on `file://`, so the page stays blank. It must be served over HTTP: use the deploy URL, `npm run dev`, `npm run preview` or the Windows shortcut below.

### Windows shortcut

Double-click `Daktilo-Ac.cmd` in the project folder. It installs packages and builds the site on first launch, then serves `dist/` on http://localhost:4173 and opens your browser when the server is ready. Close the black window to stop the server.

To put a shortcut on your Desktop: right-click `Daktilo-Ac.cmd` → Send to → Desktop (create shortcut).

## Features

- **Writing room:** full-screen paper, synthesized typewriter key sounds (Web Audio, no audio files), a lamp that sits on the caret's line (warmth, brightness, halo), word counter.
- **Settings:** 4 papers (Bond, Vélin, Vintage, Nuit), 3 inks (black, iris, rose), 3 typefaces (Courier Prime, Special Elite, Cutive Mono), 7 sizes, 6 margin ornaments, flat or curved sheet, 4 ambient sounds (silence, fireplace, nature, rain), volume, bell, line rhythm, spell check, interface language (Turkish / English).
- **Forward only:** on the first visit a tip offers to switch off deletion; while it is on, backspace, undo, arrow keys and selection are blocked. The toolbar button toggles it at any time.
- **Milestones:** 100 · 272 · 1,000 · 5,000 · 10,000 · 25,000 · 50,000 words; 300 words without deleting; 20 minutes of flow; midnight; early morning; 2/7/30 day streaks.
- **Burn:** after confirmation, a flame animation erases the page. It cannot be undone.
- **Local storage:** every change is written to `localStorage` (`daktilo:v1:draft`) and also saved when the tab closes; reload and continue where you left off.
- **Leaving:** the exit button opens a "Do you want to save?" dialog (download the file and leave / leave without saving / cancel). If the text changed since the last export or import, the browser's own "Leave site?" warning appears too.
- **Import:** drop the file anywhere on the window or pick it from the toolbar. Plain text files are loaded as text.

| | |
|---|---|
| ![Settings panel](docs/screenshots/settings.png) | ![Curved paper](docs/screenshots/curved-paper.png) |

## The single-file `daktilo` format

Exported files are plain text with a `.txt` extension. The first line says what the file is:

```
#!daktilo v1
#meta {"title":"First line…","savedAt":"2026-12-24T14:00:00.000Z","settings":{…},"stats":{"totalWords":1234,"days":["2026-12-23","2026-12-24"]}}
#yazı
The writing starts here; line breaks and blank lines are kept exactly as typed.
```

- When the first line is `#!daktilo v1`, the site recognizes its own format: settings, text and stats all come back.
- The `#meta` line is JSON; missing or invalid fields fall back to defaults. If the format is broken the file is rejected and the current page is left untouched.
- Everything after the `#yazı` line is loaded into the text without any change (including the trailing newline). The marker is Turkish for "writing"; editors that save in a legacy single-byte encoding can mangle `ı`, so any `#yaz…` or `#body` variant is accepted.
- A file without the magic line is treated as plain text.

## Deploying (no server needed)

**Netlify**

- Drag and drop: drop the `dist/` folder on [app.netlify.com/drop](https://app.netlify.com/drop).
- Or connect the repo: `netlify.toml` is ready (`npm run build`, publish folder `dist`, security headers included).

**GitHub Pages**

Pushing to `main` runs `.github/workflows/deploy.yml`: it tests, builds and publishes `dist/`. In the repository go to Settings → Pages → Source: **GitHub Actions** once.

The build uses relative paths (`base: './'`), so the same output works at the domain root (Netlify) and in a subdirectory (GitHub Pages). There is no router; it is a single static page.

## Project layout

```
src/
  main.tsx, App.tsx        app state, saving, export/import, exit flow
  editor/Editor.tsx        writing surface: caret measurement, page scroll, lamp, input rules
  editor/BurnOverlay.tsx   burn button, confirmation, flame animation
  audio/engine.ts          Web Audio typewriter and ambient sounds
  components/              toolbar, settings panel, exit dialog, toasts, icons, ornaments
  lib/                     file format, word count, stats, milestones, storage
  settings/                paper/ink/font definitions and defaults
  i18n/                    Turkish/English dictionaries
  styles/                  global, editor and UI styles
```

Storage sits behind the `Store` interface in `lib/storage.ts`, so an online store can be added later without touching the app.

## Out of scope for now

Accounts, cloud sync, payments, PDF/Word export.

## Credits

Typefaces are bundled through `@fontsource/*` packages: Courier Prime (Alan Dague-Greene), Special Elite (Astigmatic), Cutive Mono (Vernon Adams).
